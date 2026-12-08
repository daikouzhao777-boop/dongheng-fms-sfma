import test from 'node:test';
import assert from 'node:assert/strict';
import { createPoseEngine } from '../src/lib/poseEngine.ts';
import {
  computeExportDimensions,
  exportAnnotatedJpeg,
  renderPoseToCanvas,
  POSE_CONNECTIONS,
} from '../src/lib/poseRenderer.ts';
import { analyzePoseMetrics, type NormalizedPoint } from '../src/lib/poseMetrics.ts';

test('poseEngine 在 GPU 初始化失败时静默降级到 CPU 并复用实例', async () => {
  const attempts: string[] = [];
  let closedCount = 0;
  const fakeLandmarker = {
    detect: () => ({
      landmarks: [Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }))],
      worldLandmarks: [Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.9 }))],
    }),
    detectForVideo: () => ({ landmarks: [], worldLandmarks: [] }),
    close: () => {
      closedCount += 1;
    },
  };
  const engine = createPoseEngine({
    resolveAsset: (p) => `/sub/${p}`,
    loadVisionModule: async () => ({
      FilesetResolver: { forVisionTasks: async () => ({ ok: true }) },
      PoseLandmarker: {
        createFromOptions: async (_v, opts) => {
          const baseOptions = opts.baseOptions as { delegate: string };
          attempts.push(baseOptions.delegate);
          if (baseOptions.delegate === 'GPU') throw new Error('WebGL unavailable');
          return fakeLandmarker;
        },
      },
    }),
  });

  const out1 = await engine.detectImage({}, 800, 600);
  assert.deepEqual(attempts, ['GPU', 'CPU']);
  assert.equal(out1.detected, true);
  assert.equal(out1.delegate, 'CPU');
  assert.equal(out1.visibleCount, 33);

  // 二次同模式调用应复用实例，不再重建
  const out2 = await engine.detectImage({}, 800, 600);
  assert.deepEqual(attempts, ['GPU', 'CPU']);
  assert.equal(out2.detected, true);

  // 切换到 VIDEO 模式时关闭旧实例（并记住 sticky CPU delegate 不再尝试 GPU），空检测返回 detected=false
  const outVideo = await engine.detectVideoFrame({}, 1200, 800, 600);
  assert.equal(closedCount, 1);
  assert.deepEqual(attempts, ['GPU', 'CPU', 'CPU']);
  assert.equal(outVideo.detected, false);
  engine.dispose();
  assert.equal(closedCount, 2);
});

test('poseEngine 保证视频时间戳严格单调递增且并发 init 仅创建单实例', async () => {
  let createCalls = 0;
  const timestamps: number[] = [];
  const fakeLandmarker = {
    detect: () => ({ landmarks: [], worldLandmarks: [] }),
    detectForVideo: (_video: unknown, ts: number) => {
      timestamps.push(ts);
      return {
        landmarks: [Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.8 }))],
        worldLandmarks: [],
      };
    },
    close: () => {},
  };

  const engine = createPoseEngine({
    resolveAsset: (p) => `./${p}`,
    loadVisionModule: async () => ({
      FilesetResolver: { forVisionTasks: async () => ({}) },
      PoseLandmarker: {
        createFromOptions: async () => {
          createCalls += 1;
          await new Promise((r) => setTimeout(r, 10));
          return fakeLandmarker;
        },
      },
    }),
  });

  await Promise.all([engine.init('VIDEO'), engine.init('VIDEO')]);
  assert.equal(createCalls, 1);
  assert.equal(engine.getActiveDelegate(), 'GPU');

  await engine.detectVideoFrame({}, 500, 1280, 720);
  await engine.detectVideoFrame({}, 500, 1280, 720);
  await engine.detectVideoFrame({}, 200, 1280, 720);
  assert.deepEqual(timestamps, [500, 501, 502]);
});

