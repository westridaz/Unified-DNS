# Standalone Blocklist and Allowlist

Both subscriptions are for AdGuard Home and run independently of provider feeds. Add Blocklist under **Filters → DNS blocklists** and Allowlist under **Filters → DNS allowlists**. Use **Add a custom list** in the respective section.

| Subscription | Production URL | Public inputs |
| --- | --- | --- |
| Blocklist | [blocklist.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/blocklist.txt) | [Edit rules](https://github.com/westridaz/Unified-DNS/edit/main/custom/blocklist.txt) · [Edit source URLs](https://github.com/westridaz/Unified-DNS/edit/main/custom/blocklist-sources.txt) |
| Allowlist | [allowlist.txt](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/lists/allowlist.txt) | [Edit rules](https://github.com/westridaz/Unified-DNS/edit/main/custom/allowlist.txt) · [Edit source URLs](https://github.com/westridaz/Unified-DNS/edit/main/custom/allowlist-sources.txt) |

The URLs become available after the first expanded production publication. **Input files, archived feeds, and published rules are public.** Keep internal hostnames, private URLs, tokens, and credentials out of them.

## Source attribution

The published headers link to [Blocklist attribution](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/attribution/blocklist.txt) and [Allowlist attribution](https://raw.githubusercontent.com/westridaz/Unified-DNS/production/attribution/allowlist.txt). These files list sources, licenses, and upstream comments in their original language. Required notices and unclassified comments remain in the lists. The matching source archive retains exact upstream bytes.

Production verifies each attribution file against its SHA-256 digest in `lists/metadata.json`, which is itself covered by `lists/checksums.sha256`. It publishes attribution with the lists, historical statistics, and source archive in the same commit.

## Syntax

Use one domain or native AdGuard Home DNS rule per line. Blank lines and comments are accepted. A plain domain becomes an exact-host block such as `|example.com^` or an exact-host exception such as `@@|example.com^`. Use native `||example.com^` or `@@||example.com^` when subdomains should match too. Use exceptions only in Allowlist and blocking rules only in Blocklist. Supported native DNS patterns include regex and wildcard rules accepted by Hostlist Compiler. Scoped DNS modifiers `client`, `ctag`, `dnstype`, and `denyallow`, plus `important`, are supported. Rule-disabling and response-rewriting modifiers are rejected.

The compiler normalizes and deduplicates entries and applies [compile-time exclusions](../custom/exclusions.txt) to both lists. Local builds support `npm run compile -- --profile blocklist` and `npm run compile -- --profile allowlist`. Empty standalone lists produce valid zero-rule production files. AdGuard Home v1.0.0 rejects adding comment-only subscriptions, so add them after they contain a rule. An isolated instance accepted both populated feeds and verified exact-host blocking and both plain-domain and native-exception precedence.

## Propose a feed from GitHub Actions

1. Open [**Actions → Add External Source**](https://github.com/westridaz/Unified-DNS/actions/workflows/add-source.yml), select `main`, and enter the public HTTPS feed URL and subscription type. Leave the default operation at **analyze**. The workflow summary reports DNS compatibility, counts by rule shape, duplicate normalized rules, overlap, and detected license and attribution notices.
2. Review the report and the publisher’s grant for the exact feed. Download the `external-source-analysis` JSON artifact for the checksum, diagnostics, and per-subscription overlap. The artifact contains no raw feed rules. A license comment or public response does not itself permit redistribution.
3. For an eligible source, rerun with **prepare-registration-pr**, explicit redistribution approval, publisher name and homepage, attribution, a directly reachable public evidence URL, and a plain-text GPL-3.0 URL whose bytes match the repository’s license. This attests to permission to distribute the compiled output and archive the exact feed. License evidence and publisher fields belong to the public proposal. Keep credentials, private URLs, and secret paths out of every input.
4. Review the draft PR, the analyzed feed checksum, the licensing evidence, and all three file edits. Mark it ready for review only after checking the feed’s scope and attribution. Wait for the required `validate` checks and the repository’s normal approval. Production independently validates and archives the exact bytes it downloads at build time.

**Registration setup:** Create the GitHub Actions environment `external-source-registration`, restrict deployments to the `main` branch, and add an environment secret named `EXTERNAL_SOURCE_PR_TOKEN`. Use a fine-grained PAT restricted to this repository with **Contents: Read and write** and **Pull requests: Read and write**. The token owner needs repository write access. Apply environment reviewers if available. The analysis job uses a read-only GitHub token. The registration credential is scoped to the final branch and PR step. A separate token lets the generated push and PR trigger validation under GitHub’s workflow-recursion rules. Keep branch protection on, including the existing `validate` check. The workflow opens a draft from a dedicated branch.

The analyzer uses the standalone rule grammar and Hostlist Compiler validation. It reports browser-only syntax, cosmetic rules, scripts and scriptlets, and URL-path filters before normalization. It refuses mixtures and wrong-polarity rules for registration. It distinguishes exact hosts, suffix rules, wildcards, and regexes. The duplicate count is repeated valid normalized lines. Overlap compares exact normalized strings and matching literal hostname entries against one verified production snapshot. Hostname overlap ignores rule polarity and inherited suffix coverage. It does not predict AdGuard Home traffic or evaluate arbitrary patterns as URL filters.

## External feeds

List one HTTPS URL per line in the corresponding source file. Each URL requires a matching enabled Adblock registry entry with `standaloneKind` and an exact URL in a preservation policy entry with `allowStandalone: true`, license information, and the reviewed GPL-3.0 text's SHA-256. A policy reference can be a verified publisher commit template or `null` when the exact reviewed input is preserved directly. Review attribution and redistribution rights before adding a URL. See [source preservation](source-preservation.md).

The downloader accepts only credential-free HTTPS URLs with the default port, without queries or fragments. It rejects IP literals, private or special-use IPv4 answers, and redirects. It pins the connection to the checked public IPv4 address and keeps normal TLS hostname verification. IPv6-only feeds are unsupported. Downloads have the existing timeout and size limits. A failed transfer, invalid rule, or missing preservation approval stops the snapshot update. The production archive records the exact downloaded bytes, URL, checksum, attributed license, and all four input files.

## Migrating shared rules

Existing [blacklist](../custom/blacklist.txt) and [whitelist](../custom/whitelist.txt) files continue to feed the same provider profiles. Existing entries are not copied automatically. For a particular AdGuard Home installation, add only the standalone subscriptions you need, and prefer placing each rule in one active source. Moving a block rule out of a shared file affects every provider subscription that formerly carried it. Add and verify the corresponding standalone subscription on affected installations before removing the shared entry. Verify shared exceptions in the Query Log too. A dedicated DNS allowlist can override blocks from a broader set of enabled filters, so moving a provider exception can broaden where it applies. Retain the shared rule if that change is undesirable.

The read-only [OISD verification workflow](../.github/workflows/verify-oisd.yml) compares canonical downloads with a pinned publisher commit on GitHub-hosted runners. It only verifies the inputs. The separate production workflow handles publication.

The [first GitHub-hosted verification run](https://github.com/westridaz/Unified-DNS/actions/runs/46757464611) retrieved all four canonical feeds and matched them byte-for-byte to publisher commit [`a3e262e999ee2ea0a1e49f656c7ce7d0f72f26df`](https://github.com/sjhgvr/oisd/tree/a3e262e999ee2ea0a1e49f656c7ce7d0f72f26df). The comparison applies to the inputs served during that run. The maintainer subsequently approved enabling these profiles subject to the same build-time source checks.

## Preparing an approved feed registration

After reviewing the publisher's redistribution terms and required notices, create a local JSON file with `id`, `kind` (`blocklist` or `allowlist`), `name`, `description`, `url`, `homepage`, `license` (`GPL-3.0`), `licenseUrl`, `licenseFile` (the path to the reviewed license text), `attribution`, and `evidenceUrl` (the public evidence supporting redistribution). Run `npm run propose:feed -- approval.json --confirm-redistribution`.

The command checks URL syntax and hashes the reviewed license text. It prints candidate changes to the registry, preservation policy, and source URL file. Review the evidence and apply the changes together in a pull request. The confirmation records the operator's attestation. Production still verifies the inputs and preserves the exact downloaded bytes. When an immutable publisher reference is available, review it and replace the proposed `null` reference with the appropriate policy.
