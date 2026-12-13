# Changelog

## 0.3.2 — 2026-12-13

- Fix the Marketplace source link: 0.3.1 was packaged before the repository moved, so
  it pointed at a GitHub repository that no longer exists.
- `repository`, `homepage`, and `bugs` now resolve to github.com/zyscn/pi-for-code.

## 0.3.1 — 2026-12-13

- Point `repository`, `homepage`, and `bugs` at the new GitHub repository, so the Marketplace listing links the source.
- Align the README title and English opening with the published name, "Pi for Code".
- Update the VSIX install filename in both README languages.

## 0.3.0 — 2026-12-13

- Added a full Chinese/English interface. The extension follows the VS Code display language and falls back to English, and the new `pi.language` setting (`auto` / `en` / `zh`) overrides it.
- Localized every user-facing string across the extension host, the webview, the phone remote surface, tool approval prompts, and error messages through one table in `shared/i18n.ts`.
- Localized the manifest: setting descriptions, enum labels, and the phone remote command titles now use `package.nls.json` and `package.nls.zh-cn.json`.
- README is now bilingual with in-page anchors; the Marketplace description is in English.
- Renamed the extension to `pi-for-code` ("Pi for Code"). Earlier names (`pi-for-vscode`, `pi-workspace`, `zyscn-pi-workspace`) were unavailable because they were either already taken or **permanently reserved after a Marketplace Remove**.
- Note: Marketplace name and display name uniqueness cannot be checked ahead of time (unpublished extensions are not searchable), so the upload is the only real availability test.

## 0.2.0 — 2026-11-07

- Added opt-in LAN phone access with QR pairing and the same bundled React UI, desktop theme, Pi process and session.
- Synchronized streaming chat, approvals, models, permissions, file context and session operations; acknowledgements and view-specific replies stay on the originating client.
- Added shared file, diff, log and settings panels; phone session import/export uses browser upload/download.
- Added reconnect handling, private session cookies, origin/host checks and immediate revocation when LAN access stops.
- Added transport, two-client browser and real VS Code controller integration checks.

## 0.1.0 — 2026-10-26

- Replaced the bottom activity marker with an independent three-bar animation aligned with timeline markers, respecting reduced motion.
- Errors use their own red timeline marker and text without an extra border.
- Kept timeline connectors continuous across Markdown margins and expanded details, removing marker outlines that interrupted the line.
- Removed the composer slash button and its menu trigger; typed slash commands remain available.
- Added a distinct session-tree icon, session import/export actions, a clickable session-status popover, and a `/compact` action from the context usage control.

- Resume replaces History in the UI and slash menu; sessions can be moved to the system recycle bin from the Resume list with inline confirmation.
- Sticky per-turn prompt headers and connected timelines for thinking, replies and tools, with distinct completed, running, failed and stopped markers.
- Right-side conversation navigation with one dot per user turn, prompt previews, scroll-position highlighting and keyboard navigation.
- Conversation titles in the header, sidebar view and editor tab; message content without speaker labels.
- Default execution permissions configurable from VS Code settings, with a shortcut in the permission menu; new sessions use the configured default.
- Initial Pi RPC extension with shared sidebar and editor chat.
- Streaming Markdown, thinking blocks, tool output and cancellation.
- Ask, Auto and read-only Plan modes enforced through Pi tool hooks.
- File/image attachments, unsaved selections, model and thinking pickers.
- Workspace session history, auto-resume and edit/write diff previews.
- Session branching like Pi's `/tree`, `/fork` and `/clone`: message actions, a session tree view and slash commands.
- Rewind code to before a message (alone, or together with tree navigation or a fork) from snapshots of Pi's edit/write tools.
- Clicked slash commands run at once; history, model, fork and file pickers open inside the extension instead of VS Code pop-ups.
- Tool results from providers that reuse tool call ids across turns now stay on the right tool card.
- Dark/light/high-contrast themes and keyboard shortcuts.
