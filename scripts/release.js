import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, copyFile, cp, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { isComment, textLines } from './filter-format.js';
import { hashFile, verifySourceArchive } from './source-preservation.js';
import { productionStatistics, statisticsMarkdown, statisticsSchemaVersion } from './statistics.js';

const exec = promisify(execFile);
const branch = 'refs/heads/production';
const ids = ['light', 'normal', 'pro', 'ultimate', 'security'];
const filenames = ids.map((id) => `unified-${id}.txt`);
const manifestEntries = [...filenames, 'metadata.json'];
const snapshotFiles = [...manifestEntries, 'checksums.sha256'];
const upstreamBuildStamp = /^! Upstream: ! (?:Last modified: \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2} UTC|Version: \d{4}\.\d{4}\.\d{4}\.\d+)$/;
const statisticsFiles = ['statistics.json', 'STATISTICS.md'];
const releaseDocs = {
  'README.md': 'docs/release-readme.md',
  'LICENSE': 'LICENSE',
  'ATTRIBUTION.md': 'docs/upstream-sources.md',
};

async function git(cwd, ...args) {
  const { stdout } = await exec('git', args, { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  return stdout.trim();
}

async function optionalReleaseEntry(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  }
}

export async function verifySnapshot(directory, { stagedArchive = false } = {}) {
  const entries = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => !stagedArchive || entry.name !== 'sources' || !entry.isDirectory());
  if (entries.length !== snapshotFiles.length
      || entries.some((entry) => !entry.isFile() || !snapshotFiles.includes(entry.name))) {
    throw new Error('Expected exactly seven regular production files');
  }
  const lines = (await readFile(join(directory, 'checksums.sha256'), 'utf8')).trimEnd().split('\n');
  const hashes = new Map();
  for (const line of lines) {
    const match = /^([a-f0-9]{64})  ([a-z0-9.-]+)$/.exec(line);
    if (!match || !manifestEntries.includes(match[2]) || hashes.has(match[2])) {
      throw new Error('Invalid checksum manifest');
    }
    hashes.set(match[2], match[1]);
  }
  if (hashes.size !== manifestEntries.length) throw new Error('Incomplete checksum manifest');
  for (const [file, hash] of hashes) {
    if (await hashFile(join(directory, file)) !== hash) throw new Error(`Checksum mismatch for ${file}`);
  }
  const metadata = JSON.parse(await readFile(join(directory, 'metadata.json'), 'utf8'));
  const drop = metadata.policy?.maxBlockingRuleDropFraction;
  if (metadata.schemaVersion !== 1 || Object.keys(metadata.profiles ?? {}).length !== ids.length
      || !Number.isFinite(drop) || drop < 0 || drop > 1) {
    throw new Error('Invalid production metadata schema or profile set');
  }
  for (const [index, id] of ids.entries()) {
    const filename = filenames[index];
    const profile = metadata.profiles[id];
    if (profile?.filename !== filename || profile.sha256 !== hashes.get(filename)
        || !Number.isSafeInteger(profile.blockingRules) || profile.blockingRules < 1
        || !Number.isSafeInteger(profile.exceptionRules) || profile.exceptionRules < 0
        || profile.outputRules !== profile.blockingRules + profile.exceptionRules
        || profile.outputBytes !== (await lstat(join(directory, filename))).size) {
      throw new Error(`Invalid production metadata for ${id}`);
    }
  }
  return metadata;
}

export async function prepareRelease(source, release) {
  await mkdir(release);
  const remote = await git(source, 'remote', 'get-url', 'origin');
  await git(release, 'init', '--quiet');
  await git(release, 'remote', 'add', 'origin', remote);
  try {
    await git(release, 'ls-remote', '--exit-code', 'origin', branch);
  } catch (error) {
    if (error.code !== 2) throw error;
    return '';
  }
  await git(release, 'fetch', '--depth=1', 'origin', branch);
  await git(release, 'checkout', '--quiet', '--detach', 'FETCH_HEAD');
  const lists = join(release, 'lists');
  if (!(await lstat(lists)).isDirectory()) throw new Error('Previous release lists must be a directory');
  const metadata = await verifySnapshot(lists);
  if (metadata.sourceManifestSha256 !== undefined) await verifySourceArchive(join(release, 'sources'), metadata);
  return join(lists, 'metadata.json');
}

async function comparableList(file) {
  const hash = createHash('sha256');
  let header = true;
  let timestampSeen = false;
  for await (const line of textLines(createReadStream(file))) {
    if (line && !isComment(line)) header = false;
    if (header && !timestampSeen && line.startsWith('! Last updated: ')) {
      timestampSeen = true;
      continue;
    }
    if (header && upstreamBuildStamp.test(line)) continue;
    hash.update(line + '\n');
  }
  return hash.digest('hex');
}

