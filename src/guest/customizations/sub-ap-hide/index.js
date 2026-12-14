const fs = require('fs');
const path = require('path');

// sub.ap-sub.top renders a decorative hero scene above every page and a
// themed postcard in the sidebar. Both are hidden at dom-ready so they never
// flash before the late cleanup removes them from the DOM.
module.exports = {
  id: 'sub-ap-hide',
  // CSS-only: it costs nothing and prevents a layout jump on first paint.
  early: true,
  matches(url) {
    return url.hostname === 'sub.ap-sub.top';
  },
  script: fs.readFileSync(path.join(__dirname, 'inject.js'), 'utf8'),
};
