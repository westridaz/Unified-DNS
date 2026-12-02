import { hashBytes, sourceLicenses, supportedSourceLicense } from './source-licenses.js';
import { externalUrl } from './standalone.js';

const labels = new Map(Object.entries({
  title: 'title', description: 'description', publisher: 'publisher', author: 'publisher',
  homepage: 'homepage', 'publisher homepage': 'homepage', 'project home page': 'homepage',
  license: 'licenseUrl', 'licence': 'licenseUrl', 'license url': 'licenseUrl',
  attribution: 'attribution', copyright: 'copyright', notice: 'notice',
  credits: 'notice', 'contributions by': 'notice', contributors: 'notice',
  'spdx-license-identifier': 'licenseUrl',
  'redistribution grant': 'redistributionGrant',
  'evidence url': 'evidenceUrl', 'redistribution evidence': 'evidenceUrl',
}));
// A grant must apply a supported license to the feed itself. Generic
// license fields, legal-code links and notices about other work are not grants.
const licenseName = String.raw`(GPL-3\.0(?:-only)?|(?:CC[- ]BY|(?:CC|Creative Commons) Attribution)[- ][34]\.0|CC0[- ]1\.0)`;
const feedScope = '(?:this (?:feed|file|list|blocklist)|the (?:original )?rules in this (?:feed|file|list))';
const appliedLicense = new RegExp(
  `^(?:the publisher applies ${licenseName} to ${feedScope}|${feedScope} (?:is|are) (?:made available|released|distributed|licensed) under ${licenseName})(?:\\.| and permits (?:their|its) copying, modification, redistribution and exact-byte archiving\\.)?$`, 'i');

const conventionalLicense = new RegExp(String.raw`^${licenseName}(?: \(https?://creativecommons\.org/[^\s)]+\))?$`, 'i');
const licenseDenial = new RegExp(`^${feedScope} (?:is|are) not (?:licensed|distributed|released) under `, 'i');

function grantLicense(value) {
  const match = appliedLicense.exec(value);
  return (match?.[1] ?? match?.[2])?.toUpperCase().replace(/^(?:CC|CREATIVE COMMONS) ATTRIBUTION[- ]/, 'CC-BY-').replace(/^CC[ -]BY[ -]/, 'CC-BY-').replace(/^CC0 /, 'CC0-').replace(/-ONLY$/, '');
}

const urls = new Set(['homepage', 'licenseUrl', 'evidenceUrl']);

export function publicMetadataUrl(value) {
  try {
    return externalUrl(value).href;
  } catch {
    return undefined;
  }
}

