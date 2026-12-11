// shiva: tall, still ascetic with matted hair, a crescent, blue throat and tiger-skin wrap.
(function (g) {
  (g.CharSkins = g.CharSkins || {}).shiva = {
    name: 'shiva', extends: 'mannequin',
    build: { heads: 7.6, chest: 0.8, waist: 0.58, hips: 0.75, shoulders: 0.86, arm: 0.13, leg: 0.21, neck: 0.12, neckLength: 0.18 },
    motion: { weight: 0.5, energy: 0.35, posture: -0.5 },
    palette: {
      skin: '#b58b64', hair: '#3a312a', suit: '#b58b64',
      wrap: '#c98a2e', stripe: '#7a3a1c', blue: '#3b6ba8', gold: '#c9a94c', third: '#8b2020', shoe: '#5a3a28'
    },
    parts: {
      neck: { d: 'M-0.12 0L0.15 0L0.15 0.28L-0.12 0.28Z', fill: 'blue' },
      torso: [
        { cover: [0.06, 0.3], loose: 0.03, fill: 'wrap' },
        { cover: [0.14, 0.19], loose: 0.04, fill: 'stripe' }
      ],
      skirt: { skirt: true, length: 0.42, top: 0.22, flare: 0.18, loose: 0.05, fill: 'wrap', hem: { fill: 'stripe', w: 0.06 } },
      hair: [
        { d: 'M0.26 0.78A0.045 0.055 0 1 0 0.35 0.78A0.045 0.055 0 1 0 0.26 0.78Z', fill: 'third' },
        { d: 'M-0.14 1.0C-0.02 1.18 0.2 1.18 0.3 1.02C0.22 1.28 -0.08 1.28 -0.14 1.0Z', fill: 'gold' }
      ]
    },
    chains: {
      matted: { bone: 'head', at: [-0.42, 0.86], rest: 195,
        seg: [0.3, 0.28, 0.24, 0.2, 0.16],
        width: [0.18, 0.2, 0.18, 0.14, 0.09, 0.01], fill: 'hair', layer: 'back', stiff: 0.45 }
    }
  };
})(typeof self !== 'undefined' ? self : this);
