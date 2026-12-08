import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcWasmDir = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const destWasmDir = path.join(rootDir, 'public', 'mediapipe', 'wasm');
const taskModelPath = path.join(rootDir, 'public', 'mediapipe', 'pose_landmarker_lite.task');
const MIN_MODEL_BYTES = 1_000_000;

if (!fs.existsSync(srcWasmDir)) {
  console.error(`错误：未找到 MediaPipe WASM 源目录：${srcWasmDir}，请先运行 npm install。`);
  process.exit(1);
}

if (!fs.existsSync(taskModelPath)) {
  console.error(`错误：缺少自托管模型文件：${taskModelPath}`);
  process.exit(1);
}

const modelStat = fs.statSync(taskModelPath);
if (modelStat.size <= MIN_MODEL_BYTES) {
  console.error(`错误：模型文件体积异常（${modelStat.size} 字节），预期应大于 ${MIN_MODEL_BYTES} 字节：${taskModelPath}`);
  process.exit(1);
}

fs.rmSync(destWasmDir, { recursive: true, force: true });
fs.mkdirSync(destWasmDir, { recursive: true });
fs.cpSync(srcWasmDir, destWasmDir, { recursive: true, force: true });

const copiedFiles = fs.readdirSync(destWasmDir);
const hasWasm = copiedFiles.some((f) => f.endsWith('.wasm'));
const hasJs = copiedFiles.some((f) => f.endsWith('.js'));
if (!hasWasm || !hasJs) {
  console.error(`错误：同步后的 WASM 目录缺少必要运行时文件（.wasm 或 .js）：${destWasmDir}`);
  process.exit(1);
}

console.log(`已同步 ${copiedFiles.length} 个 MediaPipe WASM 运行时文件至 public/mediapipe/wasm/`);