export function metadataCollector() {
  const values = {};
  let continuation;
  let first = true;
  return {
    add(line) {
      // Only public, bounded, printable header fields are copied into receipts.
      const content = line.replace(/^[!#]+\s*/, '').trim();
      if (!content || Buffer.byteLength(content) > 400 || /[\p{Cc}\p{Cf}]/u.test(content)) {
        continuation = undefined;
        return;
      }
      const field = /^https?:\/\//i.test(content) ? null : /^([a-z][a-z -]*):\s*(.*)$/i.exec(content);
      if (licenseDenial.test(content)) {
        values.licenseDenial = ['Publisher disclaims the license for this feed'];
      }
      const copyright = /^(?:copyright\b|©)/i.test(content);
      const key = grantLicense(content) ? 'redistributionGrant' : copyright ? 'copyright' : field ? labels.get(field[1].toLowerCase()) : continuation
        ?? (first && /^[\p{L}\p{N}][^<>]{2,100}$/u.test(content) ? 'heading' : undefined);
      first = false;
      const value = copyright ? content : field ? field[2] : content;
      continuation = key && !value ? key : undefined;
      if (!key || !value) return;
      // A conventional License field in a feed header is evidence about
      // that feed. A bare legal-code link elsewhere in the input is not.
      if (key === 'licenseUrl' && (!field || /^(?:licen[cs]e|spdx-license-identifier)$/i.test(field[1]))) {
        const match = conventionalLicense.exec(value);
        const id = match ? grantLicense(`This feed is licensed under ${match[1]}.`)
          : Object.keys(sourceLicenses).find((license) => sourceLicenses[license].url
            && sourceLicenses[license].url === value);
        if (id) {
          const claims = values.feedLicense ??= [];
          if (!claims.includes(id)) claims.push(id);
        }
      }
      const checked = urls.has(key) ? publicMetadataUrl(value) : value;
      if (!checked) {
        if (key === 'evidenceUrl' || (key === 'licenseUrl' && /^https?:/i.test(value))) {
          const invalid = values.invalidEvidence ??= [];
          if (!invalid.includes(key)) invalid.push(key);
        }
        return;
      }
      const entries = values[key] ??= [];
      if (entries.length < 8 && !entries.includes(checked)) entries.push(checked);
    },
    values,
  };
}

export function registrationReceipt(report, document) {
  const found = {};
  for (const [origin, fields] of [['feed header', report.publisherMetadata], ['publisher document', document?.metadata]]) {
    for (const [field, values] of Object.entries(fields ?? {})) {
      for (const value of values) (found[field] ??= []).push({ value, origin });
    }
  }
  const candidates = {};
  const conflicts = [];
  const unresolved = [];
  function candidate(field, key, fallback) {
    const values = [...new Set((found[key] ?? []).map(({ value }) => value))];
    if (values.length > 1 && !['copyright', 'notice'].includes(key)) {
      conflicts.push(field);
      return;
    }
    if (values.length) candidates[field] = { provenance: 'publisher-declared', value: values.join('\n') };
    else if (fallback) candidates[field] = { provenance: 'suggested', value: fallback };
  }
  const declared = [...new Set([...(report.licensing?.declaredLicenses ?? []), ...(document?.declaredLicenses ?? []),
    ...(report.publisherMetadata?.feedLicense ?? []),
    ...(report.publisherMetadata?.redistributionGrant ?? []).map(grantLicense).filter(Boolean)])];
  candidate('feed_title', 'title', found.heading?.[0]?.value);
  candidate('feed_description', 'description');
  candidate('publisher_name', 'publisher', candidates.feed_title?.value);
  candidate('publisher_homepage', 'homepage');
  candidate('license_url', 'licenseUrl', declared.length === 1 && Object.hasOwn(sourceLicenses, declared[0])
    ? sourceLicenses[declared[0]].url : undefined);
  candidate('attribution', 'attribution', found.notice?.[0]?.value);
  candidate('copyright_notice', 'copyright');
  candidate('additional_notice', 'notice');
  candidate('evidence_url', 'evidenceUrl', document?.status === 'downloaded' ? document.url
    : declared.length === 1 ? report.sourceUrl : undefined);
  if (declared.length === 1 && supportedSourceLicense(declared[0])) {
    candidates.reviewed_license = { provenance: 'publisher-declared', value: declared[0] };
  }
  if (declared.length > 1) conflicts.push('reviewed_license');
  const required = ['publisher_name', 'publisher_homepage', 'license_url', 'attribution', 'evidence_url', 'reviewed_license'];
  for (const field of required) if (!candidates[field]) unresolved.push(field);
  if (candidates.evidence_url && ![report.sourceUrl, document?.url].includes(candidates.evidence_url.value)) unresolved.push('evidence_url');
  if (candidates.license_url && (declared.length !== 1 || !Object.hasOwn(sourceLicenses, declared[0])
      || candidates.license_url.value !== sourceLicenses[declared[0]].url)) unresolved.push('license_url');
  const review = [...new Set([...conflicts, ...unresolved])];

  // This digest is an equality check against a fresh analysis. It is not a
  // signature, approval, or permission to trust a downloaded receipt.
  const identity = {
    schemaVersion: 1, sourceUrl: report.sourceUrl, subscription: report.subscription,
    sha256: report.sha256, documentSha256: document?.sha256, documentUrl: document?.url,
    candidates, conflicts, declared, ...(report.lifecycleTarget && { lifecycleTarget: report.lifecycleTarget }),
  };
  return {
    ...identity,
    digest: report.sha256 ? hashBytes(JSON.stringify(identity)) : undefined,
    discovered: found,
    format: report.format?.detected,
    documentStatus: document?.status,
    supportedDeclaredLicense: declared.length === 1 ? supportedSourceLicense(declared[0]) : null,
    compatible: report.compatible,
    licenseStatus: declared.length > 1 ? 'conflicting' : declared.some((id) => !supportedSourceLicense(id))
      ? 'unsupported' : 'requires-review',
    unresolvedFields: review,
    requiredReview: ['Verify authority, evidence, attribution and notices, and approve redistribution of the compiled mix.'],
  };
}

export function reviewedReceipt(report, receipt, input, replacingId) {
  if (input.APPROVE_REDISTRIBUTION !== 'true') throw new Error('Missing explicit redistribution approval.');
  if (report.downloadStatus !== 'downloaded') throw new Error('Source download failed. See download diagnostics.');
  if (report.registeredSourceIds?.some((id) => id !== replacingId)) throw new Error('This source URL is already registered.');
  if (!report.compatible) throw new Error('Unsupported or invalid DNS input. See format and rule diagnostics.');
  if (!report.preservationLimitsMet) throw new Error('Exact source or notice archive limits exceeded.');
  if (receipt.documentStatus === 'failed') throw new Error('Public publisher document download or text verification failed.');
  if (!report.overlap) throw new Error('Production snapshot verification failed or is unavailable.');
  if (!input.REVIEWED_SHA256 && !input.ANALYSIS_RECEIPT) throw new Error('Provide the reviewed source SHA-256 or analysis receipt digest.');
  if (input.REVIEWED_SHA256 && input.REVIEWED_SHA256 !== report.sha256) {
    throw new Error('Source checksum changed. Reanalyze and review the current bytes.');
  }
  if (input.ANALYSIS_RECEIPT && input.ANALYSIS_RECEIPT !== receipt.digest) {
    throw new Error('Analysis receipt does not match the current source, subscription or publisher metadata. Reanalyze before approving.');
  }
  if (receipt.licenseStatus !== 'requires-review' || receipt.conflicts.includes('reviewed_license')) {
    throw new Error('Unsupported or conflicting license declarations.');
  }
  const permitDiscovery = Boolean(input.ANALYSIS_RECEIPT);
  const pick = (field, override) => override?.trim() || (permitDiscovery ? receipt.candidates[field]?.value : undefined);
  const license = pick('reviewed_license', input.REVIEWED_LICENSE === 'auto' ? undefined : input.REVIEWED_LICENSE);
  if (!supportedSourceLicense(license)) throw new Error('Select a supported reviewed license identifier.');
  if (receipt.declared.some((id) => id !== license)) throw new Error('Reviewed and declared license identifiers differ.');
  const url = (field, override, reason) => {
    const value = publicMetadataUrl(pick(field, override));
    if (!value) throw new Error(reason);
    return value;
  };
  const evidenceUrl = url('evidence_url', input.EVIDENCE_URL, 'Missing or invalid public redistribution evidence URL.');
  const licenseUrl = url('license_url', input.LICENSE_URL, 'Missing or invalid public license URL.');
  if (!input.EVIDENCE_URL?.trim() && ![report.sourceUrl, receipt.documentUrl].includes(evidenceUrl)) {
    throw new Error('Enter the reviewed evidence URL explicitly before it can be fetched.');
  }
  if (!input.LICENSE_URL?.trim() && licenseUrl !== sourceLicenses[license].url) {
    throw new Error('Enter the reviewed plain-text license URL explicitly before it can be fetched.');
  }
  const homepage = url('publisher_homepage', input.PUBLISHER_HOMEPAGE, 'Missing or invalid public publisher homepage.');
  const name = pick('publisher_name', input.PUBLISHER_NAME);
  const attribution = pick('attribution', input.SOURCE_ATTRIBUTION);
  const title = pick('feed_title', input.FEED_TITLE);
  const description = pick('feed_description', input.FEED_DESCRIPTION);
  const valid = (value) => value && value.length <= 400 && !/[\p{Cc}\p{Cf}]/u.test(value);
  if (![name, attribution].every(valid)) throw new Error('Incomplete or invalid publisher name or attribution.');
  if (title && !valid(title)) throw new Error('Invalid feed title.');
  if (description && !valid(description)) throw new Error('Invalid feed description.');
  return {
    name, title, description, homepage, attribution, license, licenseUrl, evidenceUrl,
    copyright: pick('copyright_notice', input.SOURCE_COPYRIGHT),
    notice: pick('additional_notice', input.SOURCE_NOTICE),
  };
}


const commitId = /^[0-9a-f]{40}$/;
const branchName = /^(?:main|master)$/;
const repositoryFeedPath = /^\/([\w-]+)\/([\w.-]+)\/(main|master|[0-9a-f]{40})\/([\w./-]+)$/;

export async function repositoryLicense(report, { readJson, readHash }) {
  const source = new URL(report.sourceUrl);
  const match = source.hostname === 'raw.githubusercontent.com'
    && repositoryFeedPath.exec(source.pathname);
  const links = report.publisherMetadata?.licenseUrl ?? [];
  if (!match || links.length !== 1) return undefined;
  const [, owner, repo, ref, path] = match;
  const terms = new URL(links[0]);
  const root = `/${owner}/${repo}/`;
  const linked = terms.hostname === 'github.com' && terms.pathname.startsWith(root)
    && /^blob\/([\w.-]+)\/(LICENSE(?:\.txt)?)$/.exec(terms.pathname.slice(root.length));
  if (!linked) return undefined;

  const api = `https://api.github.com/repos${root}`;
  const branch = branchName.test(ref);
  const reference = branch ? await readJson(`${api}git/ref/heads/${ref}`) : undefined;
  const revision = branch ? reference?.object?.sha : ref;
  if (!commitId.test(revision)
      || (branch && (reference.ref !== `refs/heads/${ref}` || reference.object.type !== 'commit'))
      || (branchName.test(linked[1]) ? branch && linked[1] !== ref : linked[1] !== revision)) {
    throw new Error('The feed and its repository license could not be tied to the same commit.');
  }

  const segments = path.split('/');
  if (segments.length > 8) throw new Error('The feed path is too deep to verify automatically.');
  let treeId = revision;
  for (const [depth, segment] of segments.entries()) {
    const data = await readJson(`${api}git/trees/${treeId}`);
    const entries = data?.tree;
    const leaf = depth === segments.length - 1;
    const target = Array.isArray(entries) && entries.find((entry) => entry?.path === segment);
    const regular = (entry) => entry?.type === 'blob' && /^100(?:644|755)$/.test(entry.mode);
    if (data?.truncated !== false || !target || (leaf ? !regular(target) : target.type !== 'tree' || !commitId.test(target.sha))
        || (depth === 0 && !entries.some((entry) => entry?.path === linked[2] && regular(entry)))) {
      throw new Error('The repository tree could not verify the feed path and license file.');
    }

    // Local notices and sidecars may override or add to the root terms.
    const extraTerms = entries.some(({ path: name }) => name !== segment && !(depth === 0 && name === linked[2])
      && (/^(?:licen[cs]e|copying|notice|copyright|terms|reuse|\.reuse)(?:$|[._-]|s$)/i.test(name)
        || (depth > 0 && /^readme(?:$|[._-])/i.test(name))
        || (leaf && (name?.toLowerCase().startsWith(`${segment.toLowerCase()}.`)
          || name?.toLowerCase() === segment.replace(/\.[^/.]+$/, '.license').toLowerCase()))));
    if (extraTerms) throw new Error('Additional repository or path-specific licensing terms require review.');
    treeId = target.sha;
  }

  const pinnedBase = `https://raw.githubusercontent.com${root}${revision}/`;
  if (branch && await readHash(pinnedBase + path) !== report.sha256) {
    throw new Error('The branch feed differs from the resolved commit or could not be verified.');
  }
  return { url: pinnedBase + linked[2], revision, publisher: owner, homepage: `https://github.com/${owner}/${repo}` };
}

export function simpleAddReview(report, receipt, priorDigest) {
  if (report.downloadStatus !== 'downloaded') throw new Error('Source download failed. See download diagnostics.');
  if (report.registeredSourceIds?.length) throw new Error('This source URL is already registered.');
  if (!report.compatible) throw new Error('Unsupported or invalid DNS input for the selected subscription.');
  const advanced = (reason) => { throw new Error(`${reason} Use Advanced Management to review and supply publisher evidence.`); };
  if (report.repositoryIssue) advanced(report.repositoryIssue);
  if (report.publisherMetadata?.invalidEvidence?.length) {
    advanced('A declared license or redistribution evidence URL is invalid or unsafe.');
  }
  if (report.publisherMetadata?.licenseDenial?.length) advanced('Conflicting publisher licensing notice.');
  if (report.registryPublisher) {
    advanced(report.registryPublisher.upstream
      ? 'Registry metadata identifies the original publisher, but does not establish licensing for the transformed feed.'
      : 'The registry entry could not be tied to a verified upstream.');
  }
  if (receipt.conflicts.length) advanced(`Conflicting publisher metadata: ${receipt.conflicts.join(', ')}.`);
  const grants = report.publisherMetadata?.redistributionGrant ?? [];
  if ((!grants.length && !report.publisherMetadata?.feedLicense?.length) || grants.some((grant) => !grantLicense(grant))) {
    advanced('No unambiguous publisher statement licenses the rules in this feed.');
  }
  const [license] = receipt.declared;
  if (receipt.declared.length !== 1 || !supportedSourceLicense(license)
      || grants.some((grant) => grantLicense(grant) !== license)) {
    advanced('The publisher grant conflicts with the license declarations or uses unsupported terms.');
  }
  if (![report.sourceUrl, receipt.documentUrl].includes(receipt.candidates.evidence_url?.value) || !receipt.candidates.evidence_url) {
    advanced('The publisher points to separate redistribution evidence that requires manual review.');
  }
  const value = (field) => receipt.candidates[field]?.value;
  const credit = value('attribution') ?? value('copyright_notice')?.replaceAll('\n', '; ');
  const name = receipt.candidates.publisher_name?.provenance === 'publisher-declared' ? value('publisher_name') : undefined;
  if (!value('publisher_homepage')) advanced('Missing publisher homepage.');
  if (!credit && !name) advanced('Missing publisher identity and attribution.');
  const attribution = receipt.candidates.attribution?.provenance === 'publisher-declared'
    ? credit : [value('feed_title'), name, credit].filter(Boolean).join(' — ');
  const licenseUrl = receipt.candidates.license_url?.value;
  if (!licenseUrl) advanced('Missing a public HTTPS license document.');
  if (license === 'GPL-3.0') {
    // Limit automatic document lookup to a declared file beside the feed or
    // above it. The download still uses the public IPv4/TLS/size safeguards.
    const source = externalUrl(report.sourceUrl);
    const terms = externalUrl(licenseUrl);
    if (report.publisherCommit) {
      // repositoryLicense has already checked the tree and matched the branch bytes.
      // Compare paths at that verified commit, without changing the registered URL.
      const pinned = commitId.test(report.publisherCommit);
      const match = source.hostname === 'raw.githubusercontent.com'
        && repositoryFeedPath.exec(source.pathname);
      if (!pinned || !match || (commitId.test(match[3]) && match[3] !== report.publisherCommit)
          || licenseUrl !== receipt.documentUrl) {
        advanced('The repository license does not match the verified feed revision.');
      }
      const root = `/${match[1]}/${match[2]}/${report.publisherCommit}/`;
      if (!terms.pathname.startsWith(root)) advanced('The repository license does not match the verified feed revision.');
      source.pathname = root + match[4];
    }
    const directory = new URL('.', terms).pathname;
    if (terms.origin !== source.origin || !source.pathname.startsWith(directory) || terms.href === source.href) {
      advanced('The GPL-3.0 license document must be a directly accessible plain-text file on the feed origin.');
    }
  } else if (licenseUrl !== sourceLicenses[license].url) {
    advanced('The stated Creative Commons license URL differs from the canonical legal code.');
  }
  if (priorDigest !== undefined && (!/^[a-f0-9]{64}$/.test(priorDigest) || priorDigest !== receipt.digest)) {
    throw new Error('Source bytes or reviewed metadata changed, or the receipt is invalid. Start a new Add Source run.');
  }
  const input = { APPROVE_REDISTRIBUTION: 'true', ANALYSIS_RECEIPT: receipt.digest, SOURCE_ATTRIBUTION: attribution,
    ...(license === 'GPL-3.0' && { LICENSE_URL: licenseUrl }) };
  reviewedReceipt(report, receipt, input);
  return input;
}
