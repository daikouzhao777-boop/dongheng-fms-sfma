# 动衡 MediaPipe Pose Landmarker 端侧 AI 骨骼与关节角度分析实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为「动衡 FMS + SFMA」平台接入基于 `@mediapipe/tasks-vision`（`PoseLandmarker`）的浏览器端侧 AI 骨骼识别与关节角度分析能力，同时提供免登录直达的 `#/pose-lab` 独立实验室与 FMS/SFMA 评估页媒体区闭环保存能力。

**Architecture:** 端侧推理层（`poseEngine.ts`，按需动态 `import()` + 自托管 WASM/`.task` + `GPU->CPU` 自动降级）、纯函数运动学引擎（`poseMetrics.ts`，2D 画面投影主口径 + 3D `worldLandmarks` 辅助 + `POSE_PRESETS` 配置表）与 Canvas 渲染/导出层（`poseRenderer.ts`）彻底解耦，共同驱动唯一的 `PoseAnalyzerWorkbench` 组件；外层分别挂载至免登录可用的 `PoseLabPage`（`mode="lab"`）与 `MediaUploadField` 内的 `BottomSheet`（`mode="assessment"`），零后端表结构变更，100% 兼容本地全栈版与 GitHub Pages 纯静态演示版。

**Tech Stack:** React 19, TypeScript 5.8 (erasable TS syntax for Node native `node:test`), Vite 6, Tailwind CSS 4, `@mediapipe/tasks-vision`, Lucide React, Node.js `node:http` / `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-08-mediapipe-pose-analysis-design.md`

## Global Constraints

- 仅新增 1 个运行时依赖：`@mediapipe/tasks-vision`；单元测试使用 Node 内置 `node:test`（零额外测试框架），所有被测试的 `.ts` 纯函数文件仅使用 Node 可擦除 TypeScript 语法（不使用 `enum`、参数属性或非擦除特性）。
- `public/mediapipe/pose_landmarker_lite.task` 入 Git 仓库；`public/mediapipe/wasm/` 列入 `.gitignore` 并通过 `scripts/sync-mediapipe-wasm.mjs` 在 `predev:web` / `prebuild` / `prebuild:pages` 从 `node_modules` 离线同步。
- 所有静态资源路径（WASM 目录、`.task` 模型、内置示例图）必须经 `src/lib/assetUrl.ts` 解析，严禁硬编码以 `/` 开头的绝对根路径，确保兼容 GitHub Pages `/dongheng-fms-sfma/` 子路径。
- `public/sw.js` 升级至 `dongheng-static-v3`，对 `mediapipe/` 走按需 Cache-First，绝不加入 `PRECACHE_REL_PATHS`；首屏登录页不得触发任何 MediaPipe 网络请求。
- 导出标注 JPEG 最长边 `<= 1600px`，默认质量 `0.84`，若 base64 超过 `1.4MB` 自动降质重试（`0.72` -> `0.60`），以兼容 `staticDemoApi.ts` 的 `2MB` 限制与服务端 `/api/uploads`。
- 移动端响应式严格使用 `usePhonePreview().isMobileUi`，评估页弹窗复用 `BottomSheet.tsx`（走机身内 `portalContainer`），兼容 `?preview=phone` 仿真手机壳。
- 严禁破坏 FMS 第 4/6/7 项排除测试防漏测拦截、SFMA `slot.grade !== null` 契约及 `scripts/verify-app.mjs` 回归检查；全程 100% 简体中文文案，显式标注「AI 辅助测量参考，不替代临床评分与疼痛判断」。
- 本地 Git 路径为 `C:\Program Files\Git\cmd\git.exe`，外网/GitHub 下载或推送需携带代理 `http://127.0.0.1:7890`。

## Review Focus

1. **无人像或严重遮挡画面（空关键点 / `visibility < 0.45`）**：必须返回无 `NaN` 的安全结果，低置信度指标标记 `status: 'unavailable'` 并提示遮挡原因，Canvas 不绘制畸形连线（由 Task 2 & Task 3 单测锁死）。
2. **WebGL GPU 初始化失败自动降级 CPU**：`PoseLandmarker.createFromOptions({ delegate: 'GPU' })` 抛错时必须静默回退 `delegate: 'CPU'` 并正确报告生效的 `delegate`（由 Task 3 单测锁死）。
3. **超大竖图/非对称图导出体积与宽高比保护**：4000×3000 等手机原图导出必须等比缩放至最长边 `<= 1600px` 且 base64 超 `1.4MB` 时自动降质重试，避免触发静态演示版 `2MB` 上传报错（由 Task 3 单测锁死）。
4. **SFMA 未评级契约与备注追加不覆盖**：SFMA 维持 `slot.grade !== null` 才展示 `MediaUploadField`；追加 AI 摘要到 `notes` 不得覆盖教练原手写内容，且重复/空白输入格式整洁（由 Task 2 单测 + Task 7 `verify-app.mjs` 锁死）。
5. **GitHub Pages 子路径、本地 `.wasm` MIME 与仿真手机壳溢出**：本地 `server/index.mjs` 对 `.wasm` 返回 `application/wasm`，子路径静态服务下 0 4xx/5xx，且 `?preview=phone` 模式下底栏 4 Tab 不换行、抽屉不溢出机身（由 Task 1 单测 + Task 7 浏览器验收锁死）。

---

## File Structure Map

