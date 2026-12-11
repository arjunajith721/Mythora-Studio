// sets/pframe.js — native PORTRAIT full-bleed scenery (9:16). Unlike hillside/
// forest (landscape 2400x720 art sliced into a tall frame), this set is authored
// for a tall canvas so Shorts/Reels don't crop key content. No foreground art
// covers faces/feet; safe margins left/right; ground band at the bottom.
(function (g) {
  'use strict';
  const W = 720, H = 1280, GROUND = 1080;
  const set = {
    name: 'pframe', width: W, height: H, ground: GROUND, actorScale: 110,
    frameW: W, frameH: H,
    anchors: { left: 180, center: 360, right: 540, centerWide: 360 },
    palette: {
      skyTop: '#79b4dc', skyBottom: '#f3e6c8', hill: '#77ad6c', grass: '#64a052',
      grassTop: '#8cc265', grassDark: '#4c8442', sun: '#fff4cf', ground: '#5f8a4f',
    },
    variants: { day: {} },
    defs(ctx) {
      const p = ctx.pal;
      return `<linearGradient id="pf-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.skyTop}"/><stop offset="1" stop-color="${p.skyBottom}"/></linearGradient>` +
        `<linearGradient id="pf-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.grass}"/><stop offset="1" stop-color="${p.grassDark}"/></linearGradient>`;
    },
    layers: [
      { name: 'sky', depth: 0, static: true, draw: ({ pal }) =>
        `<rect x="-60" y="-60" width="${W + 120}" height="${H + 120}" fill="url(#pf-sky)"/>` +
        `<circle cx="${W * 0.5}" cy="${H * 0.13}" r="64" fill="${pal.sun}" opacity="0.22"/>` +
        `<circle cx="${W * 0.5}" cy="${H * 0.13}" r="36" fill="${pal.sun}"/>` +
        `<path d="M0 ${GROUND * 0.62} Q ${W * 0.5} ${GROUND * 0.55} ${W} ${GROUND * 0.62} L ${W} ${GROUND} L 0 ${GROUND} Z" fill="${pal.hill}" opacity="0.55"/>` },
      { name: 'ground', depth: 1, static: true, draw: ({ pal }) =>
        `<rect x="-60" y="${GROUND}" width="${W + 120}" height="${H - GROUND + 120}" fill="url(#pf-ground)"/>` +
        `<rect x="-60" y="${GROUND}" width="${W + 120}" height="5" fill="${pal.grassTop}"/>` },
    ],
  };
  set.defaultVariant = 'day';
  (g.CharSets = g.CharSets || {}).pframe = set;
})(typeof globalThis !== 'undefined' ? globalThis : this);
