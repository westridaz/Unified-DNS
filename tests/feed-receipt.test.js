import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { analyzeExternalSource } from '../scripts/external-source-analysis.js';
import { metadataCollector, registrationReceipt, repositoryLicense, reviewedReceipt, simpleAddReview } from '../scripts/feed-receipt.js';
import { createFeedProposal } from '../scripts/feed-proposal.js';
import { canonicalLicense, hashBytes, sourceLicenses } from '../scripts/source-licenses.js';

const sourceUrl = 'https://publisher.example.org/hosts.txt';
const ccUrl = sourceLicenses['CC-BY-3.0'].url;
const run = async (body, options = {}) => ({
  ...await analyzeExternalSource({
    url: sourceUrl, kind: 'blocklist',
    transport: { fetch: async () => new Response(body) }, ...options,
  }),
  overlap: {},
});
const complete = [
  '# Title: Example DNS',
  '# Description: Fixture hosts',
  '# Publisher: Example Team',
  '# Project home page:',
  '# https://publisher.example.org/',
  '# License: CC-BY-3.0',
  '# Attribution: Example Team and contributors',
  '# Copyright 2026 Example Team',
  '# Contributors:',
  '# A. Example',
  '0.0.0.0 spam.example.org',
  '# Title: This cannot override the header',
].join('\n');

test('discovery labels publisher claims and suggestions without granting permission', async () => {
  const report = await run(complete);
  const receipt = registrationReceipt(report);
  assert.equal(receipt.format, 'hosts');
  assert.equal(receipt.candidates.feed_title.value, 'Example DNS');
  assert.equal(receipt.candidates.feed_description.value, 'Fixture hosts');
  assert.equal(receipt.candidates.publisher_name.provenance, 'publisher-declared');
  assert.equal(receipt.candidates.license_url.value, ccUrl);
  assert.equal(receipt.candidates.evidence_url.provenance, 'suggested');
  assert.equal(receipt.candidates.additional_notice.value, 'A. Example');
  assert.equal(receipt.candidates.copyright_notice.value, 'Copyright 2026 Example Team');
  assert.equal(receipt.supportedDeclaredLicense, true);
  assert.deepEqual(receipt.unresolvedFields, []);
  assert.equal(report.registrationEligible, false);
  assert.throws(() => reviewedReceipt(report, receipt, { ANALYSIS_RECEIPT: receipt.digest }), /Missing explicit redistribution approval/);
  const values = reviewedReceipt(report, receipt, { APPROVE_REDISTRIBUTION: 'true', ANALYSIS_RECEIPT: receipt.digest });
  assert.equal(values.license, 'CC-BY-3.0');
  assert.equal(values.homepage, 'https://publisher.example.org/');
  assert.equal(values.evidenceUrl, sourceUrl);
  const overridden = reviewedReceipt(report, receipt, {
    APPROVE_REDISTRIBUTION: 'true', ANALYSIS_RECEIPT: receipt.digest, SOURCE_ATTRIBUTION: 'Reviewed credit',
  });
  assert.equal(overridden.attribution, 'Reviewed credit');
});

test('rejects tampered digests, changed bytes, changed subscription and duplicate URLs', async () => {
  const report = await run(complete);
  const receipt = registrationReceipt(report);
  const input = { APPROVE_REDISTRIBUTION: 'true', ANALYSIS_RECEIPT: receipt.digest };
  assert.throws(() => reviewedReceipt(report, receipt, { ...input, ANALYSIS_RECEIPT: '0'.repeat(64) }), /receipt does not match/);
  const changed = await run(complete + '\nnew.example.org');
  assert.throws(() => reviewedReceipt(changed, registrationReceipt(changed), input), /receipt does not match/);
  assert.throws(() => reviewedReceipt(changed, registrationReceipt(changed), {
    APPROVE_REDISTRIBUTION: 'true', REVIEWED_SHA256: receipt.sha256,
  }), /Source checksum changed/);
  const other = { ...report, subscription: 'allowlist' };
  assert.throws(() => reviewedReceipt(other, registrationReceipt(other), input), /receipt does not match/);
  const duplicate = { ...report, registeredSourceIds: ['old'] };
  assert.throws(() => reviewedReceipt(duplicate, registrationReceipt(duplicate), input), /already registered/);
  assert.throws(() => reviewedReceipt({ ...report, overlap: null }, receipt, input), /Production snapshot verification failed/);
});

