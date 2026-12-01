# Production blocklists

From the repository root with Node.js 24, run `npm ci` and `npm run build:production`. The command builds every profile approved for publication in the central profile configuration. The development CLI writes to `lists/`. The production CLI writes to `production/lists/`.

The production output contains one `unified-<profile>.txt` file per selected profile, `metadata.json`, and `checksums.sha256`. Each list includes project attribution, its build timestamp, and the actual rule count. Provider lists retain their inline upstream notices. Standalone Blocklist and Allowlist link to separate attribution files that retain upstream metadata and notices in the original language. Rule bodies use ascending JavaScript string order and have no duplicates. Identical inputs and configuration produce identical rule bodies. Build timestamps, durations, and checksums can change between runs.

Verify the files from the repository root.

```sh
(cd production/lists && sha256sum -c checksums.sha256)
```

Standalone attribution files are staged under `production/lists/attribution/` and published under `attribution/` on the production branch. The snapshot verifier checks each attribution file against its `attributionSha256` in `metadata.json`, which is itself covered by `checksums.sha256`. Missing or corrupt attribution aborts publication. The list headers count distinct enabled external feed URLs. A change to attribution can trigger publication even when the rules are identical.

The versioned JSON metadata records output sizes, SHA-256 digests, rule counts split into blocking rules and exceptions, source IDs, upstream attribution and download status, and compilation durations in milliseconds. Blocking counts include every non-exception rule, including address mappings and rules with DNS modifiers. Rejected counts measure normalized rule candidates removed by Hostlist Compiler's input validation. They exclude comments, duplicates removed later, compression, and local exclusions. Invalid input lines and required download failures abort the build and are reported by the command. Per-profile duration includes preparing inputs first used by that profile. Total duration includes staged list validation, measured before writing the manifest and switching the snapshot.

## Rule-count protection

[Production policy](../config/production.json) sets a minimum number of blocking rules for each profile, including the first build. Subsequent builds also enforce the allowed fractional reduction from the current successful build. The default allows a drop of up to 20%, subject to the absolute floor. Exceptions cannot satisfy either guard. Review the upstream feeds and exclusions before adjusting the policy for an intentional reduction.

Run builds against the same production directory or restore the previous snapshot on a fresh runner to apply the relative check. Fresh directories apply the configured absolute floors.

## GitHub Actions publication

The **Publish production blocklists** workflow runs at 00:17, 06:17, 12:17, and 18:17 UTC every day. Changes to compilation inputs, scripts, or release documentation on `main` also trigger it. To run it manually, open **Actions → Publish production blocklists → Run workflow**, select `main`, and click **Run workflow**. GitHub may delay scheduled jobs. The workflow compiles the latest `main` when its job starts and serializes production runs.

The publication job uses the built-in `GITHUB_TOKEN` with `contents: write` to update the dedicated `production` branch. Checkout does not persist credentials, and the push step configures authentication for the built-in token. Pull request validation runs separately with read access. Configure repository rules to permit the Actions bot to create and update `production`. Production triggers are limited to `main`.

A fresh runner verifies the previous release before using its counts as the reduction baseline. On the first release, the absolute floors apply. After validation, the publisher checks the configured list set and their manifest, compares list content and notices while ignoring the generated timestamp and HaGeZi’s timestamp-based release markers, and compares the release documentation. If those are unchanged and both statistics reports are present with the current JSON schema and the previous release has a verified source archive, the existing files, checksums, and metadata remain current. Otherwise, the publisher exports the approved lists, metadata, and manifest under `lists/` and includes both statistics reports, the release README, the GPL-3.0 license, and upstream attribution in one commit. The job summary reports the latest attempted build's verified statistics, including when publication is skipped because content is unchanged.

## Adding approved profiles

Development builds include all configured profiles. For a local full-snapshot review, run `PRODUCTION_INCLUDE_REVIEW=1 npm run build:production`. Candidate output is local. The publisher requires exactly the approved profile set, and rejects dropping any profile already present in the previous release. Historical snapshots remain valid against their own manifests. A new provider profile uses its configured absolute floor and has no release-to-release delta on first publication. Existing provider profiles keep both checks. Standalone Blocklist and Allowlist allow zero rules and deliberate edits that remove any number of rules. See the [standalone guide](standalone-subscriptions.md).

## Matching source archive

