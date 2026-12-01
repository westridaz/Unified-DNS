# Unified-DNS

![Unified-DNS shield and wordmark. Unified protection. Simplified DNS.](assets/banner.svg)

**Unified protection. Simplified DNS.**

Unified-DNS packages five DNS blocklist subscriptions for [AdGuard Home](https://github.com/AdguardTeam/AdGuardHome). Each profile combines a HaGeZi feed with shared, version-controlled rules using the official [AdGuard Hostlist Compiler](https://github.com/AdguardTeam/HostlistCompiler).

## Live status

[![Publish production blocklists](https://github.com/westridaz/Unified-DNS/actions/workflows/production.yml/badge.svg?branch=main)](https://github.com/westridaz/Unified-DNS/actions/workflows/production.yml)
[![Validate foundation](https://github.com/westridaz/Unified-DNS/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/westridaz/Unified-DNS/actions/workflows/validate.yml)

[![Light rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.light.outputRules&label=Light&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)
[![Normal rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.normal.outputRules&label=Normal&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)
[![Pro rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.pro.outputRules&label=Pro&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)
[![Ultimate rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.ultimate.outputRules&label=Ultimate&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)
[![Security rule count](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fwestridaz%2FUnified-DNS%2Fproduction%2Fstatistics.json&query=%24.profiles.security.outputRules&label=Security&suffix=%20rules)](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md)

The publication badge shows the workflow result. The counts come from the last published release and include blocking rules and exceptions.

## Features

- Five subscriptions with different filtering goals and stable URLs.
- Shared custom blocking rules, exceptions, and compile-time exclusions.
- Published rule counts, source health, build metadata, and SHA-256 checksums.
- Validated releases with blocking-rule safeguards and an atomic branch update.

## Available filtering profiles

| Profile | Intended use | Upstream feed |
| --- | --- | --- |
| Light | Conservative ad and tracker filtering for devices or services sensitive to blocking. | HaGeZi Multi Light |
| Normal | Balanced ad, tracker, and threat filtering for everyday use. | HaGeZi Multi Normal |
| Pro | Stricter privacy and telemetry filtering. | HaGeZi Multi Pro |
| Ultimate | Broadest general-purpose profile, with greater potential for breakage. | HaGeZi Multi Ultimate |
| Security | Threat-focused filtering for malware, phishing, and other malicious domains. | HaGeZi Threat Intelligence Feeds |

Start with **Normal** for everyday use or **Light** if you prefer a conservative setup. Enable one general-purpose profile initially because the lists overlap. Choose **Security** if your main goal is threat-focused filtering. Its scope differs from the general-purpose profiles, so its larger rule count does not make it the next tier.

## Subscription URLs

Copy the link for your chosen profile. These URLs follow the `production` branch.

| Profile | Subscription |
| --- | --- |
| Light | [unified-light.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-light.txt) |
| Normal | [unified-normal.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-normal.txt) |
| Pro | [unified-pro.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-pro.txt) |
| Ultimate | [unified-ultimate.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-ultimate.txt) |
| Security | [unified-security.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/unified-security.txt) |

## AdGuard Home installation

1. Open the AdGuard Home web interface and go to **Filters → DNS blocklists**.
2. Select **Add blocklist → Add a custom list**.
3. Enter a recognizable name such as **Unified-DNS Normal**, paste the corresponding subscription URL, and save.
4. Confirm the list is enabled and displays a rule count after downloading. Use **Check for updates** to fetch it again if needed.
5. Check the **Query Log** to confirm that the devices you want to filter are using AdGuard Home and that their queries match the expected rules.

## Live statistics

The [production report](https://github.com/westridaz/Unified-DNS/blob/production/STATISTICS.md) shows rule counts by profile, changes since the previous release, and build and source health metrics. For automation, use [statistics.json](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/statistics.json), [build metadata](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/metadata.json), and the [checksum manifest](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/checksums.sha256). Pin downloads to the same [production commit](https://github.com/westridaz/Unified-DNS/commits/production/) when verifying multiple files together.

AdGuard Home may display a different count depending on how it processes rules and combines enabled lists. Scheduled runs can succeed without publishing a new release, so the timestamp in the report is the last publication time.

## Upstream sources

Every production profile uses one enabled HaGeZi feed in Adblock format. The [source registry](config/sources.json) records the feed URLs, enable flags, attribution, and licenses. The [profile configuration](config/profiles.json) defines the feed mappings and shared rules.

| Profile | Feed download | Upstream license |
| --- | --- | --- |
| Light | [HaGeZi Multi Light](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/light.txt) | [GPL-3.0](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/LICENSE) |
| Normal | [HaGeZi Multi Normal](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/multi.txt) | [GPL-3.0](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/LICENSE) |
| Pro | [HaGeZi Multi Pro](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/pro.txt) | [GPL-3.0](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/LICENSE) |
| Ultimate | [HaGeZi Multi Ultimate](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/ultimate.txt) | [GPL-3.0](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/LICENSE) |
| Security | [HaGeZi Threat Intelligence Feeds](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/tif.txt) | [GPL-3.0](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/LICENSE) |

See the [upstream review](docs/upstream-sources.md), [candidate analysis](docs/source-analysis.md), and [multi-source trial](docs/multi-source-trial.md) for evaluated feeds and the evidence behind those evaluations.

## Customization

| File | Effect |
| --- | --- |
| [Blacklist](custom/blacklist.txt) | Adds blocking rules such as `\|\|ads.example.com^` to all five profiles. |
| [Whitelist](custom/whitelist.txt) | Adds AdGuard exceptions such as `@@\|\|allowed.example.com^` to all five profiles. |
| [Exclusions](custom/exclusions.txt) | Removes matching normalized rules during compilation using the Hostlist Compiler’s wildcard syntax. Custom whitelist exceptions survive matching exclusions. |

For a change specific to your own network, use **Filters → Custom filtering rules** in AdGuard Home. For repository changes, follow the [contribution guide](CONTRIBUTING.md#rules-and-sources). In a local checkout, setting a registry entry’s `enabled` flag to `false` omits it from all profiles that reference it. Build-time exclusions still apply.

## Automatic updates

The [production workflow](https://github.com/westridaz/Unified-DNS/actions/workflows/production.yml) is scheduled daily at **00:17, 06:17, 12:17, and 18:17 UTC**. Relevant changes to `main` and manual dispatches also trigger it. GitHub may delay scheduled runs. AdGuard Home fetches releases on its own filter update schedule.

The workflow serializes runs, verifies the previous release, and stages all five profiles before updating the branch. Required source failures, invalid snapshots, and blocking-rule counts below the configured limits stop publication and preserve the previous release. One guarded Git push publishes the full snapshot. If the rules, notices, and release docs are unchanged and both statistics reports are current, the release and its checksums stay as they are. See the [production guide](docs/production.md) for policy, verification, and rollback.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| A site or app stops working | Find the blocked hostname and matching rule in the Query Log. Try a local exception for that hostname or a lighter profile, then [report a false positive](https://github.com/westridaz/Unified-DNS/issues/new?template=false-positive.yml). |
| A domain you expected to be blocked still resolves | Confirm the client uses AdGuard Home, the list is enabled, and its last update succeeded. Check the Query Log for allow rules or cached responses, then [report missed blocking](https://github.com/westridaz/Unified-DNS/issues/new?template=missed-blocking.yml) if needed. |
| A subscription fails to download | Check that the exact subscription URL opens from a network that can reach GitHub, then check connectivity from the AdGuard Home host. Use **Check for updates** after resolving the error. |
| The publication timestamp looks old | Compare the production report with the latest workflow run. A successful unchanged run retains the existing release, and a failed run preserves the last verified one. |

For other questions and safe reporting guidance, see [Support](SUPPORT.md) and the [security policy](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local builds, tests, rule changes, and source proposals. The [issue forms](https://github.com/westridaz/Unified-DNS/issues/new/choose) cover false positives, missed blocking, source suggestions, and bugs.

## Releases

Unified-DNS versions the source project using [Semantic Versioning](https://semver.org/). GitHub Releases identify source versions. Blocklist subscriptions continue to follow the `production` branch and update on its own schedule. See the [changelog](CHANGELOG.md) and [release checklist](docs/release-checklist.md).

## Credits and licensing

Unified-DNS and its custom rules are licensed under the [GNU General Public License v3.0](LICENSE). HaGeZi maintains the upstream [DNS Blocklists](https://github.com/hagezi/dns-blocklists) under [GPL-3.0](https://raw.githubusercontent.com/hagezi/dns-blocklists/main/LICENSE). AdGuard maintains the [GPL-3.0 Hostlist Compiler](https://github.com/AdguardTeam/HostlistCompiler/blob/v3.0.0/LICENSE).

Generated lists retain upstream attribution and license notices. See the [redistribution and corresponding-source requirements](docs/upstream-sources.md#attribution-and-redistribution) before redistributing them.

Brand assets include the [banner](assets/banner.svg), [light logo](assets/logo-light.svg), [dark logo](assets/logo-dark.svg), and [favicon](assets/favicon.svg).
