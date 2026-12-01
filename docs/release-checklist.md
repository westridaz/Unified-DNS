# v1.0.0 release checklist

- [x] Review the [readiness report](v1.0.0-readiness.md), run `npm ci`, `npm run validate`, `npm test`, and `actionlint`, and confirm zero findings in `npm audit --json`.
- [x] Verify public access to the first preservation-enabled production commit and its manifest, exact input files, configuration, and notices. Retain the matching source as described in the [source retention plan](source-preservation.md). [Verified production commit](https://github.com/westridaz/Unified-DNS/tree/263d3a63897a9e5b5303c0d7e22b04bf6a9be7c8)
- [x] Confirm a successful Pages deployment and record all ten maintainer-confirmed [live smoke checks](v1.0.0-readiness.md#website).
- [x] Confirm PR #13 merged and the resulting `main` revision passed validation. [Validation run](https://github.com/westridaz/Unified-DNS/actions/runs/46746311331)
- [x] Confirm both package manifests specify `1.0.0` and finalize the [changelog](../CHANGELOG.md) and [release notes](release-v1.0.0.md).
- [x] Verify the production workflow and compare all five public subscriptions, the checksums, and the published reports against the verified production commit. [Production run](https://github.com/westridaz/Unified-DNS/actions/runs/46746311497)
- [ ] Obtain explicit maintainer approval, then tag the verified source commit on `main` as `v1.0.0` and publish a source-only GitHub Release using the finalized notes. Keep subscriptions on the `production` branch.
- [ ] Verify the tag, source archives, and release-note links after publication.