| 文件 | 动作 | 职责 |
| :--- | :--- | :--- |
| `package.json` | Modify | 新增 `@mediapipe/tasks-vision`、`sync:mediapipe`、`predev:web`/`prebuild`/`prebuild:pages`、`test:pose` |
| `.gitignore` | Modify | 忽略构建期自动同步的 `public/mediapipe/wasm/` |
| `scripts/sync-mediapipe-wasm.mjs` | Create | 从 `node_modules/@mediapipe/tasks-vision/wasm` 同步 WASM 并校验 `.task` 存在 |
| `public/mediapipe/pose_landmarker_lite.task` | Create | 自托管轻量姿态模型（~5.6 MB，入 Git） |
| `server/index.mjs` | Modify | 补齐 `.wasm`/`.mjs`/`.task`/`.webmanifest` 静态 MIME |
| `public/sw.js` | Modify | 升级 `dongheng-static-v3`，按需 Cache-First 缓存 `mediapipe/` |
| `src/lib/poseMetrics.ts` | Create | 纯函数运动学引擎、置信度过滤、`POSE_PRESETS`、中文摘要与 `appendPoseNote` |
| `src/lib/poseEngine.ts` | Create | 懒加载 `PoseLandmarker` 单例、`IMAGE`/`VIDEO` 推理与 `GPU->CPU` 自动降级 |
| `src/lib/poseRenderer.ts` | Create | Canvas 骨架/角度弧/参考基线/水印绘制与自适配压缩 JPEG 导出 |
| `src/data/poseSamples.ts` | Create | 经实测筛选的内置动作示例配置表 |
| `src/components/ImageCompareCurtain.tsx` | Modify | 增加可选 `startLabel`/`finishLabel`/`caption` props（向后兼容） |
| `src/components/PoseAnalyzerWorkbench.tsx` | Create | 统一分析工作台（`mode="lab"` 与 `mode="assessment"`） |
| `src/pages/PoseLabPage.tsx` | Create | 免登录/已登录双态独立 AI 姿态实验室页 |
| `src/App.tsx` | Modify | 注册免登录放行的 `#/pose-lab` 路由 |
| `src/pages/LoginPage.tsx` | Modify | 增加「免登录体验 AI 姿态分析」入口按钮 |
| `src/components/Navbar.tsx` | Modify | 桌面侧栏新增「AI 姿态分析」，手机底栏扩展为 4-Tab 胶囊导航 |
| `src/components/MediaUploadField.tsx` | Modify | 增加「AI 骨骼分析」入口、缩略图快捷分析按钮与 `BottomSheet` 集成 |
| `src/pages/FmsAssessmentPage.tsx` | Modify | 传入动作上下文、示例图与 `onAppendNote` 回调 |
| `src/pages/SfmaAssessmentPage.tsx` | Modify | 传入动作上下文、示例图、`onAppendNote`，并在已评级槽位增加紧凑 `slot.notes` 输入框 |
| `tests/mediapipeInfra.test.mjs` | Create | 校验资产同步脚本、`.task` 完整性与服务端 `.wasm` MIME |
| `tests/poseMetrics.test.ts` | Create | 运动学纯函数与 FMS/SFMA Preset 单元测试 |
| `tests/poseEngineAndRenderer.test.ts` | Create | 推理引擎降级/生命周期与导出缩放压缩单元测试 |
| `README.md` | Modify | 补充端侧 AI 姿态分析架构亮点与免登录演示入口 |

---

### Task 1: MediaPipe 资产自托管、WASM 同步脚本、服务端 MIME 与 PWA 按需缓存

**Files:**
- Modify: `package.json`
- Modify: `.gitignore`
- Create: `scripts/sync-mediapipe-wasm.mjs`
- Create: `public/mediapipe/pose_landmarker_lite.task`
- Modify: `server/index.mjs:25-39`
- Modify: `public/sw.js:1-66`
- Test: `tests/mediapipeInfra.test.mjs`

**Interfaces:**
- Produces:
  - `public/mediapipe/pose_landmarker_lite.task`（静态模型资产）
  - `public/mediapipe/wasm/vision_wasm_internal.wasm` 等运行时文件（由 `npm run sync:mediapipe` 生成）
  - `npm.cmd run test:pose` 测试命令

- [ ] **Step 1: 安装 `@mediapipe/tasks-vision` 并下载自托管模型 `pose_landmarker_lite.task`**

在项目目录通过本地代理安装依赖并下载官方 float16 lite 模型：
```powershell
$env:HTTP_PROXY='http://127.0.0.1:7890'; $env:HTTPS_PROXY='http://127.0.0.1:7890'
npm.cmd install @mediapipe/tasks-vision
New-Item -ItemType Directory -Force -Path public\mediapipe | Out-Null
Invoke-WebRequest -Proxy 'http://127.0.0.1:7890' -Uri 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task' -OutFile 'public\mediapipe\pose_landmarker_lite.task'
```
验证：`public\mediapipe\pose_landmarker_lite.task` 存在且大小约 5–6 MB。

- [ ] **Step 2: 编写基础设施测试 `tests/mediapipeInfra.test.mjs`（先红后绿）**

