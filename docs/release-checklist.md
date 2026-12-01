# v1.0.0 release checklist

- [ ] Review the [readiness report](v1.0.0-readiness.md) and re-run `npm audit --json` on the final lockfile, and review any new findings.
- [ ] Verify public access to the first preservation-enabled production commit and its manifest, exact input files, configuration, and notices. Record the [source retention plan](source-preservation.md). Publish v1.0.0 as source-only.
- [ ] Verify the GitHub Pages URL in a browser with access to the site, including live data and the accessibility fix after deployment.
- [ ] Review and merge the release preparation PR. Confirm the final `main` SHA and wait for its required checks.
- [ ] Confirm `package.json` and `package-lock.json` both specify `1.0.0`, and finalize the date in [CHANGELOG.md](../CHANGELOG.md).
- [ ] Verify the latest successful production workflow and compare all five subscriptions, their checksums, and the published reports against the same production commit. Consult the [rollback instructions](production.md#recovery-and-rollback) if verification fails.
- [ ] Obtain explicit maintainer approval for the `v1.0.0` tag. After approval, tag the verified source commit on `main` and publish a GitHub Release using the [draft notes](release-v1.0.0.md). Keep subscriptions on the `production` branch.
- [ ] Verify the tag, release notes, and GitHub Release links after publication.
