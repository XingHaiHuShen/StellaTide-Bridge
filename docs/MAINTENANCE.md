# Maintaining StellaTide Bridge

## Build and test

Use a current Node.js 24 release on Windows. Run these commands from the repository root.

```sh
npm ci --offline --ignore-scripts --no-audit --no-fund
npm run check
```

`npm test` runs the [fixtures](../tests). `npm run build` inlines the three local modules into the root `main.js`. Obsidian supplies its own API and the Node built-ins. The [build](../build.js) normalizes line endings because Windows checkouts and other systems can otherwise produce different bytes. Keep generated output out of Git.

[CI](../.github/workflows/ci.yml) runs all tests on Windows, including the named pipe, and saves the two installable files. Linux runs the portable tests and compares its build byte for byte. A successful Linux build does not establish desktop support outside Windows.

## Source and failure boundaries

| Module | Responsibility | Regression to preserve |
| --- | --- | --- |
| [main.js](../src/main.js) | Plugin lifecycle, refresh scheduling, connection status and localized diagnostics | Replacing Claudian must detach old observers. Keep exception text, file paths, thread IDs and titles out of Settings. A failed write must leave pending receipts available for retry. |
| [claudian.js](../src/claudian.js) | Match a main Codex chat to its native thread and turn, detect visits and pending interactions, resolve hover titles | Verify current bindings, root identity and cancellation. Missing fields can make a connection look healthy while results are lost. Isolate failures across views. Only on-demand lookups may access titles. |
| [transport.js](../src/transport.js) | Atomic per-vault snapshots, bounded receipts and wait heartbeats | Preserve receipts across restarts. Expire old waits independently and match approvals to the exact turn. |
| [titles.js](../src/titles.js) | Bounded, one-request Windows named pipe connections | Reject malformed requests. Retry a failed listener separately and cancel retries on unload. |

An empty session pool, an unattached view and a hydrated chat without a live execution snapshot can all be normal. Opening Settings never loads chats. A live binding can disappear before a completed background reply becomes visible. Retain its verified native ID even if Claudian renumbers the local bubble. A failed turn still needs live evidence. An interrupted, ambiguous or cancelled run cannot clear a reminder.

Bridge 0.3.0 removed the native read writer and its switch after [Claudian added read synchronization](https://github.com/YishenTu/claudian/pull/2417). A second writer could race a new turn or a manual unread mark. A stale Codex sidebar alone is insufficient evidence of a Bridge failure. The [original release](https://github.com/XingHaiHuShen/StellaTide/tree/v1.2.1/integrations/obsidian) contains the pre-split history.

## Interoperability

The [Windows reader contract](https://github.com/XingHaiHuShen/StellaTide/blob/main/docs/ARCHITECTURE.md#bridge-protocol) is independent of both release numbers. Both processes run under the same Windows user. Hashes use SHA-256 over UTF-8, encoded as lowercase hex.

- **Snapshot v1.** The vault key is the first 16 hex characters of the hash of the Obsidian app ID, with the vault path as a fallback. Replace `%LOCALAPPDATA%\StellaTide\bridge-v1\<vaultKey>.json` atomically. Hash each receipt over the thread ID, turn ID and outcome (`completed` or `failed`) separated by LF. Keep at most 256 receipts and 64 temporary waits. Refresh live waits about every two seconds. At eight seconds the reader disregards stale waits and still accepts receipts.
- **Title pipe v1.** Use `StellaTide.Titles.v1.<vaultKey>`. Prefix each UTF-8 JSON frame with a four-byte little-endian length. For each hover the widget sends `{nonce, keys}` with at most 100 digests of the nonce, LF and a known thread ID. Return only matching `[key, title]` pairs. Limit requests to 8 KiB, replies to 64 KiB and titles to 128 code points. Keep titles out of the snapshot.

When either protocol changes, pair the Node writer and pipe with the Windows readers using synthetic data, an isolated directory and a random vault key. Test each side against the last released peer as well as both current builds. Check exact success and failure receipts, waits before and after expiry, title changes on successive hovers and fallback when Bridge is absent.

## Live verification

Use a test vault. Keep the same installation directory when testing upgrades.

1. Follow the [installation guide](../README.md#install-and-update). Check the connection with no chats open. Exercise features separately because some checks run only on demand.
2. Complete a background task, revisit its chat and verify that only its reminder clears. Check a failed turn separately. Opening old history on plugin load should leave it alone.
3. Check an approval and a question. Resolve one while the other remains. Rename an open tab and hover twice. Close it and check the saved title or session number.
4. Use fixtures for missing interfaces, simultaneous faults and recovery in both languages. Confirm an unaffected chat keeps working. Stop the plugin and check that waits expire and observers stop.

## Release

1. Set the next `X.Y.Z` version in [manifest.json](../manifest.json), [package.json](../package.json) and the lockfile. Keep `isDesktopOnly` enabled. Revisit [versions.json](https://docs.obsidian.md/versions) when changing the minimum Obsidian version.
2. Verify the intended commit on `main` has passed both jobs in a push run. Compare the two files in its `stellatide-bridge` artifact with a fresh local build. Confirm release approval and an unused tag.
3. Create an annotated tag matching the manifest exactly, without a `v` prefix. Publish a stable GitHub release with Simplified Chinese and English notes and the separate `main.js` and `manifest.json` assets. The plugin has no stylesheet.
4. Verify public download URLs, file hashes and the tag's commit. Use a higher version for corrections. The first [community submission](https://docs.obsidian.md/plugins/releasing/submit-plugin) uses the repository URL. Check subsequent scans in the [community dashboard](https://docs.obsidian.md/community-directory/manage-entry).

The maintainer handles directory ownership, policy acceptance and ongoing support. Follow the [developer policies](https://docs.obsidian.md/community-directory/developer-policies). Updates are managed by Obsidian or by the user. Keep the plugin free of self-update code.
