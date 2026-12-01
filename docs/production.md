# Production blocklists

From the repository root with Node.js 24, run `npm ci` and `npm run build:production`. The command always builds Light, Normal, Pro, Ultimate, and Security using the same registry, Hostlist Compiler, and local rules as `npm run compile`. The development CLI writes to `lists/`. The production CLI writes to `production/lists/`.

The production output contains five `unified-<profile>.txt` files, `metadata.json`, and `checksums.sha256`. Each list includes project and upstream attribution, retained upstream notices, its build timestamp, and the actual rule count. Rule bodies use ascending JavaScript string order and have no duplicates. Identical inputs and configuration produce identical rule bodies. Build timestamps, durations, and checksums can change between runs.

Verify the files from the repository root.

```sh
(cd production/lists && sha256sum -c checksums.sha256)
```

The versioned JSON metadata records output sizes, SHA-256 digests, rule counts split into blocking rules and exceptions, source IDs, upstream attribution and download status, and compilation durations in milliseconds. Blocking counts include every non-exception rule, including address mappings and rules with DNS modifiers. Rejected counts measure normalized rule candidates removed by Hostlist Compiler's input validation. They exclude comments, duplicates removed later, compression, and local exclusions. Invalid input lines and required download failures abort the build and are reported by the command. Per-profile duration includes preparing inputs first used by that profile. Total duration includes staged list validation, measured before writing the manifest and switching the snapshot.

## Rule-count protection

[Production policy](../config/production.json) sets a minimum number of blocking rules for each profile, including the first build. Subsequent builds also enforce the allowed fractional reduction from the current successful build. The default allows a drop of up to 20%, subject to the absolute floor. Exceptions cannot satisfy either guard. Review the upstream feeds and exclusions before adjusting the policy for an intentional reduction.

Run builds against the same production directory or restore the previous snapshot on a fresh runner to apply the relative check. Fresh directories apply the configured absolute floors.

## Planned AdGuard Home subscription URLs

These URLs describe the future `production` branch layout. They become usable when the complete output has been published to that branch.

| Profile | URL |
| --- | --- |
| Light | [unified-light.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-light.txt) |
| Normal | [unified-normal.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-normal.txt) |
| Pro | [unified-pro.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-pro.txt) |
| Ultimate | [unified-ultimate.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-ultimate.txt) |
| Security | [unified-security.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-security.txt) |

For a future GitHub release, resolve the local `production/lists` symlink once, verify the checksums in that snapshot, and copy all seven regular files into the publication checkout's `lists/` directory. Put the complete set in one Git commit, then push that commit. Consumers needing a consistent set across several requests can use URLs pinned to that commit SHA. Follow the [upstream licensing and corresponding-source requirements](upstream-sources.md#attribution-and-redistribution).

## Recovery and rollback

Production requires a filesystem with symlink support and atomic rename. Each build stages files in a private generation directory. A single rename switches the `production/lists` pointer after validation. If compilation fails, the current pointer stays where it is. A successful build keeps the immediately previous generation for rollback. To read a consistent set across multiple file opens, resolve the pointer once and use that generation while it is retained.

After an interrupted run, confirm that no production build is active. Run `readlink production/lists` to identify the current generation, then check its manifest. Remove the stale `production/.compile-lock` directory and abandoned `production/.compile-*` work directories after confirming they belong to the interrupted build. An interrupted run may also leave an unreferenced `production/.snapshot-*` directory. Keep the current generation and any verified rollback generation. The next successful build prunes older snapshots.

To roll back locally on Linux, pause production builds and identify a previous `.snapshot-*` directory. Confirm all six entries in its checksum manifest pass verification, then swap the pointer atomically. Replace the sample directory name with the verified one.

```sh
previous_snapshot=.snapshot-EXAMPLE
(cd "production/$previous_snapshot" && sha256sum -c checksums.sha256) &&
  ln -s "$previous_snapshot" production/.rollback-lists &&
  mv -Tf production/.rollback-lists production/lists
```

The restored snapshot becomes the baseline for the next build. For a future GitHub publication, revert the release commit or restore all seven files from the verified release in a single new commit.
