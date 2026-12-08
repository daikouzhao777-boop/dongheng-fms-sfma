# 动衡 FMS + SFMA 一体化运动功能评估平台（V2 Optical Biomechanics）

[![Live Demo](https://img.shields.io/badge/在线体验-工作台首页-176C6B?style=for-the-badge)](https://daikouzhao777-boop.github.io/dongheng-fms-sfma/)
[![Pose Lab](https://img.shields.io/badge/免登录直达-AI姿态光学暗房-2FD3C5?style=for-the-badge&logoColor=061313)](https://daikouzhao777-boop.github.io/dongheng-fms-sfma/#/pose-lab)
[![Mobile Preview](https://img.shields.io/badge/iPhone仿真壳-移动端预览-0F2322?style=for-the-badge)](https://daikouzhao777-boop.github.io/dongheng-fms-sfma/?preview=phone)
![Tech](https://img.shields.io/badge/React_19_+_MediaPipe_+_Worker-60fps端侧视觉-143332?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-3a4b4a?style=for-the-badge)

> **0 毫秒交互首屏 · 浏览器端侧 60fps 骨骼追踪 · 100% 简体中文临床 FMS + SFMA 工作台**  
> 专为健身教练与体能康复工作室打造。支持 **GitHub Pages 纯前端静态演示模式**（零后端，基于浏览器本地持久化）与 **Node.js + SQLite 本地完整全栈模式**。

---

## 为什么值得花 30 秒体验？

| 体验入口 | 零门槛交互亮点 | 实测工程指标 |
| :--- | :--- | :--- |
| **[互动入口舞台](https://daikouzhao777-boop.github.io/dongheng-fms-sfma/)** | 首屏直接可拖「过顶深蹲原图 ↔ 33 点量角器」激光滑帘；**一键秒进演示工作台**免手填密码 | 入口主包 **`84.01 kB`**（gzip `27.51 kB`），相对旧版 `606.45 kB` 体积大幅瘦身 |
| **[AI 姿态光学暗房](https://daikouzhao777-boop.github.io/dongheng-fms-sfma/#/pose-lab)** | **0ms 秒开预演** + 7 组示例一键切换 + 短视频帧步进 + **版本 B 实时摄像头 60fps 追踪与 3 秒倒计时抓拍** | 图层切换与滑帘拖动 **零 `toDataURL` 同步编码**；二次示例切换命中 **LRU 0ms 缓存** |
| **[桌面 iPhone 仿真壳](https://daikouzhao777-boop.github.io/dongheng-fms-sfma/?preview=phone)** | 在电脑浏览器直接预览居中 406px iPhone 手机框与浮窗胶囊 TabBar、跟手拖拽抽屉与 3D 人体翻面 | 全站路由级 `React.lazy` 拆包，Worker 与 MediaPipe SDK 仅交互期按需载入 |

---

## 端侧 AI 视觉推理与极速架构（V2）

```mermaid
flowchart LR
    U["首屏 / 实验室交互"] -->|"0ms 内置真实 33 点预演"| C["LiveCanvasCurtain 硬件加速双层滑帘 (<0.5ms)"]
    U -->|"requestIdleCallback / Hover 静默预热"| E["poseEngine 加速调度器"]
    E -->|"ImageBitmap Transferable 零拷贝"| W["pose.worker.ts 独立 Worker 线程"]
    W -->|"Strict Cache-First (sw.js v4)"| MP["MediaPipe Pose Landmarker (WebGL GPU -> CPU)"]
    W -->|"实时摄像头帧"| F["One-Euro 自适应防抖滤波"]
    E -->|"单图结果"| L["16 槽 LRU 关键点缓存 (二次 0ms)"]
    F & L --> M["poseMetrics.ts 2D 视觉一致主口径 + 3D worldLandmarks"]
    M --> R["poseRenderer.ts 双层微光骨骼 + 15°刻度量角器 + 防碰撞标签"]
```

- **性能实测对比（V1 → V2，`vite build --mode pages`）**：
  - 入口静态 JS 主包：`606.45 kB` → **`84.01 kB`**（拆出 `react-vendor` / `lucide-icons` 及 8 个按需路由 chunk，MediaPipe `vision_bundle` 保持 `155.38 kB` 独立按需加载）
  - `#/pose-lab` 首屏呈现：灰度空白等待态 → **0ms 真实 33 点深蹲预演 + 后台静默预热**
  - 滑帘与图层重绘：每次同步调用 `canvas.toDataURL` → **纯双层硬件 `clip-path` + 矢量重绘（导出时按需生成 JPEG）**
  - 缓存与重复切换：SWR 后台重复校验 ~20MB 资源 → **`sw.js v4` 严格 Cache-First（命中 0 网络）+ 16 槽 LRU 关键点缓存**

---

## 核心临床与交互功能

- **FMS 7 项非阻塞流畅评分 + 3 项必做排除测试防漏测拦截**
  - 支持双侧动作自动取低分、左右不对称自动标记、排除测试阳性或 0 分强制红灯痛点标注
  - 针对第 4 项（肩部灵活性）、第 6 项（躯干稳定俯卧撑）、第 7 项（旋转稳定性）强制拦截未确认 `'NA'` 排除测试的完成提交
- **FMS → SFMA 按需流转与 Breakouts 临床决策树**
  - 完成 FMS 后可自由点选异常项推荐 SFMA 顶层重点模式，支持 15 项（10 模式含左右分侧）FN / FP / DN / DP 评测
  - 对 DN / DP 模式自动展开循证交互式 Breakouts 拆解树，精准区分 `JMD`、`TED`、`SMCD` 与 `PAIN_REFERRAL`
- **高精度数据可视化与触控动效**
  - **7 维动态雷达图**：SVG 弹性 Morph 变形 + 历史复测对比叠层 + 选中轴聚光灯
  - **FMS 历史趋势图**：Catmull-Rom 平滑曲线 + 14 分损伤风险参考线 + 水平搓擦（Scrub）读数
  - **3D 正背面人体痛点热区图**：15 关节精确坐标、左右分句独立解析、手机端 3D 透视翻面与痛点详情联动底抽屉
  - **高清动作图鉴**：FMS 7 项配「起始 / 完成」双图与拖拽「滑帘对照」，3 项排除与 SFMA 10 项配 16:9 双联高清图解
- **端侧 AI 骨骼与关节角度分析（MediaPipe Pose Landmarker，版本 A + 版本 B）**
  - **照片 / 短视频抽帧 + 实时摄像头 60fps 追踪**：支持 `0.1s` 步进定帧、前置/后置切换、One-Euro 自适应防抖、3 秒倒计时抓拍与快门定格
  - **精密量角器光学渲染**：双层微光骨骼、低置信度虚线淡化、`15°` 刻度扇形量角器 + **标签自动防碰撞避让**
  - **评估闭环与临床边界**：深度嵌入 FMS/SFMA 评估媒体区，一键导出自适配体积（`<= 1.4MB`）带铭牌高清 JPEG 留档并追加中文观察摘要（全程标注「AI 辅助测量参考，不替代临床评分与疼痛判断」）
- **只读分享报告**：一键复制 `#/share/<token>` 免登录分享链接供会员手机查看

---

## 在线演示账号与内置会员

- **默认教练账号**：`coach` / 密码：`123456`（首页支持「一键秒进教练演示工作台」）
- **内置演示会员**：
  - **林致远**：含 30 天前（13 分）与近期复测（16 分）两次 FMS，展示 7 维雷达对比、趋势曲线与复测提升对照报告
  - **苏婉清**：含 FMS 右肩灵活性排除测试阳性（0 分预警）转入 SFMA 15 项顶层评估与 Breakouts 拆解定位（胸椎 `JMD` + 右肩 `PAIN_REFERRAL`）
  - **张浩然**：干净会员档案，适合完整走通新建 FMS / 必做排除测试防漏测校验 / 转入 SFMA 全流程

---

## 两种运行模式

| 特性 | 模式一：GitHub Pages 纯静态演示版 | 模式二：本地完整全栈版 |
| :--- | :--- | :--- |
| 运行依赖 | 无后端，纯静态站点托管 | Node.js 22+（内置 `node:sqlite`） |
| 数据存储 | 浏览器 `localStorage`（含一键重置） | SQLite WAL 持久化 + 本地磁盘上传 |
| 构建命令 | `npm run build:pages` | `npm run build` |
| 启动命令 | 任意静态托管 / GitHub Pages | `npm start`（监听 `http://localhost:3001`） |

---

## 快速开始

### 1. 环境准备

- 推荐 **Node.js 22.x**（后端使用了 Node.js 原生内置 `node:sqlite`，无需额外安装原生编译工具）

```bash
npm install
```

### 2. 本地全栈开发与运行

- **启动生产全栈服务**（构建前端并由 Node.js 提供 API + 页面）：

```bash
npm run build
npm start
```

访问 `http://localhost:3001`（或 `http://localhost:3001/?preview=phone`）。

- **前后端热更新开发**：

```bash
# 终端 1：启动 API 后端（默认 3001 端口）
npm run dev:api

# 终端 2：启动 Vite 前端热更新（默认 5173 端口，自动代理 /api 与 /uploads）
npm run dev:web
```

- **运行后端临床逻辑与接口验收脚本，以及 AI 运动学 / 防抖 / 缓存 / Worker 单元测试**：

```bash
npm run test:pose
node scripts/verify-app.mjs
```

### 3. 一键构建并部署到 GitHub Pages

1. 仓库已内置 `.github/workflows/deploy-pages.yml` 与 `.env.pages`（开启 `VITE_STATIC_DEMO=true`）。
2. 将代码推送到 GitHub `main` 分支。
3. 打开仓库的 **Settings → Pages → Build and deployment → Source**，选择 **`GitHub Actions`**。
4. 等待工作流运行完成后，访问 `https://<你的用户名>.github.io/<你的仓库名>/` 即可在线使用静态演示版。

---

## 目录结构

```text
.
├── .github/workflows/deploy-pages.yml  # GitHub Pages 自动构建与部署工作流
├── public/
│   ├── icons/                          # PWA 图标资源
│   ├── images/                         # 3D 人体图与 FMS/SFMA 动作图鉴
│   ├── mediapipe/                      # 自托管 Pose Landmarker 模型与构建期同步的 WASM
│   ├── manifest.webmanifest            # PWA 应用清单（相对子路径兼容）
│   └── sw.js                           # Service Worker v4 严格 Cache-First 静态与 MediaPipe 缓存
├── scripts/
│   ├── sync-mediapipe-wasm.mjs         # 从 node_modules 离线同步 MediaPipe WASM 并校验模型
│   └── verify-app.mjs                  # 后端 API 与临床规则全量校验脚本
├── server/
│   ├── db.mjs                          # SQLite 初始化与示例数据种子
│   ├── domain.mjs                      # FMS/SFMA 临床计分、报告生成与校验逻辑
│   ├── index.mjs                       # 原生 HTTP 服务端与上传处理
│   └── schema.sql                      # 数据库表结构定义
├── src/
│   ├── components/                     # 暗房工作台、硬件滑帘、雷达/趋势图、3D 人体痛点图、BottomSheet 等
│   ├── data/                           # FMS、SFMA 顶层、Breakouts 决策树、示例图与 0ms 深蹲预演包
│   ├── lib/
│   │   ├── api.ts                      # 双模式统一 API 入口（自动切换远程 / 静态演示）
│   │   ├── assetUrl.ts                 # 子路径静态资源解析工具
│   │   ├── bodyMapHelper.ts            # 人体热区聚合映射
│   │   ├── poseCache.ts                # 16 槽 LRU 关键点缓存
│   │   ├── poseEngine.ts               # Worker 优先 + 主线程无缝回退加速推理引擎
│   │   ├── poseFilter.ts               # 零依赖 One-Euro 自适应实时防抖滤波器
│   │   ├── poseMetrics.ts              # 运动学纯函数引擎与 FMS/SFMA 动作角度规则表
│   │   ├── poseRenderer.ts             # 双层微光骨骼、15° 量角器与标签防碰撞渲染器
│   │   └── staticDemoApi.ts            # 纯前端 localStorage 静态演示引擎
│   ├── workers/
│   │   └── pose.worker.ts              # 独立 Dedicated Web Worker（MediaPipe 异步推理）
│   └── pages/                          # 零摩擦入口舞台、工作台、AI 光学暗房、会员详情、FMS/SFMA 评估等
├── tests/                              # Node 原生 node:test 基础设施、运动学、渲染与速度层单元测试
├── .env.pages                          # 静态演示构建模式环境变量
├── package.json
└── vite.config.ts
```

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
