# 动衡 MediaPipe Pose Landmarker 端侧 AI 骨骼与关节角度分析设计文档

> **状态**：已审批（2026-12-08）
> **阶段**：版本 A（照片 / 短视频抽帧离线分析；底层架构兼容未来版本 B 实时摄像头）
> **选定方案**：方案 2（评估工作流嵌入 + 免登录 `#/pose-lab` 独立实验室一级入口）

## 1. 意图与背景
为「动衡 FMS + SFMA 一体化运动功能评估平台」（React 19 + Vite 6 + Tailwind CSS 4 + TypeScript + 原生 Node.js `node:http` / `node:sqlite`，兼有 GitHub Pages 纯静态演示版）引入浏览器端侧 AI 骨骼关键点与关节角度测量能力（`@mediapipe/tasks-vision` 的 `PoseLandmarker`）。

本功能明确定位为**「端侧 AI 辅助测量工具 + 面向简历与开源展示的高完成度技术亮点」**：不强求单目摄像头替代教练做临床诊断，而是通过免登录直达的线上实验室、解耦的端侧推理与运动学计算架构、以及与现有 FMS / SFMA 评估及报告的自然闭环，突出前端工程深度与可扩展性。

## 2. 目标、非目标与反目标

### 目标（Goals）
1. **双入口复用同一套核心分析工作台（`PoseAnalyzerWorkbench`）**：
   - **独立实验室 `#/pose-lab`（`PoseLabPage.tsx`，`mode="lab"`）**：支持**免登录公开直达**，`LoginPage.tsx` 提供「免登录体验 AI 姿态分析」入口；已登录态同时出现在 `Navbar.tsx` 桌面左侧栏与手机底部 4-Tab 胶囊导航中。纯前端沙盒闭环：支持下载带标注 JPEG 与一键复制中文角度摘要。
   - **评估工作流嵌入（`MediaUploadField.tsx`，`mode="assessment"`）**：在 FMS 7 项与已评级 SFMA 顶层槽位中，支持对已上传图片/视频、新选图/视频或当前动作内置示例图进行 AI 分析；分析后一键保存带骨骼标注的压缩 JPEG 到 `media_urls`，并可选勾选将中文角度摘要追加到当前动作 `notes`（不覆盖教练原有手写备注）。
2. **零门槛一键内置示例**：内置精选动作示例图（复用项目 `public/images/fms/` 与 `public/images/sfma/` 中经浏览器实测 33 关键点检出稳定的代表动作），访客无需自备健身照片即可在 3 秒内完整体验推理与角度测算。
3. **照片 + 短视频抽帧双支持**：静态图片直接推理；短视频支持播放/暂停、进度条拖动、步进微调并对当前暂停帧推理导出静态标注 JPEG（GitHub Pages 静态演示版中原本刷新丢失的临时视频由此可持久留存标注关键帧）。
4. **专业可视化与滑帘对照**：Canvas 叠加 33 关键点、骨架连线、目标关节角度弧与数值胶囊、动作参考基线及底部动衡水印条；提供图层开关（骨架 / 角度标尺 / 参考基线 / 置信度热色）；复用扩展后的 `ImageCompareCurtain.tsx` 提供「原图 ↔ AI 标注」滑帘对照。
5. **端侧工程化深度与版本 B 扩展性**：
   - 交互触发时动态 `import('@mediapipe/tasks-vision')` 懒加载，首屏零体积增量；
   - WASM 与 `.task` 模型自托管在 `public/mediapipe/` 并经 `assetUrl.ts` 解析，兼容 GitHub Pages 子路径与国内无代理网络；
   - `GPU` 推理失败自动静默降级 `CPU`，实验室视图实时展示端侧性能指标（`WebGL GPU / CPU` · 耗时 `ms` · 有效关键点 `N/33` · 平均置信度）；
   - 运动学计算与动作规则表拆为无 DOM 依赖纯函数模块并配 `node:test` 单元测试；
   - 推理引擎同时封装 `detectPoseOnImage()` 与 `detectPoseOnVideoFrame()`，后续升级版本 B（实时摄像头）无需重构底座。

### 非目标（Non-Goals）
- 本期不做实时摄像头视频流（`getUserMedia`，留给版本 B）。
- 不做整段视频逐帧重编码导出新 MP4/WebM。
- 不自动写入 FMS 0–3 分、不替代疼痛/排除测试判定或 SFMA FN/FP/DN/DP 评级。
- 不修改 SQLite 表结构与既有后端 REST API 契约；实验室页不耦合会员/评估写回选择器。

### 反目标（Anti-Goals）
- 首屏打开时提前加载 WASM 或 `.task` 模型拖慢首屏。
- 在 GitHub Pages 子路径 `/dongheng-fms-sfma/` 或国内无代理网络下因外链 CDN 或绝对根路径报错。
- 在桌面端 `?preview=phone` 仿真手机壳内，分析抽屉溢出机身外，或手机底栏 4 Tab 挤压换行。
- 画面无人或关键点置信度极低时强行乱画畸形骨架或编造角度（必须明确提示并隐藏/灰显低置信度关节）。
- 破坏现有 FMS 第 4/6/7 项排除测试防漏测拦截、SFMA Breakouts 拆解或 `scripts/verify-app.mjs` 回归测试。

