// Builds the sticky toolbar and wires its controls to the renderer and search
// modules. Pure DOM, no chrome.* APIs.
window.xmlfToolbar = window.xmlfToolbar || (function () {
  const EXPAND_ALL_CAP = 30000;

  // ctx: { treeEl, rawEl, elementCount, searchIndex, getPrettyXml, showToast }
  function build(ctx) {
    const R = window.xmlfRenderer;
    const S = window.xmlfSearch;
    const h = R.h;
    S.setIndex(ctx.searchIndex);

    const bar = h("div", "xmlf-toolbar");
    const title = h("span", "xmlf-title", "XML Formatter");

    const input = h("input", "xmlf-search-input");
    input.setAttribute("type", "text");
    input.setAttribute("placeholder", "Search tags, attributes, text…");
    const counter = h("span", "xmlf-search-count", "");
    const prevBtn = button(h, "◀", "Previous match (Shift+Enter)");
    const nextBtn = button(h, "▶", "Next match (Enter)");

    const collapseBtn = button(h, "Collapse all", "");
    const expandBtn = button(h, "Expand all", "");
    const copyBtn = button(h, "Copy", "Copy pretty-printed XML");
    const rawBtn = button(h, "Raw", "Toggle raw source view");
    const stats = h("span", "xmlf-stats", ctx.elementCount + " elements");

    function updateCounter(res) {
      counter.textContent = res.total ? res.current + "/" + res.total : (input.value.trim() ? "0/0" : "");
    }

    // Debounced live search keeps huge documents responsive while typing.
    let timer = null;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => { timer = null; updateCounter(S.run(input.value)); }, 150);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        // Flush a pending debounced search first so Enter never navigates a
        // stale match set.
        if (timer) { clearTimeout(timer); timer = null; updateCounter(S.run(input.value)); return; }
        updateCounter(e.shiftKey ? S.prev() : S.next());
      }
      if (e.key === "Escape") { input.value = ""; S.clear(); updateCounter({ total: 0, current: 0 }); }
    });
    prevBtn.addEventListener("click", () => updateCounter(S.prev()));
    nextBtn.addEventListener("click", () => updateCounter(S.next()));

    collapseBtn.addEventListener("click", () => {
      for (const n of ctx.treeEl.querySelectorAll(".xmlf-has-children")) n.classList.add("xmlf-collapsed");
    });
    expandBtn.addEventListener("click", () => {
      if (ctx.elementCount > EXPAND_ALL_CAP) {
        ctx.showToast("Document too large to expand all at once (" + ctx.elementCount + " elements)");
        return;
      }
      for (const n of ctx.treeEl.querySelectorAll(".xmlf-collapsed")) n.classList.remove("xmlf-collapsed");
    });

    copyBtn.addEventListener("click", () => {
      const xml = ctx.getPrettyXml();
      navigator.clipboard.writeText(xml).then(
        () => flash(copyBtn, "Copied"),
        () => { legacyCopy(xml) ? flash(copyBtn, "Copied") : ctx.showToast("Copy failed"); }
      );
    });

    // Sub-toggle between the tree and a <pre> of the raw source; independent
    // from the icon-click toggle that restores the original page.
    rawBtn.addEventListener("click", () => {
      const showingRaw = ctx.rawEl.style.display !== "none";
      ctx.rawEl.style.display = showingRaw ? "none" : "block";
      ctx.treeEl.style.display = showingRaw ? "block" : "none";
      rawBtn.textContent = showingRaw ? "Raw" : "Formatted";
      // Search operates on the tree; while raw source is shown it would mark
      // invisible lines, so disable and clear it.
      input.disabled = !showingRaw;
      if (!showingRaw) { S.clear(); updateCounter({ total: 0, current: 0 }); }
    });

    for (const el of [title, input, counter, prevBtn, nextBtn, collapseBtn, expandBtn, copyBtn, rawBtn, stats]) {
      bar.appendChild(el);
    }
    return bar;
  }

  function button(h, label, tooltip) {
    const b = h("button", "xmlf-btn", label);
    b.setAttribute("type", "button");
    if (tooltip) b.setAttribute("title", tooltip);
    return b;
  }

  function flash(btn, text) {
    const old = btn.textContent;
    btn.textContent = text;
    setTimeout(() => { btn.textContent = old; }, 1200);
  }

  // navigator.clipboard rejects without focus or on some schemes; fall back to
  // the legacy hidden-textarea path.
  function legacyCopy(text) {
    const ta = document.createElementNS("http://www.w3.org/1999/xhtml", "textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.documentElement.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (_e) { ok = false; }
    ta.remove();
    return ok;
  }

  return { build };
})();
