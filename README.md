# Unified-DNS

[![Publish production blocklists](https://github.com/westridaz/Unified-DNS/actions/workflows/production.yml/badge.svg?branch=main)](https://github.com/westridaz/Unified-DNS/actions/workflows/production.yml)

Unified-DNS compiles DNS blocklists for [AdGuard Home](https://github.com/AdguardTeam/AdGuardHome). It uses the official [AdGuard Hostlist Compiler](https://github.com/AdguardTeam/HostlistCompiler) and keeps upstream sources, profile settings, and local rules in version control.

## Profiles

[![Light rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.light.outputRules&label=Light&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)
[![Normal rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.normal.outputRules&label=Normal&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)
[![Pro rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.pro.outputRules&label=Pro&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)
[![Ultimate rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.ultimate.outputRules&label=Ultimate&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)
[![Security rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.security.outputRules&label=Security&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)

The badges read the latest [published statistics](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md). They populate after the first release with statistics.

| Profile | Intended use | Upstream list | Generated file |
| --- | --- | --- | --- |
| Light | Conservative ad and tracker blocking | HaGeZi Multi Light | `lists/unified-light.txt` |
| Normal | Balanced filtering for everyday use | HaGeZi Multi Normal | `lists/unified-normal.txt` |
| Pro | Extended privacy and telemetry protection | HaGeZi Multi Pro | `lists/unified-pro.txt` |
| Ultimate | The most aggressive general-purpose filtering | HaGeZi Multi Ultimate | `lists/unified-ultimate.txt` |
| Security | Malware, phishing, and malicious-domain filtering | HaGeZi Threat Intelligence Feeds | `lists/unified-security.txt` |

Each profile references one HaGeZi DNS feed in the [source registry](config/sources.json). The registry records source format, purpose, license, and attribution. All five profiles also reference the same local blacklist, whitelist, and compilation exclusions. See the [upstream source review](docs/upstream-sources.md) for all ten candidates, availability checks, measured overlap, and redistribution terms.

Set a registry entry's `enabled` field to `false` to omit that source from every profile that references it. Set it back to `true` to restore it. Source IDs remain in the profile definitions, and exclusions apply independently of source toggles. Run `npm run validate` to see the enabled source count for each profile.

## Compile lists

Use Node.js 24 LTS and npm. Run these commands from the repository root.

```sh
npm ci --cache .npm --ignore-scripts --no-audit --no-fund
npm run compile
npm run compile -- --profile light
npm run compile -- --profile normal
npm run compile -- --profile pro
npm run compile -- --profile ultimate
npm run compile -- --profile security
```

The default command compiles all five profiles. A profile selection updates only its own output. Compilation needs HTTPS access to enabled upstream feeds referenced by the selected profiles. For a network that requires a proxy, configure `HTTPS_PROXY` and `NO_PROXY` as appropriate. On Node.js 24 versions without the programmatic proxy API, enable environment proxy support at startup with `NODE_USE_ENV_PROXY=1` where available.

The compiler processes upstream downloads sequentially, with a 45-second timeout per attempt including the response body and up to three attempts for transient failures. The same URL is downloaded once per build apart from retries. Each enabled upstream must return a non-empty UTF-8 list with usable DNS rules. A malformed input row fails the build. Hostlist Compiler validation can reject individual syntactically recognized upstream rules, and the source totals show how many passed. Invalid custom rules fail the build.

Add blocking rules to `custom/blacklist.txt` and AdGuard exceptions to `custom/whitelist.txt`. Bare domains become exact-match AdGuard rules. Hosts inputs retain their address and exact hostname, and multi-host rows are split. Compile-time exclusions use the Hostlist Compiler's wildcard syntax and match normalized rule text. The custom whitelist survives matching exclusions. The compiler deduplicates all profiles and compresses redundant parent and child Adblock rules for profiles without hosts inputs or DNS modifiers. These formats can depend on exact matching or individual rules, so those profiles use deduplication alone.

The output keeps upstream source URLs, license links, and notices in comments, along with a compilation timestamp. Rule order is deterministic for unchanged input and configuration. Logs report source bytes, validation counts, and download attempts, plus each profile's output bytes, non-exception rules, and exceptions.

All selected profiles are staged and validated before replacement begins. Each file is replaced atomically, and a publication error triggers rollback. A build lock prevents overlapping compiler runs. Abrupt termination or machine failure during replacement can leave a mix of complete old and new files and leave staging files or the lock behind. If the lock remains after an interruption, confirm that no build is active and inspect the `lists/.compile-*` staging directory for `previous-*.txt` backups before clearing `lists/.compile-lock` and rerunning compilation. Hostlist Compiler holds the current profile's rules in memory, so Security typically needs more memory than the smaller profiles.

Generated lists are Git-ignored. To redistribute the lists, follow the upstream licensing and corresponding-source requirements in the [upstream source review](docs/upstream-sources.md#attribution-and-redistribution).

## Production builds

Run `npm run build:production` to compile and validate all five profiles. The current snapshot is available under `production/lists/`, with a SHA-256 manifest and JSON metadata. See the [production guide](docs/production.md) for the publication schedule, manual runs, subscription URLs, and rollback procedure.

## Source analysis

The [candidate source report](docs/source-analysis.md) compares overlap, potential coverage additions, and redistribution terms. It includes a command for rerunning the analysis independently of production.

## Development checks

```sh
npm run validate
npm test
```

Validation checks registry metadata, profile references, input file paths, and output paths. The offline tests exercise the compiler with local multi-source fixtures and cover download failures, exclusions, custom rules, attribution, and output rollback. GitHub Actions runs the same checks.

## Project layout

| Path | Purpose |
| --- | --- |
| `config/sources.json` | Registry of local and upstream compiler inputs indexed by source ID |
| `config/production.json` | Minimum blocking rule counts and allowed reduction from the previous production build |
| `config/profiles.json` | Shared inputs, exclusions, and per-profile source IDs and output paths |
| `custom/blacklist.txt` | AdGuard blocking rules such as `\|\|ads.example.com^` |
| `custom/whitelist.txt` | AdGuard exception rules such as `@@\|\|allowed.example.com^` |
| `custom/exclusions.txt` | Rules or wildcard patterns to remove during compilation |
| `scripts/` | Development and validation commands |
| `tests/` | Offline compiler verification |
| `lists/` | Git-ignored output directory for development compilation |
| `production/lists/` | Git-ignored pointer to the current validated production snapshot |
| `.github/workflows/` | Continuous integration |

## License

Unified-DNS and its custom rules are licensed under the [GNU General Public License v3.0](LICENSE).

- HaGeZi maintains the five upstream feeds, which carry their own [GPL-3.0 license and attribution](https://github.com/hagezi/dns-blocklists/blob/main/LICENSE).
- AdGuard maintains the Hostlist Compiler dependency under [GPL-3.0](https://github.com/AdguardTeam/HostlistCompiler/blob/v3.0.0/LICENSE).
