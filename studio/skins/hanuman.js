// hanuman: powerful ochre-furred devotee with a long swinging tail.
(function (g) {
  (g.CharSkins = g.CharSkins || {}).hanuman = {
    name: 'hanuman', extends: 'mannequin',
    build: { heads: 6.8, muscle: 1, shoulders: 1.05, chest: 1.02, waist: 0.85, hips: 0.92, arm: 0.24, leg: 0.3, headWidth: 0.9 },
    motion: { weight: 0.35, energy: 0.9 },
    palette: {
      skin: '#a9632e', hair: '#332116', suit: '#a9632e',
      dhoti: '#dd8a26', gold: '#d6a328', fur: '#9b5a28', shoe: '#5b3a20'
    },
    parts: {
      torso: { cover: [0.06, 0.18], loose: 0.03, fill: 'gold' },
      skirt: { skirt: true, length: 0.32, top: 0.14, flare: 0.22, loose: 0.05, fill: 'dhoti', hem: { fill: 'gold', w: 0.05 } }
    },
    chains: {
      tail: { bone: 'pelvis', at: [-0.32, 0.12], rest: 190, curl: -12,
        seg: [0.45, 0.42, 0.38, 0.34, 0.3, 0.25],
        width: [0.1, 0.11, 0.1, 0.085, 0.065, 0.04, 0.012],
        fill: 'fur', layer: 'back', stiff: 0.2, limit: 150 }
    }
  };
})(typeof self !== 'undefined' ? self : this);
