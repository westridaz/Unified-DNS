# Unified-DNS v1.5.0 — Practical Source Compatibility

Unified-DNS v1.5.0 makes more standalone DNS feeds practical to review and
maintain. **Add Source still takes two inputs**, a public HTTPS feed URL and
the target subscription. All eleven AdGuard Home subscription URLs stay the
same.

- **Recognize common licensing evidence.** Add Source recognizes conventional
  license headers, proposes attribution from publisher credits, and checks
  eligible GitHub feeds and their license files at the same verified commit.
  Repository checks include local licensing files and notices. Registry
  metadata can identify the upstream publisher for review.
- **Handle isolated malformed entries.** Analysis and production share a DNS
  parser. They may exclude plainly malformed entries only when the count is
  at most 10 and at most 0.1% of candidate lines. Reports show the counts
  and examples. Ambiguous syntax, browser rules, and incorrect polarity
  still reject the feed.
- **Approve eligible routine updates once.** Direct feeds with supported
  Creative Commons terms can be approved for revisions within the reviewed
  scope. Production validates and hashes each revision and archives its exact
  bytes and notices. A material change requires review, and failed updates
  leave the previous production snapshot intact. Existing pinned approvals
  remain pinned.

AdAway qualified for routine-update approval in read-only testing. The
original HaGeZi Apple Tracker branch URL reached initial review, with
repository-derived approvals remaining pinned. hBlock and AdGuard Filter 67
still require evidence for redistribution of their aggregate or transformed
feeds.

This is a source-only release. No external test feeds were activated.
Politie DNS and existing production configuration are unchanged. Generated
lists continue to publish atomically on the `production` branch.

[Standalone subscriptions](https://github.com/westridaz/Unified-DNS/blob/v1.5.0/docs/standalone-subscriptions.md) · [License policy](https://github.com/westridaz/Unified-DNS/blob/v1.5.0/docs/source-licenses.md) · [Release verification](https://github.com/westridaz/Unified-DNS/blob/v1.5.0/docs/v1.5.0-readiness.md)
