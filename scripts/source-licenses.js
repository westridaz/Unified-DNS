import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { readFile } from 'node:fs/promises';

export const sourceLicenses = Object.freeze({
  'GPL-3.0': { file: 'LICENSE' },
  'CC-BY-3.0': {
    url: 'https://creativecommons.org/licenses/by/3.0/legalcode',
    file: 'licenses/CC-BY-3.0.txt',
    sha256: 'e6bc9e9c474700b708f568bac9e5a8a9bcb2b1dad53442f5ba449fcb848b8e76',
  },
  'CC-BY-4.0': {
    url: 'https://creativecommons.org/licenses/by/4.0/legalcode',
    file: 'licenses/CC-BY-4.0.txt',
    sha256: '9ba9550ad48438d0836ddab3da480b3b69ffa0aac7b7878b5a0039e7ab429411',
  },
  'CC0-1.0': {
    url: 'https://creativecommons.org/publicdomain/zero/1.0/legalcode',
    file: 'licenses/CC0-1.0.txt',
    sha256: 'a2010f343487d3f7618affe54f789f5487602331c0a8d03f49e9a7c547cf0499',
  },
  MIT: { deferred: true },
  'Apache-2.0': { deferred: true },
});

export const supportedSourceLicense = (id) => Object.hasOwn(sourceLicenses, id) && !sourceLicenses[id].deferred;
export const modificationDisclosure = 'Unified-DNS normalizes DNS syntax (including exact-host conversion for hosts entries), validates, applies exclusions, deduplicates, sorts and combines rules. The source archive retains the unmodified input.';
export const licenseDocumentPath = (id) => id === 'GPL-3.0' ? 'GPL-3.0.txt' : `licenses/${id}.txt`;
const digest = /^[a-f0-9]{64}$/;
export const hashBytes = (bytes) => createHash('sha256').update(bytes).digest('hex');

export async function canonicalLicense(id, root = new URL('../', import.meta.url)) {
  if (!supportedSourceLicense(id)) throw new Error('Unsupported or deferred source license');
  const policy = sourceLicenses[id];
  const bytes = await readFile(new URL(policy.file, root));
  const sha256 = hashBytes(bytes);
  if (policy.sha256 && sha256 !== policy.sha256) throw new Error('Canonical license document checksum mismatch');
  return { bytes, sha256 };
}

function validNotice(value) {
  return typeof value === 'string' && Buffer.byteLength(value) <= 8192
    && !/[\x00-\x09\x0b-\x1f\x7f]/.test(value);
}

// These fields commonly change on routine builds. Keep all other notices
// in the fingerprint, including inline notices and contributor credits.
const buildNotice = /^(?:[!#]+\s*)?(?:(?:version)\s*:\s*v?\d+(?:[.-]\d+)*(?:Z)?|(?:last modified|updated|generated|updated at)\s*:\s*\d{4}-\d{2}-\d{2}(?:[T ][0-9:.]+(?:Z| ?UTC)?)?|(?:number of entries|entries|rule count)\s*:\s*\d+)$/i;

export function mutableFeedNotices() {
  const hash = createHash('sha256');
  return {
    add(notice) {
      if (!buildNotice.test(notice)) hash.update(notice + '\n');
    },
    digest: () => hash.digest('hex'),
  };
}

export function mutableFeedIdentity(source) {
  return hashBytes(JSON.stringify([source.source, source.standaloneKind, source.license,
    source.licenseUrl, source.homepage, source.name, source.description, source.attribution,
    source.licenseReview?.evidenceUrl, source.licenseReview?.documentSha256, source.licenseReview?.copyright,
    source.licenseReview?.notice]));
}

export function requiredReview(source, approval) {
  const review = source.licenseReview;
  if (!review) {
    if (source.license !== 'GPL-3.0' || approval.sourceSha256 !== undefined || approval.mutableScope !== undefined) {
      throw new Error('Source requires a documented license review');
    }
    return;
  }
  if (!supportedSourceLicense(source.license) || review.evidenceUrl !== approval.evidenceUrl
      || review.documentSha256 !== approval.licenseSha256 || !digest.test(review.documentSha256)
      || review.sourceSha256 !== approval.sourceSha256
      || (source.license !== 'GPL-3.0' && !digest.test(review.sourceSha256))
      || (review.sourceSha256 !== undefined && !digest.test(review.sourceSha256))
      || review.modifications !== modificationDisclosure
      || !validNotice(review.copyright) || !validNotice(review.notice)) {
    throw new Error('Invalid source license review, checksum, or notices');
  }
  const scope = review.mutableScope;
  if (!isDeepStrictEqual(scope, approval.mutableScope) || (scope !== undefined && (
    !scope || !digest.test(review.sourceSha256) || scope.identitySha256 !== mutableFeedIdentity(source)
    || !['blocklist', 'allowlist'].includes(source.standaloneKind)
    || source.license === 'GPL-3.0' || source.licenseUrl !== sourceLicenses[source.license].url
    || source.source !== review.evidenceUrl || !['hosts', 'domains', 'adguard', 'mixed'].includes(scope.format)
    || !digest.test(scope.noticesSha256)
  ))) throw new Error('Invalid mutable source approval scope');
  return review;
}

export function declaredSourceLicenses(notice) {
  const ids = new Set();
  for (const match of notice.matchAll(/creativecommons\.org\/(?:licenses\/([a-z-]+)|publicdomain\/(zero))\/([1-4]\.0)(?:\/|\b)/gi)) {
    ids.add(match[2] ? `CC0-${match[3]}` : `CC-${match[1].toUpperCase()}-${match[3]}`);
  }
  if (/licen[cs]e/i.test(notice)) {
    for (const match of notice.matchAll(/\b(?:(?:AGPL|LGPL|GPL)-[123]\.[01]|Apache-2\.0|MPL-2\.0|CC0-1\.0|CC[- ]BY(?:[- ](?:SA|NC|ND))*[- ]?[1-4]\.0|Unlicense|MIT)\b/gi)) {
      ids.add(match[0].toUpperCase().replace(/^APACHE-/, 'Apache-').replace(/ /g, '-').replace(/([A-Z])([1-4]\.0)$/, '$1-$2'));
    }
    const label = /^[!#]+\s*licen[cs]e\s*:\s*(\S.*)$/i.exec(notice)?.[1];
    if (label && !ids.size && !/^https?:\/\/\S+$/.test(label)) ids.add('unrecognized');
  }
  return [...ids];
}
