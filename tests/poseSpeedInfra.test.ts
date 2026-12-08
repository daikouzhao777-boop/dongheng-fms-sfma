import test from 'node:test';
import assert from 'node:assert/strict';
import { createOneEuroPoseFilter } from '../src/lib/poseFilter.ts';
import { createPoseResultCache } from '../src/lib/poseCache.ts';
import { HERO_DEEP_SQUAT_PRESET } from '../src/data/poseHeroPreset.ts';
import { analyzePoseMetrics, type NormalizedPoint } from '../src/lib/poseMetrics.ts';

function make33(x: number, y: number): NormalizedPoint[] {
  return Array.from({ length: 33 }, () => ({ x, y, z: 0, visibility: 0.95 }));
}

test('createOneEuroPoseFilter 抑制高频微抖动并在大幅运动时快速跟手与支持 reset', () => {
  const filter = createOneEuroPoseFilter({ minCutoff: 1.4, beta: 0.015, dCutoff: 1.0 });

  const p0 = filter.filter(make33(0.5, 0.5), 100);
  assert.equal(p0.length, 33);
  assert.equal(p0[0].x, 0.5);

  // 高频 ±0.02 抖动应被明显抑制（幅值显著小于 0.02）
  const p1 = filter.filter(make33(0.52, 0.48), 116);
  const p2 = filter.filter(make33(0.48, 0.52), 132);
  assert.ok(Math.abs(p1[0].x - 0.5) < 0.012);
  assert.ok(Math.abs(p2[0].x - 0.5) < 0.015);

  // 大幅度快速动作（位移 +0.25）应跟随靠近目标值而非滞后卡死
  let latest = p2;
  for (let i = 1; i <= 8; i += 1) {
    latest = filter.filter(make33(0.75, 0.75), 132 + i * 16);
  }
  assert.ok(latest[0].x > 0.65 && latest[0].x <= 0.76);

  // reset 或时间戳倒退应干净重置滤波历史
  filter.reset();
  const afterReset = filter.filter(make33(0.2, 0.3), 10);
  assert.equal(afterReset[0].x, 0.2);
  assert.equal(afterReset[0].y, 0.3);
});

test('createPoseResultCache 按 LRU 顺序淘汰并在命中时刷新最近使用时间', () => {
  const cache = createPoseResultCache<string>(2);
  cache.set('a', 'A');
  cache.set('b', 'B');
  assert.equal(cache.size(), 2);

  // 命中 a，将其刷为最新；再写入 c 应淘汰最旧的 b
  assert.equal(cache.get('a'), 'A');
  cache.set('c', 'C');
  assert.equal(cache.has('a'), true);
  assert.equal(cache.has('b'), false);
  assert.equal(cache.has('c'), true);
  assert.equal(cache.size(), 2);

  cache.clear();
  assert.equal(cache.size(), 0);
});

test('HERO_DEEP_SQUAT_PRESET 包含 33 个合法实测关键点且能产出过顶深蹲角度报告', () => {
  assert.equal(HERO_DEEP_SQUAT_PRESET.detected, true);
  assert.equal(HERO_DEEP_SQUAT_PRESET.landmarks.length, 33);
  assert.equal(HERO_DEEP_SQUAT_PRESET.worldLandmarks.length, 33);
  assert.equal(HERO_DEEP_SQUAT_PRESET.executionBackend, 'preset');

  const report = analyzePoseMetrics(
    HERO_DEEP_SQUAT_PRESET.landmarks,
    HERO_DEEP_SQUAT_PRESET.worldLandmarks,
    'DEEP_SQUAT',
    1
  );
  assert.equal(report.detected, true);
  const validMetrics = report.metrics.filter((m) => m.valueDeg !== null);
  assert.ok(validMetrics.length >= 3, '应至少计算 3 项深蹲有效角度指标');
});
