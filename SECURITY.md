# Security policy

Security reports should apply to the current `main` branch or the current published `production` release.

## Report a vulnerability

For a suspected vulnerability in the compiler, publication workflow, or repository integrity, check the [Security tab](https://github.com/westridaz/Unified-DNS/security) for a private reporting option. If it is unavailable, [open an issue](https://github.com/westridaz/Unified-DNS/issues/new) asking the maintainer to arrange a private channel. Keep the issue limited to the request for contact and share vulnerability details only in private.

Include the affected commit or release, the impact, and the smallest reproducible example you can share safely. Redact credentials, IP addresses, and private DNS data. Report AdGuard Home vulnerabilities through the [AdGuard Home security policy](https://github.com/AdguardTeam/AdGuardHome/security/policy).

Use the [issue forms](https://github.com/westridaz/Unified-DNS/issues/new/choose) for ordinary false positives, missed blocking, source suggestions, and bugs.

## External source proposals

Dispatch [Add External Source](https://github.com/westridaz/Unified-DNS/actions/workflows/add-source.yml) from `main` with public inputs only. The analyzer uses the same pinned public IPv4 and TLS downloader as standalone production feeds and rejects redirects. Feed contents are parsed as data, and the report omits raw rules. Keep the optional PR creation token in the branch-restricted registration environment. See the [workflow setup](docs/standalone-subscriptions.md#propose-a-feed-from-github-actions).
