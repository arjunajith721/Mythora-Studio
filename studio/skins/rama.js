// rama: noble prince in royal blue and saffron, with a golden crown and curly hair.
(function (g) {
  (g.CharSkins = g.CharSkins || {}).rama = {
    name: 'rama', extends: 'mannequin',
    build: { heads: 7, chest: 0.88, waist: 0.66, hips: 0.8, arm: 0.15, leg: 0.22, neckLength: 0.16, muscle: 0.25 },
    motion: { weight: 0.35, energy: 0.6, posture: -0.4 },
    palette: {
      skin: '#c2ad5f', hair: '#231b18', suit: '#3d5b9e',
      royal: '#3d5b9e', saffron: '#e08a2a', gold: '#d6a328', shoe: '#573a24'
    },
    parts: {
      torso: [
        { cover: [0.3, 1.05], loose: 0.02, fill: 'royal' },
        { cover: [0.1, 0.3], loose: 0.03, fill: 'saffron' },
        { cover: [0, 0.06], loose: 0.04, fill: 'gold' }
      ],
      skirt: { skirt: true, length: 0.55, top: 0.28, flare: 0.2, loose: 0.05, fill: 'saffron', hem: { fill: 'gold', w: 0.06 } },
      arm: { cover: [0, 0.28], loose: 0.02, flat: 'end', fill: 'royal' },
      hair: [
        { d: 'M-0.46 0.9L-0.36 1.18L-0.16 1.02L0 1.28L0.18 1.02L0.38 1.18L0.47 0.9C0.2 1.02 -0.2 1.02 -0.46 0.9Z', fill: 'gold' },
        { d: 'M-0.44 0.88C-0.42 0.96 0.44 0.96 0.46 0.88C0.2 0.94 -0.2 0.94 -0.44 0.88Z', fill: 'goldShade' }
      ]
    },
    chains: {
      curls: { bone: 'head', at: [-0.44, 0.82], rest: 195,
        seg: [0.18, 0.16, 0.14], width: [0.14, 0.16, 0.12, 0.02],
        fill: 'hair', layer: 'back', stiff: 0.3 }
    }
  };
})(typeof self !== 'undefined' ? self : this);