```javascript
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('sync-mediapipe-wasm 脚本同步 WASM 并校验 .task 模型存在', () => {
  execFileSync(process.execPath, [path.join(rootDir, 'scripts', 'sync-mediapipe-wasm.mjs')], { cwd: rootDir });
  const taskPath = path.join(rootDir, 'public', 'mediapipe', 'pose_landmarker_lite.task');
  assert.equal(fs.existsSync(taskPath), true);
  assert.ok(fs.statSync(taskPath).size > 1_000_000, '.task 模型体积应大于 1MB');
  const wasmDir = path.join(rootDir, 'public', 'mediapipe', 'wasm');
  const files = fs.readdirSync(wasmDir);
  assert.ok(files.some((f) => f.endsWith('.wasm')), 'wasm 目录应包含 .wasm 文件');
  assert.ok(files.some((f) => f.endsWith('.js')), 'wasm 目录应包含 loader js 文件');
});

test('server/index.mjs 静态 MIME 映射包含 wasm、mjs、task 与 webmanifest', () => {
  const src = fs.readFileSync(path.join(rootDir, 'server', 'index.mjs'), 'utf8');
  assert.match(src, /'\.wasm':\s*'application\/wasm'/);
  assert.match(src, /'\.mjs':\s*'application\/javascript/);
  assert.match(src, /'\.task':\s*'application\/octet-stream'/);
  assert.match(src, /'\.webmanifest':\s*'application\/manifest\+json'/);
});

test('public/sw.js 升级缓存版本并对 mediapipe/ 仅做按需 Cache-First', () => {
  const sw = fs.readFileSync(path.join(rootDir, 'public', 'sw.js'), 'utf8');
  assert.match(sw, /dongheng-static-v3/);
  const precacheBlock = sw.match(/PRECACHE_REL_PATHS\s*=\s*\[[\s\S]*?\]/)?.[0] || '';
  assert.doesNotMatch(precacheBlock, /mediapipe/, 'mediapipe 不得放进首屏 precache');
  assert.match(sw, /relPath\.startsWith\('mediapipe\/'\)/);
});
```

- [ ] **Step 3: 运行测试确认失败**

Run: `node --test tests/mediapipeInfra.test.mjs`
Expected: FAIL（缺少 `scripts/sync-mediapipe-wasm.mjs` 且 `server/index.mjs`、`public/sw.js` 未更新）。

- [ ] **Step 4: 创建 `scripts/sync-mediapipe-wasm.mjs` 并更新 `package.json`、`.gitignore`、`server/index.mjs`、`public/sw.js`**

- `scripts/sync-mediapipe-wasm.mjs`：将 `node_modules/@mediapipe/tasks-vision/wasm/` 复制到 `public/mediapipe/wasm/`（覆盖旧文件），校验 `public/mediapipe/pose_landmarker_lite.task` 存在且体积 `> 1_000_000` 字节，否则以非 0 退出码打印中文报错。
- `.gitignore`：追加 `public/mediapipe/wasm/`。
- `package.json` `scripts` 新增：
  - `"sync:mediapipe": "node scripts/sync-mediapipe-wasm.mjs"`
  - `"predev:web": "npm run sync:mediapipe"`
  - `"prebuild": "npm run sync:mediapipe"`
  - `"prebuild:pages": "npm run sync:mediapipe"`
  - `"test:pose": "node --test tests/mediapipeInfra.test.mjs tests/poseMetrics.test.ts tests/poseEngineAndRenderer.test.ts"`
- `server/index.mjs:25-39`：`MIME_TYPES` 补充 `'.mjs'`, `'.wasm'`, `'.task'`, `'.webmanifest'`。
- `public/sw.js`：`CACHE_NAME = 'dongheng-static-v3'`；将按需 Cache-First 条件改为 `relPath.startsWith('images/') || relPath.startsWith('icons/') || relPath.startsWith('mediapipe/')`，不修改 `PRECACHE_REL_PATHS`。

- [ ] **Step 5: 运行测试确认通过并提交**

Run: `node --test tests/mediapipeInfra.test.mjs`
Expected: 3 tests PASS。
```powershell
& "C:\Program Files\Git\cmd\git.exe" add package.json package-lock.json .gitignore scripts/sync-mediapipe-wasm.mjs public/mediapipe/pose_landmarker_lite.task server/index.mjs public/sw.js tests/mediapipeInfra.test.mjs
& "C:\Program Files\Git\cmd\git.exe" commit -m "feat: 添加 MediaPipe 自托管模型、WASM 离线同步、服务端 MIME 与按需缓存"
```

---

### Task 2: 运动学纯函数引擎与 FMS/SFMA 动作规则表 (`src/lib/poseMetrics.ts`)

**Files:**
- Create: `src/lib/poseMetrics.ts`
- Test: `tests/poseMetrics.test.ts`

**Interfaces:**
- Produces (exported from `src/lib/poseMetrics.ts`, pure erasable TypeScript, zero DOM/browser imports):
  - `export interface NormalizedPoint { x: number; y: number; z: number; visibility?: number; }`
  - `export type PosePresetId = 'GENERAL' | 'DEEP_SQUAT' | 'HURDLE_STEP' | 'INLINE_LUNGE' | 'SHOULDER_MOBILITY' | 'ASLR' | 'TRUNK_STABILITY_PUSHUP' | 'ROTARY_STABILITY' | 'OVERHEAD_DEEP_SQUAT' | 'SINGLE_LEG_STANCE' | 'MS_FLEXION' | 'MS_EXTENSION';`
  - `export type PoseMetricStatus = 'good' | 'attention' | 'unavailable';`
  - `export interface PoseAngleArcSpec { a: number; b: number; c: number; label: string; angleDeg: number; status: PoseMetricStatus; }`
  - `export interface PoseReferenceLineSpec { from: { x: number; y: number }; to: { x: number; y: number }; label: string; style: 'horizontal' | 'vertical' | 'alignment'; }`
  - `export interface PoseMetricResult { id: string; label: string; valueDeg: number | null; displayValue: string; referenceText: string; status: PoseMetricStatus; statusLabel: string; note: string; }`
  - `export interface PosePresetConfig { id: PosePresetId; titleZh: string; category: 'GENERAL' | 'FMS' | 'SFMA'; cameraHint: string; description: string; }`
  - `export interface PoseAnalysisReport { presetId: PosePresetId; presetTitle: string; cameraHint: string; detected: boolean; visibleCount: number; avgVisibility: number; metrics: PoseMetricResult[]; angleArcs: PoseAngleArcSpec[]; referenceLines: PoseReferenceLineSpec[]; summaryText: string; disclaimer: string; }`
  - `export const POSE_VISIBILITY_THRESHOLD = 0.45;`
  - `export const POSE_PRESETS: PosePresetConfig[];`
  - `export const POSE_PRESET_MAP: Record<PosePresetId, PosePresetConfig>;`
  - `export function resolvePresetIdForMovement(movementCode?: string): PosePresetId`
  - `export function computeAngle2D(a: NormalizedPoint, b: NormalizedPoint, c: NormalizedPoint, aspect?: number): number | null`
  - `export function computeLineTiltDeg(a: NormalizedPoint, b: NormalizedPoint, aspect?: number): number | null`
  - `export function analyzePoseMetrics(landmarks: NormalizedPoint[] | null | undefined, worldLandmarks: NormalizedPoint[] | null | undefined, presetId: PosePresetId, aspect?: number): PoseAnalysisReport`
  - `export function appendPoseNote(existingNotes: string, summaryText: string): string`