The production workflow sets `PRODUCTION_PRESERVE_SOURCES=1` to stage the exact downloaded inputs and the build configuration with the snapshot. Use that variable when rehearsing publication locally. The publisher verifies the archive and commits it next to the lists. The public `lists/` directory retains its existing file names and metadata format. See [source preservation](source-preservation.md) for retrieval, checksums and retention.

## Statistics and source health

[Publication history](history.md) is staged and verified in the same commit as the lists, statistics, and source archive. The first changed publication backfills verifiable records from the existing branch.

Each published release includes [STATISTICS.md](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md) and [statistics.json](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/statistics.json) at the branch root. They include changes from the preceding release and the publication timestamp recorded immediately before the successful push. Rule-count badges read total rules, including exceptions, from that JSON. Missing reports or a statistics schema change trigger publication even if the filtering rules are unchanged. Monitoring-only runs with current reports keep the existing release timestamp, files, and checksums.

An exact duplicate input is a repeated, identical normalized rule among a profile's valid inputs. The build counts excess occurrences before exclusions, deduplication, and compression. The count excludes differences in rule syntax or modifiers and cannot identify which compiler transformation removed a given occurrence. Downloads record total elapsed time including retries and backoff. Local sources have no download duration.

The job summary shows each attempted source, any failed attempts, and the terminal error if compilation stops. Sources reached before the failure appear in the summary, so a failed run may show fewer than the configured number of upstreams. Size checks compare valid rule counts with the same source ID and URL in the preceding release. The default warning thresholds are below 50% or above 150% of the previous count, configurable via `sourceRuleRatio` in [config/production.json](../config/production.json). A size warning alone allows publication. An unavailable or invalid required source and a profile below its blocking-rule floor still fail the run and preserve the prior release.

See the [source analysis guide](source-analysis.md) for offline fixtures, live comparison, and candidate recommendations.

## AdGuard Home subscription URLs

These URLs serve the latest published snapshot on the `production` branch. In AdGuard Home, open **Filters → DNS blocklists → Add blocklist → Add a custom list**, enter a name, and paste the URL for your chosen profile. Start with one general-purpose profile. Security is the threat-focused profile.

| Profile | URL |
| --- | --- |
| Light | [unified-light.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-light.txt) |
| Normal | [unified-normal.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-normal.txt) |
| Pro | [unified-pro.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-pro.txt) |
| Ultimate | [unified-ultimate.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-ultimate.txt) |
| Security | [unified-security.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-security.txt) |

For consistent downloads across several requests, pin raw URLs to the same release commit SHA. See the [upstream licensing and corresponding-source requirements](upstream-sources.md#attribution-and-redistribution).

## Recovery and rollback

Production requires a filesystem with symlink support and atomic rename. Each build stages files in a private generation directory. A single rename switches the `production/lists` pointer after validation. If compilation fails, the current pointer stays where it is. A successful build keeps the immediately previous generation for rollback. To read a consistent set across multiple file opens, resolve the pointer once and use that generation while it is retained.

After an interrupted run, confirm that no production build is active. Run `readlink production/lists` to identify the current generation, then check its manifest. Remove the stale `production/.compile-lock` directory and abandoned `production/.compile-*` work directories after confirming they belong to the interrupted build. An interrupted run may also leave an unreferenced `production/.snapshot-*` directory. Keep the current generation and any verified rollback generation. The next successful build prunes older snapshots.

To roll back locally on Linux, pause production builds and identify a previous `.snapshot-*` directory. Confirm all entries in its checksum manifest pass verification, then swap the pointer atomically. Replace the sample directory name with the verified one.

```sh
previous_snapshot=.snapshot-EXAMPLE
(cd "production/$previous_snapshot" && sha256sum -c checksums.sha256) &&
  ln -s "$previous_snapshot" production/.rollback-lists &&
  mv -Tf production/.rollback-lists production/lists
```

The restored local snapshot becomes the baseline for the next local build.

If automated publication fails, open the failed step in the Actions run. Fix the source, configuration, checksum, or repository permission error, then dispatch a new run from `main`. A fetch or checksum failure on an existing baseline stops publication. Restore the complete verified snapshot from a known-good release commit if the release branch was manually damaged. A rejected push leaves the remote release intact. A new run fetches the latest baseline before attempting another push.

For GitHub rollback, pause the production workflow, restore the complete list directory, release documents, statistics reports, and its matching source archive from a verified older release in a single new commit on `production`, and verify the checksums. Re-enable the workflow once the cause is resolved. Subsequent builds use the restored release as their baseline.
