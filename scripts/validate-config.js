import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolveProfile } from './resolve-profile.js';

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

function checkHttps(value, label) {
  assert(typeof value === 'string' && value.startsWith('https://'), `${label} must use HTTPS`);
  const url = new URL(value);
  assert(url.hostname && !url.username && !url.password, `Invalid HTTPS URL for ${label}`);
}

const [sources, profileConfig] = await Promise.all([
  readJson('config/sources.json'),
  readJson('config/profiles.json'),
]);

const { sharedSources, exclusionsSources, profiles } = profileConfig;

for (const [id, entry] of Object.entries(sources)) {
  const { type, source, homepage, licenseUrl, category, enabled } = entry;
  assert.match(id, /^[a-z][a-z0-9-]*$/, `Invalid source ID: ${id}`);
  for (const field of ['name', 'description', 'license', 'attribution']) {
    assert(typeof entry[field] === 'string' && entry[field].trim(), `Missing ${field} for source: ${id}`);
  }
  assert.equal(typeof enabled, 'boolean', `Source ${id} must set enabled to true or false`);
  checkHttps(homepage, `homepage for ${id}`);
  checkHttps(licenseUrl, `license for ${id}`);
  assert(['adblock', 'hosts'].includes(type), `Invalid format for source: ${id}`);
  assert(typeof source === 'string', `Missing location for source: ${id}`);
  if (source.startsWith('https://')) {
    assert(['general', 'security'].includes(category), `Invalid upstream category for source: ${id}`);
    checkHttps(source, `source ${id}`);
  } else {
    assert.equal(category, 'custom', `Invalid local category for source: ${id}`);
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
  const { sources: enabledSources } = resolveProfile(sources, profileConfig, id);
  console.log(`${profile.name}: ${enabledSources.length} enabled source(s)`);
}

console.log(`Validated ${Object.keys(sources).length} sources and ${Object.keys(profiles).length} profiles.`);