- [ ] **Step 1: 编写单元测试 `tests/poseMetrics.test.ts`（先红后绿）**

```typescript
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
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test tests/poseMetrics.test.ts`
Expected: FAIL with module not found `src/lib/poseMetrics.ts`.

- [ ] **Step 3: 实现 `src/lib/poseMetrics.ts`**

实现说明：
- 严格采用 `aspect = sourceWidth / sourceHeight` 将归一化 `x` 乘以 `aspect` 后再求向量夹角与倾角，消除非正方形图像（如 4:3 / 16:9 / 9:16）的角度畸变。
- `POSE_PRESETS` 覆盖 `GENERAL` + FMS 7 项（`DEEP_SQUAT`, `HURDLE_STEP`, `INLINE_LUNGE`, `SHOULDER_MOBILITY`, `ASLR`, `TRUNK_STABILITY_PUSHUP`, `ROTARY_STABILITY`）+ SFMA 4 项常见大动作（`OVERHEAD_DEEP_SQUAT`, `SINGLE_LEG_STANCE`, `MS_FLEXION`, `MS_EXTENSION`），每项含 2–4 个带 `referenceText` 与非诊断性参考状态（`good` / `attention` / `unavailable`）的指标、`angleArcs` 及 `referenceLines`（如骨盆水平线、躯干参考线）。
- 固定中文免责声明：`AI 辅助测量参考，不替代临床评分与疼痛判断`。
- `appendPoseNote` 在已有备注末尾用 `\n` 追加（若已包含完全一致的摘要文本则幂等返回原串）。

- [ ] **Step 4: 运行测试确认通过并提交**

Run: `node --test tests/poseMetrics.test.ts`
Expected: 全部 7 个用例 PASS。
```powershell
& "C:\Program Files\Git\cmd\git.exe" add src/lib/poseMetrics.ts tests/poseMetrics.test.ts
& "C:\Program Files\Git\cmd\git.exe" commit -m "feat: 实现运动学纯函数引擎与 FMS/SFMA 动作角度规则表"
```

---

### Task 3: 端侧推理引擎 (`src/lib/poseEngine.ts`) 与 Canvas 渲染/压缩导出器 (`src/lib/poseRenderer.ts`)

**Files:**
- Create: `src/lib/poseEngine.ts`
- Create: `src/lib/poseRenderer.ts`
- Test: `tests/poseEngineAndRenderer.test.ts`

**Interfaces:**
- Consumes: `NormalizedPoint`, `PoseAnalysisReport`, `POSE_VISIBILITY_THRESHOLD` from `src/lib/poseMetrics.ts`; `assetUrl` from `src/lib/assetUrl.ts`.
- Produces:
  - `src/lib/poseEngine.ts`:
    - `export type PoseDelegate = 'GPU' | 'CPU';`
    - `export type PoseRunningMode = 'IMAGE' | 'VIDEO';`
    - `export interface PoseDetectionOutput { detected: boolean; landmarks: NormalizedPoint[]; worldLandmarks: NormalizedPoint[]; delegate: PoseDelegate; inferenceMs: number; visibleCount: number; avgVisibility: number; sourceWidth: number; sourceHeight: number; }`
    - `export interface PoseVisionModuleLike { FilesetResolver: { forVisionTasks: (wasmPath: string) => Promise<unknown> }; PoseLandmarker: { createFromOptions: (vision: unknown, options: Record<string, unknown>) => Promise<PoseLandmarkerLike> }; }`
    - `export function createPoseEngine(deps?: { loadVisionModule?: () => Promise<PoseVisionModuleLike>; resolveAsset?: (p: string) => string; now?: () => number; })` -> 返回 `{ init(mode?: PoseRunningMode), detectImage(image, width, height), detectVideoFrame(video, timestampMs, width, height), getActiveDelegate(), dispose() }`
    - `export const poseEngine = createPoseEngine();`（默认走懒加载 `() => import('@mediapipe/tasks-vision')` + `assetUrl`）
  - `src/lib/poseRenderer.ts`:
    - `export interface PoseOverlayOptions { showSkeleton: boolean; showAngles: boolean; showReferenceLines: boolean; colorByConfidence: boolean; showWatermark: boolean; }`
    - `export const DEFAULT_POSE_OVERLAY_OPTIONS: PoseOverlayOptions`
    - `export function computeExportDimensions(srcWidth: number, srcHeight: number, maxSide?: number): { width: number; height: number; scale: number }`
    - `export function renderPoseToCanvas(canvas: HTMLCanvasElement, source: CanvasImageSource, sourceWidth: number, sourceHeight: number, detection: PoseDetectionOutput, report: PoseAnalysisReport, options?: Partial<PoseOverlayOptions>): void`
    - `export function exportAnnotatedJpeg(canvas: { width: number; height: number; toDataURL: (type: string, quality?: number) => string }, maxBase64Bytes?: number): { dataUrl: string; quality: number; byteLength: number }`