export async function publishRelease(source, release) {
  const snapshot = await realpath(join(source, 'production', 'lists'));
  const metadata = await verifySnapshot(snapshot, { stagedArchive: true });
  const sourceCommit = await git(source, 'rev-parse', 'HEAD');
  const stagedSources = join(snapshot, 'sources');
  const manifest = await verifySourceArchive(stagedSources, metadata);
  if (manifest.sourceCommit !== sourceCommit) throw new Error('Source archive was built from a different commit');
  const base = await git(release, 'rev-parse', '--verify', '--quiet', 'HEAD').catch((error) => {
    if (error.code !== 1) throw error;
    return '';
  });
  const lists = join(release, 'lists');
  let prior;
  if (base) {
    prior = await verifySnapshot(lists);
    let unchanged = prior.sourceManifestSha256 !== undefined;
    if (unchanged) await verifySourceArchive(join(release, 'sources'), prior);
    for (const [id, profile] of Object.entries(metadata.profiles)) {
      const minimum = Math.ceil(prior.profiles[id].blockingRules * (1 - metadata.policy.maxBlockingRuleDropFraction));
      if (profile.blockingRules < minimum) throw new Error(`Profile ${id}: blocking rule count below release minimum ${minimum}`);
      const file = profile.filename;
      if (await comparableList(join(snapshot, file)) !== await comparableList(join(lists, file))) unchanged = false;
    }
    for (const [file, original] of Object.entries(releaseDocs)) {
      const path = join(release, file);
      const entry = await optionalReleaseEntry(path);
      if (entry && !entry.isFile()) throw new Error(`Previous release ${file} must be a regular file`);
      const existing = entry ? await hashFile(path) : '';
      if (await hashFile(join(source, original)) !== existing) unchanged = false;
    }
    for (const file of statisticsFiles) {
      const entry = await optionalReleaseEntry(join(release, file));
      if (!entry?.isFile()) unchanged = false;
    }
    if (unchanged) {
      const currentStatistics = JSON.parse(await readFile(join(release, 'statistics.json'), 'utf8'));
      if (currentStatistics?.schemaVersion === statisticsSchemaVersion) {
        return 'Unchanged. The previous release and its metadata remain current.';
      }
    }
  }

  await mkdir(lists, { recursive: true });
  for (const file of snapshotFiles) await copyFile(join(snapshot, file), join(lists, file));
  for (const [file, original] of Object.entries(releaseDocs)) await copyFile(join(source, original), join(release, file));
  await verifySnapshot(lists);
  const sourceArchive = join(release, 'sources');
  await rm(sourceArchive, { recursive: true, force: true });
  await cp(stagedSources, sourceArchive, { recursive: true, errorOnExist: true, force: false });
  await verifySourceArchive(sourceArchive, metadata);
  const statistics = productionStatistics(metadata, prior, {
    publishedAt: new Date().toISOString(), previousRelease: base || null, sourceCommit,
  });
  const reports = [`${JSON.stringify(statistics, null, 2)}\n`, statisticsMarkdown(statistics)];
  for (const [index, file] of statisticsFiles.entries()) {
    const path = join(release, file);
    await rm(path, { force: true });
    await writeFile(path, reports[index], { flag: 'wx' });
  }
  await git(release, 'read-tree', '--empty');
  await git(release, '-c', 'core.autocrlf=false', 'add', '-f', '--',
    ...snapshotFiles.map((file) => `lists/${file}`), ...Object.keys(releaseDocs), ...statisticsFiles, 'sources');
  await git(release, '-c', 'user.name=github-actions[bot]', '-c',
    'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit',
    '-m', 'Publish Unified-DNS blocklists', '-m', `Compiler source: ${sourceCommit}`);
  // The new commit is a child of the prepared tip (or the initial root).
  // Require the remote tip to still match, including when creating the branch.
  await git(release, 'push', `--force-with-lease=${branch}:${base}`, 'origin', `HEAD:${branch}`);
  return `Published production commit ${await git(release, 'rev-parse', 'HEAD')}.`;
}

export async function summarizeSnapshot(directory, baseline) {
  const metadata = await verifySnapshot(directory, { stagedArchive: true });
  await verifySourceArchive(join(directory, 'sources'), metadata);
  return statisticsMarkdown(productionStatistics(metadata, baseline));
}

export async function writeSummary(message) {
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${message}\n`);
}
