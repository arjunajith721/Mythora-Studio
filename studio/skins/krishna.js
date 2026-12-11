// krishna: blue-skinned young cowherd in a yellow dhoti, with a peacock feather.
(function (g) {
  (g.CharSkins = g.CharSkins || {}).krishna = {
    name: 'krishna', extends: 'mannequin',
    build: { heads: 6.5, chest: 0.84, waist: 0.7, hips: 0.82, arm: 0.16, leg: 0.25, muscle: 0.3, headWidth: 0.9 },
    motion: { weight: 0.35, energy: 0.75 },
    palette: {
      skin: '#3f86bd', hair: '#241a20', suit: '#3f86bd',
      dhoti: '#e9c83f', gold: '#d7a52c', feather: '#157a55', featherEye: '#2a4a9a', shoe: '#6b4322'
    },
    parts: {
      torso: { cover: [0.05, 0.16], loose: 0.03, fill: 'gold' },
      skirt: { skirt: true, length: 0.42, top: 0.14, flare: 0.2, loose: 0.05, fill: 'dhoti', hem: { fill: 'gold', w: 0.05 } },
      hair: [
        { d: 'M-0.44 0.86C-0.42 1.1 -0.2 1.16 0 1.16C0.22 1.16 0.42 1.1 0.44 0.86C0.2 0.98 -0.2 0.98 -0.44 0.86Z', fill: 'gold' },
        { d: 'M-0.34 0.94C-0.7 1.14 -0.85 1.5 -0.7 1.7C-0.58 1.5 -0.4 1.2 -0.3 0.98Z', fill: 'feather' },
        { d: 'M-0.69 1.57A0.05 0.07 0 1 0 -0.59 1.57A0.05 0.07 0 1 0 -0.69 1.57Z', fill: 'featherEye' }
      ]
    },
    chains: {}
  };
})(typeof self !== 'undefined' ? self : this);
