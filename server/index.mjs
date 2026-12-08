import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { initDb } from './db.mjs';
import {
  FMS_MOVEMENT_META,
  SFMA_PATTERN_META,
  ROOT_CAUSE_LABELS,
  SIDE_LABELS,
  verifyPassword,
  sanitizeMediaUrls,
  computeFmsItemOutcome,
  summarizeFmsItems,
  recomputeSfmaPainFlag,
  mapFmsToSuggestedSfmaPatterns,
  generateReportForAssessment,
  safeJsonParse,
} from './domain.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
};

function resolveAuthSecret(uploadsDir, overrideSecret) {
  if (overrideSecret) return overrideSecret;
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const secretFile = path.join(path.dirname(uploadsDir), '.auth_secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

function signToken(payloadObj, secret) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof data.exp !== 'number' || !Number.isFinite(data.exp) || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      total += chunk.length;
      if (total > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(
          Object.assign(new Error(`请求体过大，单次限制 ${Math.max(1, Math.round(maxBytes / (1024 * 1024)))}MB 以内`), {
            statusCode: 413,
          })
        );
        return;
      }
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('JSON 请求格式错误'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function withTx(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}

function detectAllowedMediaExt(buf, origExt, mime) {
  if (buf.length < 4) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return '.gif';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return '.webp';
  if (buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp') return '.mp4';
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return '.webm';
  void origExt;
  void mime;
  return null;
}

function parseOptionalMetric(val, label) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0 || num >= 500) {
    throw Object.assign(new Error(`${label} 必须为合理的正数`), { statusCode: 400 });
  }
  return num;
}

function validateAssessmentBeforeComplete(db, assessmentId, assessmentType) {
  if (assessmentType === 'FMS') {
    const items = db.prepare('SELECT * FROM fms_items WHERE assessment_id = ?').all(assessmentId);
    const scoredItems = items.filter((i) => i.final_score !== null);
    if (scoredItems.length === 0) {
      throw Object.assign(new Error('请至少完成 1 项 FMS 动作评分后再生成报告'), { statusCode: 400 });
    }
    const missingClearing = scoredItems
      .filter((i) => FMS_MOVEMENT_META[i.movement_code]?.hasClearing && i.clearing_test_result === 'NA')
      .map((i) => FMS_MOVEMENT_META[i.movement_code]?.nameZh || i.movement_code);
    if (missingClearing.length > 0) {
      throw Object.assign(
        new Error(`尚有必做排除测试未确认：${missingClearing.join('、')}，请确认阴性或阳性后再完成`),
        { statusCode: 400 }
      );
    }
    return;
  }

  const sfmaCount = db.prepare('SELECT COUNT(*) as c FROM sfma_top_tier_items WHERE assessment_id = ?').get(assessmentId).c;
  if (sfmaCount === 0) {
    throw Object.assign(new Error('请至少评估 1 项 SFMA 顶层模式后再完成报告'), { statusCode: 400 });
  }
}

function hydrateMember(row) {
  if (!row) return null;
  return {
    ...row,
    injury_history: safeJsonParse(row.injury_history_json, []),
  };
}

function getFullAssessment(db, assessmentId) {
  const assessment = db.prepare('SELECT * FROM assessments WHERE id = ?').get(assessmentId);
  if (!assessment) return null;

  const member = hydrateMember(db.prepare('SELECT * FROM members WHERE id = ?').get(assessment.member_id));
  const fmsItems = db
    .prepare('SELECT * FROM fms_items WHERE assessment_id = ?')
    .all(assessment.id)
    .sort((a, b) => (FMS_MOVEMENT_META[a.movement_code]?.sortOrder ?? 99) - (FMS_MOVEMENT_META[b.movement_code]?.sortOrder ?? 99))
    .map((item) => ({
      ...item,
      is_asymmetric: Boolean(item.is_asymmetric),
      media_urls: safeJsonParse(item.media_urls_json, []),
      nameZh: FMS_MOVEMENT_META[item.movement_code]?.nameZh ?? item.movement_code,
    }));

  const sfmaTopTierItems = db
    .prepare('SELECT * FROM sfma_top_tier_items WHERE assessment_id = ?')
    .all(assessment.id)
    .sort((a, b) => (SFMA_PATTERN_META[a.pattern_code]?.sortOrder ?? 99) - (SFMA_PATTERN_META[b.pattern_code]?.sortOrder ?? 99))
    .map((item) => ({
      ...item,
      needs_breakout: Boolean(item.needs_breakout),
      suggested_from_fms: Boolean(item.suggested_from_fms),
      media_urls: safeJsonParse(item.media_urls_json, []),
      nameZh: SFMA_PATTERN_META[item.pattern_code]?.nameZh ?? item.pattern_code,
      sideLabel: SIDE_LABELS[item.side] ?? item.side,
    }));

  const sfmaBreakouts = db
    .prepare('SELECT * FROM sfma_breakout_records WHERE assessment_id = ? ORDER BY created_at ASC')
    .all(assessment.id)
    .map((row) => ({
      ...row,
      decision_path: safeJsonParse(row.decision_path_json, []),
      patternNameZh: SFMA_PATTERN_META[row.pattern_code]?.nameZh ?? row.pattern_code,
      sideLabel: SIDE_LABELS[row.side] ?? row.side,
      rootCauseLabel: ROOT_CAUSE_LABELS[row.root_cause] ?? row.root_cause,
    }));

  let triggeredByAssessment = null;
  if (assessment.triggered_by_assessment_id) {
    const src = db.prepare('SELECT id, assessment_type, total_score, has_pain_flag, assessed_at FROM assessments WHERE id = ?').get(assessment.triggered_by_assessment_id);
    if (src) {
      const srcPainItems = db
        .prepare("SELECT movement_code, pain_location, clearing_test_result, final_score FROM fms_items WHERE assessment_id = ? AND (final_score = 0 OR clearing_test_result = 'POSITIVE')")
        .all(src.id)
        .map((r) => ({ ...r, nameZh: FMS_MOVEMENT_META[r.movement_code]?.nameZh ?? r.movement_code }));
      triggeredByAssessment = { ...src, has_pain_flag: Boolean(src.has_pain_flag), painItems: srcPainItems };
    }
  }

  const linkedSfmaList = db
    .prepare('SELECT id, status, has_pain_flag, assessed_at FROM assessments WHERE triggered_by_assessment_id = ? ORDER BY created_at DESC')
    .all(assessment.id)
    .map((r) => ({ ...r, has_pain_flag: Boolean(r.has_pain_flag) }));

  const reportRow = db.prepare('SELECT id, share_token, created_at FROM assessment_reports WHERE assessment_id = ?').get(assessment.id);

  const suggestedFromRows = sfmaTopTierItems.filter((i) => i.suggested_from_fms).map((i) => i.pattern_code);
  const storedSuggested = safeJsonParse(assessment.suggested_patterns_json, []);
  const suggestedPatterns = Array.from(new Set([...storedSuggested, ...suggestedFromRows]));

  return {
    ...assessment,
    has_pain_flag: Boolean(assessment.has_pain_flag),
    suggested_patterns: suggestedPatterns,
    member,
    fms_items: fmsItems,
    sfma_top_tier_items: sfmaTopTierItems,
    sfma_breakouts: sfmaBreakouts,
    triggered_by_assessment: triggeredByAssessment,
    linked_sfma_list: linkedSfmaList,
    report: reportRow || null,
  };
}

export function createAppServer({ db, uploadsDir, authSecret: overrideSecret }) {
  const authSecret = resolveAuthSecret(uploadsDir, overrideSecret);
  const resolvedUploadsDir = path.resolve(uploadsDir);
  const resolvedDistDir = path.resolve(DIST_DIR);

  const requireAuth = (req, res) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const claims = verifyToken(token, authSecret);
    if (!claims) {
      sendJson(res, 401, { error: '登录已过期或未授权，请重新登录' });
      return null;
    }
    const coach = db.prepare('SELECT id, username, display_name, gym_name FROM coaches WHERE id = ?').get(claims.sub);
    if (!coach) {
      sendJson(res, 401, { error: '教练账号不存在' });
      return null;
    }
    return coach;
  };

  const server = http.createServer(async (req, res) => {
    try {
      const rawUrlPath = (req.url || '/').split('?')[0];
      let decodedRawPath;
      try {
        decodedRawPath = decodeURIComponent(rawUrlPath);
      } catch {
        sendJson(res, 400, { error: '请求路径包含非法字符编码' });
        return;
      }
      if (decodedRawPath.split('/').some((seg) => seg === '.' || seg === '..') || decodedRawPath.includes('\\')) {
        sendJson(res, 400, { error: '请求路径包含非法目录段' });
        return;
      }
      const urlObj = new URL(req.url || '/', 'http://localhost');
      const pathname = decodeURIComponent(urlObj.pathname);
      const method = req.method || 'GET';

      // Serve uploaded files safely
      if (pathname.startsWith('/uploads/') && method === 'GET') {
        const rawName = pathname.slice('/uploads/'.length);
        if (!rawName || rawName === '.' || rawName === '..' || rawName.includes('/') || rawName.includes('\\')) {
          res.writeHead(400);
          res.end('Bad Request');
          return;
        }
        const filePath = path.resolve(resolvedUploadsDir, rawName);
        if (!filePath.startsWith(resolvedUploadsDir + path.sep) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
        });
        const stream = fs.createReadStream(filePath);
        stream.on('error', () => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
        stream.pipe(res);
        return;
      }

      // API Routes
      if (pathname.startsWith('/api/')) {
        // 1. Auth Login
        if (pathname === '/api/auth/login' && method === 'POST') {
          const body = await readJsonBody(req);
          const username = String(body.username ?? '').trim();
          const password = String(body.password ?? '');
          const coach = db.prepare('SELECT * FROM coaches WHERE username = ?').get(username);
          if (!coach || !verifyPassword(password, coach.password_hash)) {
            sendJson(res, 401, { error: '用户名或密码错误（演示账号：coach / 123456）' });
            return;
          }
          const token = signToken(
            {
              sub: coach.id,
              username: coach.username,
              exp: Date.now() + 7 * 24 * 3600 * 1000,
            },
            authSecret
          );
          sendJson(res, 200, {
            token,
            coach: {
              id: coach.id,
              username: coach.username,
              display_name: coach.display_name,
              gym_name: coach.gym_name,
            },
          });
          return;
        }

        // Public shareable report endpoint (read-only, no auth required)
        const shareMatch = pathname.match(/^\/api\/share\/([^/]+)$/);
        if (shareMatch && method === 'GET') {
          const shareToken = shareMatch[1];
          const report = db.prepare('SELECT * FROM assessment_reports WHERE share_token = ?').get(shareToken);
          if (!report) {
            sendJson(res, 404, { error: '分享链接无效或报告不存在' });
            return;
          }
          sendJson(res, 200, {
            id: report.id,
            assessment_id: report.assessment_id,
            share_token: report.share_token,
            created_at: report.created_at,
            summary: safeJsonParse(report.summary_json, {}),
            recommendations: safeJsonParse(report.recommendations_json, []),
          });
          return;
        }

        // All remaining /api routes require coach auth
        const coach = requireAuth(req, res);
        if (!coach) return;

        if (pathname === '/api/auth/me' && method === 'GET') {
          sendJson(res, 200, { coach });
          return;
        }

        if (pathname === '/api/guides' && method === 'GET') {
          const guides = db
            .prepare('SELECT * FROM movement_guides ORDER BY sort_order ASC')
            .all()
            .map((g) => ({
              ...g,
              scoring_criteria: safeJsonParse(g.scoring_criteria_json, {}),
            }));
          sendJson(res, 200, { guides });
          return;
        }

        if (pathname === '/api/dashboard' && method === 'GET') {
          const memberCount = db.prepare('SELECT COUNT(*) as c FROM members WHERE coach_id = ?').get(coach.id).c;
          const assessmentCount = db.prepare('SELECT COUNT(*) as c FROM assessments WHERE coach_id = ?').get(coach.id).c;
          const completedCount = db.prepare("SELECT COUNT(*) as c FROM assessments WHERE coach_id = ? AND status = 'COMPLETED'").get(coach.id).c;
          const painAlertMembers = db
            .prepare(
              `SELECT COUNT(DISTINCT member_id) as c FROM assessments
               WHERE coach_id = ? AND has_pain_flag = 1`
            )
            .get(coach.id).c;

          const nowDate = new Date();
          const monthPrefix = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
          const monthRetests = db
            .prepare(
              `SELECT COUNT(*) as c FROM assessments
               WHERE coach_id = ? AND substr(assessed_at, 1, 7) = ?`
            )
            .get(coach.id, monthPrefix).c;

          const recentAssessments = db
            .prepare(
              `SELECT a.*, m.name as member_name, m.gender as member_gender
               FROM assessments a
               JOIN members m ON a.member_id = m.id
               WHERE a.coach_id = ?
               ORDER BY a.assessed_at DESC, a.created_at DESC
               LIMIT 8`
            )
            .all(coach.id)
            .map((r) => ({ ...r, has_pain_flag: Boolean(r.has_pain_flag) }));

          sendJson(res, 200, {
            kpis: {
              memberCount,
              assessmentCount,
              completedCount,
              painAlertMembers,
              monthRetests,
            },
            recentAssessments,
          });
          return;
        }

        if (pathname === '/api/members' && method === 'GET') {
          const search = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
          const rows = db.prepare('SELECT * FROM members WHERE coach_id = ? ORDER BY updated_at DESC').all(coach.id);
          const members = rows
            .map((row) => {
              const m = hydrateMember(row);
              const latestFms = db
                .prepare(
                  `SELECT id, total_score, has_pain_flag, asymmetry_count, assessed_at, status
                   FROM assessments
                   WHERE member_id = ? AND assessment_type = 'FMS'
                   ORDER BY assessed_at DESC, created_at DESC LIMIT 1`
                )
                .get(m.id);
              const latestSfma = db
                .prepare(
                  `SELECT id, has_pain_flag, assessed_at, status
                   FROM assessments
                   WHERE member_id = ? AND assessment_type = 'SFMA'
                   ORDER BY assessed_at DESC, created_at DESC LIMIT 1`
                )
                .get(m.id);
              const assessmentTotal = db.prepare('SELECT COUNT(*) as c FROM assessments WHERE member_id = ?').get(m.id).c;
              return {
                ...m,
                assessment_count: assessmentTotal,
                latest_fms: latestFms ? { ...latestFms, has_pain_flag: Boolean(latestFms.has_pain_flag) } : null,
                latest_sfma: latestSfma ? { ...latestSfma, has_pain_flag: Boolean(latestSfma.has_pain_flag) } : null,
              };
            })
            .filter((m) => {
              if (!search) return true;
              return (
                m.name.toLowerCase().includes(search) ||
                (m.phone || '').includes(search) ||
                (m.fitness_goal || '').toLowerCase().includes(search)
              );
            });
          sendJson(res, 200, { members });
          return;
        }

        if (pathname === '/api/members' && method === 'POST') {
          const body = await readJsonBody(req);
          const name = String(body.name ?? '').trim();
          if (!name) {
            sendJson(res, 400, { error: '请输入会员姓名' });
            return;
          }
          const id = crypto.randomUUID();
          const now = new Date().toISOString();
          const gender = ['男', '女', '其他'].includes(body.gender) ? body.gender : '男';
          const injuryHistory = Array.isArray(body.injury_history) ? body.injury_history : [];

          db.prepare(
            `INSERT INTO members (id, coach_id, name, gender, birth_date, phone, height_cm, weight_kg, fitness_goal, injury_history_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            id,
            coach.id,
            name,
            gender,
            body.birth_date || null,
            body.phone ? String(body.phone).trim() : null,
            parseOptionalMetric(body.height_cm, '身高'),
            parseOptionalMetric(body.weight_kg, '体重'),
            String(body.fitness_goal ?? '').trim(),
            JSON.stringify(injuryHistory),
            now,
            now
          );

          const member = hydrateMember(db.prepare('SELECT * FROM members WHERE id = ?').get(id));
          sendJson(res, 201, { member });
          return;
        }

        const memberVisualMatch = pathname.match(/^\/api\/members\/([^/]+)\/visual-summary$/);
        if (memberVisualMatch && method === 'GET') {
          const memberId = memberVisualMatch[1];
          const existingMember = db.prepare('SELECT * FROM members WHERE id = ? AND coach_id = ?').get(memberId, coach.id);
          if (!existingMember) {
            sendJson(res, 404, { error: '会员档案不存在' });
            return;
          }
          const member = hydrateMember(existingMember);
          const fmsList = db
            .prepare(
              `SELECT id, total_score, has_pain_flag, asymmetry_count, assessed_at, status
               FROM assessments
               WHERE member_id = ? AND assessment_type = 'FMS'
               ORDER BY CASE WHEN status = 'COMPLETED' THEN 0 ELSE 1 END, assessed_at DESC, created_at DESC
               LIMIT 2`
            )
            .all(memberId)
            .map((a) => ({ ...a, has_pain_flag: Boolean(a.has_pain_flag) }));

          const latestFms = fmsList[0] || null;
          const previousFms = fmsList[1] && fmsList[1].status === 'COMPLETED' ? fmsList[1] : null;

          const loadFmsItems = (assessId) => {
            if (!assessId) return [];
            return db
              .prepare('SELECT * FROM fms_items WHERE assessment_id = ?')
              .all(assessId)
              .sort((a, b) => (FMS_MOVEMENT_META[a.movement_code]?.sortOrder ?? 99) - (FMS_MOVEMENT_META[b.movement_code]?.sortOrder ?? 99))
              .map((item) => ({
                ...item,
                is_asymmetric: Boolean(item.is_asymmetric),
                media_urls: safeJsonParse(item.media_urls_json, []),
                nameZh: FMS_MOVEMENT_META[item.movement_code]?.nameZh ?? item.movement_code,
              }));
          };

          const latestSfma = db
            .prepare(
              `SELECT id, has_pain_flag, assessed_at, status
               FROM assessments
               WHERE member_id = ? AND assessment_type = 'SFMA'
               ORDER BY CASE WHEN status = 'COMPLETED' THEN 0 ELSE 1 END, assessed_at DESC, created_at DESC LIMIT 1`
            )
            .get(memberId);

          const sfmaBreakouts = latestSfma
            ? db
                .prepare('SELECT * FROM sfma_breakout_records WHERE assessment_id = ? ORDER BY created_at ASC')
                .all(latestSfma.id)
                .map((row) => ({
                  ...row,
                  decision_path: safeJsonParse(row.decision_path_json, []),
                  patternNameZh: SFMA_PATTERN_META[row.pattern_code]?.nameZh ?? row.pattern_code,
                  sideLabel: SIDE_LABELS[row.side] ?? row.side,
                  rootCauseLabel: ROOT_CAUSE_LABELS[row.root_cause] ?? row.root_cause,
                }))
            : [];

          const sfmaTopTierPain = latestSfma
            ? db
                .prepare("SELECT * FROM sfma_top_tier_items WHERE assessment_id = ? AND grade IN ('FP', 'DP', 'DN')")
                .all(latestSfma.id)
                .map((item) => ({
                  ...item,
                  needs_breakout: Boolean(item.needs_breakout),
                  suggested_from_fms: Boolean(item.suggested_from_fms),
                  media_urls: safeJsonParse(item.media_urls_json, []),
                  nameZh: SFMA_PATTERN_META[item.pattern_code]?.nameZh ?? item.pattern_code,
                  sideLabel: SIDE_LABELS[item.side] ?? item.side,
                }))
            : [];

          sendJson(res, 200, {
            member,
            latestFms,
            previousFms,
            latestFmsItems: loadFmsItems(latestFms?.id),
            previousFmsItems: loadFmsItems(previousFms?.id),
            latestSfma: latestSfma ? { ...latestSfma, has_pain_flag: Boolean(latestSfma.has_pain_flag) } : null,
            sfmaBreakouts,
            sfmaTopTierPain,
          });
          return;
        }

        const memberMatch = pathname.match(/^\/api\/members\/([^/]+)$/);
        if (memberMatch) {
          const memberId = memberMatch[1];
          const existingMember = db.prepare('SELECT * FROM members WHERE id = ? AND coach_id = ?').get(memberId, coach.id);
          if (!existingMember) {
            sendJson(res, 404, { error: '会员档案不存在' });
            return;
          }

          if (method === 'GET') {
            const member = hydrateMember(existingMember);
            const assessments = db
              .prepare(
                `SELECT a.*, r.share_token, r.id as report_id
                 FROM assessments a
                 LEFT JOIN assessment_reports r ON r.assessment_id = a.id
                 WHERE a.member_id = ?
                 ORDER BY a.assessed_at DESC, a.created_at DESC`
              )
              .all(memberId)
              .map((a) => ({ ...a, has_pain_flag: Boolean(a.has_pain_flag) }));

            const fmsHistory = db
              .prepare(
                `SELECT id, total_score, asymmetry_count, has_pain_flag, assessed_at
                 FROM assessments
                 WHERE member_id = ? AND assessment_type = 'FMS' AND status = 'COMPLETED'
                 ORDER BY assessed_at ASC, created_at ASC`
              )
              .all(memberId)
              .map((a) => ({ ...a, has_pain_flag: Boolean(a.has_pain_flag) }));

            sendJson(res, 200, { member, assessments, fmsHistory });
            return;
          }

          if (method === 'PATCH') {
            const body = await readJsonBody(req);
            const now = new Date().toISOString();
            const injuryHistory = Array.isArray(body.injury_history)
              ? body.injury_history
              : safeJsonParse(existingMember.injury_history_json, []);

            db.prepare(
              `UPDATE members SET
                 name = ?,
                 gender = ?,
                 birth_date = ?,
                 phone = ?,
                 height_cm = ?,
                 weight_kg = ?,
                 fitness_goal = ?,
                 injury_history_json = ?,
                 updated_at = ?
               WHERE id = ?`
            ).run(
              body.name !== undefined ? String(body.name).trim() || existingMember.name : existingMember.name,
              ['男', '女', '其他'].includes(body.gender) ? body.gender : existingMember.gender,
              body.birth_date !== undefined ? body.birth_date || null : existingMember.birth_date,
              body.phone !== undefined ? (body.phone ? String(body.phone).trim() : null) : existingMember.phone,
              body.height_cm !== undefined ? parseOptionalMetric(body.height_cm, '身高') : existingMember.height_cm,
              body.weight_kg !== undefined ? parseOptionalMetric(body.weight_kg, '体重') : existingMember.weight_kg,
              body.fitness_goal !== undefined ? String(body.fitness_goal).trim() : existingMember.fitness_goal,
              JSON.stringify(injuryHistory),
              now,
              memberId
            );
            const updated = hydrateMember(db.prepare('SELECT * FROM members WHERE id = ?').get(memberId));
            sendJson(res, 200, { member: updated });
            return;
          }
        }

        // Create FMS Assessment
        if (pathname === '/api/assessments/fms' && method === 'POST') {
          const body = await readJsonBody(req);
          const member = db.prepare('SELECT id FROM members WHERE id = ? AND coach_id = ?').get(body.member_id, coach.id);
          if (!member) {
            sendJson(res, 404, { error: '找不到对应会员档案' });
            return;
          }
          const id = crypto.randomUUID();
          const now = new Date().toISOString();
          db.prepare(
            `INSERT INTO assessments (id, member_id, coach_id, assessment_type, status, triggered_by_assessment_id, total_score, has_pain_flag, asymmetry_count, overall_notes, assessed_at, created_at)
             VALUES (?, ?, ?, 'FMS', 'IN_PROGRESS', NULL, NULL, 0, 0, ?, ?, ?)`
          ).run(id, member.id, coach.id, String(body.overall_notes ?? ''), body.assessed_at || now, now);

          sendJson(res, 201, { assessment: getFullAssessment(db, id) });
          return;
        }

        // Create SFMA Assessment directly
        if (pathname === '/api/assessments/sfma' && method === 'POST') {
          const body = await readJsonBody(req);
          const member = db.prepare('SELECT id FROM members WHERE id = ? AND coach_id = ?').get(body.member_id, coach.id);
          if (!member) {
            sendJson(res, 404, { error: '找不到对应会员档案' });
            return;
          }
          let triggeredId = null;
          if (body.triggered_by_assessment_id) {
            const src = db
              .prepare('SELECT id FROM assessments WHERE id = ? AND member_id = ? AND coach_id = ?')
              .get(body.triggered_by_assessment_id, member.id, coach.id);
            if (!src) {
              sendJson(res, 400, { error: '关联来源评估记录无效' });
              return;
            }
            triggeredId = src.id;
          }
          const id = crypto.randomUUID();
          const now = new Date().toISOString();
          db.prepare(
            `INSERT INTO assessments (id, member_id, coach_id, assessment_type, status, triggered_by_assessment_id, total_score, has_pain_flag, asymmetry_count, overall_notes, assessed_at, created_at)
             VALUES (?, ?, ?, 'SFMA', 'IN_PROGRESS', ?, NULL, 0, 0, ?, ?, ?)`
          ).run(id, member.id, coach.id, triggeredId, String(body.overall_notes ?? ''), body.assessed_at || now, now);

          sendJson(res, 201, { assessment: getFullAssessment(db, id) });
          return;
        }

        // Get Assessment Detail
        const assessMatch = pathname.match(/^\/api\/assessments\/([^/]+)$/);
        if (assessMatch && method === 'GET') {
          const assessment = getFullAssessment(db, assessMatch[1]);
          if (!assessment || assessment.coach_id !== coach.id) {
            sendJson(res, 404, { error: '评估记录不存在' });
            return;
          }
          sendJson(res, 200, { assessment });
          return;
        }

        // Save FMS items
        const fmsSaveMatch = pathname.match(/^\/api\/assessments\/([^/]+)\/fms$/);
        if (fmsSaveMatch && method === 'PUT') {
          const assessmentId = fmsSaveMatch[1];
          const existing = db.prepare("SELECT * FROM assessments WHERE id = ? AND coach_id = ? AND assessment_type = 'FMS'").get(assessmentId, coach.id);
          if (!existing) {
            sendJson(res, 404, { error: 'FMS 评估记录不存在' });
            return;
          }
          const body = await readJsonBody(req);
          const rawItems = Array.isArray(body.items) ? body.items : [];
          const upsert = db.prepare(
            `INSERT INTO fms_items (id, assessment_id, movement_code, left_score, right_score, final_score, is_asymmetric, clearing_test_result, pain_location, media_urls_json, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(assessment_id, movement_code) DO UPDATE SET
               left_score = excluded.left_score,
               right_score = excluded.right_score,
               final_score = excluded.final_score,
               is_asymmetric = excluded.is_asymmetric,
               clearing_test_result = excluded.clearing_test_result,
               pain_location = excluded.pain_location,
               media_urls_json = excluded.media_urls_json,
               notes = excluded.notes`
          );

          const computedItems = rawItems.map(computeFmsItemOutcome);

          withTx(db, () => {
            for (const out of computedItems) {
              upsert.run(
                crypto.randomUUID(),
                assessmentId,
                out.movement_code,
                out.left_score,
                out.right_score,
                out.final_score,
                out.is_asymmetric ? 1 : 0,
                out.clearing_test_result,
                out.pain_location,
                out.media_urls_json,
                out.notes
              );
            }

            const allSaved = db.prepare('SELECT * FROM fms_items WHERE assessment_id = ?').all(assessmentId);
            const summary = summarizeFmsItems(allSaved);
            const nextStatus = body.mark_completed ? 'COMPLETED' : existing.status;

            if (nextStatus === 'COMPLETED') {
              validateAssessmentBeforeComplete(db, assessmentId, 'FMS');
            }

            db.prepare(
              `UPDATE assessments SET
                 total_score = ?,
                 has_pain_flag = ?,
                 asymmetry_count = ?,
                 overall_notes = ?,
                 status = ?
               WHERE id = ?`
            ).run(
              summary.totalScore,
              summary.hasPainFlag ? 1 : 0,
              summary.asymmetryCount,
              body.overall_notes !== undefined ? String(body.overall_notes) : existing.overall_notes,
              nextStatus,
              assessmentId
            );

            if (nextStatus === 'COMPLETED') {
              generateReportForAssessment(db, assessmentId);
            }
          });

          sendJson(res, 200, { assessment: getFullAssessment(db, assessmentId) });
          return;
        }

        // Transfer selected/batch FMS abnormal items into linked SFMA assessment AFTER completing FMS
        const transferMatch = pathname.match(/^\/api\/assessments\/([^/]+)\/transfer-sfma$/);
        if (transferMatch && method === 'POST') {
          const fmsId = transferMatch[1];
          const fms = db.prepare("SELECT * FROM assessments WHERE id = ? AND coach_id = ? AND assessment_type = 'FMS'").get(fmsId, coach.id);
          if (!fms) {
            sendJson(res, 404, { error: 'FMS 评估记录不存在' });
            return;
          }
          const body = await readJsonBody(req);
          const fmsItems = db.prepare('SELECT * FROM fms_items WHERE assessment_id = ?').all(fmsId);
          let requestedCodes;
          if (Array.isArray(body.movement_codes) && body.movement_codes.length > 0) {
            for (const code of body.movement_codes) {
              if (!FMS_MOVEMENT_META[code]) {
                sendJson(res, 400, { error: `未知的 FMS 动作编码: ${code}` });
                return;
              }
            }
            requestedCodes = body.movement_codes;
          } else {
            requestedCodes = fmsItems
              .filter((i) => i.final_score === 0 || i.clearing_test_result === 'POSITIVE')
              .map((i) => i.movement_code);
          }

          const selectedItems = fmsItems.filter((i) => requestedCodes.includes(i.movement_code));
          const suggestedPatterns = mapFmsToSuggestedSfmaPatterns(requestedCodes);

          const painDescriptions = selectedItems
            .map((i) => {
              const name = FMS_MOVEMENT_META[i.movement_code]?.nameZh ?? i.movement_code;
              return i.pain_location ? `${name}（${i.pain_location}）` : name;
            })
            .filter(Boolean);

          const sfmaId = crypto.randomUUID();
          const now = new Date().toISOString();
          const transferNote = painDescriptions.length > 0
            ? `由 FMS 评估转入，重点排查：${painDescriptions.join('、')}`
            : '由 FMS 评估转入进行 SFMA 深度筛查';

          withTx(db, () => {
            if (fms.status !== 'COMPLETED') {
              validateAssessmentBeforeComplete(db, fmsId, 'FMS');
              db.prepare("UPDATE assessments SET status = 'COMPLETED' WHERE id = ?").run(fmsId);
            }

            db.prepare(
              `INSERT INTO assessments (id, member_id, coach_id, assessment_type, status, triggered_by_assessment_id, total_score, has_pain_flag, asymmetry_count, overall_notes, suggested_patterns_json, assessed_at, created_at)
               VALUES (?, ?, ?, 'SFMA', 'IN_PROGRESS', ?, NULL, ?, 0, ?, ?, ?, ?)`
            ).run(
              sfmaId,
              fms.member_id,
              coach.id,
              fmsId,
              selectedItems.some((i) => i.final_score === 0 || i.clearing_test_result === 'POSITIVE') ? 1 : 0,
              transferNote,
              JSON.stringify(suggestedPatterns),
              now,
              now
            );

            // Refresh source FMS report so linkedSfmaList stays synced
            generateReportForAssessment(db, fmsId);
          });

          sendJson(res, 201, {
            sfma_assessment: getFullAssessment(db, sfmaId),
            suggested_patterns: suggestedPatterns,
          });
          return;
        }

        // Save SFMA Top-Tier items
        const sfmaTopMatch = pathname.match(/^\/api\/assessments\/([^/]+)\/sfma\/top-tier$/);
        if (sfmaTopMatch && method === 'PUT') {
          const assessmentId = sfmaTopMatch[1];
          const existing = db.prepare("SELECT * FROM assessments WHERE id = ? AND coach_id = ? AND assessment_type = 'SFMA'").get(assessmentId, coach.id);
          if (!existing) {
            sendJson(res, 404, { error: 'SFMA 评估记录不存在' });
            return;
          }
          const body = await readJsonBody(req);
          const items = Array.isArray(body.items) ? body.items : [];
          for (const raw of items) {
            const meta = SFMA_PATTERN_META[raw?.pattern_code];
            if (!meta) {
              sendJson(res, 400, { error: `未知的 SFMA 模式编码: ${raw?.pattern_code}` });
              return;
            }
            const reqSide = raw?.side ?? 'BILATERAL';
            if (!meta.sides.includes(reqSide)) {
              sendJson(res, 400, { error: `SFMA 模式 ${meta.nameZh} 不支持侧别: ${reqSide}` });
              return;
            }
          }

          const upsert = db.prepare(
            `INSERT INTO sfma_top_tier_items (id, assessment_id, pattern_code, side, grade, pain_location, needs_breakout, suggested_from_fms, media_urls_json, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(assessment_id, pattern_code, side) DO UPDATE SET
               grade = excluded.grade,
               pain_location = excluded.pain_location,
               needs_breakout = excluded.needs_breakout,
               suggested_from_fms = excluded.suggested_from_fms,
               media_urls_json = excluded.media_urls_json,
               notes = excluded.notes`
          );
          const delTopTier = db.prepare(
            'DELETE FROM sfma_top_tier_items WHERE assessment_id = ? AND pattern_code = ? AND side = ?'
          );
          const delOrphanBreakout = db.prepare(
            'DELETE FROM sfma_breakout_records WHERE assessment_id = ? AND pattern_code = ? AND side = ?'
          );

          withTx(db, () => {
            for (const raw of items) {
              const side = ['BILATERAL', 'LEFT', 'RIGHT'].includes(raw.side) ? raw.side : 'BILATERAL';
              if (raw.grade === null || raw.grade === undefined || raw.grade === '' || raw.grade === 'UNASSESSED') {
                delTopTier.run(assessmentId, raw.pattern_code, side);
                delOrphanBreakout.run(assessmentId, raw.pattern_code, side);
                continue;
              }
              const grade = ['FN', 'FP', 'DN', 'DP'].includes(raw.grade) ? raw.grade : 'FN';
              const needsBreakout = grade === 'DN' || grade === 'DP' ? 1 : 0;
              const hasPainGrade = grade === 'FP' || grade === 'DP';
              upsert.run(
                crypto.randomUUID(),
                assessmentId,
                raw.pattern_code,
                side,
                grade,
                hasPainGrade ? String(raw.pain_location ?? '').trim() : '',
                needsBreakout,
                raw.suggested_from_fms ? 1 : 0,
                JSON.stringify(sanitizeMediaUrls(raw.media_urls)),
                String(raw.notes ?? '').trim()
              );
              if (!needsBreakout) {
                delOrphanBreakout.run(assessmentId, raw.pattern_code, side);
              }
            }

            if (body.overall_notes !== undefined) {
              db.prepare('UPDATE assessments SET overall_notes = ? WHERE id = ?').run(String(body.overall_notes), assessmentId);
            }
            recomputeSfmaPainFlag(db, assessmentId);
            if (existing.status === 'COMPLETED') {
              generateReportForAssessment(db, assessmentId);
            }
          });

          sendJson(res, 200, { assessment: getFullAssessment(db, assessmentId) });
          return;
        }

        // Save SFMA Breakout record
        const breakoutMatch = pathname.match(/^\/api\/assessments\/([^/]+)\/sfma\/breakouts$/);
        if (breakoutMatch && method === 'POST') {
          const assessmentId = breakoutMatch[1];
          const existing = db.prepare("SELECT * FROM assessments WHERE id = ? AND coach_id = ? AND assessment_type = 'SFMA'").get(assessmentId, coach.id);
          if (!existing) {
            sendJson(res, 404, { error: 'SFMA 评估记录不存在' });
            return;
          }
          const body = await readJsonBody(req);
          const patternMeta = SFMA_PATTERN_META[body?.pattern_code];
          if (!patternMeta) {
            sendJson(res, 400, { error: `未知的 SFMA 模式编码: ${body?.pattern_code}` });
            return;
          }
          const rootCause = ['JMD', 'TED', 'SMCD', 'PAIN_REFERRAL', 'FN'].includes(body.root_cause)
            ? body.root_cause
            : 'SMCD';
          const side = body.side ?? 'BILATERAL';
          if (!patternMeta.sides.includes(side)) {
            sendJson(res, 400, { error: `SFMA 模式 ${patternMeta.nameZh} 不支持侧别: ${side}` });
            return;
          }
          const id = crypto.randomUUID();
          const now = new Date().toISOString();

          withTx(db, () => {
            const topItem = db
              .prepare('SELECT id FROM sfma_top_tier_items WHERE assessment_id = ? AND pattern_code = ? AND side = ?')
              .get(assessmentId, body.pattern_code, side);

            db.prepare('DELETE FROM sfma_breakout_records WHERE assessment_id = ? AND pattern_code = ? AND side = ?').run(
              assessmentId,
              body.pattern_code,
              side
            );

            db.prepare(
              `INSERT INTO sfma_breakout_records (id, assessment_id, top_tier_item_id, pattern_code, side, decision_path_json, root_cause, target_region, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              id,
              assessmentId,
              topItem?.id ?? null,
              body.pattern_code,
              side,
              JSON.stringify(Array.isArray(body.decision_path) ? body.decision_path : []),
              rootCause,
              String(body.target_region ?? '').trim(),
              String(body.notes ?? '').trim(),
              now
            );

            recomputeSfmaPainFlag(db, assessmentId);
            if (existing.status === 'COMPLETED') {
              generateReportForAssessment(db, assessmentId);
            }
          });

          sendJson(res, 201, { assessment: getFullAssessment(db, assessmentId) });
          return;
        }

        const delBreakoutMatch = pathname.match(/^\/api\/assessments\/([^/]+)\/sfma\/breakouts\/([^/]+)$/);
        if (delBreakoutMatch && method === 'DELETE') {
          const [, assessmentId, recordId] = delBreakoutMatch;
          const existing = db.prepare('SELECT id, status FROM assessments WHERE id = ? AND coach_id = ?').get(assessmentId, coach.id);
          if (!existing) {
            sendJson(res, 404, { error: '评估记录不存在' });
            return;
          }
          withTx(db, () => {
            db.prepare('DELETE FROM sfma_breakout_records WHERE id = ? AND assessment_id = ?').run(recordId, assessmentId);
            recomputeSfmaPainFlag(db, assessmentId);
            if (existing.status === 'COMPLETED') {
              generateReportForAssessment(db, assessmentId);
            }
          });
          sendJson(res, 200, { assessment: getFullAssessment(db, assessmentId) });
          return;
        }

        // Complete assessment and generate report
        const completeMatch = pathname.match(/^\/api\/assessments\/([^/]+)\/complete$/);
        if (completeMatch && method === 'POST') {
          const assessmentId = completeMatch[1];
          const existing = db.prepare('SELECT * FROM assessments WHERE id = ? AND coach_id = ?').get(assessmentId, coach.id);
          if (!existing) {
            sendJson(res, 404, { error: '评估记录不存在' });
            return;
          }
          const body = await readJsonBody(req);
          validateAssessmentBeforeComplete(db, assessmentId, existing.assessment_type);
          if (body.overall_notes !== undefined) {
            db.prepare('UPDATE assessments SET overall_notes = ? WHERE id = ?').run(String(body.overall_notes), assessmentId);
          }
          db.prepare("UPDATE assessments SET status = 'COMPLETED' WHERE id = ?").run(assessmentId);
          const report = generateReportForAssessment(db, assessmentId);
          sendJson(res, 200, { assessment: getFullAssessment(db, assessmentId), report });
          return;
        }

        // Get or generate report for coach
        const reportMatch = pathname.match(/^\/api\/reports\/([^/]+)$/);
        if (reportMatch && method === 'GET') {
          const assessmentId = reportMatch[1];
          const existing = db.prepare('SELECT id, status FROM assessments WHERE id = ? AND coach_id = ?').get(assessmentId, coach.id);
          if (!existing) {
            sendJson(res, 404, { error: '评估记录不存在' });
            return;
          }
          let reportRow = db.prepare('SELECT * FROM assessment_reports WHERE assessment_id = ?').get(assessmentId);
          if (!reportRow || existing.status !== 'COMPLETED') {
            const generated = generateReportForAssessment(db, assessmentId);
            sendJson(res, 200, generated);
            return;
          }
          sendJson(res, 200, {
            id: reportRow.id,
            assessment_id: reportRow.assessment_id,
            share_token: reportRow.share_token,
            created_at: reportRow.created_at,
            summary: safeJsonParse(reportRow.summary_json, {}),
            recommendations: safeJsonParse(reportRow.recommendations_json, []),
          });
          return;
        }

        // Upload image or short video via base64 JSON
        if (pathname === '/api/uploads' && method === 'POST') {
          const body = await readJsonBody(req, 15 * 1024 * 1024);
          const rawBase64 = String(body.dataBase64 ?? '');
          const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
          if (!cleanBase64) {
            sendJson(res, 400, { error: '未收到文件内容' });
            return;
          }
          const buf = Buffer.from(cleanBase64, 'base64');
          if (buf.length === 0) {
            sendJson(res, 400, { error: '上传文件内容无效' });
            return;
          }
          if (buf.length > 10 * 1024 * 1024) {
            sendJson(res, 413, { error: '单个媒体文件不能超过 10MB' });
            return;
          }
          const origExt = path.extname(String(body.filename || '')).toLowerCase();
          const mime = String(body.mimeType || '').toLowerCase();
          const ext = detectAllowedMediaExt(buf, origExt, mime);
          if (!ext) {
            sendJson(res, 400, { error: '仅支持 PNG / JPG / GIF / WEBP 图片或 MP4 / WEBM 短视频' });
            return;
          }

          const storedName = `${Date.now()}-${crypto.randomBytes(16).toString('hex')}${ext}`;
          fs.writeFileSync(path.join(resolvedUploadsDir, storedName), buf);
          sendJson(res, 201, { url: `/uploads/${storedName}`, filename: storedName });
          return;
        }

        sendJson(res, 404, { error: '接口路径不存在' });
        return;
      }

      // Serve built Vite SPA from dist/
      if (fs.existsSync(resolvedDistDir)) {
        const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        let target = path.resolve(resolvedDistDir, safeRel);
        const rel = path.relative(resolvedDistDir, target);
        if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
          target = path.join(resolvedDistDir, 'index.html');
        }
        const ext = path.extname(target).toLowerCase();
        const headers = { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' };
        if (ext === '.html') {
          headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
        }
        res.writeHead(200, headers);
        const stream = fs.createReadStream(target);
        stream.on('error', () => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
        stream.pipe(res);
        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('动衡 FMS + SFMA API 服务已启动，请运行 npm run build 或访问 Vite 开发服务。');
    } catch (err) {
      const status = err?.statusCode || 500;
      if (status >= 500) {
        console.error('[API Error]', err);
      }
      sendJson(res, status, { error: status >= 500 ? '服务器内部错误' : err?.message || '请求错误' });
    }
  });

  return server;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const { db, uploadsDir } = initDb(process.env.DB_PATH);
  const port = Number(process.env.PORT || 3001);
  const server = createAppServer({ db, uploadsDir });
  server.listen(port, '0.0.0.0', () => {
    console.log(`FMS+SFMA server running at http://localhost:${port}`);
  });
}
