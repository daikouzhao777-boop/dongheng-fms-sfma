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

test('public/sw.js 升级缓存版本并对 mediapipe/ 仅做严格按需 Cache-First', () => {
  const sw = fs.readFileSync(path.join(rootDir, 'public', 'sw.js'), 'utf8');
  assert.match(sw, /dongheng-static-v4/);
  const precacheBlock = sw.match(/PRECACHE_REL_PATHS\s*=\s*\[[\s\S]*?\]/)?.[0] || '';
  assert.doesNotMatch(precacheBlock, /mediapipe/, 'mediapipe 不得放进首屏 precache');
  assert.match(sw, /if\s*\(relPath\.startsWith\('mediapipe\/'\)\)\s*\{[\s\S]*?if\s*\(cached\)\s*\{\s*return cached;\s*\}/);
});
