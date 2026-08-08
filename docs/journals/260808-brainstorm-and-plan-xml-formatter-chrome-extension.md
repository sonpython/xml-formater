# 2026-08-08 - Brainstorm + plan: XML Formatter Chrome extension

## What happened

- Greenfield session. Brainstormed Chrome extension that formats XML pages on demand.
- User decisions: trigger = click extension icon only (no auto-detect), feature scope = full (search, line numbers, collapse, copy, raw toggle, dark mode), distribution = Chrome Web Store.
- Design approved. Report: `plans/reports/brainstorm-260808-2224-xml-formatter-chrome-extension.md`.
- 5-phase plan created: `plans/260808-2224-xml-formatter-chrome-extension/` (scaffold -> renderer -> toolbar/search -> testing -> store packaging). Tasks hydrated with dependency chain, active plan set.

## Key decisions

- Chose `activeTab` + `scripting` click-to-format over content-script auto-detect (`<all_urls>`) and DNR-redirect viewer. Rationale: minimal permissions, best privacy, fastest store review; accepted trade-off that icon cannot light up on XML pages.
- Vanilla JS/CSS, MV3, no build step (KISS/YAGNI).
- Raw source extraction: `#webkit-xml-viewer-source-xml` hidden div first, `body.textContent` fallback; render with textContent only (XSS guard); event delegation for collapse (perf).

## Friction

- Installed `ck` CLI (3.35.0) has no `plan` command despite skill instructions; plan files hand-authored per canonical template. Works fine, but skill/CLI version mismatch worth knowing for future sessions.

## Next

- Run cook on phase 1 to start implementation.