test('requires explicit overrides for conflicting, missing or unsafe information', async () => {
  const seen = [];
  const report = await run([
    '# Publisher: One', '# Publisher: Two', '# Homepage: https://x:secret@publisher.example.org/',
    '# Evidence URL: https://attacker.example.org/grant', '# Attribution: public | <script>',
    '# License URL: https://attacker.example.org/LICENSE', 'example.org',
  ].join('\n'), { transport: { fetch: async (url) => {
    seen.push(url);
    return new Response('# Publisher: One\n# Publisher: Two\n# Homepage: https://x:secret@publisher.example.org/\n'
      + '# Evidence URL: https://attacker.example.org/grant\n# Attribution: public | <script>\n'
      + '# License URL: https://attacker.example.org/LICENSE\nexample.org');
  } } });
  assert.deepEqual(seen, [sourceUrl]);
  const receipt = registrationReceipt(report);
  assert(receipt.conflicts.includes('publisher_name'));
  assert(receipt.unresolvedFields.includes('reviewed_license'));
  assert(!JSON.stringify(receipt).includes('secret'));
  const input = {
    APPROVE_REDISTRIBUTION: 'true', ANALYSIS_RECEIPT: receipt.digest, REVIEWED_LICENSE: 'GPL-3.0',
    PUBLISHER_NAME: 'Reviewed publisher', PUBLISHER_HOMEPAGE: 'https://publisher.example.org/',
  };
  assert.throws(() => reviewedReceipt(report, receipt, input), /evidence URL explicitly/);
  assert.throws(() => reviewedReceipt(report, receipt, { ...input, EVIDENCE_URL: sourceUrl }), /license URL explicitly/);
  const manual = {
    ...input, ANALYSIS_RECEIPT: undefined, REVIEWED_SHA256: report.sha256,
    EVIDENCE_URL: sourceUrl, LICENSE_URL: 'https://publisher.example.org/LICENSE.txt',
  };
  assert.throws(() => reviewedReceipt(report, receipt, manual), /attribution/);
  assert.equal(reviewedReceipt(report, receipt, { ...manual, SOURCE_ATTRIBUTION: 'Human review' }).license, 'GPL-3.0');
});

test('publisher document conflicts are surfaced and document bytes bind the digest', async () => {
  const report = await run(complete);
  const publisher = metadataCollector();
  publisher.add('Publisher: Different organization');
  const document = { status: 'downloaded', url: 'https://publisher.example.org/evidence.txt',
    sha256: 'a'.repeat(64), metadata: publisher.values, declaredLicenses: ['GPL-3.0'] };
  const receipt = registrationReceipt(report, document);
  assert(receipt.conflicts.includes('publisher_name'));
  assert.equal(receipt.licenseStatus, 'conflicting');
  assert.notEqual(registrationReceipt(report, { ...document, sha256: 'b'.repeat(64) }).digest, receipt.digest);
  assert.throws(() => reviewedReceipt(report, receipt, {
    APPROVE_REDISTRIBUTION: 'true', ANALYSIS_RECEIPT: receipt.digest,
  }), /Unsupported or conflicting license/);
});

test('registration rejection logs clear reasons without echoing credentialed URLs', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'udns-receipt-log-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const report = join(directory, 'report.json');
  const env = {
    ...process.env, SOURCE_URL: 'https://user:must-not-leak@publisher.example.org/',
    SOURCE_OPERATION: 'prepare-registration-pr', SUBSCRIPTION_KIND: 'blocklist',
    APPROVE_REDISTRIBUTION: 'false', ANALYSIS_REPORT: report, GITHUB_STEP_SUMMARY: join(directory, 'summary'),
  };
  await assert.rejects(promisify(execFile)(process.execPath, [
    new URL('../scripts/manage-external-source.js', import.meta.url).pathname, 'analyze',
  ], { env }), (error) => {
    assert.match(error.stderr, /Missing explicit redistribution approval/);
    assert.doesNotMatch(error.stderr, /must-not-leak/);
    return true;
  });
  assert.doesNotMatch(await readFile(report, 'utf8'), /must-not-leak/);
});

