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
