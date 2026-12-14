// Injected into sub.ap-sub.top.
// The dashboard renders a themed hero scene at the top of each page and a
// decorative postcard in the left sidebar. Both are removed here; the sibling
// `sub-ap-hide` customization hides them at dom-ready so nothing flashes
// while this script waits for the page to finish loading.
// Host matching lives in index.js; this file only handles the page DOM.
(() => {
  const SCENE = '.moonpost-customer-scene';
  const POSTCARD = '#app-sidebar .sidebar-postcard';

  function cleanup() {
    for (const el of document.querySelectorAll(SCENE)) el.remove();
    for (const el of document.querySelectorAll(POSTCARD)) el.remove();
  }

  if (!window.__aimonSubApCleanupInstalled) {
    window.__aimonSubApCleanupInstalled = true;

    let scheduled = false;
    function schedule() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        cleanup();
      });
    }

    new MutationObserver(schedule).observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
    });
    window.addEventListener('popstate', schedule);
    window.addEventListener('hashchange', schedule);
    setInterval(cleanup, 1000);
  }

  cleanup();
})();
