// Injected into the New API dashboards (ap-sub.top / svips.org) and the
// codex.svips.org gateway.
// The left sidebar is 16rem (256px) wide (Tailwind w-64), and the page content
// is offset by the same amount through the lg:ml-64 utility on the layout
// wrapper. Narrow both to 170px so the nav keeps comfort for icon + label
// while the content gets more room.
// The width is written in rem because the dashboard sizes everything in rem,
// so the sidebar stays proportional if the root font size changes.
// The header's side padding is trimmed a bit so the site name still fits.
// Collapsed mode uses w-[72px] / lg:ml-[72px] and is left untouched.
// Host matching lives in index.js; this file only handles the page styling.
(() => {
  const STYLE_ID = 'aimon-sidebar-width';
  const WIDTH = '10.625rem'; // 170px at the default 16px root font size

  function apply() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      aside.sidebar.w-64 { width: ${WIDTH}; }
      aside.sidebar.w-64 .sidebar-header { padding-left: 1rem; padding-right: 1rem; }
      @media (min-width: 1024px) {
        div.min-h-screen[class~="lg:ml-64"] { margin-left: ${WIDTH}; }
      }
    `;
    (document.head || document.documentElement).appendChild(style);

    // Pages preloaded in the background keep the sidebar's own `transition:
    // width` from advancing while hidden, so the first reveal would animate
    // from 256px. Drop the transition for one frame so the new width is
    // already in place when the page becomes visible.
    const sidebar = document.querySelector('aside.sidebar.w-64');
    if (sidebar) {
      sidebar.style.transition = 'none';
      const restore = () => {
        sidebar.style.transition = '';
      };
      requestAnimationFrame(() => requestAnimationFrame(restore));
      setTimeout(restore, 1200);
    }
  }

  apply();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  }
})();
