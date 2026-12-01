const fs = require('fs');
const path = require('path');
const { matchesHost } = require('../hosts');

// The Codex gateway on codex.svips.org runs the same dashboard frontend as the
// New API dashboards, so it gets the same sidebar width even though hosts.js
// treats it as a different service for the usage-page tweaks.
const EXTRA_HOSTS = ['codex.svips.org'];

module.exports = {
  id: 'sidebar-width',
  // CSS-only, so it is injected at dom-ready: it costs nothing and prevents
  // the sidebar from being rendered at its original width first.
  early: true,
  matches(url) {
    return matchesHost(url.hostname) || EXTRA_HOSTS.includes(url.hostname);
  },
  script: fs.readFileSync(path.join(__dirname, 'inject.js'), 'utf8'),
};
