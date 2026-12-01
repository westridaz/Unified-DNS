# Unified-DNS v1.0.0 release notes

**Draft for maintainer approval**

Unified-DNS v1.0.0 is the first planned stable source release. This is a source-only GitHub release. It supports five AdGuard Home filtering profiles backed by HaGeZi feeds and shared custom rules. Use the existing [subscription URLs](../README.md#subscription-urls) for ongoing updates.

- **Choose a profile.** Light, Normal, Pro, and Ultimate cover different general-purpose filtering needs. Security uses a dedicated threat feed.
- **Retrieve matching sources.** New production commits include exact upstream inputs, an input manifest, build configuration, and licensing notices. See the [source preservation guide](source-preservation.md).
- **Verify production.** Each published snapshot has a SHA-256 manifest, build metadata, and a statistics report. Publication applies blocking-rule safeguards and retains the previous release on failure.
- **Use the site and documentation.** The GitHub Pages site presents subscription links, published statistics, source attribution, and AdGuard Home setup. The project includes contribution, support, and security guides.
- **Review source trials.** OISD Big and ShadowWhisperer Malware remain experimental. The production registry continues to use the five enabled HaGeZi feeds.

## Known limitations

- Aggressive profiles can block legitimate services. See the [troubleshooting guide](../README.md#troubleshooting).
- Published statistics describe the last successful publication. An unchanged build retains its previous timestamp, and the site may show statistics as unavailable if the reports cannot be fetched or disagree.
- The original npm advisories were cleared in the release candidate. See the [dependency security review](v1.0.0-security-review.md) and [readiness report](v1.0.0-readiness.md) for verification scope and remaining release decisions.
- The release review verified AdGuard Home v1.0.0 in an isolated Linux instance. Other client versions and platforms were outside that test.

Use the [release checklist](release-checklist.md) before tagging or publishing.
