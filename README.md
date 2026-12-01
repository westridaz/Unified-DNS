# Unified-DNS

Unified-DNS is the foundation for compiling DNS blocklists for [AdGuard Home](https://github.com/AdguardTeam/AdGuardHome). It uses the official [AdGuard Hostlist Compiler](https://github.com/AdguardTeam/HostlistCompiler) and keeps upstream sources, profile settings, and local rules in version control.

## Profiles

| Profile | Intended use | Upstream list |
| --- | --- | --- |
| Light | Conservative ad and tracker blocking | HaGeZi Multi Light |
| Normal | Balanced filtering for everyday use | HaGeZi Multi Normal |
| Pro | Broader coverage for stricter filtering | HaGeZi Multi Pro |
| Ultimate | The most aggressive general-purpose filtering | HaGeZi Multi Ultimate |
| Security | Malicious-domain filtering | HaGeZi Threat Intelligence Feeds |

[HaGeZi DNS Blocklists](https://github.com/hagezi/dns-blocklists) maintains the upstream lists. All five profiles declare the same local blacklist, whitelist, and compilation exclusions.

## Development

Use Node.js 24 LTS and npm. From the repository root, run:

```sh
npm ci --cache .npm --ignore-scripts --no-audit --no-fund
npm run validate
npm test
```

Validation checks source definitions, profile references, input file paths, and output paths. The smoke test compiles a local fixture and verifies deduplication, exception rules, and exclusions. Both checks run offline after installation and are included in GitHub Actions.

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

Phase 1 defines the profiles and verifies the compiler with a local fixture. Profile compilation and publication to an AdGuard Home subscription URL are future work.

## License

Unified-DNS and its custom rules are licensed under the [GNU General Public License v3.0](LICENSE).

- The five HaGeZi lists are maintained by HaGeZi. Each list header points to the [HaGeZi DNS Blocklists GPL-3.0 license](https://github.com/hagezi/dns-blocklists/blob/main/LICENSE).
- The AdGuard Hostlist Compiler dependency is maintained by AdGuard and licensed under [GPL-3.0](https://github.com/AdguardTeam/HostlistCompiler/blob/v3.0.0/LICENSE).
