# Unified-DNS v1.3.0

Unified-DNS v1.3.0 expands standalone source management for AdGuard Home and adds a dashboard for reviewing local rules and published source data. All eleven subscription URLs remain available.

## External sources

- **More input formats.** Analyze native AdGuard Home DNS rules, plain domains, hosts files, and mixed feeds. Supported hosts entries become exact-host rules. [PR #40](https://github.com/westridaz/Unified-DNS/pull/40)
- **Reviewed licensing and preservation.** Standalone feeds can be proposed under GPL-3.0, CC BY 3.0, CC BY 4.0, or CC0 1.0. Publication preserves the original inputs, license documents, attribution, and review evidence. [PR #41](https://github.com/westridaz/Unified-DNS/pull/41)
- **Analysis receipts.** Discover publisher metadata, review the exact bytes, and reuse the receipt to prepare a draft. The workflow reanalyzes the source and rejects mismatched bytes or receipts. [PR #42](https://github.com/westridaz/Unified-DNS/pull/42)
- **Source lifecycle.** Manage External Sources can inspect existing standalone feeds, preview removals from archived inputs, and propose reviewed updates under the same source ID. Drafts use the native GitHub Actions token and still require human workflow approval and `validate`. [PR #43](https://github.com/westridaz/Unified-DNS/pull/43)

## Dashboard

**Custom Rules & Sources** brings searchable local Blocklist and Allowlist views and a standalone source inventory to the website. It distinguishes deployed configuration from verified production data and links management actions to GitHub. [PR #44](https://github.com/westridaz/Unified-DNS/pull/44)

Politie DNS remains configured as before. AdAway remains inactive. The project license, existing filtering behavior, source archives, and publication history are preserved. This is a source-only release. Generated blocklists continue to publish atomically on the `production` branch.

[Standalone subscriptions](https://github.com/westridaz/Unified-DNS/blob/v1.3.0/docs/standalone-subscriptions.md) · [License policy](https://github.com/westridaz/Unified-DNS/blob/v1.3.0/docs/source-licenses.md) · [Readiness and verification](https://github.com/westridaz/Unified-DNS/blob/v1.3.0/docs/v1.3.0-readiness.md)
