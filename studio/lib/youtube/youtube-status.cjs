// Upload history / status model. Saved per project+episode. No fake data.
'use strict';
const STATES = ['prepared', 'uploading', 'uploaded', 'processing', 'published', 'error'];
function make(status) { return { state: 'prepared', progressPct: 0, uploadedBytes: 0, totalBytes: 0, speedBps: null, error: null, retryCount: 0, videoUrl: null, videoId: null, ...status }; }
function isState(s) { return STATES.includes(s); }
module.exports = { STATES, make, isState };
