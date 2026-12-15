# Working on StellaTide Bridge

Read [the guide](README.md) and [maintenance notes](docs/MAINTENANCE.md) before changing the affected source and tests. This repository owns the optional Obsidian plugin. The Windows reader lives in [StellaTide](https://github.com/XingHaiHuShen/StellaTide). Each project builds and ships independently.

- Keep the plugin ID `stellatide-bridge` and the local protocol stable. Check both peers before changing a file or pipe format. Discuss changes to user interaction, data access, architecture, dependencies or distribution with the maintainer first.
- Check Claudian capabilities at the point of use. Avoid activating a tab, loading a chat or acknowledging a reply to diagnose compatibility. Keep native Codex read synchronization with Claudian.
- Keep diagnostics local. Use fixed interface names and synthetic fixtures. Keep vault paths, chat data, identifiers, credentials and raw errors out of public material.
- Work on source under `src/`. Run the affected Node tests first, then `npm run check` on Windows. Review the resulting diff. Label live checks and simulations separately. Keep both user guides aligned.
- Preserve existing edits and installed plugins. Only update a real vault when requested. Avoid interrupting active conversations. Never overwrite the existing settings file during an update.
- Commit, push, tag, release or submit to the community directory only when the maintainer requests it. Verify CI for the exact main commit before release. Never move or reuse a release tag.