- [ ] **Step 1: 编写单元测试 `tests/poseEngineAndRenderer.test.ts`（先红后绿）**

```typescript
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPoseEngine } from '../src/lib/poseEngine.ts';
import { computeExportDimensions, exportAnnotatedJpeg } from '../src/lib/poseRenderer.ts';

test('poseEngine 在 GPU 初始化失败时静默降级到 CPU 并复用实例', async () => {
  const attempts: string[] = [];
  let closedCount = 0;
  const fakeLandmarker = {
    detect: () => ({
      landmarks: [Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }))],
      worldLandmarks: [Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.9 }))],
    }),
    detectForVideo: () => ({ landmarks: [], worldLandmarks: [] }),
    close: () => { closedCount += 1; },
  };
  const engine = createPoseEngine({
    resolveAsset: (p) => `/sub/${p}`,
    loadVisionModule: async () => ({
      FilesetResolver: { forVisionTasks: async () => ({ ok: true }) },
      PoseLandmarker: {
        createFromOptions: async (_v, opts: any) => {
          const delegate = opts.baseOptions.delegate;
          attempts.push(delegate);
          if (delegate === 'GPU') throw new Error('WebGL unavailable');
          return fakeLandmarker;
        },
      },
    }),
  });

  const out1 = await engine.detectImage({} as any, 800, 600);
  assert.deepEqual(attempts, ['GPU', 'CPU']);
  assert.equal(out1.detected, true);
  assert.equal(out1.delegate, 'CPU');
  assert.equal(out1.visibleCount, 33);

  // 二次同模式调用应复用实例，不再重建
  const out2 = await engine.detectImage({} as any, 800, 600);
  assert.deepEqual(attempts, ['GPU', 'CPU']);
  assert.equal(out2.detected, true);

  // 切换到 VIDEO 模式时关闭旧实例，空检测返回 detected=false
  const outVideo = await engine.detectVideoFrame({} as any, 1200, 800, 600);
  assert.equal(closedCount, 1);
  assert.equal(outVideo.detected, false);
  engine.dispose();
  assert.equal(closedCount, 2);
});

test('computeExportDimensions 保持超大竖图宽高比且最长边不超过 1600', () => {
  const portrait = computeExportDimensions(3000, 4000, 1600);
  assert.deepEqual({ width: portrait.width, height: portrait.height }, { width: 1200, height: 1600 });
  const small = computeExportDimensions(800, 600, 1600);
  assert.deepEqual({ width: small.width, height: small.height }, { width: 800, height: 600 });
});

test('exportAnnotatedJpeg 在超出体积上限时自动降质重试', () => {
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
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test tests/poseEngineAndRenderer.test.ts`
Expected: FAIL with module not found `src/lib/poseEngine.ts`.

- [ ] **Step 3: 实现 `src/lib/poseEngine.ts` 与 `src/lib/poseRenderer.ts`**

- `poseEngine.ts`：
  - 使用工厂函数 `createPoseEngine` 支持依赖注入测试；默认 `loadVisionModule` 使用 `() => import('@mediapipe/tasks-vision')` 实现交互级懒加载；
  - `resolveAsset` 默认采用 `assetUrl`（避免在纯 Node 测试中因 `import.meta.env` 为空崩溃，对 `import.meta.env?.BASE_URL` 做兜底）；
  - 记住已降级到 `CPU` 的状态（避免切换 `IMAGE`/`VIDEO` 时重复触发 GPU 报错）。
  - `detectVideoFrame` 保证传给 MediaPipe 的 `timestampMs` 严格单调递增（防止用户拖拽视频往回跳帧导致 MediaPipe `Packet timestamp mismatch` 报错！）。
- `poseRenderer.ts`：
  - 内置 MediaPipe 33 点标准骨架连接对 `POSE_CONNECTIONS`（无需在渲染层同步 import MediaPipe）；
  - 按 `PoseOverlayOptions` 逐层绘制：原画面 → 参考基线（虚线）→ 骨架连线（置信度 `< 0.45` 跳过，开启 `colorByConfidence` 时绿/琥珀/灰分级着色）→ 关节节点 → 目标关节半透明扇形角度弧与高清圆角数值胶囊 → 底部动衡水印条（动作名 + 核心度数 + `AI 辅助测量参考`）。
  - `exportAnnotatedJpeg` 依次尝试质量 `[0.84, 0.72, 0.60]`，遇到 base64 长度 `<= maxBase64Bytes`（默认 `1_400_000`）即返回。

- [ ] **Step 4: 运行测试确认通过并提交**

Run: `node --test tests/poseEngineAndRenderer.test.ts`
Expected: 全部 3 个用例 PASS。
```powershell
& "C:\Program Files\Git\cmd\git.exe" add src/lib/poseEngine.ts src/lib/poseRenderer.ts tests/poseEngineAndRenderer.test.ts
& "C:\Program Files\Git\cmd\git.exe" commit -m "feat: 实现 MediaPipe 端侧懒加载推理引擎与 Canvas 渲染导出器"
```

