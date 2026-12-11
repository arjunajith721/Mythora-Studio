// props/rock.js - a rocky boulder for background scenery.
(function (g) {
  'use strict';
  (g.CharProps = g.CharProps || {}).rock = {
    name: 'rock', base: [0, 4], hang: false,
    draw(t) {
      return "<g><path d='M-22 4 L-16 -12 L-2 -18 L16 -14 L22 4 Z' fill='#8a8f96' stroke='#5c6066' stroke-width='1.5'/><path d='M-16 -12 L-2 -18 L-6 -4 L-18 -4 Z' fill='#a3a8af' opacity='0.7'/></g>";
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