## 3. 架构约束与已定工程决策
- **依赖控制**：仅新增 1 个运行时依赖 `@mediapipe/tasks-vision`。
- **资产与构建链路（工程决策）**：
  - `public/mediapipe/pose_landmarker_lite.task`（约 5.6 MB）直接提交到 Git 仓库，保证 GitHub Actions（`npm ci && npm run build:pages`）及国内离线环境零外网拉取；
  - `public/mediapipe/wasm/` 加入 `.gitignore`，通过 `scripts/sync-mediapipe-wasm.mjs` 在 `predev:web` / `prebuild` / `prebuild:pages` 自动从 `node_modules/@mediapipe/tasks-vision/wasm/` 离线同步并校验 `.task` 存在。
- **服务端 MIME 与 PWA 按需缓存**：
  - `server/index.mjs` 的 `MIME_TYPES` 补齐 `.wasm` (`application/wasm`)、`.mjs` (`application/javascript; charset=utf-8`)、`.task` (`application/octet-stream`)、`.webmanifest` (`application/manifest+json`)；
  - `public/sw.js` 升级至 `dongheng-static-v3`，对 `mediapipe/` 走**按需 Cache-First**（绝不放进 `PRECACHE_REL_PATHS`）。
- **双模式图片体积限制**：导出标注 JPEG 最长边 `<= 1600px`，默认质量 `0.84`，若 base64 超过 `1.4MB` 自动降质重试（`0.72` / `0.60`），兼容 `staticDemoApi.ts` 的 `2MB` 上限与本地 `/api/uploads`。
- **SFMA 卡片兼容策略（工程决策）**：维持 `slot.grade !== null` 选定评级后再展示 `MediaUploadField`（不违背后端删除空槽位契约与 `scripts/verify-app.mjs` 断言），并在已评级 SFMA 槽位内补上一行紧凑可编辑的 `slot.notes` 输入框。
- **角度主口径与参考提示（工程决策）**：主展示口径采用 **2D 画面投影角**（确保面板度数与 Canvas 角度弧 100% 视觉一致，不因单目 3D 深度漂移穿帮），同时保留 `worldLandmarks` 3D 坐标用于深度辅助参考；卡片展示客观度数 + 非诊断性生物力学观察参考标签（如左右差值 `> 10°` 提示关注不对称），并全程标注「AI 辅助测量参考，不替代临床评分与疼痛判断」。
- **视觉与仿真手机壳**：沿用青玉临床极简体系（`#176C6B` / `#0f2322` / `#eef3f2`）；响应式严格以 `usePhonePreview().isMobileUi` 控制；评估页弹窗复用 `BottomSheet.tsx` 走 `portalContainer`；全程 100% 简体中文文案。

## 4. 方案选型记录
- **方案 1（仅嵌入评估流）**：改动最轻，但面试官需点进 4 层才能体验亮点，放弃。
- **方案 2（评估流嵌入 + 免登录 `#/pose-lab` 一级入口，已选定）**：核心组件与引擎 100% 复用，兼顾简历直达体验与业务闭环。
- **方案 3（极简通用骨架叠加）**：无内置示例与 FMS 领域规则引擎，工程区分度不足，淘汰。

## 5. 模块结构
- `scripts/sync-mediapipe-wasm.mjs`：离线同步 WASM 并校验 `.task` 模型。
- `public/mediapipe/pose_landmarker_lite.task`：自托管姿态检测模型。
- `src/lib/poseMetrics.ts`：纯函数运动学引擎与 `POSE_PRESETS` 配置表（配 `node:test` 单测）。
- `src/lib/poseEngine.ts`：懒加载单例推理引擎、`GPU -> CPU` 自动降级、`IMAGE`/`VIDEO` 双模式接口。
- `src/lib/poseRenderer.ts`：高清 Canvas 骨架/角度弧/基线/水印渲染与压缩 JPEG 导出器。
- `src/data/poseSamples.ts`：经实测筛选的内置示例动作配置表。
- `src/components/ImageCompareCurtain.tsx`：向后兼容新增可选文案 props。
- `src/components/PoseAnalyzerWorkbench.tsx`：统一工作台（支持 `mode="lab"` 与 `mode="assessment"`）。
- `src/pages/PoseLabPage.tsx`：独立实验室页（兼容免登录访客壳与已登录态）。
- `src/App.tsx`、`src/pages/LoginPage.tsx`、`src/components/Navbar.tsx`、`src/components/MediaUploadField.tsx`、`src/pages/FmsAssessmentPage.tsx`、`src/pages/SfmaAssessmentPage.tsx`、`server/index.mjs`、`public/sw.js`、`README.md`。

## 6. 留给实现阶段决定的细节
- 在浏览器实测现有 `public/images/fms/*.jpg` 与 `public/images/sfma/*.jpg` 后确定最终内置示例清单（仅保留稳定检出的代表动作）。
- Canvas 线条粗细、标签避让偏移与视频步进时长（默认 `±0.1s`）。
