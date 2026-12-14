(() => {
  if (window.__aimonUsageCostCnyInstalled) return;
  window.__aimonUsageCostCnyInstalled = true;

  const format = new Intl.NumberFormat('en-US', {
    useGrouping: false,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  // The cost card title depends on the server: "钱包实扣" (wallet actual cost)
  // on gateways that report wallet deductions, "总消费" on plain dashboards.
  const COST_TITLE = /^(钱包实扣|总消费|Total Cost)$/i;
  const MONEY = /^[$¥￥]\s*(-?[\d,]+(?:\.\d+)?)$/;
  let row;
  let amountText;

  function parseAmount(el) {
    // The big amount carries a title with full precision ("$12.3456"); fall
    // back to the visible text when the dashboard does not render one.
    for (const raw of [el.getAttribute('title'), el.textContent]) {
      const match = (raw || '').trim().match(MONEY);
      if (match) return Number(match[1].replace(/,/g, ''));
    }
    return NaN;
  }

  function ensure() {
    if (/^\/usage\/?$/.test(location.pathname)) {
      for (const title of document.querySelectorAll('main .card p')) {
        if (!COST_TITLE.test(title.textContent.trim())) continue;

        const content = title.parentElement;
        const valueBox = title.nextElementSibling;
        const amountEl = valueBox?.querySelector('p');
        if (!content || !valueBox || !amountEl) continue;
        const amount = parseAmount(amountEl);
        if (!Number.isFinite(amount)) continue;

        // Keep the conversion below the card's cost details (official price /
        // standard price), matching the placement the old card used.
        const detail = valueBox.nextElementSibling;
        const anchor = detail && detail.tagName === 'P' ? detail : valueBox;

        if (!row) {
          row = document.createElement('p');
          row.setAttribute('data-aimon-usage-cost-cny', '');
          row.style.overflowWrap = 'anywhere';
          amountText = document.createElement('span');
          amountText.style.color = '#dc2626';
          row.append('换算 ', amountText, ' =$total/2.5');
        }
        const className = anchor.className || 'text-xs text-gray-400';
        if (row.className !== className) row.className = className;
        const text = `￥${format.format(amount / 2.5)}`;
        if (amountText.textContent !== text) amountText.textContent = text;
        if (anchor.nextElementSibling !== row) anchor.after(row);
        return;
      }
    }
    row?.remove();
  }

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      ensure();
    });
  }

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  window.addEventListener('popstate', schedule);
  ensure();
})();
