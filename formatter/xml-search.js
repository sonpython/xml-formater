// In-document search over the rendered tree. Works on a flat index built
// during render ({el: lineElement, text: lowercased searchable text}), so a
// query never re-walks the DOM.
window.xmlfSearch = window.xmlfSearch || (function () {
  let index = [];
  let matches = [];
  let current = -1;

  function setIndex(newIndex) {
    index = newIndex || [];
    clear();
  }

  function clear() {
    for (const m of matches) m.el.classList.remove("xmlf-match", "xmlf-match-current");
    matches = [];
    current = -1;
  }

  // Runs a case-insensitive substring search and marks every matching line.
  // Returns {total, current} for the toolbar counter (current is 1-based).
  function run(query) {
    clear();
    const q = (query || "").trim().toLowerCase();
    if (!q) return { total: 0, current: 0 };
    for (const entry of index) {
      if (entry.text.includes(q)) {
        entry.el.classList.add("xmlf-match");
        matches.push(entry);
      }
    }
    if (matches.length > 0) goTo(0);
    return { total: matches.length, current: matches.length ? 1 : 0 };
  }

  function goTo(i) {
    if (matches.length === 0) return { total: 0, current: 0 };
    if (current >= 0) matches[current].el.classList.remove("xmlf-match-current");
    current = ((i % matches.length) + matches.length) % matches.length;
    const el = matches[current].el;
    expandAncestors(el);
    el.classList.add("xmlf-match-current");
    el.scrollIntoView({ block: "center" });
    return { total: matches.length, current: current + 1 };
  }

  function next() { return goTo(current + 1); }
  function prev() { return goTo(current - 1); }

  // A match hidden inside collapsed nodes must become visible when navigated
  // to, so every collapsed ancestor gets expanded on the way up.
  function expandAncestors(el) {
    let p = el.parentElement;
    while (p && !p.classList.contains("xmlf-tree")) {
      if (p.classList.contains("xmlf-collapsed")) p.classList.remove("xmlf-collapsed");
      p = p.parentElement;
    }
  }

  return { setIndex, run, next, prev, clear };
})();