test('computeExportDimensions 保持超大竖图宽高比且最长边不超过 1600', () => {
  const portrait = computeExportDimensions(3000, 4000, 1600);
  assert.deepEqual({ width: portrait.width, height: portrait.height }, { width: 1200, height: 1600 });
  const small = computeExportDimensions(800, 600, 1600);
  assert.deepEqual({ width: small.width, height: small.height }, { width: 800, height: 600 });
});

test('exportAnnotatedJpeg 在超出体积上限时自动降质重试并在兜底 0.60 返回', () => {
  const qualitiesTried: number[] = [];
  const fakeCanvas = {
    width: 1600,
    height: 1200,
    toDataURL: (_type: string, q = 0.84) => {
      qualitiesTried.push(q);
      const size = q > 0.75 ? 1_600_000 : 800_000;
      return 'data:image/jpeg;base64,' + 'A'.repeat(size);
    },
  };
  const res = exportAnnotatedJpeg(fakeCanvas, 1_400_000);
  assert.deepEqual(qualitiesTried, [0.84, 0.72]);
  assert.equal(res.quality, 0.72);
  assert.ok(res.byteLength <= 1_400_000);

  // 若全部超限，仍尝试 0.84 -> 0.72 -> 0.60 并返回最后一次
  const allBigTried: number[] = [];
  const hugeCanvas = {
    width: 1600,
    height: 1200,
    toDataURL: (_type: string, q = 0.84) => {
      allBigTried.push(q);
      return 'data:image/jpeg;base64,' + 'B'.repeat(2_000_000);
    },
  };
  const fallbackRes = exportAnnotatedJpeg(hugeCanvas, 1_400_000);
  assert.deepEqual(allBigTried, [0.84, 0.72, 0.6]);
  assert.equal(fallbackRes.quality, 0.6);
  assert.ok(fallbackRes.byteLength > 1_400_000);
});

test('renderPoseToCanvas 设定导出尺寸并绘制骨架、角度与水印（不引入 MediaPipe）', () => {
  assert.ok(POSE_CONNECTIONS.length >= 25);
  const calls: string[] = [];
  const fakeCtx = {
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    clearRect: () => calls.push('clearRect'),
    drawImage: () => calls.push('drawImage'),
    beginPath: () => calls.push('beginPath'),
    closePath: () => calls.push('closePath'),
    moveTo: () => calls.push('moveTo'),
    lineTo: () => calls.push('lineTo'),
    arc: () => calls.push('arc'),
    roundRect: () => calls.push('roundRect'),
    fillRect: () => calls.push('fillRect'),
    stroke: () => calls.push('stroke'),
    fill: () => calls.push('fill'),
    fillText: (t: string) => calls.push(`text:${t}`),
    setLineDash: () => calls.push('setLineDash'),
    measureText: (t: string) => ({ width: t.length * 8 }),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
  };
  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext: (id: string) => (id === '2d' ? fakeCtx : null),
  } as unknown as HTMLCanvasElement;

  const landmarks: NormalizedPoint[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.9,
  }));
  landmarks[11] = { x: 0.4, y: 0.25, z: 0, visibility: 0.95 };
  landmarks[12] = { x: 0.6, y: 0.25, z: 0, visibility: 0.95 };
  landmarks[23] = { x: 0.43, y: 0.55, z: 0, visibility: 0.95 };
  landmarks[24] = { x: 0.57, y: 0.55, z: 0, visibility: 0.95 };
  landmarks[25] = { x: 0.43, y: 0.75, z: 0, visibility: 0.95 };
  landmarks[26] = { x: 0.57, y: 0.75, z: 0, visibility: 0.95 };
  landmarks[27] = { x: 0.43, y: 0.92, z: 0, visibility: 0.95 };
  landmarks[28] = { x: 0.57, y: 0.92, z: 0, visibility: 0.95 };

  const report = analyzePoseMetrics(landmarks, null, 'GENERAL', 3200 / 2400);
  renderPoseToCanvas(
    fakeCanvas,
    {} as CanvasImageSource,
    3200,
    2400,
    {
      detected: true,
      landmarks,
      worldLandmarks: [],
      delegate: 'GPU',
      inferenceMs: 24,
      visibleCount: 33,
      avgVisibility: 0.9,
      sourceWidth: 3200,
      sourceHeight: 2400,
    },
    report
  );

  assert.equal(fakeCanvas.width, 1600);
  assert.equal(fakeCanvas.height, 1200);
  assert.ok(calls.includes('drawImage'));
  assert.ok(calls.some((c) => c.startsWith('text:动衡 · AI 辅助测量参考')));
});

