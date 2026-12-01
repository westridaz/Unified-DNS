# Unified-DNS

Unified-DNS is the foundation for compiling DNS blocklists for [AdGuard Home](https://github.com/AdguardTeam/AdGuardHome). It uses the official [AdGuard Hostlist Compiler](https://github.com/AdguardTeam/HostlistCompiler) and keeps upstream sources, profile settings, and local rules in version control.

## Profiles

| Profile | Intended use | Upstream list |
| --- | --- | --- |
| Light | Conservative ad and tracker blocking | HaGeZi Multi Light |
| Normal | Balanced filtering for everyday use | HaGeZi Multi Normal |
| Pro | Extended privacy and telemetry protection | HaGeZi Multi Pro |
| Ultimate | The most aggressive general-purpose filtering | HaGeZi Multi Ultimate |
| Security | Malware, phishing, and malicious-domain filtering | HaGeZi Threat Intelligence Feeds |

Each profile references one HaGeZi DNS feed in the [source registry](config/sources.json). The registry records source format, purpose, license, and attribution. All five profiles also reference the same local blacklist, whitelist, and compilation exclusions. See the [upstream source review](docs/upstream-sources.md) for all ten candidates, availability checks, measured overlap, and redistribution terms.

Set a registry entry's `enabled` field to `false` to omit that source from every profile that references it. Set it back to `true` to restore it. Source IDs remain in the profile definitions, and exclusions apply independently of source toggles. Run `npm run validate` to see the enabled source count for each profile.

## Development

Use Node.js 24 LTS and npm. From the repository root, run:

```sh
npm ci --cache .npm --ignore-scripts --no-audit --no-fund
npm run validate
npm test
```

Validation checks registry metadata, profile references, input file paths, and output paths. The offline tests cover source toggles and profile resolution, plus compiler deduplication, exceptions, and exclusions. GitHub Actions runs the same checks.

## Project layout

| Path | Purpose |
| --- | --- |
| `config/sources.json` | Registry of local and upstream compiler inputs indexed by source ID |
| `config/profiles.json` | Shared inputs, exclusions, and per-profile source IDs and output paths |
| `custom/blacklist.txt` | AdGuard blocking rules such as `\|\|ads.example.com^` |
| `custom/whitelist.txt` | AdGuard exception rules such as `@@\|\|allowed.example.com^` |
| `custom/exclusions.txt` | Rules or wildcard patterns to remove during compilation |
| `scripts/` | Development and validation commands |
| `tests/` | Offline compiler verification |
| `lists/` | Git-ignored output directory for generated profiles |
| `.github/workflows/` | Continuous integration |

Profile compilation and publication to an AdGuard Home subscription URL are future work.

## License

Unified-DNS and its custom rules are licensed under the [GNU General Public License v3.0](LICENSE).

- HaGeZi maintains the five upstream feeds, which carry their own [GPL-3.0 license and attribution](https://github.com/hagezi/dns-blocklists/blob/main/LICENSE).
- AdGuard maintains the Hostlist Compiler dependency under [GPL-3.0](https://github.com/AdguardTeam/HostlistCompiler/blob/v3.0.0/LICENSE).
