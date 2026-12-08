import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePoseMetrics,
  appendPoseNote,
  computeAngle2D,
  computeLineTiltDeg,
  POSE_PRESETS,
  resolvePresetIdForMovement,
  type NormalizedPoint,
} from '../src/lib/poseMetrics.ts';

function makeStandingLandmarks(overrides: Record<number, Partial<NormalizedPoint>> = {}): NormalizedPoint[] {
  const pts: NormalizedPoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }));
  const base: Record<number, [number, number]> = {
    0: [0.5, 0.12],
    11: [0.42, 0.28], 12: [0.58, 0.28], // shoulders
    13: [0.36, 0.42], 14: [0.64, 0.42], // elbows
    15: [0.34, 0.56], 16: [0.66, 0.56], // wrists
    23: [0.44, 0.54], 24: [0.56, 0.54], // hips
    25: [0.44, 0.74], 26: [0.56, 0.74], // knees
    27: [0.44, 0.92], 28: [0.56, 0.92], // ankles
  };
  for (const [idxStr, [x, y]] of Object.entries(base)) {
    pts[Number(idxStr)] = { x, y, z: 0, visibility: 0.95 };
  }
  for (const [idxStr, patch] of Object.entries(overrides)) {
    const idx = Number(idxStr);
    pts[idx] = { ...pts[idx], ...patch };
  }
  return pts;
}

test('computeAngle2D 在 1:1 与 16:9 宽高比下正确计算 90° 与 180° 且退化点返回 null', () => {
  const deg90 = computeAngle2D({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 1);
  assert.ok(deg90 !== null && Math.abs(deg90 - 90) < 0.01);
  const deg180 = computeAngle2D({ x: 0, y: 0, z: 0 }, { x: 0.5, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 16 / 9);
  assert.ok(deg180 !== null && Math.abs(deg180 - 180) < 0.01);
  assert.equal(computeAngle2D({ x: 0.5, y: 0.5, z: 0 }, { x: 0.5, y: 0.5, z: 0 }, { x: 1, y: 0.5, z: 0 }, 1), null);
});

test('computeLineTiltDeg 正确计算水平线 0° 与倾斜角', () => {
  const flat = computeLineTiltDeg({ x: 0.2, y: 0.5, z: 0 }, { x: 0.8, y: 0.5, z: 0 }, 1);
  assert.ok(flat !== null && Math.abs(flat) < 0.01);
  const diag = computeLineTiltDeg({ x: 0, y: 0, z: 0 }, { x: 0.5, y: 0.5, z: 0 }, 1);
  assert.ok(diag !== null && Math.abs(diag - 45) < 0.01);
});

test('无人像或空关键点返回 detected=false 且无 NaN', () => {
  const report = analyzePoseMetrics([], [], 'DEEP_SQUAT', 4 / 3);
  assert.equal(report.detected, false);
  assert.equal(report.metrics.length, 0);
  assert.match(report.disclaimer, /不替代临床/);
});

test('低置信度关节 (< 0.45) 标记为 unavailable 且不误报数值', () => {
  const pts = makeStandingLandmarks({
    25: { visibility: 0.2 },
    26: { visibility: 0.15 },
  });
  const report = analyzePoseMetrics(pts, null, 'DEEP_SQUAT', 1);
  assert.equal(report.detected, true);
  assert.ok(report.metrics.some((m) => m.status === 'unavailable' && m.valueDeg === null));
});

test('所有 Preset 覆盖 FMS 7 项与 SFMA 关键动作并输出带免责声明的中文摘要', () => {
  const pts = makeStandingLandmarks();
  assert.equal(resolvePresetIdForMovement('DEEP_SQUAT'), 'DEEP_SQUAT');
  assert.equal(resolvePresetIdForMovement('OVERHEAD_DEEP_SQUAT'), 'OVERHEAD_DEEP_SQUAT');
  assert.equal(resolvePresetIdForMovement('UNKNOWN_CODE'), 'GENERAL');
  for (const preset of POSE_PRESETS) {
    const r = analyzePoseMetrics(pts, null, preset.id, 4 / 3);
    assert.equal(r.detected, true);
    assert.ok(r.metrics.length >= 2, `${preset.id} 至少应输出 2 项指标`);
    assert.ok(!r.summaryText.includes('NaN'), `${preset.id} 摘要不得含 NaN`);
    assert.match(r.disclaimer, /不替代临床/);
  }
});

test('左右关节显著不对称时触发 attention 提示', () => {
  // 左膝大屈曲，右膝伸直
  const pts = makeStandingLandmarks({
    25: { x: 0.28, y: 0.72 },
    27: { x: 0.44, y: 0.90 },
  });
  const report = analyzePoseMetrics(pts, null, 'GENERAL', 1);
  assert.ok(report.metrics.some((m) => m.status === 'attention'));
});

test('appendPoseNote 追加摘要不覆盖原备注且正确处理空白与重复', () => {
  assert.equal(appendPoseNote('', '【AI姿态测量】深蹲：左膝 92°'), '【AI姿态测量】深蹲：左膝 92°');
  assert.equal(
    appendPoseNote('脚跟轻微离地', '【AI姿态测量】深蹲：左膝 92°'),
    '脚跟轻微离地\n【AI姿态测量】深蹲：左膝 92°'
  );
  assert.equal(
    appendPoseNote('脚跟轻微离地\n【AI姿态测量】深蹲：左膝 92°', '【AI姿态测量】深蹲：左膝 92°'),
    '脚跟轻微离地\n【AI姿态测量】深蹲：左膝 92°'
  );
});

test('显式传入 visibility=NaN 时 avgVisibility 仍为有限值且摘要不含 NaN', () => {
  const pts = makeStandingLandmarks({
    0: { visibility: Number.NaN },
    11: { visibility: Number.NaN },
  });
  const report = analyzePoseMetrics(pts, null, 'DEEP_SQUAT', 4 / 3);
  assert.equal(Number.isFinite(report.avgVisibility), true);
  assert.equal(report.summaryText.includes('NaN'), false);
});
