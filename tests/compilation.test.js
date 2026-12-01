import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { buildLists } from '../scripts/compilation.js';
import { downloadSource } from '../scripts/download-source.js';
import { acquireBuildLock, publishLists } from '../scripts/publish-lists.js';

const exec = promisify(execFile);
const ids = ['light', 'normal', 'pro', 'ultimate', 'security'];
const fixture = (name) => readFile(new URL(`fixtures/${name}.txt`, import.meta.url), 'utf8');
const read = (root, id) => readFile(new URL(`lists/unified-${id}.txt`, root), 'utf8');
const rules = (text) => text.split('\n').filter((line) => line && !line.startsWith('!'));

async function temporary(t) {
  const directory = await mkdtemp(join(tmpdir(), 'unified-dns-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

async function setup(t, overrides = {}) {
  const directory = await temporary(t);
  const root = pathToFileURL(`${directory}/`);
  for (const dir of ['config', 'custom', 'lists']) await mkdir(join(directory, dir));
  const upstream = {
    name: 'Fixture upstream', type: 'adblock', enabled: true, category: 'general',
    source: 'https://fixture.example/adblock', description: 'Fixture DNS rules',
    homepage: 'https://fixture.example', license: 'GPL-3.0', licenseUrl: 'https://fixture.example/license',
    attribution: 'Fixture Maintainer',
  };
  const registry = {
    adblock: upstream,
    alias: { ...upstream, name: 'Alias for fixture upstream' },
    hosts: { ...upstream, type: 'hosts', source: 'https://fixture.example/hosts' },
    disabled: { ...upstream, enabled: false, source: 'https://fixture.example/disabled' },
    blacklist: { ...upstream, category: 'custom', source: 'custom/blacklist.txt' },
    whitelist: { ...upstream, category: 'custom', source: 'custom/whitelist.txt' },
  };
  const profiles = Object.fromEntries(ids.map((id) => [id, {
    name: id[0].toUpperCase() + id.slice(1),
    description: 'Test profile',
    output: `lists/unified-${id}.txt`,
    sources: id === 'light' ? ['adblock', 'hosts', 'disabled'] : ['alias'],
  }]));
  const profileConfig = { profiles, sharedSources: ['blacklist', 'whitelist'], exclusionsSources: ['custom/exclusions.txt'] };
  overrides.configure?.(registry, profileConfig);
  const files = {
    'config/sources.json': JSON.stringify(registry),
    'config/profiles.json': JSON.stringify(profileConfig),
    'custom/blacklist.txt': '||blocked.example.com^\n||local.example.com^\n',
    'custom/whitelist.txt': '@@||allowed.example.com^\n@@||allowed.example.com^\n',
    'custom/exclusions.txt': '# comment\n\n  ||excluded.*  \n@@||allowed.example.com^\n',
    ...overrides.files,
  };
  await Promise.all(Object.entries(files).map(([file, body]) => writeFile(new URL(file, root), body)));

  const requests = [];
  const bodies = { '/adblock': await fixture('adblock'), '/hosts': await fixture('hosts') };
  const server = createServer((request, response) => {
    requests.push(request.url);
    if (overrides.respond?.(request, response, requests)) return;
    if (!Object.hasOwn(bodies, request.url)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': 'text/plain' }).end(bodies[request.url]);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const transport = {
    fetch: (url, options) => fetch(new URL(new URL(url).pathname, `http://127.0.0.1:${server.address().port}`), options),
    timeoutMs: 2000, attempts: 2, retryDelayMs: 0,
  };
  return { root, directory, requests, options: { root, transport, log: () => {} } };
}

test('all profiles share downloads and compile real multi-source fixtures', async (t) => {
  const { root, requests, options } = await setup(t);
  const stats = await buildLists(options);
  assert.deepEqual(requests, ['/adblock', '/hosts']);
  assert.deepEqual(Object.keys(stats.profiles), ids);
  assert.deepEqual(Object.keys(stats.sources), ['adblock', 'hosts', 'blacklist', 'whitelist', 'alias']);
  assert.deepEqual(stats.sources.adblock, {
    bytes: Buffer.byteLength(await fixture('adblock')), attempts: 1, inputRules: 5, validRules: 5,
  });
  assert.equal(stats.sources.hosts.validRules, 3);

  const light = await read(root, 'light');
  const normal = await read(root, 'normal');
  assert.match(light, /! Attribution: Fixture Maintainer/);
  assert.match(light, /! License: GPL-3.0 \(https:\/\/fixture.example\/license\)/);
  assert.match(light, /! Upstream: ! Version: fixture-1/);
  assert.match(light, /Copyright Fixture Maintainer/);
  assert.doesNotMatch(light, /^!#include|\.compile-/m);
  assert.deepEqual(rules(light), [
    '||sub.blocked.example.com^', '@@||upstream-exception.example.com^',
    '|bare.example.com^', '0.0.0.0 host.example.com', '0.0.0.0 another.example.com',
    '192.0.2.4 redirect.example.com', '||blocked.example.com^', '||local.example.com^', '@@||allowed.example.com^',
  ]);
  assert.deepEqual(rules(normal), [
    '||blocked.example.com^', '@@||upstream-exception.example.com^', '|bare.example.com^',
    '||local.example.com^', '@@||allowed.example.com^',
  ]);
  assert.deepEqual(stats.profiles.light, {
    inputRules: 12, blockingRules: 7, exceptionRules: 2, outputRules: 9,
    outputBytes: Buffer.byteLength(light), compression: false,
  });
  assert.equal(stats.profiles.normal.outputRules, 5);
  assert.deepEqual((await readdir(new URL('lists/', root))).sort(),
    ids.map((id) => `unified-${id}.txt`).sort());
  t.diagnostic(`Fixture statistics: ${JSON.stringify(stats)}`);

  await buildLists({ ...options, profile: 'normal' });
  assert.deepEqual(rules(await read(root, 'normal')), rules(normal));
  assert.equal(await read(root, 'light'), light);
  assert.deepEqual(requests, ['/adblock', '/hosts', '/adblock']);
});

test('a later required source failure preserves every previous profile', async (t) => {
  const { root, requests, options } = await setup(t, {
    configure(registry, { profiles }) {
      registry.missing = { ...registry.adblock, source: 'https://fixture.example/missing' };
      profiles.security.sources = ['missing'];
    },
  });
  for (const id of ids) await writeFile(new URL(`lists/unified-${id}.txt`, root), `previous ${id}\n`);

  await assert.rejects(buildLists(options), /Profile security: Source missing .*HTTP 404.*attempt 1\/2/);
  assert.equal(requests.filter((url) => url === '/missing').length, 1);
  for (const id of ids) assert.equal(await read(root, id), `previous ${id}\n`);
  assert.equal((await readdir(new URL('lists/', root))).length, ids.length);
});

for (const [label, body, contentType, error] of [
  ['empty body', '', 'text/plain', /Empty response/],
  ['comment-only feed', '! header\n', 'text/plain', /contains no filtering rules/],
  ['HTML', '<html>error</html>', 'text/html', /Expected a full text list/],
  ['disguised HTML', '<html>error</html>', 'text/plain', /line 1: Invalid/],
  ['malformed UTF-8', Buffer.from([255]), 'text/plain', /utf-8/i],
  ['unsupported DNS rules', '||com^\n', 'text/plain', /accepted 0 of 1 rules/],
]) {
  test(`required feed rejects ${label}`, async (t) => {
    const { options, root } = await setup(t, {
      respond(_request, response) {
        response.writeHead(200, { 'content-type': contentType }).end(body);
        return true;
      },
    });
    await assert.rejects(buildLists({ ...options, profile: 'normal' }), error);
    assert.deepEqual(await readdir(new URL('lists/', root)), []);
  });
}

test('HTTP 503 retries with bounded attempts and a later success is counted', async (t) => {
  const { options, requests } = await setup(t, {
    respond(_request, response, seen) {
      if (seen.length !== 1) return false;
      response.writeHead(503).end();
      return true;
    },
  });
  const stats = await buildLists({ ...options, profile: 'normal' });
  assert.deepEqual(requests, ['/adblock', '/adblock']);
  assert.equal(stats.sources.alias.attempts, 2);
});

test('download timeout covers a stalled response body and retries exhaust', async (t) => {
  const { directory, options, requests } = await setup(t, {
    respond(_request, response) {
      response.writeHead(200, { 'content-type': 'text/plain' }).write('||valid.example.com^\n');
      return true;
    },
  });
  await assert.rejects(downloadSource('https://fixture.example/adblock', join(directory, 'download.txt'), {
    ...options.transport, timeoutMs: 100, log: () => {},
  }), /timed out after 100 ms \(attempt 2\/2\)/);
  assert.equal(requests.length, 2);
});

test('exclusions that remove all blocking rules reject the profile', async (t) => {
  const { options, root } = await setup(t, {
    files: { 'custom/exclusions.txt': '*\n' },
  });
  await assert.rejects(buildLists({ ...options, profile: 'normal' }), /produced no blocking rules/);
  assert.deepEqual(await readdir(new URL('lists/', root)), []);
});

test('missing selected local input fails while a disabled missing file is ignored', async (t) => {
  const { options, root } = await setup(t, {
    configure(registry) {
      registry.whitelist.enabled = false;
    },
  });
  await rm(new URL('custom/whitelist.txt', root));
  await buildLists({ ...options, profile: 'normal' });
  await rm(new URL('custom/blacklist.txt', root));
  const previous = await read(root, 'normal');
  await assert.rejects(buildLists({ ...options, profile: 'normal' }), /Source blacklist .*ENOENT/);
  assert.equal(await read(root, 'normal'), previous);
});

test('publication rolls back replacements and newly created files if a later rename fails', async (t) => {
  const directory = await temporary(t);
  const previous = join(directory, 'existing.txt');
  const created = join(directory, 'new.txt');
  const staged = join(directory, 'staged.txt');
  const stagedNew = join(directory, 'staged-new.txt');
  await writeFile(previous, 'previous');
  await writeFile(staged, 'replacement');
  await writeFile(stagedNew, 'new');
  await assert.rejects(publishLists([
    { destination: previous, staged },
    { destination: created, staged: stagedNew },
    { destination: join(directory, 'later.txt'), staged: join(directory, 'missing.txt') },
  ], directory), /ENOENT/);
  assert.equal(await readFile(previous, 'utf8'), 'previous');
  await assert.rejects(readFile(created, 'utf8'), /ENOENT/);
});

test('a concurrent build cannot acquire the output lock', async (t) => {
  const { directory, options, requests } = await setup(t);
  const unlock = await acquireBuildLock(join(directory, 'lists'));
  try {
    await assert.rejects(buildLists(options), /Another build holds/);
    assert.deepEqual(requests, []);
  } finally {
    await unlock();
  }
});

test('CLI validates options before requesting upstream data', async () => {
  const script = new URL('../scripts/compile.js', import.meta.url).pathname;
  const { stdout } = await exec(process.execPath, [script, '--help']);
  assert.match(stdout, /Usage: npm run compile/);
  for (const [args, error] of [
    [['--profile', 'toString'], /Unknown profile/],
    [['--profile', 'light', '--profile', 'pro'], /at most once/],
    [['--unexpected'], /Unknown option/],
  ]) {
    await assert.rejects(exec(process.execPath, [script, ...args]), { code: 1, stderr: error });
  }
});

test('DNS modifiers keep parent and child rules available for badfilter', async (t) => {
  const { root, options } = await setup(t, {
    files: { 'custom/blacklist.txt': '||blocked.example.com^$badfilter\n' },
  });
  const stats = await buildLists({ ...options, profile: 'normal' });
  assert.equal(stats.profiles.normal.compression, false);
  assert.deepEqual(rules(await read(root, 'normal')).slice(0, 2), [
    '||blocked.example.com^', '||sub.blocked.example.com^',
  ]);
  assert.match(await read(root, 'normal'), /\$badfilter/m);
});

test('one URL is downloaded once even if two registry entries use different formats', async (t) => {
  const { options, requests } = await setup(t, {
    configure(registry, { profiles }) {
      registry.hosts.source = registry.adblock.source;
      profiles.light.sources = ['adblock', 'hosts'];
    },
    respond(_request, response) {
      response.end('shared.example.com\n');
      return true;
    },
  });
  const stats = await buildLists({ ...options, profile: 'light' });
  assert.deepEqual(requests, ['/adblock']);
  assert.equal(stats.sources.adblock.validRules, 1);
  assert.equal(stats.sources.hosts.validRules, 1);
});

test('redirects must stay on HTTPS and partial responses are rejected', async (t) => {
  const { directory, options, requests } = await setup(t, {
    respond(request, response) {
      if (request.url === '/redirect') {
        response.writeHead(302, { location: 'http://fixture.example/hosts' }).end();
      } else {
        response.writeHead(206).end('||valid.example.com^\n');
      }
      return true;
    },
  });
  const destination = join(directory, 'download.txt');
  await assert.rejects(downloadSource('https://fixture.example/redirect', destination, options.transport),
    /Redirect must use HTTPS/);
  await assert.rejects(downloadSource('https://fixture.example/partial', destination, options.transport), /HTTP 206/);
  assert.deepEqual(requests, ['/redirect', '/partial']);
});
