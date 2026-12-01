import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { externalUrl } from './standalone.js';

try {
  const [approval, confirmation, ...extra] = process.argv.slice(2);
  if (!approval || confirmation !== '--confirm-redistribution' || extra.length) {
    throw new Error('Usage: npm run propose:feed -- approval.json --confirm-redistribution');
  }
  let receipt;
  try {
    receipt = JSON.parse(await readFile(approval, 'utf8'));
  } catch {
    throw new Error('Could not read the approval JSON document');
  }
  const { id, kind, name, description, url, homepage, license, licenseUrl, licenseFile,
    attribution, evidenceUrl } = receipt;
  if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id)
      || !['blocklist', 'allowlist'].includes(kind) || license !== 'GPL-3.0'
      || ![name, description, attribution, licenseFile].every((value) =>
        typeof value === 'string' && value.trim() && !/[\r\n]/.test(value))) {
    throw new Error('Provide an ID, standalone kind, name, description, attribution, and reviewed GPL-3.0 license file');
  }
  const feed = externalUrl(url).href;
  const project = externalUrl(homepage).href;
  const terms = externalUrl(licenseUrl).href;
  const evidence = externalUrl(evidenceUrl).href;
  const licenseText = await readFile(licenseFile).catch(() => {
    throw new Error('Could not read the reviewed license file');
  });
  const archived = await readFile(new URL('../LICENSE', import.meta.url));
  if (!licenseText.equals(archived)) throw new Error('Reviewed license bytes must match the archived GPL-3.0 text');

  // Print reviewable edits only. The repository and production remain untouched.
  console.log(JSON.stringify({
    registry: { [id]: {
      name, description, source: feed, homepage: project, license, licenseUrl: terms,
      attribution, category: 'general', type: 'adblock', enabled: true, standaloneKind: kind,
    } },
    preservation: {
      allowStandalone: true, references: { [feed]: null }, license, licenseUrl: terms,
      licenseSha256: createHash('sha256').update(licenseText).digest('hex'),
      evidenceUrl: evidence,
    },
    sourceFile: `custom/${kind}-sources.txt`,
    sourceLine: feed,
  }, null, 2));
} catch (error) {
  console.error(`Feed proposal failed: ${error.message}`);
  process.exitCode = 1;
}
