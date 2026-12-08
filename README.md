# 动衡 FMS + SFMA 一体化运动功能评估平台

面向健身教练与体能康复工作室的 **100% 简体中文** FMS（功能性动作筛查）+ SFMA（选择性功能动作评估）一体化临床评估与会员可视化工作台。支持 **GitHub Pages 纯前端静态演示模式**（零后端，基于浏览器本地持久化）与 **Node.js + SQLite 本地完整全栈模式**。

---

## 在线演示与体验说明

- **AI 姿态分析免登录直达体验**：[`https://daikouzhao777-boop.github.io/dongheng-fms-sfma/#/pose-lab`](https://daikouzhao777-boop.github.io/dongheng-fms-sfma/#/pose-lab)（内置 7 组 FMS/SFMA 动作示例，无需登录或上传照片即可体验浏览器端侧 AI 骨骼关键点与角度测算）
- **默认教练账号**：`coach` / 密码：`123456`
- **内置演示会员**：
  - **林致远**：含 30 天前（13 分）与近期复测（16 分）两次 FMS，展示 7 维雷达对比、趋势曲线与复测提升对照报告
  - **苏婉清**：含 FMS 右肩灵活性排除测试阳性（0 分预警）转入 SFMA 15 项顶层评估与 Breakouts 拆解定位（胸椎 `JMD` + 右肩 `PAIN_REFERRAL`）
  - **张浩然**：干净会员档案，适合完整走通新建 FMS / 必做排除测试防漏测校验 / 转入 SFMA 全流程
- **桌面端 iPhone 仿真预览窗口**：在链接末尾加上 `?preview=phone`（如 `https://<用户名>.github.io/<仓库名>/?preview=phone`），即可在电脑浏览器内直接预览居中 406px iPhone 手机框效果，也支持真机手机浏览或通过浏览器「添加到主屏幕」作为 PWA 安装。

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
- **端侧 AI 骨骼与关节角度分析（MediaPipe Pose Landmarker）**
  - **独立实验室 & 评估闭环**：提供免登录直达的 `#/pose-lab` 实验室（一键示例 + 照片/短视频抽帧 + 原图/标注滑帘对照），并深度嵌入 FMS/SFMA 评估媒体区，一键导出带骨骼标注的高清 JPEG 留档并将中文角度观察摘要自动追加到备注（明确标注「AI 辅助测量参考，不替代临床评分与疼痛判断」）
  - **端侧工程化架构**：交互级动态懒加载（零首屏包体积增量）、WASM 与 `.task` 模型全量自托管离线兼容（`public/mediapipe/`）、`WebGL GPU -> CPU` 自动降级、基于 `aspect` 校正的 2D 视觉一致主口径 + 3D `worldLandmarks` 空间参考、无 DOM 依赖运动学纯函数引擎（`node:test` 单元测试），且引擎同时封装 `IMAGE` / `VIDEO` 双模式接口以支持未来实时摄像头流扩展
- **只读分享报告**：一键复制 `#/share/<token>` 免登录分享链接供会员手机查看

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

- **运行后端临床逻辑与接口验收脚本，以及 AI 运动学与基础设施单元测试**：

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
│   └── sw.js                           # Service Worker 静态与 MediaPipe 按需缓存
├── scripts/
│   ├── sync-mediapipe-wasm.mjs         # 从 node_modules 离线同步 MediaPipe WASM 并校验模型
│   └── verify-app.mjs                  # 后端 API 与临床规则全量校验脚本
├── server/
│   ├── db.mjs                          # SQLite 初始化与示例数据种子
│   ├── domain.mjs                      # FMS/SFMA 临床计分、报告生成与校验逻辑
│   ├── index.mjs                       # 原生 HTTP 服务端与上传处理
│   └── schema.sql                      # 数据库表结构定义
├── src/
│   ├── components/                     # 雷达图、趋势图、3D 人体痛点图、AI 姿态分析工作台、BottomSheet 等
│   ├── data/                           # FMS、SFMA 顶层、Breakouts 决策树与 AI 示例图配置
│   ├── lib/
│   │   ├── api.ts                      # 双模式统一 API 入口（自动切换远程 / 静态演示）
│   │   ├── assetUrl.ts                 # 子路径静态资源解析工具
│   │   ├── bodyMapHelper.ts            # 人体热区聚合映射
│   │   ├── poseEngine.ts               # MediaPipe 懒加载推理引擎与 GPU->CPU 降级
│   │   ├── poseMetrics.ts              # 运动学纯函数引擎与 FMS/SFMA 动作角度规则表
│   │   ├── poseRenderer.ts             # Canvas 分层骨骼/角度渲染与自适配 JPEG 导出
│   │   └── staticDemoApi.ts            # 纯前端 localStorage 静态演示引擎
│   └── pages/                          # 登录、工作台、AI 姿态实验室、会员详情、FMS/SFMA 评估、报告与图鉴页
├── tests/                              # Node 原生 node:test 基础设施与 AI 运动学单元测试
├── .env.pages                          # 静态演示构建模式环境变量
├── package.json
└── vite.config.ts
```

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
