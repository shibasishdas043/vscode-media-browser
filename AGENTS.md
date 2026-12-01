# Repository Agent Instructions

These instructions apply to **all AI models, coding assistants, and automated subagents** working in this repository.

## Git & GitHub Policy (Mandatory)

- **Never automatically `git commit` or `git push`** changes to the GitHub repository unless the user **explicitly asks** to commit and/or push in the current request.
- Do not amend, rebase, force-push, reset history, change remotes, or push tags unless explicitly instructed by the user.
- Making local file edits, running builds, running tests, and inspecting `git status` / `git diff` are allowed; staging, committing, and pushing to GitHub require direct user permission each time.

## Packaging & Release Hygiene

- **Always keep only the latest `.vsix` package** in the repository root. Use `npm run package` ([scripts/package-vsix.js](scripts/package-vsix.js)) so older `.vsix` builds are automatically removed after creating the current version.
- Never force-add `.vsix`, `dist/`, `node_modules/`, caches, or local secrets (keep them excluded via [.gitignore](.gitignore)).
- When the user asks to install a new version locally, install the generated `.vsix` into both VS Code (`code --install-extension <file>.vsix --force`) and Antigravity IDE (`antigravity-ide.cmd --install-extension <file>.vsix --force`), then verify with `--list-extensions --show-versions`.

## Verification Before Reporting Completion

Run and confirm passing results after code changes:

```bash
npx tsc --noEmit
npm run build
npm test
```

## Architecture Guardrails

- Keep grid, list, tile, and content views virtualized via `src/webview/hooks/useVirtualizer.ts`.
- Keep image decoding off the UI thread (`src/webview/workers/thumbnailWorker.ts`) with LRU disk caching (`src/services/thumbnailCache.ts`) and viewport-first sequential reveal (`src/webview/utils/thumbnailManager.ts`).
- Preserve active-root anchoring in `SubfolderStrip` (`src/webview/components/SubfolderStrip.tsx`) and Backward history clamping in `src/webview/utils/folderHistory.ts` (opening a root resets history so Backward stops at the active root).
- Keep the Quick Navigation drawer open across folder navigation (`src/views/mediaBrowserPanel.ts`, `src/webview/components/SubfolderDrawer.tsx`) unless explicitly closed by the user.
