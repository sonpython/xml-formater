// Service worker: injects the formatter into the active tab when the toolbar
// icon is clicked. activeTab grants temporary access on the user gesture, so no
// host permissions are needed and nothing runs without an explicit click.
// Tabs that already received the stylesheet. insertCSS accumulates a new copy
// per call, so repeated toggle clicks must not re-inject. Worker suspension
// clears the set, which at worst re-adds one duplicate per worker lifetime.
const cssInjectedTabs = new Set();
chrome.tabs.onRemoved.addListener((tabId) => cssInjectedTabs.delete(tabId));
// Navigation discards injected CSS, so the tab must become eligible again.
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === "loading") cssInjectedTabs.delete(tabId);
});

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  try {
    if (!cssInjectedTabs.has(tab.id)) {
      await chrome.scripting.insertCSS({
        target: { tabId: tab.id },
        files: ["formatter/xml-viewer.css"]
      });
      cssInjectedTabs.add(tab.id);
    }
    // Order matters: the content entry script expects the renderer, search, and
    // toolbar namespaces to exist on window before it orchestrates them.
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: [
        "formatter/xml-tree-renderer.js",
        "formatter/xml-search.js",
        "formatter/xml-toolbar.js",
        "formatter/xml-formatter-content.js"
      ]
    });
  } catch (_err) {
    // Restricted pages (chrome://, Web Store, PDF viewer) refuse injection.
    // There is nothing useful to format there, so fail silently.
  }
});
