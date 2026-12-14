const fs = require('fs');
const path = require('path');

// sub.ap-sub.top decorates every page with a hero scene and the sidebar with a
// postcard. Remove them from the DOM so they cannot come back on route updates.
module.exports = {
  id: 'sub-ap-cleanup',
  matches(url) {
    return url.hostname === 'sub.ap-sub.top';
  },
  script: fs.readFileSync(path.join(__dirname, 'inject.js'), 'utf8'),
};
