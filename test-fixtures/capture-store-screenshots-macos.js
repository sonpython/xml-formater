#!/usr/bin/env node
// Store screenshot capture for environments where Chrome's CDP screenshot
// command hangs: drives a headed Chrome window and captures its content area
// with macOS `screencapture`, then normalizes to 1280x800 with ImageMagick.
// Usage: node capture-store-screenshots-macos.js
const { createRequire } = require("module");
const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const skillRequire = createRequire("/Users/michaelphan/.claude/skills/chrome-devtools/scripts/index.js");
const puppeteer = skillRequire("puppeteer");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "store", "screenshots");
const PORT = 8797;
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

// Captures the browser's inner content area via the OS, immune to CDP issues.
async function grab(page, name) {
  const r = await page.evaluate(() => ({
    x: window.screenX,
    y: window.screenY + (window.outerHeight - window.innerHeight),
    w: window.innerWidth,
    h: window.innerHeight
  }));
  const tmp = path.join(OUT, name + ".raw.png");
  const out = path.join(OUT, name + ".png");
  execFileSync("screencapture", ["-x", "-R", `${r.x},${r.y},${r.w},${r.h}`, tmp]);
  // Retina captures come back at 2x; normalize to the store's 1280x800.
  execFileSync("magick", [tmp, "-resize", "1280x800!", out]);
  fs.unlinkSync(tmp);
  console.log("captured", out);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = spawn("python3", [path.join(__dirname, "serve-fixtures.py"), String(PORT)]);
  await new Promise((r) => setTimeout(r, 700));
  const browser = await puppeteer.launch({
    headless: false,
    args: ["--window-position=40,40", "--window-size=1280,900"],
    defaultViewport: { width: 1280, height: 800 }
  });
  const page = (await browser.pages())[0] || (await browser.newPage());

  try {
    await page.goto(`http://127.0.0.1:${PORT}/plain/rss-feed.xml`, { waitUntil: "load" });
    await format(page);
    await new Promise((r) => setTimeout(r, 500));
    await grab(page, "screenshot-1-formatted-light");

    await page.evaluate(() => {
      const input = document.querySelector(".xmlf-search-input");
      input.value = "post";
      window.xmlfSearch.run("post");
    });
    await new Promise((r) => setTimeout(r, 300));
    await grab(page, "screenshot-2-search");

    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
    await page.goto(`http://127.0.0.1:${PORT}/plain/cdata-comments-pi.xml`, { waitUntil: "load" });
    await format(page);
    await new Promise((r) => setTimeout(r, 500));
    await grab(page, "screenshot-3-dark-mode");
  } finally {
    await browser.close();
    server.kill();
  }
})();