test('poseEngine 跨模式并发 init 不泄漏实例且 close 次数匹配', async () => {
  let createCalls = 0;
  let closedCount = 0;
  const createdModes: string[] = [];

  const engine = createPoseEngine({
    resolveAsset: (p) => `./${p}`,
    loadVisionModule: async () => ({
      FilesetResolver: { forVisionTasks: async () => ({}) },
      PoseLandmarker: {
        createFromOptions: async (_v, opts) => {
          createCalls += 1;
          const mode = String(opts.runningMode);
          createdModes.push(mode);
          await new Promise((r) => setTimeout(r, 12));
          return {
            detect: () => ({ landmarks: [], worldLandmarks: [] }),
            detectForVideo: () => ({ landmarks: [], worldLandmarks: [] }),
            close: () => {
              closedCount += 1;
            },
          };
        },
      },
    }),
  });

  const pImage = engine.init('IMAGE');
  const pVideo1 = engine.init('VIDEO');
  const pVideo2 = engine.init('VIDEO');

  const [imgInst, vidInst1, vidInst2] = await Promise.all([pImage, pVideo1, pVideo2]);
  assert.notEqual(imgInst, vidInst1);
  assert.equal(vidInst1, vidInst2);
  assert.equal(createCalls, 2);
  assert.deepEqual(createdModes, ['IMAGE', 'VIDEO']);
  assert.equal(closedCount, 1);

  engine.dispose();
  assert.equal(closedCount, 2);
});

test('poseEngine init 挂起期间调用 dispose 后立即重新 init 应成功且释放旧实例', async () => {
  let seq = 0;
  let closedCount = 0;
  const instances: Array<{ id: number }> = [];

  const engine = createPoseEngine({
    resolveAsset: (p) => `./${p}`,
    loadVisionModule: async () => ({
      FilesetResolver: { forVisionTasks: async () => ({}) },
      PoseLandmarker: {
        createFromOptions: async () => {
          seq += 1;
          const id = seq;
          await new Promise((r) => setTimeout(r, id === 1 ? 25 : 5));
          const inst = {
            id,
            detect: () => ({ landmarks: [], worldLandmarks: [] }),
            detectForVideo: () => ({ landmarks: [], worldLandmarks: [] }),
            close: () => {
              closedCount += 1;
            },
          };
          instances.push(inst);
          return inst;
        },
      },
    }),
  });

  const firstInit = engine.init('IMAGE');
  await new Promise((r) => setTimeout(r, 5));
  engine.dispose();
  const secondInit = engine.init('IMAGE');

  const active = await secondInit;
  assert.equal((active as unknown as { id: number }).id, 2);
  await assert.rejects(firstInit, /已被释放/);
  assert.equal(closedCount, 1);

  engine.dispose();
  assert.equal(closedCount, 2);
});