---

### Task 4: 滑帘组件扩展 (`ImageCompareCurtain.tsx`)、内置示例表与统一核心工作台 (`PoseAnalyzerWorkbench.tsx`)

**Files:**
- Modify: `src/components/ImageCompareCurtain.tsx`
- Create: `src/data/poseSamples.ts`
- Create: `src/components/PoseAnalyzerWorkbench.tsx`

**Interfaces:**
- Consumes: `poseEngine`, `PoseDetectionOutput` (`poseEngine.ts`); `analyzePoseMetrics`, `POSE_PRESETS`, `PosePresetId`, `PoseAnalysisReport`, `resolvePresetIdForMovement` (`poseMetrics.ts`); `renderPoseToCanvas`, `exportAnnotatedJpeg`, `DEFAULT_POSE_OVERLAY_OPTIONS`, `PoseOverlayOptions` (`poseRenderer.ts`); `assetUrl` (`assetUrl.ts`); `usePhonePreview` (`PhonePreviewShell.tsx`).
- Produces:
  - `ImageCompareCurtain` 新增可选 props：`startLabel?: string`, `finishLabel?: string`, `caption?: string`, `aspectClassName?: string`（全部带原默认值）。
  - `POSE_SAMPLES`（`src/data/poseSamples.ts`）：内置代表动作示例数组（`{ id, presetId, titleZh, tagZh, imagePath, cameraHint }`），所有图片经 `assetUrl(imagePath)` 加载。
  - `PoseAnalyzerWorkbench` props：
    ```ts
    export interface PoseAnalyzerWorkbenchProps {
      mode: 'lab' | 'assessment';
      initialPresetId?: PosePresetId;
      initialSourceUrl?: string | null;
      initialSourceType?: 'image' | 'video';
      defaultSampleUrl?: string | null;
      movementTitle?: string;
      saving?: boolean;
      onSaveAnnotated?: (payload: {
        filename: string;
        mimeType: 'image/jpeg';
        dataBase64: string;
        summaryText: string;
        appendNote: boolean;
      }) => Promise<void> | void;
    }
    ```

- [ ] **Step 1: 扩展 `src/components/ImageCompareCurtain.tsx`**

向后兼容地增加可选 `startLabel = '起始姿势'`、`finishLabel = '完成姿势'`、`caption`、`aspectClassName = 'aspect-[4/3]'`，不改动原有调用方行为。

- [ ] **Step 2: 创建 `src/data/poseSamples.ts`**

配置精选内置示例图（覆盖深蹲、主动直腿上抬、跨栏步、直线弓箭步、过顶深蹲、单腿站立等代表动作，路径指向 `images/fms/*.jpg` 与 `images/sfma/*.jpg`，在 Task 7 实测验证检出稳定性后微调保留 100% 稳定项）。

- [ ] **Step 3: 创建 `src/components/PoseAnalyzerWorkbench.tsx`**

实现要点：
- **输入源支持**：
  1. 「一键加载示例图」标签条（`mode="lab"` 展示全部示例，`mode="assessment"` 提供「试用当前动作示例图」按钮并支持传入已上传的 `initialSourceUrl`）；
  2. 本地「选照片 / 选短视频」按钮（图片限制 `<= 24MB`，视频限制 `<= 20MB`，视频通过 `URL.createObjectURL` 挂载 `<video playsInline muted crossOrigin="anonymous">`，卸载时自动 `URL.revokeObjectURL` 防泄漏）；
  3. 短视频提供播放/暂停、进度条拖动、`−0.1s` / `+0.1s` 步进微调以及「分析当前帧」按钮。
- **分析与可视化区**：
  - 状态机：`idle` / `loading-model`（首次下载 WASM/模型提示“正在初始化端侧 AI 模型（首次约 2–4 秒）…”）/ `analyzing` / `ready` / `error`；
  - 视图切换：「AI 骨骼画布」↔「原图 / 标注滑帘对照」（使用 `ImageCompareCurtain`，传入原图快照 Data URL 与带标注 Canvas Data URL）；
  - 图层开关胶囊：骨架连线 / 角度标尺 / 参考基线 / 置信度热色 / 动衡水印（切换时仅重绘 Canvas，不重复跑推理，0ms 响应！）；
  - 无人像或遮挡时展示清晰琥珀色/玫瑰色中文提示卡片。
- **指标与操作区**：
  - `mode="lab"` 顶部/侧边展示端侧工程指标条（`WebGL GPU` / `CPU 降级` · `XX ms` · `有效关键点 N/33` · `平均置信度 XX%`）；
  - 关键角度卡片列表（度数、参考区间、状态徽标）+ 中文观察摘要 + 醒目临床免责注脚；
  - `mode="lab"` 底部操作：「下载带标注图片（JPEG）」+「复制中文角度摘要」；
  - `mode="assessment"` 底部操作：复选框「同时将角度摘要追加到观察备注」（默认勾选）+ 主按钮「保存标注图到当前动作」（调用 `exportAnnotatedJpeg` 后触发 `onSaveAnnotated`）。
- 严格采用 `usePhonePreview().isMobileUi` 控制单列/双列布局。

- [ ] **Step 4: 类型检查并提交**

Run: `npx.cmd tsc --noEmit`
Expected: 退出码 0，无 TypeScript 报错。
```powershell
& "C:\Program Files\Git\cmd\git.exe" add src/components/ImageCompareCurtain.tsx src/data/poseSamples.ts src/components/PoseAnalyzerWorkbench.tsx
& "C:\Program Files\Git\cmd\git.exe" commit -m "feat: 扩展滑帘对比组件并实现统一 AI 姿态分析工作台"
```

