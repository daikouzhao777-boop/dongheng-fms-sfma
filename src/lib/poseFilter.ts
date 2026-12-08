import type { NormalizedPoint } from './poseMetrics.ts';

export interface OneEuroPoseFilterOptions {
  minCutoff?: number;
  beta?: number;
  dCutoff?: number;
}

interface AxisState {
  xPrev: number;
  dxPrev: number;
}

interface PointState {
  x: AxisState;
  y: AxisState;
  z: AxisState;
}

function smoothingAlpha(dtSec: number, cutoffHz: number): number {
  const safeCutoff = Math.max(1e-4, cutoffHz);
  const tau = 1 / (2 * Math.PI * safeCutoff);
  return 1 / (1 + tau / dtSec);
}

function exponentialSmooth(alpha: number, current: number, prev: number): number {
  return prev + alpha * (current - prev);
}

function createAxisState(initial: number): AxisState {
  return { xPrev: initial, dxPrev: 0 };
}

function filterAxis(
  state: AxisState,
  value: number,
  dtSec: number,
  minCutoff: number,
  beta: number,
  dCutoff: number
): number {
  const rawDx = (value - state.xPrev) / dtSec;
  const alphaD = smoothingAlpha(dtSec, dCutoff);
  const dx = exponentialSmooth(alphaD, rawDx, state.dxPrev);
  const cutoff = minCutoff + beta * Math.abs(dx);
  const alphaX = smoothingAlpha(dtSec, cutoff);
  const filtered = exponentialSmooth(alphaX, value, state.xPrev);

  state.xPrev = filtered;
  state.dxPrev = dx;
  return filtered;
}

/**
 * 零依赖 One-Euro 自适应低通滤波器：
 * 静止时自动收窄截止频率抑制骨骼微抖动，快速动作时自动放宽截止频率保持零滞后跟手。
 */
export function createOneEuroPoseFilter(options?: OneEuroPoseFilterOptions) {
  const minCutoff =
    typeof options?.minCutoff === 'number' && Number.isFinite(options.minCutoff) && options.minCutoff > 0
      ? options.minCutoff
      : 1.4;
  const beta =
    typeof options?.beta === 'number' && Number.isFinite(options.beta) && options.beta >= 0
      ? options.beta
      : 0.015;
  const dCutoff =
    typeof options?.dCutoff === 'number' && Number.isFinite(options.dCutoff) && options.dCutoff > 0
      ? options.dCutoff
      : 1.0;

  let states: PointState[] = [];
  let lastTimestampMs: number | null = null;

  function reset(): void {
    states = [];
    lastTimestampMs = null;
  }

  function initStates(landmarks: NormalizedPoint[]): NormalizedPoint[] {
    states = landmarks.map((pt) => ({
      x: createAxisState(Number.isFinite(pt?.x) ? pt.x : 0),
      y: createAxisState(Number.isFinite(pt?.y) ? pt.y : 0),
      z: createAxisState(Number.isFinite(pt?.z) ? pt.z : 0),
    }));
    return landmarks.map((pt) => ({ ...pt }));
  }

  function filter(landmarks: NormalizedPoint[], timestampMs: number): NormalizedPoint[] {
    if (!Array.isArray(landmarks) || landmarks.length === 0) {
      return [];
    }

    const validTs = typeof timestampMs === 'number' && Number.isFinite(timestampMs);
    if (!validTs) {
      return landmarks.map((pt) => ({ ...pt }));
    }

    if (states.length !== landmarks.length || lastTimestampMs === null || timestampMs <= lastTimestampMs) {
      lastTimestampMs = timestampMs;
      return initStates(landmarks);
    }

    const dtSec = Math.max(1 / 240, Math.min(0.5, (timestampMs - lastTimestampMs) / 1000));
    lastTimestampMs = timestampMs;

    return landmarks.map((pt, idx) => {
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
        return { ...pt };
      }

      const st = states[idx];
      const fx = filterAxis(st.x, pt.x, dtSec, minCutoff, beta, dCutoff);
      const fy = filterAxis(st.y, pt.y, dtSec, minCutoff, beta, dCutoff);
      const rawZ = typeof pt.z === 'number' && Number.isFinite(pt.z) ? pt.z : st.z.xPrev;
      const fz = filterAxis(st.z, rawZ, dtSec, minCutoff, beta, dCutoff);

      return {
        ...pt,
        x: fx,
        y: fy,
        z: fz,
      };
    });
  }

  return {
    filter,
    reset,
  };
}
