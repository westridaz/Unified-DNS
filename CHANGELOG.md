# Changelog

## 1.5.0

- Recognize conventional external-feed license notices and propose publisher attribution. Verify GitHub branch feed bytes and repository licenses at the same commit, with checks for path-specific terms.
- Use the same DNS parser in analysis and production. Exclude plainly malformed entries only within both limits and report the exclusions.
- Allow routine updates to explicitly approved direct feeds within their reviewed licensing scope. Archive the exact bytes of each published revision and preserve the previous snapshot on failure.
- Keep the two-input Add Source workflow, existing pinned approvals, and all eleven AdGuard Home subscription URLs.

See the [source-only release notes](docs/release-v1.5.0.md) and [readiness report](docs/v1.5.0-readiness.md).

## 1.4.0

- Add four focused workflows for standalone subscriptions. **Add Source** takes a URL and subscription, **Remove Source** takes a registered ID or exact URL, and **Add Domains** and **Remove Domains** each take domains and a subscription.
- Carry Add Source checksums and analysis receipts within the workflow run. Require explicit redistribution approval and revalidate the exact source before preparing a draft.
- Put the four shortcuts first in the read-only dashboard. Keep source ID and URL copying, searchable rule views, published statistics, and Advanced Management.
- Preserve all eleven AdGuard Home subscriptions, original source archives, attribution, and protected publication.

See the [source-only release notes](docs/release-v1.4.0.md) and [readiness report](docs/v1.4.0-readiness.md).

## 1.3.0

- Detect hosts, domain, AdGuard Home, and mixed external feeds. Normalize supported hosts mappings into exact-host DNS rules.
- Preserve reviewed GPL-3.0, CC-BY-3.0, CC-BY-4.0, and CC0-1.0 upstream inputs with their original bytes, license documents, attribution, and evidence.
- Discover registration metadata and issue analysis receipts that bind proposals to the reviewed feed bytes.
- Extend **Manage External Sources** with inspection, removal previews, and reviewed update drafts that retain the source ID.
- Add a read-only **Custom Rules & Sources** dashboard for standalone configuration and checksum-verified publication data.
- Isolate management tests from live registrations and local rules so reviewed proposals can validate across supported licenses.

See the [source-only release notes](docs/release-v1.3.0.md) and [readiness report](docs/v1.3.0-readiness.md).

## 1.2.0

- Add **Add External Source** to analyze public DNS feeds and propose standalone source registration after licensing and redistribution review.
- Use GitHub Actions' built-in `GITHUB_TOKEN` for draft proposals. Maintainers approve workflow runs manually and wait for the required `validate` check.
- Add **Manage Custom Rules** for batch editing local Blocklist and Allowlist domains or native AdGuard Home DNS rules. Both management workflows default to analysis.
- Rename the GitHub Pages workflow to **Website** and document the seven permanent workflows.

See the [source-only release notes](docs/release-v1.2.0.md) and [readiness report](docs/v1.2.0-readiness.md).

## 1.1.1

- Show production health, the latest stable source release, the last publication time, and the build schedule. Successful unchanged builds can remain operational.
- Publish checksummed global blocked domain entries, blocking and exception rule totals, subscription counts, and cross-subscription duplicate entries. Chart global counts alongside existing history metrics.
- Reorganize the README around four centered badge rows, global statistics, and consolidated subscription tables. Simplify the Production and Validation workflow display names.
- Document the OISD Big timeout and successful recovery. The failed compilation preserved the prior production snapshot.

See the [source-only release notes](docs/release-v1.1.1.md) and [readiness report](docs/v1.1.1-readiness.md).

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
