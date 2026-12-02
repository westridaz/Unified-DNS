import { createHash } from 'node:crypto';
import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { loadConfiguration, repositoryRoot } from './configuration.js';
import { downloadSource } from './download-source.js';
import { analyzeExternalSource } from './external-source-analysis.js';
import { applyFeedProposal, assertNewFeed, createFeedProposal } from './feed-proposal.js';
import { sourceLicenses, supportedSourceLicense } from './source-licenses.js';
import { externalUrl, publicFeedFetch } from './standalone.js';

const json = async (path) => JSON.parse(await readFile(new URL(path, repositoryRoot), 'utf8'));
const display = (s) => String(s ?? 'Unavailable').replace(/[<>&|\x00-\x1f`]/g, (c) =>
  ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '|': '&#124;', '`': '&#96;' }[c] ?? ' '));

const ruleLabels = {
  lines: 'Original lines', blank: 'Blank lines', comment: 'Comment lines', blocking: 'Valid normalized DNS blocks',
  exceptions: 'Valid normalized DNS exceptions', invalid: 'Invalid DNS rules', browser: 'Other unsupported browser rules',
  cosmetic: 'Cosmetic rules', scriptlet: 'JavaScript or scriptlet rules', path: 'URL-path rules',
  duplicates: 'Duplicate valid rules', uniqueLiteralDomains: 'Unique literal domains',
};
const shapeLabels = { exactHost: 'Exact-host', subdomain: 'Domain and subdomains', wildcard: 'Wildcard',
  regex: 'Regex', otherDns: 'Other accepted DNS patterns' };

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
    '### Production overlap', '',
    ...(report.overlap ? ['| Subscription | Exact rule strings | Literal hostname matches |', '| --- | ---: | ---: |',
      ...Object.entries(report.overlap).map(([id, value]) => `| ${id} | ${value.exactRules} | ${value.literalDomainNames} |`),
      '', 'Hostname matches ignore polarity and parent/subdomain coverage.'] : [report.overlapStatus ?? 'Unavailable.']), '',
  ].join('\n');
}

async function proposalFor(report, sources) {
  if (process.env.APPROVE_REDISTRIBUTION !== 'true') throw new Error('Select explicit redistribution approval after reviewing the publisher’s grant.');
  if (!report.compatible || !report.preservationLimitsMet || !report.overlap) throw new Error('Registration requires a compatible feed and a verified production overlap baseline.');
  if (report.registeredSourceIds.length) throw new Error('This URL is already registered.');
  const license = process.env.REVIEWED_LICENSE || 'GPL-3.0';
  if (!supportedSourceLicense(license)) throw new Error('Unsupported or deferred source license.');
  const url = externalUrl(report.sourceUrl);
  const licenseUrl = externalUrl(process.env.LICENSE_URL).href;
  const evidenceUrl = externalUrl(process.env.EVIDENCE_URL).href;
  const homepage = externalUrl(process.env.PUBLISHER_HOMEPAGE).href;
  const name = process.env.PUBLISHER_NAME?.trim();
  const attribution = process.env.SOURCE_ATTRIBUTION?.trim();
  if (![name, attribution].every((v) => v && v.length <= 300 && !/[\x00-\x1f\x7f]/.test(v))) {
    throw new Error('Provide the reviewed publisher name and attribution.');
  }
  if (report.licensing.declaredLicenses.some((licenseId) => licenseId !== license)) {
    throw new Error('The feed contains a different declared license identifier. Reconcile it with the rights holder.');
  }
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
      id, kind: report.subscription, name, description: `External DNS ${report.subscription} from ${name}.`,
      url: url.href, homepage, license, licenseUrl, licenseFile, attribution, evidenceUrl,
      sourceSha256: license === 'GPL-3.0' ? undefined : report.sha256,
      copyright: process.env.SOURCE_COPYRIGHT, notice: process.env.SOURCE_NOTICE,
    }, true);
    assertNewFeed(proposed, sources, await json('config/source-preservation.json'));
    return proposed;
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
  const register = process.env.SOURCE_OPERATION === 'prepare-registration-pr';
  let proposal;
  if (report.licensing) {
    report.licensing.maintainerApproved = register && process.env.APPROVE_REDISTRIBUTION === 'true';
    report.licensing.reviewedIdentifier = register ? process.env.REVIEWED_LICENSE || 'GPL-3.0' : undefined;
  }
  if (register) {
    try {
      proposal = await proposalFor(report, sources);
      report.registrationEligible = true;
      report.licensing.status = 'approved';
      report.licensing.redistributionVerified = true;
      report.licensing.evidenceUrl = proposal.preservation.evidenceUrl;
      report.licensing.licenseUrl = proposal.preservation.licenseUrl;
      report.licensing.attribution = Object.values(proposal.registry)[0].attribution;
      report.recommendation = 'Registration proposal ready for human review at this checksum.';
      report.maintainerAction = 'Review the draft PR, exact feed hash, evidence and attribution. Wait for the required validate check.';
    } catch (error) {
      report.maintainerAction = error.message;
      (report.rejectionReasons ??= []).push(error.message);
    }
  } else {
    report.maintainerAction = report.compatible && report.preservationLimitsMet && report.licensing?.status === 'requires-review' && !report.registeredSourceIds?.length
      ? 'Review the publisher grant. To propose registration, rerun with the evidence inputs and explicit approval.'
      : 'Review the analysis before considering any registration.';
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
  await applyFeedProposal(proposal);
  const sha = process.env.FEED_SHA256;
  if (!/^[a-f0-9]{64}$/.test(sha)) throw new Error('Missing analyzed source checksum');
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
