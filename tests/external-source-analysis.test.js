import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import test from 'node:test';
import { analyzeExternalSource, classifyFeedLine } from '../scripts/external-source-analysis.js';
import { planCustomRules } from '../scripts/manage-custom-rules.js';
import { applyFeedProposal, assertNewFeed, createFeedProposal } from '../scripts/feed-proposal.js';

const url = 'https://test-feed.example.org/filters.txt';
const run = (body, options = {}) => analyzeExternalSource({
  url, kind: 'blocklist', transport: { fetch: async () => new Response(body), retryDelayMs: 0 }, ...options,
});

test('rejects browser syntax before any DNS normalization', () => {
  for (const [line, type] of [
    ['example.com##.banner', 'cosmetic'],
    ['example.com#@#.banner', 'cosmetic'],
    ['example.com#$#.banner { display: none; }', 'cosmetic'],
    ['example.com#$#abort-on-property-read foo', 'scriptlet'],
    ['example.com##+js(noeval)', 'scriptlet'],
    ['||example.com^$script', 'scriptlet'],
    ['example.com#%#console.log("unsafe")', 'scriptlet'],
    ['@@||example.com^$document', 'browser'],
    ['||example.com/assets/file.js', 'path'],
    ['/^https?:\\/\\/example.com/', 'path'],
    ['!#include https://example.com/list', 'browser'],
    ['//not-a-dns-filter', 'path'],
  ]) assert.equal(classifyFeedLine(line, 'blocklist').type, type, line);
  assert.equal(classifyFeedLine('example.com', 'allowlist').rule, '@@|example.com^');
  assert.equal(classifyFeedLine('||example.com^', 'allowlist').rule, '||example.com^');
  assert.equal(classifyFeedLine('/^ads[0-9]+\\.example\\.com$/', 'blocklist').shape, 'regex');
  assert.equal(classifyFeedLine('||*.example.com^', 'blocklist').shape, 'wildcard');
});

test('mixed feeds get a checksum and mutually exclusive rule and notice counts', async () => {
  const body = [
    '[Adblock Plus 3.13]', '! License: GPL-3.0', '! Attribution: Publisher',
    'example.com', 'EXAMPLE.COM', '||domain.example.com^', '@@||allowed.example.com^',
    '||site.example.com/assets/file.js', 'example.com##.overlay', 'example.com#$#abort-on-property-read foo',
    '||example.com^$document', 'not a rule', '||com^', '', '',
  ].join('\n');
  const report = await run(body);
  assert.equal(report.sha256, createHash('sha256').update(body).digest('hex'));
  assert.equal(report.bytes, Buffer.byteLength(body));
  assert.equal(report.compatible, false);
  assert.deepEqual(report.rules, { lines: 14, blank: 1, comment: 3, blocking: 3, exceptions: 1,
    invalid: 2, browser: 1, cosmetic: 1, scriptlet: 1, path: 1, duplicates: 1, uniqueLiteralDomains: 3 });
  assert.equal(report.shapes.exactHost, 2);
  assert.equal(report.shapes.subdomain, 2);
  assert.deepEqual(report.licensing, { declaredLicenses: ['GPL-3.0'], attributionNotice: true, redistributionVerified: false });
  assert(!JSON.stringify(report).includes('abort-on-property-read'));
});

test('an approved-form DNS fixture reports exact and literal overlap with a verified publication', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'unified-feed-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const built = '! Header\n||example.com^\n||other.example.com^\n';
  const sha256 = (value) => createHash('sha256').update(value).digest('hex');
  const metadata = JSON.stringify({ schemaVersion: 1, policy: { maxBlockingRuleDropFraction: 0.2 }, profiles: {
    light: { filename: 'unified-light.txt', sha256: sha256(built), blockingRules: 2, exceptionRules: 0,
      outputRules: 2, outputBytes: Buffer.byteLength(built) },
  } });
  await Promise.all([
    writeFile(join(directory, 'unified-light.txt'), built),
    writeFile(join(directory, 'metadata.json'), metadata),
    writeFile(join(directory, 'checksums.sha256'), `${sha256(metadata)}  metadata.json\n${sha256(built)}  unified-light.txt\n`),
  ]);
  const report = await run('||example.com^\n|other.example.com^\n', {
    productionDirectory: directory, sources: { existing: { source: url } },
  });
  assert(report.compatible);
  assert.deepEqual(report.registeredSourceIds, ['existing']);
  assert.deepEqual(report.overlap, { light: { exactRules: 1, literalDomainNames: 2 } });
  const plan = await planCustomRules({
    input: '||example.com^\n|other.example.com^', local: '', subscription: 'blocklist',
    operation: 'add', matching: 'native-rules', productionDirectory: directory,
  });
  assert.deepEqual(plan.report.overlap, report.overlap);
  assert.match(report.recommendation, /already exists/);
});

