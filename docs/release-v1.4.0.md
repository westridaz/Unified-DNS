# Unified-DNS v1.4.0 — Simplified Management

Unified-DNS v1.4.0 makes everyday changes to the standalone AdGuard Home
Blocklist and Allowlist easier to propose and review. All eleven subscription
URLs stay the same.

| Workflow | What to enter |
| --- | --- |
| [Add Source](https://github.com/westridaz/Unified-DNS/actions/workflows/add-source-simple.yml) | Two inputs, a public HTTPS feed URL and the subscription. |
| [Remove Source](https://github.com/westridaz/Unified-DNS/actions/workflows/remove-source.yml) | One input, the registered source ID or exact URL. The workflow finds the subscription and previews the change from verified archived data when available. |
| [Add Domains](https://github.com/westridaz/Unified-DNS/actions/workflows/add-domains.yml) | Two inputs, one or more domains and the subscription. The workflow normalizes and deduplicates entries and adds exact-host rules. |
| [Remove Domains](https://github.com/westridaz/Unified-DNS/actions/workflows/remove-domains.yml) | Two inputs, one or more domains and the subscription. The workflow removes matching local exact-host entries and reports missing entries. |

Add Source computes the checksum, carries the analysis receipt within the
run, and rechecks the exact bytes after explicit redistribution approval.
The workflow opens a draft for review. A maintainer approves its validation
run when prompted, waits for the required `validate` check, and merges
manually. [Workflow implementation](https://github.com/westridaz/Unified-DNS/pull/50)

The read-only **Custom Rules & Sources** dashboard puts the four shortcuts
first. It retains searchable rule views, copyable source IDs and URLs,
statistics, and charts. **Advanced Management** still provides source
inspection and updates, manual licensing review, and custom AdGuard Home
rule editing. [Dashboard](https://westridaz.github.io/Unified-DNS/#management) · [Dashboard changes](https://github.com/westridaz/Unified-DNS/pull/51)

Automatic review supports GPL-3.0, CC-BY-3.0, CC-BY-4.0, and CC0-1.0 when the
publisher explicitly applies the license to the feed and supplies the
required attribution. A license name or link alone is insufficient. Feeds
such as AdAway and HaGeZi Apple Tracker still require Advanced Management
for publisher-evidence review.

This is a source-only release. Politie DNS remains configured as before,
AdAway remains inactive, and existing security, licensing, and source
preservation safeguards still apply. Generated blocklists continue to
publish atomically on the `production` branch.

[Standalone subscriptions](https://github.com/westridaz/Unified-DNS/blob/v1.4.0/docs/standalone-subscriptions.md) · [License policy](https://github.com/westridaz/Unified-DNS/blob/v1.4.0/docs/source-licenses.md) · [Readiness and verification](https://github.com/westridaz/Unified-DNS/blob/v1.4.0/docs/v1.4.0-readiness.md)
