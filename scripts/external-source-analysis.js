import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import compile from '@adguard/hostlist-compiler';
import { downloadSource } from './download-source.js';
import { isComment, normalizeStandaloneRule, textLines } from './filter-format.js';
import { blockedDomainEntry } from './global-statistics.js';
import { verifySnapshot } from './release.js';
import { hashFile } from './source-preservation.js';
import { externalUrl, publicFeedFetch } from './standalone.js';

const cosmetics = /^(?:[\w.*~,\-]+)?(?:##|#@#|#\?#|#@\?#|#\$#|#@\$#|#\$\?#|#@\$\?#)/;
const scriptlet = /^(?:[\w.*~,\-]+)?(?:#@?%#|#@?#\+js\s*\(|#@?\$#.*\babp-snippets?\b)/i;
const regexPattern = /^(?:@@)?\/(?:[^/\\]|\\.)+\/(?:\$[^\s]+)?$/;
function literal(rule) {
  const pattern = rule.replace(/^@@/, '');
  const [unmodified, modifiers] = pattern.split('$', 2);
  if (modifiers !== undefined && !modifiers.split(',').every((modifier) =>
    /^(?:important|(?:client|ctag|dnstype|denyallow)=[^,\s]+)$/.test(modifier))) return undefined;
  return blockedDomainEntry(unmodified);
}

export function classifyFeedLine(line, kind) {
  if (!line) return { type: 'blank' };
  if (scriptlet.test(line) || (/^[\w.*~,\-]*#@?\$#/.test(line) && !line.includes('{'))) return { type: 'scriptlet' };
  if (cosmetics.test(line)) return { type: 'cosmetic' };
  if (/^!#/.test(line)) return { type: 'browser' };
  if (isComment(line)) return { type: 'comment' };

  const regex = regexPattern.test(line);
  const modifiers = (regex ? /\/\$(.*)$/.exec(line)?.[1] : line.split('$')[1])?.split(',') ?? [];
  if (modifiers.some((modifier) => /^~?script$/i.test(modifier))) return { type: 'scriptlet' };
  if ((regex && /https?[:?]|\\?\/\\?\//i.test(line))
      || (!regex && (line.split('$')[0].includes('/') || /^(?:@@)?https?:/i.test(line)))) {
    return { type: 'path' };
  }
  if (modifiers.some((modifier) => !/^(?:important|(?:client|ctag|dnstype|denyallow)=[^,\s]+)$/.test(modifier))) {
    return { type: 'browser' };
  }
  try {
    let rule;
    if (line.startsWith('@@')) [rule] = normalizeStandaloneRule(line, 'allowlist');
    else if (kind === 'allowlist') {
      // Only a bare domain can be interpreted as an exception. Explicit DNS
      // block syntax is counted as a block and makes an allowlist incompatible.
      try {
        [rule] = normalizeStandaloneRule(line, 'allowlist');
      } catch {
        [rule] = normalizeStandaloneRule(line, 'blocklist');
      }
    } else [rule] = normalizeStandaloneRule(line, 'blocklist');
    const pattern = rule.replace(/^@@/, '');
    const shape = regex ? 'regex' : pattern.split('$')[0].includes('*') ? 'wildcard'
      : pattern.startsWith('||') ? 'subdomain' : pattern.startsWith('|') ? 'exactHost' : 'otherDns';
    return { type: 'candidate', rule, shape };
  } catch {
    return { type: 'invalid' };
  }
}

export async function productionRuleOverlap(directory, candidates, domains = new Set([...candidates].map(literal).filter(Boolean))) {
  if (!directory) return null;
  const { profiles } = await verifySnapshot(directory);
  return Object.fromEntries(await Promise.all(Object.entries(profiles).map(async ([id, profile]) => {
    const shared = new Set();
    const hostnames = new Set();
    for await (const rule of textLines(createReadStream(join(directory, profile.filename)))) {
      if (!rule || isComment(rule)) continue;
      if (candidates.has(rule)) shared.add(rule);
      const hostname = literal(rule);
      if (domains.has(hostname)) hostnames.add(hostname);
    }
    return [id, { exactRules: shared.size, literalDomainNames: hostnames.size }];
  })));
}

export async function analyzeExternalSource({ url, kind, productionDirectory, sources = {}, transport = {} }) {
  const security = { policy: 'Credential-free HTTPS, public IPv4 pinning, verified TLS, no redirects, bounded download' };
  const subscription = ['blocklist', 'allowlist'].includes(kind) ? kind : undefined;
  const report = { schemaVersion: 1, subscription, security: { ...security, status: 'unverified' }, compatible: false, overlap: null };
  let canonical;
  try {
    canonical = externalUrl(url).href;
  } catch {
    report.security.status = 'rejected';
    return { ...report, downloadStatus: 'rejected', recommendation: 'Enter a public HTTPS URL without credentials, queries or fragments.' };
  }
  report.sourceUrl = canonical;
  if (!subscription) {
    return { ...report, downloadStatus: 'rejected', recommendation: 'Choose blocklist or allowlist.' };
  }
  report.registeredSourceIds = Object.entries(sources).filter(([, entry]) => entry.source === canonical).map(([id]) => id);

  const work = await mkdtemp(join(tmpdir(), 'unified-dns-feed-'));
  try {
    const raw = join(work, 'feed.txt');
    try {
      const transfer = await downloadSource(canonical, raw, {
        fetch: publicFeedFetch, ...transport, allowRedirects: false, log: () => {},
      });
      report.security.status = 'passed';
      Object.assign(report, { downloadStatus: 'downloaded', bytes: transfer.bytes, attempts: transfer.attempts,
        sha256: await hashFile(raw) });
    } catch (error) {
      // Only report bounded status categories. Servers control some download error text.
      const last = error.download?.failures.at(-1)?.reason ?? '';
      const reason = /^HTTP \d{3}$|^External feed redirects are not allowed$|^Feed must resolve exclusively to public IPv4 addresses$|^timed out after \d+ ms$|^Empty response$|^Response exceeds 128 MiB$/.test(last)
        ? last : 'Download or text response validation failed';
      report.security.status = 'failed';
      return { ...report, downloadStatus: 'failed', attempts: error.download?.attempts, reason,
        recommendation: 'Resolve the public download failure and analyze again.' };
    }

    const metrics = { lines: 0, blank: 0, comment: 0, blocking: 0, exceptions: 0, invalid: 0,
      browser: 0, cosmetic: 0, scriptlet: 0, path: 0, duplicates: 0, uniqueLiteralDomains: 0 };
    const shapes = { exactHost: 0, subdomain: 0, wildcard: 0, regex: 0, otherDns: 0 };
    const pending = new Map();
    const declaredLicenses = new Set();
    let attributionNotice = false;
    let noticeBytes = 0;
    const normalized = join(work, 'normalized.txt');
    try {
      await pipeline(async function* () {
        for await (const line of textLines(createReadStream(raw))) {
          metrics.lines += 1;
          const { type, rule, shape } = classifyFeedLine(line, kind);
          if (type !== 'candidate') {
            metrics[type] += 1;
            if (type === 'comment') {
              noticeBytes += Buffer.byteLength(line) + 1;
              if (/licen[cs]e/i.test(line)) {
                for (const match of line.matchAll(/\b(?:A?GPL-[123]\.0|MPL-2\.0|CC0-1\.0|Unlicense|MIT)\b/gi)) {
                  declaredLicenses.add(match[0].toUpperCase());
                }
              }
              attributionNotice ||= /copyright|©|^\W*(?:author|attribution|source|credits)\s*:/i.test(line);
            }
            continue;
          }
          const existing = pending.get(rule);
          if (existing) existing.count += 1;
          else {
            pending.set(rule, { count: 1, shape });
            yield `${rule}\n`;
          }
        }
      }, createWriteStream(normalized));
    } catch {
      return { ...report, contentStatus: 'invalid text', recommendation: 'Provide a complete UTF-8 feed with valid line lengths.' };
    }
    let accepted;
    try {
      accepted = pending.size ? await compile({
        name: 'External DNS source analysis',
        sources: [{ source: normalized, type: 'adblock', transformations: ['Validate'] }],
      }) : [];
    } catch {
      return { ...report, contentStatus: 'compiler validation failed',
        recommendation: 'Do not register. Hostlist Compiler could not validate the candidate rules.' };
    }
    const domains = new Set();
    const candidates = new Set();
    for (const rule of accepted) {
      if (!pending.has(rule)) continue;
      const { count, shape } = pending.get(rule);
      pending.delete(rule);
      candidates.add(rule);
      metrics[rule.startsWith('@@') ? 'exceptions' : 'blocking'] += count;
      shapes[shape] += count;
      metrics.duplicates += count - 1;
      const hostname = literal(rule);
      if (hostname) domains.add(hostname);
    }
    for (const { count } of pending.values()) metrics.invalid += count;
    pending.clear();
    metrics.uniqueLiteralDomains = domains.size;
    report.rules = metrics;
    report.shapes = shapes;
    report.licensing = { declaredLicenses: [...declaredLicenses], attributionNotice, redistributionVerified: false };
    const possible = kind === 'blocklist' ? metrics.blocking > 0 && !metrics.exceptions : metrics.exceptions > 0 && !metrics.blocking;
    report.preservationLimitsMet = report.bytes < 100 * 1024 * 1024 && noticeBytes <= 1024 * 1024;
    report.compatible = Boolean(possible && report.preservationLimitsMet && !metrics.invalid && !metrics.browser && !metrics.cosmetic && !metrics.scriptlet && !metrics.path);
    try {
      report.overlap = await productionRuleOverlap(productionDirectory, candidates, domains);
    } catch {
      report.overlapStatus = 'Production snapshot verification failed';
    }
    report.recommendation = report.registeredSourceIds.length ? 'This URL already exists in the source registry.'
      : !report.compatible ? 'Do not register. The feed must contain only compatible DNS rules for the selected subscription.'
      : 'DNS-compatible at this checksum. Review licensing evidence, attribution, and overlap before proposing registration.';
    return report;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
