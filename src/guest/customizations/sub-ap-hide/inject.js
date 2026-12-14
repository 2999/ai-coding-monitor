// Injected into sub.ap-sub.top.
// Keeps the decorative page hero and the sidebar postcard hidden until the
// cleanup script removes them. Runs at dom-ready, so it only inserts CSS.
(() => {
  const STYLE_ID = 'aimon-sub-ap-hide';
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .moonpost-customer-scene,
    #app-sidebar .sidebar-postcard { display: none !important; }
  `;
  (document.head || document.documentElement).appendChild(style);
})();
