# Changelog

## 1.1.0

- Enable four independent OISD subscriptions alongside the five existing HaGeZi profiles. Keep OISD adult-content filtering separate from shared general-purpose rules.
- Add independent AdGuard Home Blocklist and Allowlist subscriptions and retain existing provider custom rules. Include the approved Politie DNS feed in Blocklist.
- Publish compact standalone headers with source counts and links to checksummed attribution files that retain original-language notices.
- Publish checksummed history and add website provider filters, UTC charts, and publication tables for rule counts, list sizes, and build performance.
- Show every publication in the 24-hour and 7-day chart views. Add daily aggregation, labeled axes, profile comparison, and keyboard, pointer, and touch inspection. Keep zero, missing, and unchanged values distinct.
- Batch compilation I/O, add filtering regression coverage, and provide a standalone feed configuration proposal command that requires explicit redistribution confirmation.
- Keep the accessible names of copy and download controls aligned with their visible status text.

See the [source-only release notes](docs/release-v1.1.0.md) and [readiness report](docs/v1.1.0-readiness.md).

## 1.0.0

- Established five stable AdGuard Home subscriptions with verified snapshots, SHA-256 checksums, and production statistics.
- Added deterministic profile compilation, shared custom rules, and source overlap and multi-source trial tools.
- Added the GitHub Pages site, project branding, and contributor and support documentation.
- Fixed legacy production upgrades when statistics reports were missing and retained unchanged releases on repeat builds.
- Added checksummed matching source archives to production commits.
- Cleared the initial dependency audit findings with scoped overrides while retaining Hostlist Compiler 3.0.0.
- Preserved the native definition-list semantics of the website's live status and disabled persisted checkout credentials in validation CI.

This is the first stable source release. See the [release notes](docs/release-v1.0.0.md) and [readiness report](docs/v1.0.0-readiness.md).