---

### Task 5: 免登录 `#/pose-lab` 独立实验室页、登录页入口与双端导航集成

**Files:**
- Create: `src/pages/PoseLabPage.tsx`
- Modify: `src/App.tsx`
- Modify: `src/pages/LoginPage.tsx`
- Modify: `src/components/Navbar.tsx`

**Interfaces:**
- Consumes: `PoseAnalyzerWorkbench` (`PoseAnalyzerWorkbench.tsx`), `PreviewSwitchPill`, `usePhonePreview` (`PhonePreviewShell.tsx`).
- Produces:
  - 路由 `#/pose-lab`（免登录可直达；已登录时纳入 `Navbar` 壳层）
  - `PoseLabPage` props: `{ isGuest?: boolean; onNavigate: (hash: string) => void }`

- [ ] **Step 1: 创建 `src/pages/PoseLabPage.tsx`**

- 当 `isGuest` 为 `true` 时，顶部显示轻量青玉访客条（动衡品牌图标 + 「AI 姿态分析 · 免登录演示」+ 桌面端 `PreviewSwitchPill` + 「进入教练工作台」按钮跳转 `#/login`）；
- 主体渲染标题简介 + `PoseAnalyzerWorkbench` (`mode="lab"`) + 底部端侧技术说明小卡（说明 MediaPipe Pose Landmarker 端侧 WASM/WebGL 推理、本地零上传隐私保护及版本 B 实时追踪演进规划）。

- [ ] **Step 2: 修改 `src/App.tsx`、`src/pages/LoginPage.tsx`、`src/components/Navbar.tsx`**

- `src/App.tsx`：
  - 在 `checkingAuth` / `if (!coach)` 前增加 `const isPoseLab = route === '/pose-lab';` 分支：若 `!coach && isPoseLab`（不依赖 auth 阻塞，访客秒开！），根据 `isFramedDesktop` 包装渲染 `<PoseLabPage isGuest onNavigate={navigate} />`；
  - 已登录态的 `renderPage()` 中增加 `if (route === '/pose-lab') return <PoseLabPage onNavigate={navigate} />;`；
  - `LoginPage` 增加 `onOpenPoseLab={() => navigate('#/pose-lab')}` 回调。
- `src/pages/LoginPage.tsx`：在登录按钮下方（演示账号说明卡上方）新增次级高亮按钮 **「免登录体验 AI 姿态分析（MediaPipe）」**（图标 `ScanLine` 或 `Sparkles`），点击调用 `onOpenPoseLab()`。
- `src/components/Navbar.tsx`：
  - 新增 `const isPoseLab = currentRoute.startsWith('/pose-lab');`；
  - 桌面端侧栏核心导航在「工作台与会员」与「动作图鉴」之间新增「AI 姿态分析」按钮（带 `Beta` 或 `AI` 轻徽标）；
  - 移动端底部浮窗胶囊导航扩展为 4 项：`工作台`、`AI 姿态`、`动作图鉴`、`我的`（字号 `10px`/`11px`、`whitespace-nowrap`、`px-1.5`，确保在 375px / 390px 模拟手机框内单行居中不换行）。

- [ ] **Step 3: 类型检查并提交**

Run: `npx.cmd tsc --noEmit`
Expected: 退出码 0。
```powershell
& "C:\Program Files\Git\cmd\git.exe" add src/pages/PoseLabPage.tsx src/App.tsx src/pages/LoginPage.tsx src/components/Navbar.tsx
& "C:\Program Files\Git\cmd\git.exe" commit -m "feat: 新增免登录 AI 姿态分析实验室页并集成登录页与双端导航"
```

---

### Task 6: FMS 与 SFMA 评估页闭环接入 (`MediaUploadField` / `FmsAssessmentPage` / `SfmaAssessmentPage`)

**Files:**
- Modify: `src/components/MediaUploadField.tsx`
- Modify: `src/pages/FmsAssessmentPage.tsx:785-799`
- Modify: `src/pages/SfmaAssessmentPage.tsx:710-722`

**Interfaces:**
- Consumes: `BottomSheet` (`BottomSheet.tsx`), `PoseAnalyzerWorkbench` (`PoseAnalyzerWorkbench.tsx`), `resolvePresetIdForMovement`, `appendPoseNote` (`poseMetrics.ts`), `assetUrl` (`assetUrl.ts`), `api.uploadMedia` (`api.ts`).
- Produces:
  - `MediaUploadField` 扩展 props：
    ```ts
    interface Props {
      urls: string[];
      onChange: (urls: string[]) => void;
      movementCode?: string;
      movementTitle?: string;
      sampleImageUrl?: string;
      onAppendNote?: (summaryText: string) => void;
    }
    ```

- [ ] **Step 1: 升级 `src/components/MediaUploadField.tsx`**

- 操作按钮区新增「AI 骨骼分析」按钮（打开内置 `BottomSheet`：`title="AI 骨骼与角度分析"`、`subtitle={movementTitle || '端侧 MediaPipe 辅助测量'}`、`allowExpand`）；
- 已上传的每个图片/视频缩略图左下角增加快捷「AI 分析」小按钮，点击直接以该 `url` 作为 `initialSourceUrl` 打开 `BottomSheet`；
- 在 `PoseAnalyzerWorkbench` 的 `onSaveAnnotated` 回调中调用 `api.uploadMedia(filename, mimeType, dataBase64)`，成功后 `onChange([...urls, res.url])`，若 `appendNote && onAppendNote` 则调用 `onAppendNote(summaryText)`，随后关闭抽屉。

