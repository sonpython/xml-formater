// Renders a parsed XML DOM into a collapsible, highlighted tree.
// Attached to window so repeated chrome.scripting.executeScript runs (one per
// icon click) never redeclare top-level bindings.
window.xmlfRenderer = window.xmlfRenderer || (function () {
  const XHTML_NS = "http://www.w3.org/1999/xhtml";

  // XML pages keep an XML document, where document.createElement() would make
  // namespace-less elements without HTML semantics. Explicit XHTML namespace
  // keeps CSS and layout behaving like a normal HTML page.
  function h(tag, className, text) {
    const el = document.createElementNS(XHTML_NS, tag);
    if (className) el.setAttribute("class", className);
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function appendSpans(lineEl, parts) {
    for (const [cls, text] of parts) lineEl.appendChild(h("span", cls, text));
  }

  // Tag names keep their namespace prefix; the prefix gets its own class.
  function tagNameParts(name) {
    const i = name.indexOf(":");
    if (i === -1) return [["xmlf-tag", name]];
    return [["xmlf-ns", name.slice(0, i + 1)], ["xmlf-tag", name.slice(i + 1)]];
  }

  function attrParts(el) {
    const parts = [];
    for (const a of el.attributes) {
      parts.push(["xmlf-sp", " "], ["xmlf-attr-name", a.name],
        ["xmlf-punct", '="'], ["xmlf-attr-value", a.value], ["xmlf-punct", '"']);
    }
    return parts;
  }

  function isIgnorableText(node) {
    return node.nodeType === Node.TEXT_NODE && node.textContent.trim() === "";
  }

  function renderableChildren(node) {
    return Array.from(node.childNodes).filter((c) => !isIgnorableText(c));
  }

  // ctx: { searchIndex: [{el, text}], autoCollapseDepth: number|null }
  function walk(node, container, depth, ctx) {
    const kids = renderableChildren(node);
    for (const child of kids) {
      switch (child.nodeType) {
        case Node.ELEMENT_NODE:
          renderElement(child, container, depth, ctx);
          break;
        case Node.TEXT_NODE:
          addLine(container, ctx, child.textContent.trim(), [["xmlf-text", child.textContent.trim()]]);
          break;
        case Node.CDATA_SECTION_NODE:
          addLine(container, ctx, child.textContent,
            [["xmlf-cdata-mark", "<![CDATA["], ["xmlf-cdata", child.textContent], ["xmlf-cdata-mark", "]]>"]]);
          break;
        case Node.COMMENT_NODE:
          addLine(container, ctx, child.textContent,
            [["xmlf-comment", "<!--" + child.textContent + "-->"]]);
          break;
        case Node.PROCESSING_INSTRUCTION_NODE:
          addLine(container, ctx, child.target + " " + child.data,
            [["xmlf-pi", "<?" + child.target + " " + child.data + "?>"]]);
          break;
        case Node.DOCUMENT_TYPE_NODE:
          addLine(container, ctx, child.name, [["xmlf-pi", doctypeText(child)]]);
          break;
      }
    }
  }

  function addLine(container, ctx, searchText, parts) {
    const lineEl = h("div", "xmlf-line");
    appendSpans(lineEl, parts);
    container.appendChild(lineEl);
    ctx.searchIndex.push({ el: lineEl, text: searchText.toLowerCase() });
    return lineEl;
  }

  function searchTextOf(el) {
    let t = el.nodeName;
    for (const a of el.attributes) t += " " + a.name + " " + a.value;
    return t;
  }

  function renderElement(el, container, depth, ctx) {
    const kids = renderableChildren(el);
    const openParts = [["xmlf-punct", "<"], ...tagNameParts(el.nodeName), ...attrParts(el)];

    // Leaf without children renders as a self-closing tag.
    if (kids.length === 0) {
      addLine(container, ctx, searchTextOf(el), [...openParts, ["xmlf-punct", "/>"]]);
      return;
    }

    // Single short text child collapses onto one line: <tag>text</tag>.
    // Halves the row count for leaf-heavy documents like RSS feeds.
    if (kids.length === 1 && kids[0].nodeType === Node.TEXT_NODE && kids[0].textContent.length <= 120) {
      const text = kids[0].textContent.trim();
      addLine(container, ctx, searchTextOf(el) + " " + text,
        [...openParts, ["xmlf-punct", ">"], ["xmlf-text", text],
         ["xmlf-punct", "</"], ...tagNameParts(el.nodeName), ["xmlf-punct", ">"]]);
      return;
    }

    const nodeEl = h("div", "xmlf-node xmlf-has-children");
    const openLine = h("div", "xmlf-line");
    openLine.appendChild(h("span", "xmlf-caret"));
    appendSpans(openLine, [...openParts, ["xmlf-punct", ">"]]);
    // Shown only while collapsed: "… N </tag>" summary on the open line.
    const hint = h("span", "xmlf-collapsed-hint");
    appendSpans(hint, [["xmlf-punct", " … "], ["xmlf-count", String(kids.length)],
      ["xmlf-punct", " </"], ...tagNameParts(el.nodeName), ["xmlf-punct", ">"]]);
    openLine.appendChild(hint);
    nodeEl.appendChild(openLine);
    ctx.searchIndex.push({ el: openLine, text: searchTextOf(el).toLowerCase() });

    const childrenEl = h("div", "xmlf-children");
    walk(el, childrenEl, depth + 1, ctx);
    nodeEl.appendChild(childrenEl);

    const closeLine = h("div", "xmlf-line xmlf-close-line");
    appendSpans(closeLine, [["xmlf-punct", "</"], ...tagNameParts(el.nodeName), ["xmlf-punct", ">"]]);
    nodeEl.appendChild(closeLine);

    if (ctx.autoCollapseDepth !== null && depth >= ctx.autoCollapseDepth) {
      nodeEl.classList.add("xmlf-collapsed");
    }
    container.appendChild(nodeEl);
  }

  // Thresholds past which the tree starts auto-collapsed to stay responsive.
  const BIG_RAW_BYTES = 5 * 1024 * 1024;
  const BIG_ELEMENT_COUNT = 20000;

  function renderXmlTree(xmlDoc, rawXml) {
    const elementCount = xmlDoc.getElementsByTagName("*").length;
    const big = rawXml.length > BIG_RAW_BYTES || elementCount > BIG_ELEMENT_COUNT;
    const ctx = { searchIndex: [], autoCollapseDepth: big ? 2 : null };

    const tree = h("div", "xmlf-tree");
    const decl = rawXml.match(/^\s*<\?xml[^?]*\?>/);
    if (decl) addLine(tree, ctx, decl[0], [["xmlf-pi", decl[0].trim()]]);
    walk(xmlDoc, tree, 0, ctx);

    // One delegated listener for every caret; per-node listeners would be a
    // memory problem on large documents.
    tree.addEventListener("click", (e) => {
      if (e.target.classList && e.target.classList.contains("xmlf-caret")) {
        e.target.closest(".xmlf-node").classList.toggle("xmlf-collapsed");
      }
    });

    return { rootEl: tree, elementCount, searchIndex: ctx.searchIndex, autoCollapsed: big };
  }

  // Pretty-prints the parsed document with 2-space indentation for the copy
  // button. Mirrors the display rules (self-closing leaves, inline short text).
  function prettyPrintXml(xmlDoc, rawXml) {
    const out = [];
    const decl = rawXml.match(/^\s*<\?xml[^?]*\?>/);
    if (decl) out.push(decl[0].trim());
    serializeChildren(xmlDoc, 0, out);
    return out.join("\n") + "\n";
  }

  function openTagText(el) {
    let t = "<" + el.nodeName;
    for (const a of el.attributes) t += " " + a.name + '="' + escapeAttr(a.value) + '"';
    return t;
  }

  // Preserves PUBLIC/SYSTEM identifiers instead of collapsing to a bare name.
  function doctypeText(dt) {
    let t = "<!DOCTYPE " + dt.name;
    if (dt.publicId) t += ' PUBLIC "' + dt.publicId + '"' + (dt.systemId ? ' "' + dt.systemId + '"' : "");
    else if (dt.systemId) t += ' SYSTEM "' + dt.systemId + '"';
    return t + ">";
  }

  function escapeText(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function escapeAttr(s) { return escapeText(s).replace(/"/g, "&quot;"); }

  function serializeChildren(node, depth, out) {
    const pad = "  ".repeat(depth);
    for (const child of renderableChildren(node)) {
      switch (child.nodeType) {
        case Node.ELEMENT_NODE: {
          const kids = renderableChildren(child);
          if (kids.length === 0) { out.push(pad + openTagText(child) + "/>"); break; }
          if (kids.length === 1 && kids[0].nodeType === Node.TEXT_NODE) {
            out.push(pad + openTagText(child) + ">" + escapeText(kids[0].textContent.trim()) +
              "</" + child.nodeName + ">");
            break;
          }
          out.push(pad + openTagText(child) + ">");
          serializeChildren(child, depth + 1, out);
          out.push(pad + "</" + child.nodeName + ">");
          break;
        }
        case Node.TEXT_NODE: out.push(pad + escapeText(child.textContent.trim())); break;
        case Node.CDATA_SECTION_NODE: out.push(pad + "<![CDATA[" + child.textContent + "]]>"); break;
        case Node.COMMENT_NODE: out.push(pad + "<!--" + child.textContent + "-->"); break;
        case Node.PROCESSING_INSTRUCTION_NODE: out.push(pad + "<?" + child.target + " " + child.data + "?>"); break;
        case Node.DOCUMENT_TYPE_NODE: out.push(pad + doctypeText(child)); break;
      }
    }
  }

  return { renderXmlTree, prettyPrintXml, h };
})();
