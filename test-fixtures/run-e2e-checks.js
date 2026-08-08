#!/usr/bin/env node
// End-to-end checks: serves fixtures with real XML content types, then injects
// the formatter files into each page (mirroring chrome.scripting.executeScript,
// which the formatter never depends on chrome.* APIs for) and asserts behavior.
// Usage: node run-e2e-checks.js
const { createRequire } = require("module");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const skillRequire = createRequire("/Users/michaelphan/.claude/skills/chrome-devtools/scripts/index.js");
const puppeteer = skillRequire("puppeteer");

const ROOT = path.resolve(__dirname, "..");
const PORT = 8791;
const BASE = `http://127.0.0.1:${PORT}`;
const FILES = [
  "formatter/xml-tree-renderer.js",
  "formatter/xml-search.js",
  "formatter/xml-toolbar.js"
].map((f) => fs.readFileSync(path.join(ROOT, f), "utf8"));
const CONTENT_SCRIPT = fs.readFileSync(path.join(ROOT, "formatter/xml-formatter-content.js"), "utf8");
const CSS = fs.readFileSync(path.join(ROOT, "formatter/xml-viewer.css"), "utf8");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.log(`  FAIL ${name}${detail ? " :: " + detail : ""}`); }
}

// Runs the content entry script once (each run toggles, like an icon click),
// then re-attaches CSS since insertCSS in the real extension survives the
// documentElement swap while a test <style> node does not.
async function clickIcon(page) {
  for (const src of FILES) await page.evaluate(src);
  const start = Date.now();
  await page.evaluate(CONTENT_SCRIPT);
  const ms = Date.now() - start;
  await page.evaluate((css) => {
    const NS = "http://www.w3.org/1999/xhtml";
    if (!document.getElementById("xmlf-test-style")) {
      const s = document.createElementNS(NS, "style");
      s.setAttribute("id", "xmlf-test-style");
      s.textContent = css;
      document.documentElement.appendChild(s);
    }
  }, CSS);
  return ms;
}

(async () => {
  const server = spawn("python3", [path.join(__dirname, "serve-fixtures.py"), String(PORT)]);
  await new Promise((r) => setTimeout(r, 700));
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
  const count = (sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel);

  try {
    // 1. RSS via application/xml: render, search, pretty-print, toggle cycle
    console.log("rss-feed (application/xml)");
    await page.goto(`${BASE}/xml/rss-feed.xml`, { waitUntil: "load" });
    await clickIcon(page);
    check("tree rendered", await has(".xmlf-tree"));
    check("toolbar rendered", await has(".xmlf-toolbar"));
    check("attributes highlighted", (await count(".xmlf-attr-name")) > 0);
    const search = await page.evaluate(() => window.xmlfSearch.run("atom"));
    check("search finds matches", search.total > 0, JSON.stringify(search));
    check("current match marked", await has(".xmlf-match-current"));
    const pretty = await page.evaluate(() => {
      const raw = document.querySelector(".xmlf-raw").textContent;
      const doc = new DOMParser().parseFromString(raw, "application/xml");
      const out = window.xmlfRenderer.prettyPrintXml(doc, raw);
      return { reparses: !new DOMParser().parseFromString(out, "application/xml").querySelector("parsererror"),
               hasItem: out.includes("<item>") };
    });
    check("pretty-print reparses as valid XML", pretty.reparses);
    check("pretty-print keeps structure", pretty.hasItem);
    await clickIcon(page); // restore
    check("toggle restores original page", !(await has(".xmlf-tree")));
    await clickIcon(page); // back to formatted
    check("second toggle re-formats", await has(".xmlf-tree"));

    // 2. Sitemap via text/xml: default namespace document renders
    console.log("sitemap (text/xml)");
    await page.goto(`${BASE}/textxml/sitemap.xml`, { waitUntil: "load" });
    await clickIcon(page);
    check("tree rendered", await has(".xmlf-tree"));
    check("line numbers via gutter lines", (await count(".xmlf-line")) > 5);

    // 3. SOAP: namespace prefixes get their own class
    console.log("soap-envelope (application/xml)");
    await page.goto(`${BASE}/xml/soap-envelope.xml`, { waitUntil: "load" });
    await clickIcon(page);
    check("namespace prefixes highlighted", (await count(".xmlf-ns")) > 0);

    // 4. CDATA / comments / processing instructions
    console.log("cdata-comments-pi (application/xml)");
    await page.goto(`${BASE}/xml/cdata-comments-pi.xml`, { waitUntil: "load" });
    await clickIcon(page);
    check("cdata rendered", await has(".xmlf-cdata"));
    check("comment rendered", await has(".xmlf-comment"));
    check("processing instruction rendered", await has(".xmlf-pi"));
    check("collapse toggles children", await page.evaluate(() => {
      const node = document.querySelector(".xmlf-has-children");
      node.classList.add("xmlf-collapsed");
      const hidden = getComputedStyle(node.querySelector(".xmlf-children")).display === "none";
      node.classList.remove("xmlf-collapsed");
      return hidden;
    }));

    // 5. text/plain fallback extraction path
    console.log("rss-feed (text/plain fallback)");
    await page.goto(`${BASE}/plain/rss-feed.xml`, { waitUntil: "load" });
    await clickIcon(page);
    check("tree rendered from plain text", await has(".xmlf-tree"));

    // 6. Invalid XML: non-destructive toast, page untouched
    console.log("invalid-broken (application/xml)");
    await page.goto(`${BASE}/xml/invalid-broken.xml`, { waitUntil: "load" });
    await clickIcon(page);
    check("no viewer mounted", !(await has(".xmlf-tree")));
    check("error toast shown", await has(".xmlf-toast"));

    // 7. XSLT-referencing document still formats from hidden source
    console.log("xslt-styled (application/xml)");
    await page.goto(`${BASE}/xml/xslt-styled.xml`, { waitUntil: "load" });
    await clickIcon(page);
    check("tree rendered despite xml-stylesheet PI", await has(".xmlf-tree"));

    // 8. XML page without Chrome's viewer source div (seen in the wild on
    // large single-line sitemaps): XMLSerializer fallback must kick in.
    console.log("no-source-div fallback (application/xml)");
    await page.goto(`${BASE}/xml/sitemap.xml`, { waitUntil: "load" });
    await page.evaluate(() => document.getElementById("webkit-xml-viewer-source-xml")?.remove());
    await clickIcon(page);
    check("tree rendered via document serialization", await has(".xmlf-tree"));

    // 9. Performance: 1MB under 1s; 6MB auto-collapses with notice
    console.log("performance");
    const gen = (mb, name) => new Promise((res, rej) => {
      const p = spawn("python3", [path.join(__dirname, "generate-large-xml.py"), String(mb), path.join(__dirname, name)]);
      p.on("exit", (c) => (c === 0 ? res() : rej(new Error("generator failed"))));
    });
    await gen(1, "large-1mb.xml");
    await gen(6, "large-6mb.xml");
    await page.goto(`${BASE}/xml/large-1mb.xml`, { waitUntil: "load" });
    const ms1 = await clickIcon(page);
    check(`1MB renders under 1s (${ms1}ms)`, ms1 < 1000);
    await page.goto(`${BASE}/xml/large-6mb.xml`, { waitUntil: "load" });
    const ms6 = await clickIcon(page);
    check(`6MB renders (${ms6}ms)`, await has(".xmlf-tree"));
    check("6MB shows auto-collapse notice", await has(".xmlf-notice"));
    check("6MB has collapsed nodes", (await count(".xmlf-collapsed")) > 0);
  } finally {
    await browser.close();
    server.kill();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