test('simple Add Source requires complete inline evidence and pins the same-run receipt', async () => {
  const grant = '# The publisher applies CC0 1.0 to the original rules in this file and permits their copying, modification, redistribution and exact-byte archiving.';
  const fixture = complete.replace('# License: CC-BY-3.0', [
    '# License: CC0-1.0', '# License URL: ' + sourceLicenses['CC0-1.0'].url, grant,
  ].join('\n'));
  const report = await run(fixture);
  const receipt = registrationReceipt(report);
  assert.equal(simpleAddReview(report, receipt).ANALYSIS_RECEIPT, receipt.digest);
  assert.equal(simpleAddReview(report, receipt, receipt.digest).ANALYSIS_RECEIPT, receipt.digest);
  for (const digest of ['', '0'.repeat(64)]) {
    assert.throws(() => simpleAddReview(report, receipt, digest), /receipt is invalid/);
  }
  for (const change of [fixture + '\nnew.example.org', fixture.replace('Team and contributors', 'Different credit')]) {
    const changed = await run(change);
    assert.throws(() => simpleAddReview(changed, registrationReceipt(changed), receipt.digest), /bytes or reviewed metadata changed/);
  }
  for (const missing of ['example.org',
    fixture.replace(grant, grant + '\n# Evidence URL: https://example.org/grant')]) {
    const candidate = await run(missing);
    assert.throws(() => simpleAddReview(candidate, registrationReceipt(candidate)), /Advanced Management/);
  }
  assert.throws(() => simpleAddReview({ ...report, registeredSourceIds: ['existing'] }, receipt), /already registered/);
  assert.throws(() => simpleAddReview({ ...report, compatible: false }, receipt), /selected subscription/);
});

