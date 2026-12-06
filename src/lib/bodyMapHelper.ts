import {
  extractBodyHotspotsFromTexts,
  type BodyHotspotItem,
  type BodyZoneId,
} from '../components/InteractiveBodyMap';
import { FMS_MOVEMENT_MAP } from '../data/fmsConfig';
import { ROOT_CAUSE_META, SFMA_PATTERN_MAP, SIDE_LABELS_ZH } from '../data/sfmaConfig';
import type { FmsItemRecord, SfmaBreakoutRecord, SfmaTopTierRecord } from '../types';

export function buildMemberBodyHotspots(params: {
  injuryHistory?: string[];
  fmsItems?: FmsItemRecord[];
  sfmaTopTier?: SfmaTopTierRecord[];
  sfmaBreakouts?: SfmaBreakoutRecord[];
}): Record<BodyZoneId, BodyHotspotItem[]> {
  const entries: BodyHotspotItem[] = [];

  for (const h of params.injuryHistory || []) {
    entries.push({
      source: '既往主诉',
      text: h,
      severity: 'history',
    });
  }

  for (const item of params.fmsItems || []) {
    const isPain = item.final_score === 0 || item.clearing_test_result === 'POSITIVE';
    if (isPain) {
      const nameZh = item.nameZh || FMS_MOVEMENT_MAP[item.movement_code]?.titleZh || item.movement_code;
      entries.push({
        source: 'FMS 疼痛预警',
        text: item.pain_location || nameZh,
        severity: 'pain',
        detail: `${nameZh}${item.clearing_test_result === 'POSITIVE' ? ' · 排除测试阳性' : ' · 0分疼痛'}${
          item.notes ? `（${item.notes}）` : ''
        }`,
      });
    }
  }

  for (const slot of params.sfmaTopTier || []) {
    if (slot.grade === 'FP' || slot.grade === 'DP') {
      const nameZh = slot.nameZh || SFMA_PATTERN_MAP[slot.pattern_code]?.titleZh || slot.pattern_code;
      entries.push({
        source: `SFMA ${slot.grade}`,
        text: slot.pain_location || `${SIDE_LABELS_ZH[slot.side]}${nameZh}`,
        severity: 'pain',
        detail: `${nameZh}（${SIDE_LABELS_ZH[slot.side]}）`,
      });
    }
  }

  for (const b of params.sfmaBreakouts || []) {
    const sev = b.root_cause === 'PAIN_REFERRAL' ? 'pain' : b.root_cause === 'FN' ? 'history' : 'dysfunction';
    entries.push({
      source: `Breakouts · ${ROOT_CAUSE_META[b.root_cause]?.shortZh || b.root_cause}`,
      text: b.target_region || b.patternNameZh || b.pattern_code,
      severity: sev,
      detail: `${b.patternNameZh || SFMA_PATTERN_MAP[b.pattern_code]?.titleZh}（${b.sideLabel || SIDE_LABELS_ZH[b.side]}）`,
    });
  }

  return extractBodyHotspotsFromTexts(entries);
}

export function togglePainLocationTag(currentText: string, labelZh: string): string {
  const parts = String(currentText || '')
    .split(/[、，,；;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const exists = parts.includes(labelZh);
  const next = exists ? parts.filter((p) => p !== labelZh) : [...parts, labelZh];
  return next.join('、');
}
