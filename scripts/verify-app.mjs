import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { initDb } from '../server/db.mjs';
import { createAppServer } from '../server/index.mjs';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fms-sfma-test-'));
const dbPath = path.join(tempDir, 'test.sqlite');

const { db, uploadsDir } = initDb(dbPath);
const server = createAppServer({ db, uploadsDir });

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

async function apiCall(pathname, options = {}, token = '') {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resp = await fetch(`${baseUrl}${pathname}`, { ...options, headers });
  const json = await resp.json();
  return { status: resp.status, json };
}

function rawGetStatus(rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: rawPath, method: 'GET' }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end();
  });
}

try {
  // 1. Auth login
  const loginRes = await apiCall('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'coach', password: '123456' }),
  });
  assert.equal(loginRes.status, 200, 'Demo coach login should succeed');
  const token = loginRes.json.token;
  assert.ok(token, 'Token should be returned');

  // 2. Seeded members check
  const membersRes = await apiCall('/api/members', {}, token);
  assert.equal(membersRes.status, 200);
  assert.ok(membersRes.json.members.length >= 3, 'Should have 3 seeded Chinese members');
  const lin = membersRes.json.members.find((m) => m.name === '林致远');
  const su = membersRes.json.members.find((m) => m.name === '苏婉清');
  assert.ok(lin && su, 'Seeded members 林致远 and 苏婉清 should exist');

  // Verify 苏婉清 linked FMS -> SFMA report
  const suDetail = await apiCall(`/api/members/${su.id}`, {}, token);
  const suSfma = suDetail.json.assessments.find((a) => a.assessment_type === 'SFMA');
  assert.ok(suSfma?.triggered_by_assessment_id, '苏婉清 SFMA should link to FMS');

  // Verify visual-summary endpoint for dual-layer Radar & Body Map
  const linVisual = await apiCall(`/api/members/${lin.id}/visual-summary`, {}, token);
  assert.equal(linVisual.status, 200);
  assert.equal(linVisual.json.latestFmsItems.length, 7);
  assert.equal(linVisual.json.previousFmsItems.length, 7);

  const suVisual = await apiCall(`/api/members/${su.id}/visual-summary`, {}, token);
  assert.equal(suVisual.status, 200);
  assert.ok(suVisual.json.sfmaBreakouts.length >= 2);
  assert.ok(suVisual.json.sfmaTopTierPain.length >= 1);

  // 3. Create new member -> FMS with asymmetry & clearing positive -> post-FMS selective transfer to SFMA
  const createdMem = await apiCall(
    '/api/members',
    {
      method: 'POST',
      body: JSON.stringify({
        name: '测试会员王明',
        gender: '男',
        fitness_goal: '上肢力量与深蹲突破',
        injury_history: ['左肩酸痛'],
      }),
    },
    token
  );
  assert.equal(createdMem.status, 201);
  const memberId = createdMem.json.member.id;

  const fms1 = await apiCall(
    '/api/assessments/fms',
    { method: 'POST', body: JSON.stringify({ member_id: memberId }) },
    token
  );
  assert.equal(fms1.status, 201);
  const fms1Id = fms1.json.assessment.id;

  const saveFms1 = await apiCall(
    `/api/assessments/${fms1Id}/fms`,
    {
      method: 'PUT',
      body: JSON.stringify({
        mark_completed: true,
        overall_notes: '第一次全流程筛查',
        items: [
          { movement_code: 'DEEP_SQUAT', final_score: 2 },
          { movement_code: 'HURDLE_STEP', left_score: 2, right_score: 3 },
          { movement_code: 'INLINE_LUNGE', left_score: 2, right_score: 2 },
          {
            movement_code: 'SHOULDER_MOBILITY',
            left_score: 1,
            right_score: 2,
            clearing_test_result: 'POSITIVE',
            pain_location: '左肩前侧撞击痛',
          },
          { movement_code: 'ASLR', left_score: 2, right_score: 2 },
          { movement_code: 'TRUNK_STABILITY_PUSHUP', final_score: 1, clearing_test_result: 'NEGATIVE' },
          { movement_code: 'ROTARY_STABILITY', left_score: 2, right_score: 2, clearing_test_result: 'NEGATIVE' },
        ],
      }),
    },
    token
  );
  assert.equal(saveFms1.status, 200);
  // Total = 2 + 2 + 2 + 0 + 2 + 1 + 2 = 11
  assert.equal(saveFms1.json.assessment.total_score, 11, 'Total score should compute min bilateral & clearing=0');
  assert.equal(saveFms1.json.assessment.has_pain_flag, true, 'Clearing positive sets pain flag');
  assert.equal(saveFms1.json.assessment.asymmetry_count, 2, 'Hurdle + Shoulder have left!=right');

  // 3.5 Verify FMS clearing 'NA' is preserved on draft save and rejected on completion
  const fmsDraft = await apiCall(
    '/api/assessments/fms',
    { method: 'POST', body: JSON.stringify({ member_id: memberId }) },
    token
  );
  const fmsDraftId = fmsDraft.json.assessment.id;
  const draftSave = await apiCall(
    `/api/assessments/${fmsDraftId}/fms`,
    {
      method: 'PUT',
      body: JSON.stringify({
        mark_completed: false,
        items: [{ movement_code: 'SHOULDER_MOBILITY', left_score: 2, right_score: 2, clearing_test_result: 'NA' }],
      }),
    },
    token
  );
  assert.equal(draftSave.status, 200);
  assert.equal(draftSave.json.assessment.fms_items[0].clearing_test_result, 'NA', 'Draft save must preserve NA clearing state');

  const rejectCompleteNa = await apiCall(
    `/api/assessments/${fmsDraftId}/fms`,
    {
      method: 'PUT',
      body: JSON.stringify({
        mark_completed: true,
        items: [{ movement_code: 'SHOULDER_MOBILITY', left_score: 2, right_score: 2, clearing_test_result: 'NA' }],
      }),
    },
    token
  );
  assert.equal(rejectCompleteNa.status, 400, 'Completion must reject unconfirmed NA clearing test');

  // 3. Selective transfer AFTER completing FMS
  const transferRes = await apiCall(
    `/api/assessments/${fms1Id}/transfer-sfma`,
    {
      method: 'POST',
      body: JSON.stringify({ movement_codes: ['SHOULDER_MOBILITY'] }),
    },
    token
  );
  assert.equal(transferRes.status, 201);
  const sfmaId = transferRes.json.sfma_assessment.id;
  assert.equal(transferRes.json.sfma_assessment.triggered_by_assessment_id, fms1Id);
  assert.ok(transferRes.json.suggested_patterns.includes('UE_PATTERN_1'));
  assert.ok(transferRes.json.suggested_patterns.includes('UE_PATTERN_2'));
  assert.equal(
    transferRes.json.sfma_assessment.sfma_top_tier_items.length,
    0,
    'transfer-sfma must NOT pre-populate fake FN rows'
  );
  assert.ok(
    transferRes.json.sfma_assessment.suggested_patterns.includes('UE_PATTERN_1'),
    'suggested_patterns must live cleanly on assessment record'
  );
  // Ensure source FMS report immediately includes linkedSfmaList
  const fms1Report = await apiCall(`/api/reports/${fms1Id}`, {}, token);
  assert.equal(fms1Report.status, 200);
  assert.equal(fms1Report.json.summary.linkedSfmaList.length, 1, 'Source FMS report must include newly linked SFMA');

  // Security & Upload hardening checks (using raw HTTP paths to bypass WHATWG client normalization)
  assert.equal(await rawGetStatus('/uploads/..'), 400, '/uploads/.. should cleanly return 400 without crashing');
  assert.equal(await rawGetStatus('/uploads/.'), 400, '/uploads/. should cleanly return 400 without crashing');
  assert.equal(await rawGetStatus('/uploads/%2e%2e'), 400, '/uploads/%2e%2e should cleanly return 400');
  assert.equal(await rawGetStatus('/%ZZ'), 400, 'Malformed URI should return 400');
  const badUpload = await apiCall(
    '/api/uploads',
    { method: 'POST', body: JSON.stringify({ filename: 'fake.png', dataBase64: Buffer.from('not-a-png').toString('base64') }) },
    token
  );
  assert.equal(badUpload.status, 400, 'Invalid image magic bytes should be rejected');
  const tinyPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const goodUpload = await apiCall(
    '/api/uploads',
    { method: 'POST', body: JSON.stringify({ filename: 'dot.png', mimeType: 'image/png', dataBase64: tinyPng }) },
    token
  );
  assert.equal(goodUpload.status, 201);
  const uploadedResp = await fetch(`${baseUrl}${goodUpload.json.url}`);
  assert.equal(uploadedResp.status, 200);
  assert.equal(uploadedResp.headers.get('x-content-type-options'), 'nosniff');

  // Invalid side & 0-item SFMA completion rejection checks
  const badSideSave = await apiCall(
    `/api/assessments/${sfmaId}/sfma/top-tier`,
    {
      method: 'PUT',
      body: JSON.stringify({
        items: [{ pattern_code: 'CERVICAL_FLEXION', side: 'LEFT', grade: 'FN' }],
      }),
    },
    token
  );
  assert.equal(badSideSave.status, 400, 'Invalid side for bilateral pattern should be rejected');

  const emptyComplete = await apiCall(`/api/assessments/${sfmaId}/complete`, { method: 'POST', body: '{}' }, token);
  assert.equal(emptyComplete.status, 400, 'Completing SFMA with 0 evaluated items must be rejected');

  // Save SFMA top-tier (unresolved DP + DN) -> report must NOT say stable
  await apiCall(
    `/api/assessments/${sfmaId}/sfma/top-tier`,
    {
      method: 'PUT',
      body: JSON.stringify({
        items: [
          { pattern_code: 'UE_PATTERN_1', side: 'LEFT', grade: 'DN', suggested_from_fms: true },
          { pattern_code: 'UE_PATTERN_2', side: 'RIGHT', grade: 'DP', pain_location: '右肩外展痛', suggested_from_fms: true },
        ],
      }),
    },
    token
  );

  const bSave = await apiCall(
    `/api/assessments/${sfmaId}/sfma/breakouts`,
    {
      method: 'POST',
      body: JSON.stringify({
        pattern_code: 'UE_PATTERN_1',
        side: 'LEFT',
        decision_path: [{ question: '测试问题', answer: '测试选项' }],
        root_cause: 'PAIN_REFERRAL',
        target_region: '左肩前侧',
        notes: '完成拆解',
      }),
    },
    token
  );
  assert.equal(bSave.json.assessment.has_pain_flag, true);
  const breakoutId = bSave.json.assessment.sfma_breakouts[0].id;

  const completeSfma = await apiCall(
    `/api/assessments/${sfmaId}/complete`,
    { method: 'POST', body: JSON.stringify({ overall_notes: 'SFMA 拆解完毕' }) },
    token
  );
  assert.equal(completeSfma.status, 200);
  const shareToken = completeSfma.json.report.share_token;
  assert.ok(shareToken && shareToken.length >= 32, 'Share token should be 128-bit hex');
  assert.ok(
    !completeSfma.json.report.recommendations.some((r) => r.title.includes('顶层模式整体稳定')),
    'Unresolved DP/DN must never fall through to stable strength advice'
  );

  // Deleting PAIN_REFERRAL breakout leaves unresolved DN + DP on top-tier, so DP keeps has_pain_flag true
  const bDel = await apiCall(`/api/assessments/${sfmaId}/sfma/breakouts/${breakoutId}`, { method: 'DELETE' }, token);
  assert.equal(bDel.status, 200);
  assert.equal(bDel.json.assessment.has_pain_flag, true, 'Remaining DP item should keep has_pain_flag true');

  // Unsetting DP slot via grade: null must clear slot & recompute pain flag false while keeping suggested_patterns
  const unsetDp = await apiCall(
    `/api/assessments/${sfmaId}/sfma/top-tier`,
    {
      method: 'PUT',
      body: JSON.stringify({
        items: [{ pattern_code: 'UE_PATTERN_2', side: 'RIGHT', grade: null }],
      }),
    },
    token
  );
  assert.equal(unsetDp.status, 200);
  assert.equal(unsetDp.json.assessment.has_pain_flag, false);
  assert.equal(unsetDp.json.assessment.sfma_top_tier_items.length, 1);
  assert.ok(unsetDp.json.assessment.suggested_patterns.includes('UE_PATTERN_2'), 'suggested_patterns preserved after unset');

  // Public share endpoint without auth token (should omit birthDate)
  const publicShare = await apiCall(`/api/share/${shareToken}`);
  assert.equal(publicShare.status, 200);
  assert.equal(publicShare.json.summary.member.name, '测试会员王明');
  assert.equal(publicShare.json.summary.member.birthDate, undefined);
  assert.equal(publicShare.json.summary.linkedFms.id, fms1Id);
  assert.equal(publicShare.json.summary.sfma.breakouts.length, 0, 'Completed SFMA report must refresh after breakout deletion');

  // Focused SFMA retest intersection comparison check (only retest UE_PATTERN_1:LEFT -> FN)
  const sfma2 = await apiCall('/api/assessments/sfma', { method: 'POST', body: JSON.stringify({ member_id: memberId }) }, token);
  const sfma2Id = sfma2.json.assessment.id;
  const visCheck = await apiCall(`/api/members/${memberId}/visual-summary`, {}, token);
  assert.equal(visCheck.json.latestSfma.id, sfmaId, 'visual-summary should prefer COMPLETED SFMA over empty IN_PROGRESS');

  await apiCall(
    `/api/assessments/${sfma2Id}/sfma/top-tier`,
    {
      method: 'PUT',
      body: JSON.stringify({ items: [{ pattern_code: 'UE_PATTERN_1', side: 'LEFT', grade: 'FN' }] }),
    },
    token
  );
  const completeSfma2 = await apiCall(`/api/assessments/${sfma2Id}/complete`, { method: 'POST', body: '{}' }, token);
  assert.equal(completeSfma2.status, 200);
  assert.equal(completeSfma2.json.report.summary.retestComparison.comparedSlotCount, 1);
  assert.equal(completeSfma2.json.report.summary.retestComparison.fnDelta, 1, 'UE_PATTERN_1:LEFT improved DN -> FN (+1)');
  assert.equal(completeSfma2.json.report.summary.retestComparison.dnDelta, -1, 'UE_PATTERN_1:LEFT improved DN -> FN (-1)');

  // 4. Retest FMS for same member and verify retest delta calculation
  const fms2 = await apiCall(
    '/api/assessments/fms',
    { method: 'POST', body: JSON.stringify({ member_id: memberId }) },
    token
  );
  const saveFms2 = await apiCall(
    `/api/assessments/${fms2.json.assessment.id}/fms`,
    {
      method: 'PUT',
      body: JSON.stringify({
        mark_completed: true,
        items: [
          { movement_code: 'DEEP_SQUAT', final_score: 2 },
          { movement_code: 'HURDLE_STEP', left_score: 3, right_score: 3 },
          { movement_code: 'INLINE_LUNGE', left_score: 2, right_score: 2 },
          { movement_code: 'SHOULDER_MOBILITY', left_score: 2, right_score: 2, clearing_test_result: 'NEGATIVE' },
          { movement_code: 'ASLR', left_score: 3, right_score: 3 },
          { movement_code: 'TRUNK_STABILITY_PUSHUP', final_score: 2, clearing_test_result: 'NEGATIVE' },
          { movement_code: 'ROTARY_STABILITY', left_score: 2, right_score: 2, clearing_test_result: 'NEGATIVE' },
        ],
      }),
    },
    token
  );
  assert.equal(saveFms2.json.assessment.total_score, 16);
  const report2 = await apiCall(`/api/reports/${fms2.json.assessment.id}`, {}, token);
  assert.equal(report2.json.summary.retestComparison.totalScoreDelta, 5, '16 - 11 = +5 improvement');

  console.log('ALL_API_AND_DOMAIN_CHECKS_PASSED');
} finally {
  server.close();
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
}