test('simple Add Source requires an explicit approval record and current main', async (t) => {
  const { writeFile } = await import('node:fs/promises');
  const directory = await mkdtemp(join(tmpdir(), 'udns-sandbox-gate-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, 'gh'), '#!/bin/sh\nprintf "%s\\n" "$MOCK_GH_OUTPUT"\n', { mode: 0o700 });
  const script = new URL('../scripts/check-simple-source-review.sh', import.meta.url).pathname;
  const gate = (command, output, extra = {}) => promisify(execFile)('bash', [script, command], { env: {
    ...process.env, PATH: directory + ':' + process.env.PATH, GITHUB_RUN_ATTEMPT: '1',
    GITHUB_REPOSITORY: 'owner/sandbox', GITHUB_RUN_ID: '123', GITHUB_SHA: 'analyzed-main',
    MOCK_GH_OUTPUT: output, ...extra,
  } });
  const history = (state, name = 'external-source-review') => JSON.stringify([{
    state, user: { login: 'reviewer' }, environments: [{ name }],
  }]);
  await gate('approved', history('approved'));
  for (const record of ['[]', history('rejected'), history('approved', 'other')]) {
    await assert.rejects(gate('approved', record), /Missing explicit approval/);
  }
  await assert.rejects(gate('approved', history('approved'), { GITHUB_RUN_ATTEMPT: '2' }), /Missing explicit approval/);
  await gate('current-main', 'analyzed-main');
  await assert.rejects(gate('current-main', 'new-main'), /Main changed since analysis/);
});

test('simple Add Source accepts feed-scoped evidence for all supported licenses', async () => {
  for (const [license, statement] of [
    ['GPL-3.0', 'Redistribution grant: This list is distributed under GPL-3.0-only.'],
    ['CC-BY-3.0', 'This feed is released under Creative Commons Attribution 3.0.'],
    ['CC-BY-4.0', 'The original rules in this file are licensed under CC BY 4.0.'],
    ['CC0-1.0', 'The publisher applies CC0 1.0 to this file.'],
  ]) {
    const licenseUrl = sourceLicenses[license].url ?? 'https://publisher.example.org/LICENSE';
    const fixture = complete.replace('# License: CC-BY-3.0', [
      '# License: ' + license, '# License URL: ' + licenseUrl, '# ' + statement,
    ].join('\n'));
    const report = await run(fixture);
    const receipt = registrationReceipt(report);
    const input = simpleAddReview(report, receipt, receipt.digest);
    const values = reviewedReceipt(report, receipt, input);
    assert.equal(values.license, license);
    assert.equal(values.licenseUrl, licenseUrl);
    assert.equal(values.evidenceUrl, sourceUrl);
    assert.equal(values.attribution, 'Example Team and contributors');
    assert.equal(values.copyright, 'Copyright 2026 Example Team');
    assert.equal(values.notice, 'A. Example');
    const registration = { ...values, id: 'test-feed', kind: 'blocklist', description: 'Fixture',
      url: sourceUrl, sourceSha256: report.sha256,
      licenseFile: license === 'GPL-3.0' ? new URL('../LICENSE', import.meta.url) : undefined };
    const proposal = await createFeedProposal(registration, true);
    assert.equal(proposal.preservation.sourceSha256, report.sha256);
    assert.equal(proposal.registry['test-feed'].licenseReview.notice, 'A. Example');
    if (license === 'GPL-3.0') {
      await assert.rejects(createFeedProposal({ ...registration,
        licenseFile: new URL('../licenses/CC-BY-3.0.txt', import.meta.url) }, true), /license bytes must match/);
    }
  }
});

test('simple Add Source explains ambiguous grants, missing attribution and unsafe GPL document discovery', async () => {
  const grant = '# This feed is licensed under CC-BY-3.0.';
  for (const [body, reason] of [
    [complete.replace('# License: CC-BY-3.0', '') + '\n' + grant, /No unambiguous publisher statement/],
    [complete.replace('# License: CC-BY-3.0', '# Another project is licensed under CC-BY-3.0.'), /No unambiguous publisher statement/],
    [complete.replace('# License: CC-BY-3.0', '# License: CC-BY-3.0\n# This feed is not licensed under CC-BY-3.0.'), /Conflicting publisher licensing notice/],
    [complete.replace('# License: CC-BY-3.0', '# License: CC-BY-3.0\n' + grant + '\n# This feed is licensed under CC-BY-4.0.'), /Conflicting publisher metadata/],
    [complete.replace('# License: CC-BY-3.0', '# License: CC-BY-3.0\n' + grant + '\n# Evidence URL: http://publisher.example.org/grant'), /URL is invalid or unsafe/],
    [complete.replace('# License: CC-BY-3.0', '# This feed is licensed under GPL-3.0.\n# License URL: https://other.example/LICENSE'), /plain-text file on the feed origin/],
  ]) {
    const report = await run(body);
    assert.throws(() => simpleAddReview(report, registrationReceipt(report)), reason);
  }
});


test('simple Add Source uses conventional multiline licensing and published credits', async () => {
  const report = await run([
    '# Example blocklist', '# Project home page:', '# https://publisher.example.org/',
    '# License:', '# CC Attribution 3.0 (http://creativecommons.org/licenses/by/3.0/)',
    '# Contributions by:', '# Example contributors', '0.0.0.0 blocked.example',
  ].join('\n'));
  const receipt = registrationReceipt(report);
  const review = simpleAddReview(report, receipt);
  assert.match(review.SOURCE_ATTRIBUTION, /Example contributors/);
  assert.equal(reviewedReceipt(report, receipt, review).license, 'CC-BY-3.0');
});

test('repository license lookup verifies pinned and branch feeds, and defers path-specific terms', async () => {
  const pinned = 'a'.repeat(40);
  const nested = 'b'.repeat(40);
  const source = `https://raw.githubusercontent.com/Example/feeds/${pinned}/lists/dns.txt`;
  const report = { sourceUrl: source, sha256: 'expected',
    publisherMetadata: { licenseUrl: ['https://github.com/Example/feeds/blob/main/LICENSE'] } };
  const entry = (path) => ({ path, type: 'blob', mode: '100644' });
  const fixtures = new Map([
    ['git/ref/heads/main', { ref: 'refs/heads/main', object: { type: 'commit', sha: pinned } }],
    ['git/ref/heads/master', { ref: 'refs/heads/master', object: { type: 'commit', sha: pinned } }],
    [`git/trees/${pinned}`, { truncated: false, tree: [entry('LICENSE'), { path: 'lists', type: 'tree', sha: nested }] }],
    [`git/trees/${nested}`, { truncated: false, tree: [entry('dns.txt')] }],
  ]);
  const transport = {
    readJson: async (url) => fixtures.get(url.split('/Example/feeds/')[1]),
    readHash: async (url) => { assert.equal(url, source); return 'expected'; },
  };
  for (const ref of [pinned, 'main', 'master']) {
    const linked = await repositoryLicense({ ...report, sourceUrl: source.replace(pinned, ref), publisherMetadata: {
      licenseUrl: [`https://github.com/Example/feeds/blob/${ref === 'master' ? 'master' : 'main'}/LICENSE`],
    } }, transport);
    assert.equal(linked.url, `https://raw.githubusercontent.com/Example/feeds/${pinned}/LICENSE`);
  }
  assert.equal(await repositoryLicense({ ...report,
    publisherMetadata: { licenseUrl: ['https://github.com/Other/feeds/blob/main/LICENSE'] } }, transport), undefined);
  await assert.rejects(repositoryLicense({ ...report, sourceUrl: source.replace(pinned, 'main'), sha256: 'changed' }, transport),
    /branch feed differs/);
  const child = fixtures.get(`git/trees/${nested}`);
  child.truncated = true;
  await assert.rejects(repositoryLicense(report, transport), /could not verify/);
  child.truncated = false;
  for (const notice of ['LICENSE.md', 'COPYING', 'dns.txt.license', 'dns.license', 'README.md']) {
    child.tree = [entry('dns.txt'), entry(notice)];
    await assert.rejects(repositoryLicense(report, transport), /path-specific licensing terms/);
  }
});

test('repository-backed source review and proposal use the same verified revision end to end', async () => {
  const commit = 'd'.repeat(40);
  const other = 'e'.repeat(40);
  const base = 'https://raw.githubusercontent.com/Owner/repo/';
  const licenseUrl = base + commit + '/LICENSE';
  const licenseFile = new URL('../LICENSE', import.meta.url);
  const licenseBytes = await readFile(licenseFile);
  const digest = (await canonicalLicense('GPL-3.0')).sha256;
  const entry = (path) => ({ path, type: 'blob', mode: '100644' });
  const fixtures = new Map([
    ...['main', 'master'].map((ref) => ['git/ref/heads/' + ref, { ref: 'refs/heads/' + ref, object: { type: 'commit', sha: commit } }]),
    ['git/trees/' + commit, { truncated: false, tree: [entry('feed.txt'), entry('LICENSE')] }],
  ]);
  const analyze = async (ref, {
    licenseLink = 'https://github.com/Owner/repo/blob/' + ref + '/LICENSE',
    extra = '', pinnedExtra = extra,
  } = {}) => {
    const sourceUrl = base + ref + '/feed.txt';
    const body = ['! Title: Fixture', '! Publisher: Example', '! Homepage: https://github.com/Owner/repo',
      '! License: ' + licenseLink, '|blocked.example^', ''].join('\n');
    const report = await run(body + extra, { url: sourceUrl });
    const linked = await repositoryLicense(report, {
      readJson: async (url) => fixtures.get(url.split('/Owner/repo/')[1]),
      readHash: async (url) => {
        assert.equal(url, base + commit + '/feed.txt');
        return hashBytes(body + pinnedExtra);
      },
    });
    let document;
    if (linked) {
      assert.equal(linked.url, licenseUrl);
      assert.equal(hashBytes(licenseBytes), digest);
      report.publisherCommit = linked.revision;
      report.publisherMetadata.licenseUrl = [linked.url];
      report.publisherMetadata.feedLicense = ['GPL-3.0'];
      document = { status: 'downloaded', url: linked.url, sha256: digest, declaredLicenses: ['GPL-3.0'] };
    }
    return { report, receipt: registrationReceipt(report, document) };
  };

  for (const ref of ['main', 'master', commit]) {
    const first = await analyze(ref);
    const input = simpleAddReview(first.report, first.receipt);
    assert.equal(input.LICENSE_URL, licenseUrl);
    const fresh = await analyze(ref);
    const approved = simpleAddReview(fresh.report, fresh.receipt, input.ANALYSIS_RECEIPT);
    const values = reviewedReceipt(fresh.report, fresh.receipt, approved);
    const proposal = await createFeedProposal({ ...values, id: 'verified-fixture', kind: 'blocklist',
      url: fresh.report.sourceUrl, description: 'Fixture', licenseFile, sourceSha256: fresh.report.sha256 }, true);
    assert.equal(proposal.sourceLine, base + ref + '/feed.txt');
    assert.equal(proposal.preservation.sourceSha256, first.report.sha256);

    const changed = await analyze(ref, { extra: '|changed.example^\n' });
    assert.throws(() => simpleAddReview(changed.report, changed.receipt, input.ANALYSIS_RECEIPT), /bytes or reviewed metadata changed/);
  }
  await assert.rejects(analyze('main', { pinnedExtra: '|changed.example^\n' }), /branch feed differs/);
  await assert.rejects(analyze('main', { licenseLink: 'https://github.com/Owner/repo/blob/' + other + '/LICENSE' }), /same commit/);
  const unrelated = await analyze('main', { licenseLink: 'https://github.com/Other/repo/blob/main/LICENSE' });
  assert.throws(() => simpleAddReview(unrelated.report, unrelated.receipt), /Advanced Management/);
  const conflicting = await analyze('main', { extra: '! License: CC-BY-3.0\n' });
  assert.throws(() => simpleAddReview(conflicting.report, conflicting.receipt), /Conflicting publisher metadata/);
});
