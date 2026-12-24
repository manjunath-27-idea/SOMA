/**
 * Pure cardiac-cycle helpers shared by the heart deformation shader and the
 * blood-flow animation so both stay locked to the same beat rate.
 */

export const HEART_ARRHYTHMIA_MODES = Object.freeze(['none', 'tachycardia', 'bradycardia', 'v-fib']);

/**
 * Effective BPM after the selected arrhythmia override.
 * Tachycardia never drops below 130 and bradycardia never rises above 45.
 */
export function getEffectiveHeartBpm(heartbeatBpm = 72, enableArrhythmia = 'none') {
  const bpm = Number.isFinite(Number(heartbeatBpm)) ? Number(heartbeatBpm) : 72;
  if (enableArrhythmia === 'tachycardia') return Math.max(bpm, 130);
  if (enableArrhythmia === 'bradycardia') return Math.min(bpm, 45);
  return bpm;
}
