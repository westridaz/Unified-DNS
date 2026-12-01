import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const root = new URL('../', import.meta.url);

async function readJson(path) {
  return JSON.parse(await readFile(new URL(path, root), 'utf8'));
}

async function checkLocalInput(path) {
  assert.match(path, /^custom\/[a-z][a-z0-9-]*\.txt$/, `Invalid custom input path: ${path}`);
  const info = await stat(new URL(path, root));
  assert(info.isFile(), `Custom input must be a file: ${path}`);
}

function checkSourceIds(ids, sources, label) {
  assert(Array.isArray(ids) && ids.length > 0, `${label} must specify at least one source`);
  assert.equal(new Set(ids).size, ids.length, `${label} contains duplicate sources`);
  for (const id of ids) {
    assert(typeof id === 'string' && Object.hasOwn(sources, id), `${label} references unknown source: ${id}`);
  }
}

const [sources, { sharedSources, exclusionsSources, profiles }] = await Promise.all([
  readJson('config/sources.json'),
  readJson('config/profiles.json'),
]);

for (const [id, { name, type, source }] of Object.entries(sources)) {
  assert.match(id, /^[a-z][a-z0-9-]*$/, `Invalid source ID: ${id}`);
  assert(typeof name === 'string' && name.trim(), `Missing name for source: ${id}`);
  assert(['adblock', 'hosts'].includes(type), `Invalid format for source: ${id}`);
  assert(typeof source === 'string', `Missing location for source: ${id}`);
  if (source.startsWith('https://')) {
    const url = new URL(source);
    assert(url.hostname && !url.username && !url.password, `Invalid HTTPS location for source: ${id}`);
  } else {
    await checkLocalInput(source);
  }
}

checkSourceIds(sharedSources, sources, 'Shared sources');
assert(Array.isArray(exclusionsSources) && exclusionsSources.length > 0, 'Specify at least one exclusions file');
await Promise.all(exclusionsSources.map(checkLocalInput));

const profileNames = { light: 'Light', normal: 'Normal', pro: 'Pro', ultimate: 'Ultimate', security: 'Security' };
assert.deepEqual(Object.keys(profiles).sort(), Object.keys(profileNames).sort(), 'Unexpected profile IDs');

for (const [id, profile] of Object.entries(profiles)) {
  assert.equal(profile.name, profileNames[id]);
  assert(typeof profile.description === 'string' && profile.description.trim(), `Missing description for ${id}`);
  checkSourceIds(profile.sources, sources, id);
  checkSourceIds([...profile.sources, ...sharedSources], sources, `Combined sources for ${id}`);
  assert.equal(profile.output, `lists/${id}.txt`);
}

console.log(`Validated ${Object.keys(sources).length} sources and ${Object.keys(profiles).length} profiles.`);
