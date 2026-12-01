# Changelog

## 1.1.0 (unreleased)

- Add checksummed publication history and interactive UTC charts for rule counts, list sizes, and build performance.

- Add independent AdGuard Home Blocklist and Allowlist subscriptions and retain existing provider custom rules.

- Enable four independent OISD profiles for production and separate adult-content filtering from shared custom rules.
- Add a website provider filter and support expanding production snapshots after source review.

## 1.0.0

- Established five stable AdGuard Home subscriptions with verified snapshots, SHA-256 checksums, and production statistics.
- Added deterministic profile compilation, shared custom rules, and source overlap and multi-source trial tools.
- Added the GitHub Pages site, project branding, and contributor and support documentation.
- Fixed legacy production upgrades when statistics reports were missing and retained unchanged releases on repeat builds.
- Added checksummed matching source archives to production commits.
- Cleared the initial dependency audit findings with scoped overrides while retaining Hostlist Compiler 3.0.0.
- Preserved the native definition-list semantics of the website's live status and disabled persisted checkout credentials in validation CI.

This is the first stable source release. See the [release notes](docs/release-v1.0.0.md) and [readiness report](docs/v1.0.0-readiness.md).
