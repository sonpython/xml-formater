// Entry point, executed on every icon click. First run extracts and formats
// the page's XML; later runs toggle between the viewer and the untouched
// original page (the original documentElement node is kept, not re-fetched).
(function () {
  const XHTML_NS = "http://www.w3.org/1999/xhtml";
  const state = window.__xmlFormatterState;

  if (state) {
    const showFormatted = state.mode !== "formatted";
    document.replaceChild(showFormatted ? state.viewerRoot : state.originalRoot, document.documentElement);
    state.mode = showFormatted ? "formatted" : "original";
    return;
  }

  // Chrome marks unparseable XML pages by inserting an inline <parsererror>
  // element (XHTML namespace) into the document itself. Without this check the
  // XMLSerializer fallback would happily format the partial pre-error DOM and
  // silently hide the breakage.
  const pageError = Array.from(document.getElementsByTagName("parsererror"))
    .find((e) => e.namespaceURI === XHTML_NS);
  if (pageError && !document.getElementById("webkit-xml-viewer-source-xml")) {
    showToast("Not valid XML: " + pageError.textContent.trim().slice(0, 200));
    return;
  }

  const raw = extractRawXml();
  if (!raw || !raw.trim()) {
    showToast("XML Formatter: no content found on this page");
    return;
  }

  const xmlDoc = new DOMParser().parseFromString(raw, "application/xml");
  // Match only the browser's own error element, not a document that happens to
  // contain an element named "parsererror".
  const PARSERERROR_NS = "http://www.mozilla.org/newlayout/xml/parsererror.xml";
  const parseError = Array.from(xmlDoc.getElementsByTagName("parsererror"))
    .find((e) => e.namespaceURI === PARSERERROR_NS);
  if (parseError) {
    // Chrome nests the human-readable message inside a div; fall back to the
    // element's own text.
    const detail = (parseError.querySelector("div") || parseError).textContent.trim();
    showToast("Not valid XML: " + detail.slice(0, 200));
    return;
  }

  const R = window.xmlfRenderer;
  const { rootEl, elementCount, searchIndex, autoCollapsed } = R.renderXmlTree(xmlDoc, raw);

  // Viewer page assembled as a fresh XHTML root so it works identically on
  // XML documents and text/plain documents.
  const viewerRoot = el("html");
  const body = el("body");
  body.setAttribute("class", "xmlf-body");

  const rawEl = el("pre");
  rawEl.setAttribute("class", "xmlf-raw");
  rawEl.textContent = raw;
  rawEl.style.display = "none";

  const toolbar = window.xmlfToolbar.build({
    treeEl: rootEl,
    rawEl,
    elementCount,
    searchIndex,
    getPrettyXml: () => R.prettyPrintXml(xmlDoc, raw),
    showToast
  });

  body.appendChild(toolbar);
  if (autoCollapsed) {
    body.appendChild(el("div", "xmlf-notice",
      "Large document: nodes below depth 2 start collapsed to keep the page responsive."));
  }
  body.appendChild(rootEl);
  body.appendChild(rawEl);
  viewerRoot.appendChild(body);

  window.__xmlFormatterState = {
    mode: "formatted",
    originalRoot: document.documentElement,
    viewerRoot
  };
  document.replaceChild(viewerRoot, document.documentElement);

  function el(tag, className, text) {
    const node = document.createElementNS(XHTML_NS, tag);
    if (className) node.setAttribute("class", className);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // Chrome's built-in XML viewer keeps the original source under a hidden div,
  // but does not build that viewer for every XML page (large single-line
  // documents, for example). An XML page IS an XML DOM though, so serializing
  // the document directly recovers the source. text/plain-served XML renders
  // as a plain text body and uses the last fallback.
  function extractRawXml() {
    const sourceDiv = document.getElementById("webkit-xml-viewer-source-xml");
    if (sourceDiv) return sourceDiv.innerHTML;
    const isXmlDoc = (document.contentType || "").includes("xml") &&
      document.documentElement && document.documentElement.namespaceURI !== XHTML_NS;
    if (isXmlDoc) return new XMLSerializer().serializeToString(document);
    return document.body ? document.body.textContent : "";
  }

  // Non-destructive feedback on the *current* page (used before any swap).
  function showToast(message) {
    const toast = el("div", "xmlf-toast", message);
    (document.body || document.documentElement).appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
  }
})();