test('renderPoseToCanvas 在未检测到人体时跳过骨架与角度并显示提示文案', () => {
  const calls: string[] = [];
  const fakeCtx = {
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    clearRect: () => calls.push('clearRect'),
    drawImage: () => calls.push('drawImage'),
    beginPath: () => calls.push('beginPath'),
    closePath: () => calls.push('closePath'),
    moveTo: () => calls.push('moveTo'),
    lineTo: () => calls.push('lineTo'),
    arc: () => calls.push('arc'),
    roundRect: () => calls.push('roundRect'),
    fillRect: () => calls.push('fillRect'),
    stroke: () => calls.push('stroke'),
    fill: () => calls.push('fill'),
    fillText: (t: string) => calls.push(`text:${t}`),
    setLineDash: () => calls.push('setLineDash'),
    measureText: (t: string) => ({ width: t.length * 8 }),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
  };
  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext: (id: string) => (id === '2d' ? fakeCtx : null),
  } as unknown as HTMLCanvasElement;

  const emptyReport = analyzePoseMetrics([], [], 'GENERAL', 400 / 800);
  renderPoseToCanvas(
    fakeCanvas,
    {} as CanvasImageSource,
    400,
    800,
    {
      detected: false,
      landmarks: [],
      worldLandmarks: [],
      delegate: 'CPU',
      inferenceMs: Number.NaN,
      visibleCount: 0,
      avgVisibility: 0,
      sourceWidth: 400,
      sourceHeight: 800,
    },
    emptyReport
  );

  assert.equal(fakeCanvas.width, 400);
  assert.equal(fakeCanvas.height, 800);
  assert.ok(calls.includes('drawImage'));
  assert.equal(calls.includes('arc'), false);
  assert.equal(calls.includes('lineTo'), false);
  assert.ok(calls.some((c) => c.startsWith('text:') && c.includes('未检测到完整人体关键点')));
});

test('renderPoseToCanvas 支持透底叠加模式与标签防碰撞避让', () => {
  const pillCenters: Array<{ x: number; y: number; text: string }> = [];
  const fakeCtx = {
    save: () => {},
    restore: () => {},
    clearRect: () => {},
    drawImage: () => {
      throw new Error('transparentBackdrop=true 时不应绘制底图');
    },
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    roundRect: () => {},
    fillRect: () => {},
    stroke: () => {},
    fill: () => {},
    fillText: (text: string, x: number, y: number) => {
      if (text.includes('°')) {
        pillCenters.push({ x, y, text });
      }
    },
    setLineDash: () => {},
    measureText: (t: string) => ({ width: t.length * 8 }),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
  };
  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext: (id: string) => (id === '2d' ? fakeCtx : null),
  } as unknown as HTMLCanvasElement;

  const landmarks: NormalizedPoint[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.95,
  }));
  // 左右髋膝非常接近，验证防碰撞避让将两个角度胶囊错开
  landmarks[11] = { x: 0.48, y: 0.25, z: 0, visibility: 0.95 };
  landmarks[12] = { x: 0.52, y: 0.25, z: 0, visibility: 0.95 };
  landmarks[23] = { x: 0.49, y: 0.55, z: 0, visibility: 0.95 };
  landmarks[24] = { x: 0.51, y: 0.55, z: 0, visibility: 0.95 };
  landmarks[25] = { x: 0.49, y: 0.65, z: 0, visibility: 0.95 };
  landmarks[26] = { x: 0.51, y: 0.65, z: 0, visibility: 0.95 };
  landmarks[27] = { x: 0.49, y: 0.85, z: 0, visibility: 0.95 };
  landmarks[28] = { x: 0.51, y: 0.85, z: 0, visibility: 0.95 };

  const report = analyzePoseMetrics(landmarks, null, 'DEEP_SQUAT', 1);
  renderPoseToCanvas(
    fakeCanvas,
    {} as CanvasImageSource,
    1024,
    1024,
    {
      detected: true,
      landmarks,
      worldLandmarks: [],
      delegate: 'GPU',
      inferenceMs: 10,
      visibleCount: 33,
      avgVisibility: 0.95,
      sourceWidth: 1024,
      sourceHeight: 1024,
    },
    report,
    { transparentBackdrop: true, revealProgress: 1 }
  );

  assert.ok(pillCenters.length >= 2);
  const first = pillCenters[0];
  const second = pillCenters[1];
  const dist = Math.hypot(first.x - second.x, first.y - second.y);
  assert.ok(dist >= 20, `碰撞胶囊中心距离过近 (${dist.toFixed(1)}px)`);
});