- [ ] **Step 2: 接入 `src/pages/FmsAssessmentPage.tsx` 与 `src/pages/SfmaAssessmentPage.tsx`**

- `FmsAssessmentPage.tsx`：向 `MediaUploadField` 传入 `movementCode={currentCfg.code}`、`movementTitle={currentCfg.titleZh}`、`sampleImageUrl={assetUrl(currentCfg.finishImage)}`（检查 `fmsConfig.ts` 字段名并用 `assetUrl` 解析）及 `onAppendNote={(summary) => updateItem(currentCfg.code, { notes: appendPoseNote(currentItem.notes, summary) })}`。
- `SfmaAssessmentPage.tsx`：严格保持 `slot.grade !== null` 条件渲染；向 `MediaUploadField` 传入 `movementCode={pattern.code}`、`movementTitle={pattern.titleZh}`、`sampleImageUrl={assetUrl(pattern.image)}` 及 `onAppendNote={(summary) => updateSlot(pattern.code, slot.side, { notes: appendPoseNote(slot.notes, summary) })}`；在 `MediaUploadField` 下方新增一行紧凑 `slot.notes` 输入框（placeholder: `"可补充动作代偿观察或由 AI 骨骼分析自动追加角度摘要..."`）。

- [ ] **Step 3: 类型检查并提交**

Run: `npx.cmd tsc --noEmit`
Expected: 退出码 0。
```powershell
& "C:\Program Files\Git\cmd\git.exe" add src/components/MediaUploadField.tsx src/pages/FmsAssessmentPage.tsx src/pages/SfmaAssessmentPage.tsx
& "C:\Program Files\Git\cmd\git.exe" commit -m "feat: 将 AI 骨骼与角度分析闭环接入 FMS 与 SFMA 评估工作流"
```

---

### Task 7: 真实浏览器全链路实测（含示例图检出筛选）、双模式构建、回归验证与 README 更新

**Files:**
- Modify: `src/data/poseSamples.ts`（按真实浏览器 MediaPipe 推理检出结果剔除任何不稳定示例图）
- Modify: `README.md`

- [ ] **Step 1: 运行全部单元测试与双模式构建**

```powershell
npm.cmd run test:pose
npm.cmd run build:pages
npm.cmd run build
node scripts/verify-app.mjs
```
Expected:
- `test:pose` 全部用例 PASS；
- `build:pages` 与 `build` 退出码均为 `0`，检查 `dist/assets/` 确认 `@mediapipe/tasks-vision` 被 Vite 拆分为独立懒加载 chunk 而非打入主入口 bundle；
- `verify-app.mjs` 输出 `ALL_API_AND_DOMAIN_CHECKS_PASSED`。

- [ ] **Step 2: 启动子路径静态演示服务器并用 `browser` 子代理做全链路实测**

1. 在 `dist/` 上以 `/dongheng-fms-sfma/` 子路径运行本地静态测试服务器（使用 `npm.cmd run build:pages` 产物，确保 `.wasm` MIME 为 `application/wasm`）；
2. 委派 `browser` 子代理完成以下 6 项硬核实测：
   - **首屏零预加载**：打开登录页，核查 Network 无任何 `mediapipe/` 或 `.wasm`/`.task` 请求；
   - **免登录直达实验室**：点击「免登录体验 AI 姿态分析」进入 `#/pose-lab`，逐一点击所有内置示例图按钮，记录每张图的 `detected`、有效关键点数与推理后端（若某张 3D 插图未能稳定检出，立刻从 `src/data/poseSamples.ts` 剔除并重测）；
   - **可视化与滑帘对照**：切换图层开关与「原图 / 标注滑帘对照」，验证 0 console errors、0 4xx/5xx；
   - **仿真手机壳 `?preview=phone`**：登录 `coach/123456`，验证底部 4-Tab 导航单行无换行，进入林致远或张浩然 FMS 评估页，打开「AI 骨骼分析」`BottomSheet` 确认抽屉完全收束在模拟 iPhone 机身内；
   - **评估闭环与持久化**：在 FMS 评估页运行 AI 骨骼分析 → 点击「保存标注图到当前动作」（勾选追加备注）→ 核实缩略图与 `notes` 均已更新 → 刷新页面验证 `localStorage` 持久化；
   - **SFMA 回归**：进入 SFMA 评估页，确认未评级槽位不开放媒体上传，选级后可打开 AI 骨骼分析并正常写入 `slot.notes` 与 `media_urls`。

- [ ] **Step 3: 更新 `README.md` 并最终复测提交**

在 `README.md` 补充：
- 「端侧 AI 骨骼与关节角度分析（MediaPipe Pose Landmarker）」核心功能与架构亮点说明（懒加载、自托管离线 WASM/模型、GPU->CPU 降级、2D 视觉一致主口径 + 3D 辅助、可单测运动学引擎、面向实时视频流的版本 B 扩展设计）；
- 在线免登录体验直达链接 `https://daikouzhao777-boop.github.io/dongheng-fms-sfma/#/pose-lab`。

若调整了 `src/data/poseSamples.ts` 或 `README.md`，重新运行 `npm.cmd run test:pose`、`npm.cmd run build:pages`、`npm.cmd run build`、`node scripts/verify-app.mjs` 全部通过后提交。
```powershell
& "C:\Program Files\Git\cmd\git.exe" add src/data/poseSamples.ts README.md
& "C:\Program Files\Git\cmd\git.exe" commit -m "docs: 补充 MediaPipe 端侧 AI 姿态分析架构说明与实测示例收敛"
```
