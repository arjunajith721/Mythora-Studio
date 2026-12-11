// AI channel strategist. Evidence-based; no guaranteed growth; recommendations for approval.
'use strict';

function recommend(metrics) {
  const m = metrics || {}; const r = [];
  if (m.formatBreakdown && m.formatBreakdown.shorts === 0) r.push({ action: 'Add Shorts', reason: 'No sampled Shorts.', evidence: m.formatBreakdown, approvalRequired: true });
  if (m.publishingFrequencyPerWeek !== null && m.publishingFrequencyPerWeek !== undefined && m.publishingFrequencyPerWeek < 1) r.push({ action: 'Improve consistency', reason: 'Low publishing frequency.', evidence: m.publishingFrequencyPerWeek, approvalRequired: true });
  if (m.topVideos && m.topVideos.length) r.push({ action: 'Develop a series around top sampled video', reason: 'Top sampled video has highest views.', evidence: m.topVideos[0], approvalRequired: true });
  if (m.underperformingVideos && m.underperformingVideos.length) r.push({ action: 'Improve weak content packaging', reason: 'Lowest sampled views.', evidence: m.underperformingVideos[0], approvalRequired: true });
  r.push({ action: 'Keep recognizable branding + connected series', reason: 'Consistent identity aids discovery.', evidence: null, approvalRequired: true });
  return { recommendations: r, note: 'Reasoning + evidence; no viral/subscriber guarantees; operator approval required; character designs unchanged unless approved.' };
}
module.exports = { recommend };
