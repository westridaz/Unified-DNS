/**
 * Resolve the configured inputs for a profile without downloading or compiling rules.
 * The caller validates the registry and profile references before resolving them.
 */
export function resolveProfile(sources, { sharedSources, exclusionsSources, profiles }, id) {
  const { name, output, sources: profileSources } = profiles[id];
  const inputs = [...profileSources, ...sharedSources]
    .map((sourceId) => sources[sourceId])
    .filter(({ enabled }) => enabled)
    .map(({ name, type, source }) => ({ name, type, source }));

  return { name, output, sources: inputs, exclusionsSources: [...exclusionsSources] };
}
