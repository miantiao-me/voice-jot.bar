# Voice Jot

- Run `pnpm install`, `pnpm check`, `pnpm test`, and `pnpm build` here with the Node.js and pnpm versions declared by this project.
- The build writes the importable bundle to `dist/voice-jot.bar`. Validate it in Metrix.Bar before publishing and track the rebuilt `.bar` in this project's Git repository with its source.
- Use English for default documentation and UI text. Keep `README.zh-CN.md` and Simplified Chinese UI text current.
- Keep `README.md` and `README.zh-CN.md` focused on end users (what the dashboard can do, previews, installation and setup, settings, privacy and permissions, and license). Keep development commands and internal implementation details in `AGENTS.md` and `DESIGN.md`.
- Set `homepage` in both the `.bar` manifest and `package.json` to the dashboard's GitHub repository URL, and set the GitHub repository Website URL to `https://metrix.bar`.
- For README preview screenshots in `docs/`, prioritize supported visible UI surfaces (panel, notch, large widget, and other visible UI such as `tray.content`), ordered by rendered area (`width × height`) descending. Render 2x lossless WebP images from isolated mock fixtures in both English and Simplified Chinese, using `<picture>` light/dark sources for theme-aware surfaces and a single dark image for `notch`.
- Keep the original dashboard ID `dictation`, settings keys and stored data compatible with existing installs. See [DESIGN.md](DESIGN.md) for expected behavior.
- Keep development and runtime dependencies local to this project. Keep credentials and development output out of Git.
- License project code under Apache-2.0 and retain third-party notices.

## Runtime and verification

- Keep the pinned esm.sh imports external. Check the Emscripten factory path against the published Sherpaw package when upgrading. Load Wasm via the verified binary and reuse one module across streams.
- Keep model revision, paths, byte lengths and SHA-256 digests together in `src/assets-sources.ts`. Verify 206 ranges, mirror fallback and cross-language cache reuse. The host caps Web Crypto inputs at 32 MiB, so the combined model uses hash-wasm.
- Use a host with microphone and text insertion permissions and the 65,536-entry compute table limit. Verify `registerHoldShortcut` with press, repeat and release in an isolated text field. Check early release during microphone startup and manual recording in the panel. Test refusal after a focus change, cancellation and locked sessions. Use a local simulated completion stream and public audio for integration checks.
- Exercise enabled, denied and restored macOS Accessibility access independently from the dashboard text grant. Check WebKit, Chromium and Electron in isolated fixtures. Never write into a live conversation or capture transcript contents in diagnostics.
- Test history limits 0, 100 and 500. Mock the AI provider for suggestions and correction. Verify the confirmation boundary, cancellation, candidate filtering and local weight reset after history removal.
- Keep the pinned pinyin-pro import, test alias and development dependency in sync. Test homophones and near spellings locally, with unrelated terms, disabled groups and the other task’s instructions excluded from the request.
- Preserve legacy preset data when changing the catalog. Only expand intact groups on upgrade. Keep custom names, edits, enabled flags and deletions across restarts.
