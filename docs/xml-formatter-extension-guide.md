# XML Formatter Chrome Extension - Guide

MV3 extension that formats the XML document in the current tab when the user clicks the toolbar icon. Vanilla JS/CSS, no build step, no external dependencies. Permissions: `activeTab`, `scripting` only.

## Layout

```
manifest.json                       MV3 manifest (version drives the zip name)
background.js                       service worker: icon click -> inject CSS once per tab + 4 formatter files
formatter/
  xml-formatter-content.js          entry per click: extract raw XML, parse, mount viewer, toggle/restore
  xml-tree-renderer.js              XML DOM -> collapsible highlighted XHTML tree + pretty-print serializer
  xml-search.js                     flat-index search with next/prev and ancestor auto-expand
  xml-toolbar.js                    sticky toolbar: search, collapse/expand all, copy, Raw toggle
  xml-viewer.css                    namespaced .xmlf- styles, light/dark via prefers-color-scheme
icons/                              generated with ImageMagick (icon-512.png is the master, not shipped)
test-fixtures/                      fixtures + fixture server + e2e suite + screenshot capture (not shipped)
store/                              Web Store listing text, privacy policy, screenshots (not shipped)
build-extension-zip.sh              allowlist zip -> dist/xml-formatter-<version>.zip
```

## Key design points

- Click-to-format only. No auto-detection, so the icon does not light up on XML pages; that is the accepted trade-off for having no host permissions.
- On XML pages the document IS an XML DOM: every viewer element is created with `createElementNS` (XHTML namespace) or CSS/layout would break.
- Raw source comes from Chrome's hidden `#webkit-xml-viewer-source-xml` div, falling back to `document.body.textContent` for XML served as `text/plain`.
- Toggle keeps the original `documentElement` node and swaps it back: restore is exact and instant, at the cost of holding both DOMs in memory.
- All untrusted content reaches the DOM via `textContent`; documents larger than 5MB or 20k elements start collapsed below depth 2.

## Develop and test

- Load unpacked: chrome://extensions -> Developer mode -> Load unpacked -> repo root.
- Automated suite: `node test-fixtures/run-e2e-checks.js` (needs the chrome-devtools skill's Puppeteer; serves fixtures with real XML content types and simulates icon clicks). 24 checks.
- Fixture server alone: `python3 test-fixtures/serve-fixtures.py 8791` then open `http://127.0.0.1:8791/xml/rss-feed.xml`.
- Large samples: `python3 test-fixtures/generate-large-xml.py 6 test-fixtures/large-6mb.xml` (gitignored).

## Publish

1. Bump `version` in manifest.json.
2. `./build-extension-zip.sh` -> verify listing, upload `dist/xml-formatter-<version>.zip`.
3. Listing text and permission justifications: `store/store-listing-description.md`. Privacy policy: `store/privacy-policy.md` (host at a public URL).
