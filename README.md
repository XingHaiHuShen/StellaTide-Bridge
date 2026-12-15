# StellaTide Bridge

[简体中文](README.zh-CN.md) · English　|　[StellaTide](https://github.com/XingHaiHuShen/StellaTide) · [Releases](https://github.com/XingHaiHuShen/StellaTide-Bridge/releases/latest)

See which Codex chat in [Claudian](https://github.com/YishenTu/claudian) needs your attention without leaving the Windows taskbar. Bridge shows custom tab names, approvals and unanswered questions in StellaTide. Viewing the latest reply in Obsidian clears the matching completion or error reminder in StellaTide.

![StellaTide shows the custom tab name Weekly report when you hover over a completed chat](images/stella-claudian-en.png)

## Before you start

- Run **Obsidian 1.13.0 or later** and [StellaTide for Windows](https://github.com/XingHaiHuShen/StellaTide/releases/latest) under the same Windows account.
- Enable Claudian in the target vault and open a **main Codex chat**. Bridge checks internal interfaces as it uses them. We verified the connection with Claudian 2.3.59 and 2.3.60. Side chats, fork previews and temporary sessions are outside its scope.
- [Configure StellaTide's session hooks](https://github.com/XingHaiHuShen/StellaTide/blob/main/docs/ACTIVITY_DOTS.md#first-time-setup). Bridge needs no extra hooks or permission to send messages or approve actions.

**Accounts and cost.** Bridge is free and requires no account or API key of its own. Codex requires its own sign-in and may incur subscription or usage charges. Configure it separately in Claudian. Bridge does not call a model or access sign-in credentials.

## Install and update

### From GitHub

1. In the [latest release](https://github.com/XingHaiHuShen/StellaTide-Bridge/releases/latest), download **[main.js](https://github.com/XingHaiHuShen/StellaTide-Bridge/releases/latest/download/main.js)** and **[manifest.json](https://github.com/XingHaiHuShen/StellaTide-Bridge/releases/latest/download/manifest.json)** from the same release.
2. Create `.obsidian/plugins/stellatide-bridge/` in your vault and put both files directly inside. If your vault uses another configuration folder, substitute it for `.obsidian`.
3. In **Settings → Community plugins**, refresh the list and enable **StellaTide Bridge**. Open **Settings → StellaTide Bridge** and look for **Connected** next to Claudian.

**Upgrading a manual installation** — Disable Bridge, replace only those two files in the existing folder, then enable it again. The plugin ID and folder name are unchanged from 0.3.0. Leave any existing `data.json` in place. Bridge ignores the old read-sync preference.

### From Obsidian

Once **StellaTide Bridge** is listed in **Settings → Community plugins → Browse**, you can install and enable it there. For an existing installation, try **Check for updates** first and choose **Update** next to Bridge if offered. StellaTide and Bridge have separate releases. The Windows updater updates only StellaTide.

## Try it out

Let a Codex task finish in the background. Hover over the green dot or `+N` in StellaTide, then open the corresponding chat in Obsidian. After the latest reply loads and finishes saving, only that turn's reminder should disappear.

| In Claudian | In StellaTide |
| --- | --- |
| A request needs approval | A purple dot takes priority over unanswered questions. Handle the request in Claudian. |
| A question remains | The dot stays cyan until you answer the last question. A running task then returns to a pulsing blue dot. |
| The turn finishes or fails | Green means completed and red means failed. A visible reply can count as viewed when it finishes. |
| You rename a tab | Move the pointer away and hover again to see the new label. |

**Names.** For confirmed Claudian chats, the open tab's custom label takes priority, followed by the saved Claudian title, the Codex title and the session number. Conflicting labels or titles fall back to the next reliable source. Hovering never opens a chat, renames it or acknowledges a reply.

**Read status.** Bridge matches the native thread, turn and outcome. It can recognize a successful reply after a reload. For a failure it needs to have observed the live turn. Claudian handles Codex's own unread badge separately and can update it for the latest successful reply. If the turn failed, check it in Codex. Bridge never changes Codex read state.

## Troubleshooting

Open **Settings → StellaTide Bridge**. A healthy connection takes one row. If a check fails, Bridge shows the affected feature, cause, suggested action and interface name. The details disappear after recovery.

| Connection status | What to check |
| --- | --- |
| Connected | Interfaces checked so far are working. Check separately that StellaTide is running. Title checks run only on hover. |
| Disconnected | Install and enable Claudian in this vault. |
| Partially available | Follow the advice below the status. A failed custom label lookup can still leave saved titles, receipts and waits available. Hover over the same open chat to retry a title lookup. |
| Incompatible interface | A required interface is missing or changed. Check for Obsidian, Claudian or Bridge updates as indicated. |
| Temporarily unavailable | Check the Windows environment, disk space and file permissions. Bridge retries transient failures automatically. |

**Still seeing a reminder?** Replies on screen when Bridge loads are treated as history. Switch away and back, leave the chat visible in the foreground and let it finish loading and saving. A very fast failure can leave a red dot until Codex reports it read or the same chat starts another turn.

**Reporting a problem?** Include the versions, connection status, affected feature and interface name in a [bug report](https://github.com/XingHaiHuShen/StellaTide-Bridge/issues). Keep titles, personal paths, identifiers, raw logs and chat content private.

## Local data and removal

Bridge makes no network requests and collects no telemetry. It reads status and message metadata in memory. It never saves prompts, chat text, credentials or command output.

- **Outside the vault**, Bridge writes one file per vault under `%LOCALAPPDATA%\StellaTide\bridge-v1`. The separate Windows app uses it to match reminders across restarts. It contains up to 256 read-receipt hashes and 64 temporary waits with thread and turn IDs, flags and times. Waits expire after eight seconds without a heartbeat.
- **On hover**, a local Windows named pipe returns titles for matching chats requested by StellaTide. Titles stay out of the files. StellaTide releases them when the popup closes.

Disable or uninstall **StellaTide Bridge** under **Community plugins** to stop the integration. To erase the shared local records for all vaults, disable Bridge in all of them first, then remove only the `bridge-v1` folder described above. This leaves your notes, hooks and Codex read state intact.

## Build and license

With a current Node.js 24 release, run `npm ci` and `npm run check`. The production command `npm run build` creates `main.js` at the repository root. Install it alongside `manifest.json`. There are no third-party npm dependencies.

[Maintenance and releases](docs/MAINTENANCE.md) · [MIT license](LICENSE) · [Original integration](https://github.com/XingHaiHuShen/StellaTide/tree/v1.2.1/integrations/obsidian)

StellaTide Bridge is an independent community project. It is unaffiliated with Obsidian, OpenAI and the Claudian team.
