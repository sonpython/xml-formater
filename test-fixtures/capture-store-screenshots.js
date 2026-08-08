#!/usr/bin/env node
// Captures 1280x800 Chrome Web Store screenshots of the formatted viewer.
// Usage: node capture-store-screenshots.js
const { createRequire } = require("module");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const skillRequire = createRequire("/Users/michaelphan/.claude/skills/chrome-devtools/scripts/index.js");
const puppeteer = skillRequire("puppeteer");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "store", "screenshots");
const PORT = 8792;
const FILES = [
  "formatter/xml-tree-renderer.js",
  "formatter/xml-search.js",
  "formatter/xml-toolbar.js",
  "formatter/xml-formatter-content.js"
].map((f) => fs.readFileSync(path.join(ROOT, f), "utf8"));
const CSS = fs.readFileSync(path.join(ROOT, "formatter/xml-viewer.css"), "utf8");

async function format(page) {
  for (const src of FILES) await page.evaluate(src);
  await page.evaluate((css) => {
    const s = document.createElementNS("http://www.w3.org/1999/xhtml", "style");
    s.textContent = css;
    document.documentElement.appendChild(s);
  }, CSS);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = spawn("python3", [path.join(__dirname, "serve-fixtures.py"), String(PORT)]);
  await new Promise((r) => setTimeout(r, 700));
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  try {
    // Fixtures load via /plain/ (an HTML document): Chrome's screenshot CDP
    // command times out on XML documents, and the viewer output is identical
    // since the formatter builds the same XHTML tree on both paths.
    // 1. Light mode, RSS feed formatted
    await page.goto(`http://127.0.0.1:${PORT}/plain/rss-feed.xml`, { waitUntil: "load" });
    await format(page);
    await page.screenshot({ path: path.join(OUT, "screenshot-1-formatted-light.png") });

    // 2. Search in action
    await page.evaluate(() => {
      document.querySelector(".xmlf-search-input").value = "post";
      window.xmlfSearch.run("post");
    });
    await page.screenshot({ path: path.join(OUT, "screenshot-2-search.png") });

    // 3. Dark mode, node types showcase
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
    await page.goto(`http://127.0.0.1:${PORT}/plain/cdata-comments-pi.xml`, { waitUntil: "load" });
    await format(page);
    await page.screenshot({ path: path.join(OUT, "screenshot-3-dark-mode.png") });
    console.log("screenshots written to", OUT);
  } finally {
    await browser.close();
    server.kill();
  }
})();
