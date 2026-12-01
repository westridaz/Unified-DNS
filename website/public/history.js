const dayMs = 86_400_000;
const dateFormat = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', dateStyle: 'medium' });
const timeFormat = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' });
const numbers = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero', maximumFractionDigits: 2 });
const bigBytes = (value) => value < 1024 ? `${numbers.format(value)} B`
  : value < 1048576 ? `${numbers.format(value / 1024)} KiB` : `${numbers.format(value / 1048576)} MiB`;
const seconds = (value) => `${numbers.format(value / 1000)} s`;
const valueOf = (value, format = numbers.format) => Number.isFinite(value) ? format(value) : '—';
const providers = { hagezi: 'HaGeZi', oisd: 'OISD', blocklist: 'Blocklist', allowlist: 'Allowlist' };
const metrics = {
  rules: { label: 'Rules', get: (_record, p) => p ? p.blockingRules + p.exceptionRules : null, format: numbers.format },
  change: { label: 'Rule-count change', get: (_record, p) => p?.ruleChange, format: signed.format },
  bytes: { label: 'Generated file size', get: (_record, p) => p?.bytes, format: bigBytes },
  build: { label: 'Build duration', get: (record) => record.compilationDurationMs, format: seconds },
  memory: { label: 'Peak build memory', get: (record) => record.peakMemoryBytes, format: bigBytes },
  archive: { label: 'Source archive size', get: (record) => record.archiveBytes, format: bigBytes },
};
const byId = (id) => document.getElementById(id);
const svg = (name, attributes = {}) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
};

export function dailyPublications(records) {
  return [...new Map(records.map((record) => [record.publishedAt.slice(0, 10), record])).values()];
}

function chart(records, id, metric) {
  const holder = byId('history-chart');
  const status = byId('history-chart-status');
  const points = dailyPublications(records).map((record) => ({
    time: Date.parse(record.publishedAt), value: metric.get(record, record.profiles[id]),
  }));
  const measured = points.filter(({ value }) => Number.isFinite(value));
  holder.replaceChildren();
  if (!measured.length) {
    status.textContent = 'No measurements for this metric in the selected range.';
    return;
  }
  const min = Math.min(0, ...measured.map(({ value }) => value));
  const max = Math.max(0, ...measured.map(({ value }) => value));
  const start = points[0].time;
  const end = points.at(-1).time;
  const x = (time) => end === start ? 320 : 12 + 616 * (time - start) / (end - start);
  const y = (value) => 151 - 139 * (value - min) / (max - min || 1);
  const figure = svg('svg', { viewBox: '0 0 640 164', role: 'img', 'aria-label': `${metric.label} by UTC publication day. Data also appears in the table.` });
  figure.append(svg('line', { x1: 12, x2: 628, y1: y(0), y2: y(0), class: 'history-axis' }));
  let path = '';
  let previous = false;
  for (const { time, value } of points) {
    if (!Number.isFinite(value)) {
      previous = false;
      continue;
    }
    path += `${previous ? 'L' : 'M'}${x(time)},${y(value)} `;
    previous = true;
  }
  figure.append(svg('path', { d: path, class: 'history-line' }));
  for (const { time, value } of measured) {
    const dot = svg('circle', { cx: x(time), cy: y(value), r: 4, class: 'history-dot' });
    const title = svg('title');
    title.textContent = `${dateFormat.format(time)} · ${metric.format(value)}`;
    dot.append(title);
    figure.append(dot);
  }
  holder.append(figure);
  status.textContent = `${metric.label} · ${measured.length} UTC day${measured.length === 1 ? '' : 's'} · Latest: ${metric.format(measured.at(-1).value)} on ${dateFormat.format(measured.at(-1).time)} UTC.`;
}

function table(records, profileId, repository, limit) {
  const rows = records.slice(-limit).reverse().map((record) => {
    const row = document.createElement('tr');
    const profile = record.profiles[profileId];
    const revision = document.createElement('a');
    revision.href = `${repository}/commit/${record.sourceCommit}`;
    revision.textContent = record.sourceCommit.slice(0, 7);
    const delta = valueOf(profile?.ruleChange, signed.format);
    const percent = Number.isFinite(profile?.percentChange) ? ` (${signed.format(profile.percentChange)}%)` : '';
    const values = [timeFormat.format(new Date(record.publishedAt)), revision,
      valueOf(metrics.rules.get(record, profile)), delta + percent, valueOf(profile?.bytes, bigBytes),
      valueOf(record.compilationDurationMs, seconds), valueOf(record.peakMemoryBytes, bigBytes), valueOf(record.archiveBytes, bigBytes)];
    for (const value of values) {
      const cell = document.createElement('td');
      cell.append(value);
      row.append(cell);
    }
    return row;
  });
  if (!rows.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 8;
    cell.textContent = 'No publications in the selected range.';
    row.append(cell);
    rows.push(row);
  }
  byId('history-rows').replaceChildren(...rows);
}

function bindHistory(records, configProfiles, repository) {
  const range = byId('history-range');
  const provider = byId('history-provider');
  const profile = byId('history-profile');
  const metric = byId('history-metric');
  const more = byId('history-more');
  const names = new Map(configProfiles);
  const available = new Map();
  for (const record of records) {
    for (const [id, info] of Object.entries(record.profiles)) available.set(id, info.provider);
  }
  for (const id of new Set(available.values())) {
    if (id) provider.add(new Option(providers[id] ?? id, id));
  }

  let limit = 20;
  const selectProfiles = () => {
    const before = profile.value;
    profile.replaceChildren(...[...available].filter(([, id]) =>
      provider.value === 'all' || provider.value === id).map(([id]) => new Option(names.get(id)?.name ?? id, id)));
    if ([...profile.options].some((option) => option.value === before)) profile.value = before;
  };
  const render = () => {
    const today = Date.parse(new Date().toISOString().slice(0, 10));
    const first = today - (Number(range.value) - 1) * dayMs;
    const recordsInRange = records.filter((record) => {
      const time = Date.parse(record.publishedAt);
      return time >= first && time < today + dayMs;
    });
    chart(recordsInRange, profile.value, metrics[metric.value]);
    table(recordsInRange, profile.value, repository, limit);
    more.hidden = recordsInRange.length <= limit;
  };
  const reset = () => {
    limit = 20;
    render();
  };
  provider.addEventListener('change', () => {
    selectProfiles();
    reset();
  });
  for (const control of [profile, range, metric]) control.addEventListener('change', reset);
  more.addEventListener('click', () => {
    limit += 20;
    render();
    if (more.hidden) byId('history-rows').closest('[tabindex]').focus();
  });
  selectProfiles();
  render();
}

export async function loadPublicationHistory(production, repository, profiles, statistics) {
  const status = byId('history-status');
  if (statistics.historySha256 === undefined) {
    status.textContent = 'History will appear after a publication records verified data.';
    return;
  }
  try {
    const response = await fetch(`${production}history/publications.json`, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('History unavailable');
    const bytes = await response.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== statistics.historySha256) throw new Error('History does not match the current publication');
    const { schemaVersion, publications } = JSON.parse(new TextDecoder().decode(bytes));
    if (schemaVersion !== 1 || !Array.isArray(publications) || !publications.length
        || publications.at(-1).publishedAt !== statistics.publishedAt
        || publications.at(-1).sourceCommit !== statistics.sourceCommit) throw new Error('Invalid history');
    bindHistory(publications, profiles, repository);
    byId('history-content').hidden = false;
    status.hidden = true;
  } catch {
    status.textContent = 'Publication history could not be verified. Try refreshing the page.';
  }
}