test('download policy rejects malformed URLs, private addresses and redirects', async () => {
  for (const rejected of ['oops', 'http://example.com/dns.txt', 'https://10.0.0.1/list.txt',
    'https://user:password@example.org/dns.txt', 'https://example.com/list?secret=wrong', 'https://[::1]/']) {
    const report = await analyzeExternalSource({ url: rejected, kind: 'blocklist',
      transport: { fetch: async () => assert.fail('Unexpected fetch') } });
    assert.equal(report.downloadStatus, 'rejected');
    assert.equal(report.sourceUrl, undefined);
    assert.doesNotMatch(JSON.stringify(report), /password|secret=wrong/);
  }
  const redirect = await analyzeExternalSource({ url, kind: 'blocklist',
    transport: { fetch: async () => Response.redirect('https://127.0.0.1/') } });
  assert.equal(redirect.downloadStatus, 'failed');
  assert.match(redirect.reason, /redirects are not allowed/);
  assert.equal(redirect.attempts, 1);
});

test('registration fails closed for missing evidence, declined approval and duplicate configuration', async () => {
  const receipt = { id: 'external-test', kind: 'blocklist', name: 'Publisher', description: 'Fixture',
    url, homepage: 'https://example.org/', attribution: 'Publisher', license: 'GPL-3.0',
    licenseUrl: 'https://example.org/license.txt', licenseFile: new URL('../LICENSE', import.meta.url).pathname };
  await assert.rejects(createFeedProposal(receipt, false), /Explicit redistribution approval/);
  await assert.rejects(createFeedProposal(receipt, true), /public HTTPS URL/);
  const proposal = await createFeedProposal({ ...receipt, evidenceUrl: 'https://example.org/grant' }, true);
  assert.throws(() => assertNewFeed(proposal, { previous: { source: url } }, { upstreams: [] }), /already registered/);
  assert.throws(() => assertNewFeed(proposal, {}, { upstreams: [{ references: { [url]: null } }] }), /already registered/);
  assert.doesNotThrow(() => assertNewFeed(proposal, {}, { upstreams: [] }));
});

test('a reviewed allowlist proposal stages only the three required files and validates', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'unified-feed-proposal-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const root = pathToFileURL(directory + '/');
  for (const name of ['config', 'custom']) {
    await cp(new URL(`../${name}/`, import.meta.url), new URL(`${name}/`, root), { recursive: true });
  }
  await copyFile(new URL('../LICENSE', import.meta.url), new URL('LICENSE', root));
  const read = (file) => readFile(new URL(file, root), 'utf8');
  const blocklistBefore = await read('custom/blocklist-sources.txt');
  const profilesBefore = await read('config/profiles.json');
  const proposal = await createFeedProposal({
    id: 'external-test', kind: 'allowlist', name: 'Publisher', description: 'Fixture',
    url, homepage: 'https://example.org/', attribution: 'Publisher', license: 'GPL-3.0',
    licenseUrl: 'https://example.org/license.txt', evidenceUrl: 'https://example.org/grant',
    licenseFile: join(directory, 'LICENSE'),
  }, true);
  await applyFeedProposal(proposal, root);
  assert((await read('custom/allowlist-sources.txt')).split('\n').includes(url));
  assert.equal(JSON.parse(await read('config/sources.json'))['external-test'].standaloneKind, 'allowlist');
  assert.equal(JSON.parse(await read('config/source-preservation.json')).upstreams.at(-1).evidenceUrl,
    'https://example.org/grant');
  assert.equal(await read('custom/blocklist-sources.txt'), blocklistBefore);
  assert.equal(await read('config/profiles.json'), profilesBefore);
  await assert.rejects(applyFeedProposal(proposal, root), /already registered/);
});

test('allowlist analysis leaves explicit blocking rules in the wrong polarity', async () => {
  const options = { kind: 'allowlist' };
  const clean = await run('example.com\n@@||other.example.com^\n', options);
  assert(clean.compatible);
  assert.equal(clean.rules.exceptions, 2);
  const mixed = await run('example.com\n||other.example.com^\n', options);
  assert.equal(mixed.compatible, false);
  assert.equal(mixed.rules.blocking, 1);
  assert.equal(mixed.rules.exceptions, 1);
});
