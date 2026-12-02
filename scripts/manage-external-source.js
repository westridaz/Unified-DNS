import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { loadConfiguration, repositoryRoot } from './configuration.js';
import { downloadSource } from './download-source.js';
import { analyzeExternalSource } from './external-source-analysis.js';
import { applyFeedProposal, assertNewFeed, createFeedProposal } from './feed-proposal.js';
import { metadataCollector, publicMetadataUrl, registrationReceipt, reviewedReceipt } from './feed-receipt.js';
import { textLines } from './filter-format.js';
import { declaredSourceLicenses, hashBytes, sourceLicenses } from './source-licenses.js';
import { externalUrl, publicFeedFetch } from './standalone.js';

const json = async (path) => JSON.parse(await readFile(new URL(path, repositoryRoot), 'utf8'));
const display = (s) => String(s ?? 'Unavailable').replace(/[<>&|`[\]!*_~@\\]|[\p{Cc}\p{Cf}]/gu,
  (character) => /[\p{Cc}\p{Cf}]/u.test(character) ? ' ' : `&#${character.codePointAt(0)};`);

const ruleLabels = {
  lines: 'Original lines', blank: 'Blank lines', comment: 'Comment lines', blocking: 'Valid normalized DNS blocks',
  exceptions: 'Valid normalized DNS exceptions', invalid: 'Invalid DNS rules', browser: 'Other unsupported browser rules',
  cosmetic: 'Cosmetic rules', scriptlet: 'JavaScript or scriptlet rules', path: 'URL-path rules',
  duplicates: 'Duplicate valid rules', uniqueLiteralDomains: 'Unique literal domains',
};
const shapeLabels = { exactHost: 'Exact-host', subdomain: 'Domain and subdomains', wildcard: 'Wildcard',
  regex: 'Regex', otherDns: 'Other accepted DNS patterns' };

async function publisherDocument(value) {
  if (!value) return undefined;
  const url = publicMetadataUrl(value);
  if (!url) return { status: 'failed' };
  const work = await mkdtemp(join(tmpdir(), 'unified-dns-publisher-'));
  try {
    const file = join(work, 'document.txt');
    await downloadSource(url, file, {
      fetch: publicFeedFetch, allowRedirects: false, maxBytes: 256 * 1024, log: () => {},
    });
    const publisher = metadataCollector();
    const declared = new Set();
    for await (const line of textLines(createReadStream(file))) {
      publisher.add(line);
      for (const id of declaredSourceLicenses(line)) declared.add(id);
    }
    return { status: 'downloaded', url, sha256: hashBytes(await readFile(file)),
      metadata: publisher.values, declaredLicenses: [...declared] };
  } catch {
    return { status: 'failed', url };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function receiptSummary(receipt) {
  if (!receipt?.digest) return [];
  const values = {
    source_url: receipt.sourceUrl, subscription: receipt.subscription, reviewed_sha256: receipt.sha256,
    analysis_receipt: receipt.digest, ...(receipt.documentUrl && { publisher_document_url: receipt.documentUrl }),
  };
  return [
    '### Registration values for review', '',
    'Review the publisher claims, suggestions and notices before approving redistribution. Copy the receipt digest or use the checksum with manual fields.', '',
    '| Input | Value | Origin |', '| --- | --- | --- |',
    ...Object.entries(values).map(([field, value]) => `| ${field} | ${display(value)} | Analysis |`),
    ...Object.entries(receipt.candidates).map(([field, { value, provenance }]) =>
      `| ${field} | ${display(value)} | ${provenance} |`),
    '', `Fields requiring input or conflict resolution: ${display(receipt.unresolvedFields.join(', ') || 'None')}`, '',
    '[Registration procedure](https://github.com/westridaz/Unified-DNS/blob/main/docs/standalone-subscriptions.md#propose-a-feed-from-github-actions)', '',
  ];
}

function summary(report) {
  const rows = [
    ['Source', report.sourceUrl], ['Subscription', report.subscription], ['Download', report.downloadStatus],
    ['Download attempts', report.attempts], ['Download detail', report.reason], ['Bytes', report.bytes], ['SHA-256', report.sha256],
    ['Detected source format', report.format?.detected],
    ['Registration eligibility', report.registrationEligible ? 'Eligible for draft review' : 'Not eligible yet'],
    ['Rejection reasons', report.rejectionReasons?.join(', ') || 'None detected'],
    ['License policy status', report.licensing?.status],
    ['Reviewed license identifier', report.licensing?.reviewedIdentifier],
    ['Maintainer approval', report.licensing?.maintainerApproved ? 'Attested' : 'Not attested'],
    ['Compatibility', report.compatible ? 'Compatible at this checksum' : 'Incompatible or unverified'],
    ['Exact archive limits', report.preservationLimitsMet === undefined ? undefined : report.preservationLimitsMet ? 'Met' : 'Exceeded'],
    ['Security checks', `${report.security.status}. ${report.security.policy}`], ['Registered IDs', report.registeredSourceIds?.join(', ') || 'None found'],
    ['Declared license identifiers', report.licensing?.declaredLicenses?.join(', ') || 'None detected'],
    ['Upstream attribution notice', report.licensing?.attributionNotice ? 'Detected' : 'None detected'],
    ['Redistribution', report.licensing?.redistributionVerified ? 'Maintainer approval and verified license document recorded'
      : 'Unverified. Public access or a feed comment does not grant permission.'],
    ['Recommendation', report.recommendation],
    ['Maintainer action', report.maintainerAction],
  ];
  return [
    '## External source analysis', '', '| Check | Result |', '| --- | --- |',
    ...rows.map(([k, v]) => `| ${k} | ${display(v)} |`), '',
    ...(report.rules ? ['### Rules', '', '| Metric | Count |', '| --- | ---: |',
      ...Object.entries({ ...ruleLabels, ...shapeLabels }).map(([id, label]) =>
        `| ${label} | ${(report.rules[id] ?? report.shapes[id])} |`), ''] : []),
    ...(report.format ? ['### Input formats', '', '| Metric | Count |', '| --- | ---: |',
      `| Hosts lines | ${report.format.lines.hosts} |`,
      `| Plain domain entries | ${report.format.lines.domains} |`,
      `| Native AdGuard rules | ${report.format.lines.adguard} |`,
      `| Ignored standard hosts aliases | ${report.format.hosts.ignoredBoilerplate} |`,
      `| Unsupported IP mappings | ${report.format.hosts.unsupportedMappings} |`,
      `| Invalid or missing hosts aliases | ${report.format.hosts.invalidHostnames} |`, ''] : []),
    ...receiptSummary(report.receipt),
    '### Production overlap', '',
    ...(report.overlap ? ['| Subscription | Exact rule strings | Literal hostname matches |', '| --- | ---: | ---: |',
      ...Object.entries(report.overlap).map(([id, value]) => `| ${id} | ${value.exactRules} | ${value.literalDomainNames} |`),
      '', 'Hostname matches ignore polarity and parent/subdomain coverage.'] : [report.overlapStatus ?? 'Unavailable.']), '',
  ].join('\n');
}

async function proposalFor(report, sources) {
  const values = reviewedReceipt(report, report.receipt, process.env);
  const { license, licenseUrl, evidenceUrl } = values;
  const url = externalUrl(report.sourceUrl);
  try {
    const evidence = await publicFeedFetch(evidenceUrl, { signal: AbortSignal.timeout(15000) });
    await evidence.body?.cancel();
    if (!evidence.ok) throw new Error('Evidence response is not HTTP 200');
  } catch {
    throw new Error('Provide a directly accessible public HTTPS grant URL. Redirects and private addresses are rejected.');
  }
  const work = await mkdtemp(join(tmpdir(), 'unified-dns-license-'));
  try {
    let licenseFile;
    if (licenseUrl !== sourceLicenses[license].url) {
      licenseFile = join(work, 'LICENSE');
      try {
        await downloadSource(licenseUrl, licenseFile, {
          fetch: publicFeedFetch, allowRedirects: false, maxBytes: 256 * 1024, log: () => {},
        });
      } catch {
        throw new Error('Could not retrieve the reviewed plain-text license document.');
      }
    }
    const id = 'external-' + createHash('sha256').update(url.href).digest('hex').slice(0, 16);
    const proposed = await createFeedProposal({
      ...values, id, kind: report.subscription, name: values.title ?? values.name, description: values.description ?? 'External DNS filtering source.',
      url: url.href, licenseFile, sourceSha256: report.sha256,
    }, true);
    assertNewFeed(proposed, sources, await json('config/source-preservation.json'));
    return { proposal: proposed, reviewed: values };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function analyze() {
  const { sources } = await loadConfiguration();
  const report = await analyzeExternalSource({
    url: process.env.SOURCE_URL, kind: process.env.SUBSCRIPTION_KIND,
    productionDirectory: process.env.PRODUCTION_LISTS, sources,
  });
  const document = await publisherDocument(process.env.PUBLISHER_DOCUMENT_URL);
  report.receipt = registrationReceipt(report, document);
  if (document?.status === 'failed') (report.rejectionReasons ??= []).push('Public publisher document download or text verification failed.');
  const register = process.env.SOURCE_OPERATION === 'prepare-registration-pr';
  let proposal;
  if (report.licensing) {
    report.licensing.maintainerApproved = register && process.env.APPROVE_REDISTRIBUTION === 'true';
    report.licensing.status = report.receipt.licenseStatus;
  }
  if (register) {
    try {
      const result = await proposalFor(report, sources);
      proposal = result.proposal;
      report.registrationEligible = true;
      report.licensing.status = 'approved';
      report.licensing.reviewedIdentifier = proposal.preservation.license;
      report.receipt.reviewed = result.reviewed;
      report.licensing.redistributionVerified = true;
      report.licensing.evidenceUrl = proposal.preservation.evidenceUrl;
      report.licensing.licenseUrl = proposal.preservation.licenseUrl;
      report.licensing.attribution = Object.values(proposal.registry)[0].attribution;
      report.recommendation = 'Registration proposal ready for human review at this checksum.';
      report.maintainerAction = 'Review the draft PR, exact feed hash, evidence and attribution. Wait for the required validate check.';
    } catch (error) {
      report.maintainerAction = error.message;
      (report.rejectionReasons ??= []).push(error.message);
      report.recommendation = 'Registration rejected. Resolve the review requirements and rerun.';
    }
  } else {
    report.maintainerAction = report.compatible && report.preservationLimitsMet && report.licensing?.status === 'requires-review' && !report.registeredSourceIds?.length
      ? 'Review the publisher grant. To propose registration, rerun with the evidence inputs and explicit approval.'
      : 'Review the analysis before considering any registration.';
  }
  for (const reason of new Set([report.reason, report.contentStatus, ...(report.rejectionReasons ?? [])].filter(Boolean))) {
    console.error(`External source diagnostic: ${display(reason).slice(0, 1000)}`);
  }
  await writeFile(process.env.ANALYSIS_REPORT, `${JSON.stringify(report, null, 2)}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary(report));
  else console.log(summary(report));
  if (proposal && process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `proposal=${JSON.stringify(proposal)}\nsha256=${report.sha256}\n`);
  }
  if (register && !proposal) process.exitCode = 1;
}

async function apply() {
  const proposal = JSON.parse(process.env.FEED_PROPOSAL);
  const sha = process.env.FEED_SHA256;
  if (!/^[a-f0-9]{64}$/.test(sha) || proposal.preservation.sourceSha256 !== sha) {
    throw new Error('Missing or inconsistent analyzed source checksum');
  }
  await applyFeedProposal(proposal);
  const title = basename(proposal.sourceFile).replace('-sources.txt', '');
  await writeFile(process.env.PROPOSAL_BODY, [
    `Propose adding one external DNS feed to the standalone ${title}.`, '',
    `Analyzed SHA-256: \`${sha}\``, '',
    'Review the analysis artifact, exact URL, publisher evidence and attribution before approving.',
    `Workflow run: https://github.com/westridaz/Unified-DNS/actions/runs/${process.env.GITHUB_RUN_ID}`,
  ].join('\n'));
}

try {
  if (process.argv[2] === 'analyze') await analyze();
  else if (process.argv[2] === 'apply') await apply();
  else throw new Error('Expected analyze or apply');
} catch {
  // Avoid disclosing unchecked dispatch input or downloaded content in logs.
  console.error('External source operation failed. Verify the input, checkout, or proposal and see the analysis report if available.');
  process.exitCode = 1;
}
