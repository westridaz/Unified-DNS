import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import compile from '@adguard/hostlist-compiler';
import { downloadSource } from './download-source.js';
import { loadConfiguration, repositoryRoot } from './configuration.js';
import { isComment, textLines } from './filter-format.js';
import { prepareExclusions, prepareSource } from './prepare-source.js';
import { acquireBuildLock, publishLists } from './publish-lists.js';
import { enabledSourceIds } from './resolve-profile.js';

function attribution(entry, notices) {
  return [
    `! Source: ${entry.name} (${entry.source})`,
    `! Attribution: ${entry.attribution}`,
    `! Homepage: ${entry.homepage}`,
    `! License: ${entry.license} (${entry.licenseUrl})`,
    ...notices.map((line) => `! Upstream: ${line}`),
  ].join('\n');
}

async function compileProfile(id, profile, inputs, exclusions, staged) {
  if (!inputs.length) throw new Error('No enabled sources');
  const compression = inputs.every(({ entry, prepared }) => entry.type !== 'hosts' && !prepared.hasModifiers);
  const exceptions = new Set();
  for (const { entry, prepared } of inputs) {
    if (entry.source !== 'custom/whitelist.txt') continue;
    for await (const line of textLines(createReadStream(prepared.filename))) {
      if (!line.startsWith('@@')) throw new Error('Custom whitelist requires AdGuard exception rules');
      exceptions.add(line);
    }
  }

  const result = await compile({
    name: `Unified-DNS ${profile.name}`,
    description: profile.description,
    homepage: 'https://github.com/westridaz/Unified-DNS',
    license: 'GPL-3.0-only',
    sources: inputs.map(({ entry, prepared }) => ({
      name: entry.name, type: entry.type, source: prepared.filename,
    })),
    transformations: ['RemoveComments', ...(compression ? ['Compress'] : []), 'Deduplicate', 'RemoveEmptyLines'],
    exclusions_sources: exclusions,
  });

  let blockingRules = 0;
  let exceptionRules = 0;
  await pipeline(async function* () {
    // RemoveComments strips compiler source headers, which refer to staged files.
    let header = true;
    for (const line of result) {
      if (!isComment(line) && line) header = false;
      if (!header) break;
      if (line) yield `${line}\n`;
    }
    yield '! Modified by Unified-DNS during compilation. See the compilation documentation for transformations.\n';
    for (const { entry, prepared } of inputs) yield `!\n${attribution(entry, prepared.notices)}\n`;
    yield '!\n';

    for (const line of result) {
      if (!line || isComment(line)) continue;
      if (line.startsWith('@@')) {
        exceptions.delete(line);
        exceptionRules += 1;
      } else {
        blockingRules += 1;
      }
      yield `${line}\n`;
    }
    // Local exceptions take precedence over a compile-time exclusion.
    for (const line of exceptions) {
      exceptionRules += 1;
      yield `${line}\n`;
    }
    if (!blockingRules) throw new Error(`Profile ${id} produced no blocking rules`);
  }, createWriteStream(staged));

  const inputRules = inputs.reduce((total, { prepared }) => total + prepared.validRules, 0);
  return { inputRules, blockingRules, exceptionRules, outputRules: blockingRules + exceptionRules,
    outputBytes: (await stat(staged)).size, compression };
}

export async function buildLists({ root = repositoryRoot, profile, log = console.log, transport } = {}) {
  const { sources, profileConfig } = await loadConfiguration(root, { checkLocalFiles: false });
  const { profiles, exclusionsSources } = profileConfig;
  if (profile !== undefined && !Object.hasOwn(profiles, profile)) {
    throw new Error(`Unknown profile "${profile}". Choose from: ${Object.keys(profiles).join(', ')}`);
  }

  const ids = profile === undefined ? Object.keys(profiles) : [profile];
  const lists = fileURLToPath(new URL('lists/', root));
  await mkdir(lists, { recursive: true });
  const release = await acquireBuildLock(lists);
  const cache = new Map();
  const downloads = new Map();
  const stats = { sources: {}, profiles: {} };
  const outputs = [];
  let directory;
  let preserveWorkDirectory = false;

  try {
    directory = await mkdtemp(join(lists, '.compile-'));
    async function download(url) {
      if (!downloads.has(url)) {
        const raw = join(directory, `download-${downloads.size}.txt`);
        const transfer = await downloadSource(url, raw, { ...transport, log });
        downloads.set(url, { raw, ...transfer });
      }
      return downloads.get(url);
    }

    const exclusions = await prepareExclusions(exclusionsSources, root, directory);
    for (const id of ids) {
      log(`Compiling profile ${id}`);
      try {
        const inputs = [];
        for (const sourceId of enabledSourceIds(sources, profileConfig, id)) {
          const entry = sources[sourceId];
          const key = JSON.stringify([entry.source, entry.type]);
          let prepared = cache.get(key);
          if (!prepared) {
            log(`Preparing source ${sourceId}: ${entry.source}`);
            try {
              prepared = await prepareSource(entry, root, directory, cache.size, download);
            } catch (error) {
              throw new Error(`Source ${sourceId} (${entry.source}): ${error.message}`, { cause: error });
            }
            cache.set(key, prepared);
          }
          if (!Object.hasOwn(stats.sources, sourceId)) {
            const { bytes, attempts, inputRules, validRules } = prepared;
            stats.sources[sourceId] = { bytes, attempts, inputRules, validRules };
          }
          inputs.push({ entry, prepared });
        }
        const staged = join(directory, `profile-${id}.txt`);
        stats.profiles[id] = await compileProfile(id, profiles[id], inputs, exclusions, staged);
        outputs.push({ staged, destination: fileURLToPath(new URL(profiles[id].output, root)) });
      } catch (error) {
        throw new Error(`Profile ${id}: ${error.message}`, { cause: error });
      }
    }
    await publishLists(outputs, directory);
    return stats;
  } catch (error) {
    preserveWorkDirectory = error.preserveWorkDirectory;
    throw error;
  } finally {
    try {
      if (directory && !preserveWorkDirectory) await rm(directory, { recursive: true, force: true });
    } finally {
      await release();
    }
  }
}
