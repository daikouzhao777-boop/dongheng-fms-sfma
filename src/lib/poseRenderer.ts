import type { PoseDetectionOutput } from './poseEngine.ts';
import {
  POSE_VISIBILITY_THRESHOLD,
  type NormalizedPoint,
  type PoseAnalysisReport,
  type PoseAngleArcSpec,
  type PoseMetricStatus,
  type PoseReferenceLineSpec,
} from './poseMetrics.ts';

export interface PoseOverlayOptions {
  showSkeleton: boolean;
  showAngles: boolean;
  showReferenceLines: boolean;
  colorByConfidence: boolean;
  showWatermark: boolean;
  /** 可选描边动画进度 [0..1]，默认 1 为全量绘制；用于 0ms 首屏骨骼沿脊柱点亮 */
  revealProgress?: number;
  /** 允许仅绘制透明图层叠加在原图之上（零重绘底图） */
  transparentBackdrop?: boolean;
}

export const DEFAULT_POSE_OVERLAY_OPTIONS: PoseOverlayOptions = {
  showSkeleton: true,
  showAngles: true,
  showReferenceLines: true,
  colorByConfidence: true,
  showWatermark: true,
  revealProgress: 1,
  transparentBackdrop: false,
};

/**
 * MediaPipe 33 点标准骨架连接对（内置常量，避免在渲染模块引入 @mediapipe/tasks-vision）
 */
export const POSE_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  // 躯干中轴框（最先点亮）
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  // 左下肢
  [23, 25],
  [25, 27],
  [27, 29],
  [27, 31],
  [29, 31],
  // 右下肢
  [24, 26],
  [26, 28],
  [28, 30],
  [28, 32],
  [30, 32],
  // 左上肢
  [11, 13],
  [13, 15],
  [15, 17],
  [15, 19],
  [15, 21],
  [17, 19],
  // 右上肢
  [12, 14],
  [14, 16],
  [16, 18],
  [16, 20],
  [16, 22],
  [18, 20],
  // 面部简线
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 7],
  [0, 4],
  [4, 5],
  [5, 6],
  [6, 8],
  [9, 10],
];

const CORE_RETICLE_JOINTS = new Set<number>([11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]);
const EXPORT_QUALITIES = [0.84, 0.72, 0.6];

interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function computeExportDimensions(
  srcWidth: number,
  srcHeight: number,
  maxSide = 1600
): { width: number; height: number; scale: number } {
  const safeW =
    typeof srcWidth === 'number' && Number.isFinite(srcWidth) && srcWidth > 0
      ? Math.round(srcWidth)
      : 1;
  const safeH =
    typeof srcHeight === 'number' && Number.isFinite(srcHeight) && srcHeight > 0
      ? Math.round(srcHeight)
      : 1;
  const safeMax =
    typeof maxSide === 'number' && Number.isFinite(maxSide) && maxSide > 0
      ? Math.round(maxSide)
      : 1600;

  const longest = Math.max(safeW, safeH);
  if (longest <= safeMax) {
    return { width: safeW, height: safeH, scale: 1 };
  }

  const scale = safeMax / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
    scale,
  };
}

function isVisiblePoint(pt?: NormalizedPoint | null): pt is NormalizedPoint {
  if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
    return false;
  }
  const vis = typeof pt.visibility === 'number' && Number.isFinite(pt.visibility) ? pt.visibility : 1;
  return vis >= POSE_VISIBILITY_THRESHOLD;
}

function getVisibility(pt: NormalizedPoint): number {
  const raw = typeof pt.visibility === 'number' && Number.isFinite(pt.visibility) ? pt.visibility : 1;
  return Math.max(0, Math.min(1, raw));
}

function getConfidenceColor(vis: number): string {
  if (vis >= 0.75) return '#2FD3C5';
  if (vis >= POSE_VISIBILITY_THRESHOLD) return '#F59E0B';
  return '#94A3B8';
}

function getStatusColor(status: PoseMetricStatus): string {
  if (status === 'good') return '#2FD3C5';
  if (status === 'attention') return '#F59E0B';
  return '#94A3B8';
}

function boxesOverlap(a: LabelBox, b: LabelBox, pad = 4): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < a.w + b.w + pad &&
    Math.abs(a.y - b.y) * 2 < a.h + b.h + pad
  );
}

function resolveNonOverlappingBox(
  cx: number,
  cy: number,
  boxW: number,
  boxH: number,
  scale: number,
  canvasWidth: number,
  maxBottomY: number,
  placedBoxes?: LabelBox[]
): { x: number; y: number } {
  const margin = 8 * scale;
  const clamp = (rawX: number, rawY: number) => ({
    x: Math.max(margin + boxW / 2, Math.min(canvasWidth - margin - boxW / 2, rawX)),
    y: Math.max(margin + boxH / 2, Math.min(maxBottomY - margin - boxH / 2, rawY)),
  });

  const base = clamp(cx, cy);
  if (!placedBoxes || placedBoxes.length === 0) {
    placedBoxes?.push({ x: base.x, y: base.y, w: boxW, h: boxH });
    return base;
  }

  const stepY = boxH + 6 * scale;
  const stepX = boxW * 0.42 + 8 * scale;
  const offsets: Array<[number, number]> = [
    [0, 0],
    [0, -stepY],
    [0, stepY],
    [stepX, 0],
    [-stepX, 0],
    [stepX, -stepY],
    [-stepX, -stepY],
    [0, -stepY * 2],
    [0, stepY * 2],
  ];

  for (const [dx, dy] of offsets) {
    const candidate = clamp(cx + dx, cy + dy);
    const box: LabelBox = { x: candidate.x, y: candidate.y, w: boxW, h: boxH };
    const collides = placedBoxes.some((existing) => boxesOverlap(existing, box, 4 * scale));
    if (!collides) {
      placedBoxes.push(box);
      return candidate;
    }
  }

  placedBoxes.push({ x: base.x, y: base.y, w: boxW, h: boxH });
  return base;
}

function drawRoundedPill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  borderColor: string,
  scale: number,
  canvasWidth: number,
  maxBottomY: number,
  placedBoxes?: LabelBox[]
): void {
  const fontSize = Math.round(12.5 * scale);
  const padX = 8.5 * scale;
  const padY = 4 * scale;
  const radius = 8 * scale;

  ctx.save();
  ctx.font = `600 ${fontSize}px "SF Pro Display", "PingFang SC", "Microsoft YaHei", monospace`;
  const textWidth = ctx.measureText(text).width;
  const boxW = textWidth + padX * 2;
  const boxH = fontSize + padY * 2;

  const resolved = resolveNonOverlappingBox(
    cx,
    cy,
    boxW,
    boxH,
    scale,
    canvasWidth,
    maxBottomY,
    placedBoxes
  );
  const clampedX = resolved.x;
  const clampedY = resolved.y;

  const left = clampedX - boxW / 2;
  const top = clampedY - boxH / 2;

  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(left, top, boxW, boxH, radius);
  } else {
    ctx.rect(left, top, boxW, boxH);
  }
  ctx.fillStyle = 'rgba(8, 19, 19, 0.90)';
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, 1.4 * scale);
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, clampedX, clampedY);
  ctx.restore();
}

function drawReferenceLines(
  ctx: CanvasRenderingContext2D,
  lines: PoseReferenceLineSpec[],
  width: number,
  height: number,
  scale: number,
  maxBottomY: number,
  placedBoxes: LabelBox[]
): void {
  for (const line of lines) {
    if (
      !Number.isFinite(line.from.x) ||
      !Number.isFinite(line.from.y) ||
      !Number.isFinite(line.to.x) ||
      !Number.isFinite(line.to.y)
    ) {
      continue;
    }

    const x1 = line.from.x * width;
    const y1 = line.from.y * height;
    const x2 = line.to.x * width;
    const y2 = line.to.y * height;
    const color =
      line.style === 'vertical'
        ? '#F59E0B'
        : line.style === 'alignment'
          ? '#38BDF8'
          : '#2FD3C5';

    ctx.save();
    ctx.setLineDash([5 * scale, 4 * scale]);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(1.3, 1.8 * scale);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();

    if (line.label) {
      drawRoundedPill(
        ctx,
        (x1 + x2) / 2,
        (y1 + y2) / 2 - 14 * scale,
        line.label,
        color,
        scale * 0.86,
        width,
        maxBottomY,
        placedBoxes
      );
    }
  }
}

function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedPoint[],
  width: number,
  height: number,
  scale: number,
  colorByConfidence: boolean,
  revealProgress: number
): void {
  const clampedReveal = Math.max(0, Math.min(1, revealProgress));
  const totalEdges = POSE_CONNECTIONS.length;
  const visibleEdges = Math.ceil(totalEdges * clampedReveal);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let idx = 0; idx < visibleEdges; idx += 1) {
    const [i, j] = POSE_CONNECTIONS[idx];
    const a = landmarks[i];
    const b = landmarks[j];
    if (!isVisiblePoint(a) || !isVisiblePoint(b)) {
      continue;
    }
    const minVis = Math.min(getVisibility(a), getVisibility(b));
    const edgeColor = colorByConfidence ? getConfidenceColor(minVis) : '#2FD3C5';
    const x1 = a.x * width;
    const y1 = a.y * height;
    const x2 = b.x * width;
    const y2 = b.y * height;

    // 分段点亮末段渐入比例
    const edgeFrac =
      idx === visibleEdges - 1 && clampedReveal < 1
        ? Math.max(0.1, (clampedReveal * totalEdges) - idx)
        : 1;
    const ex = x1 + (x2 - x1) * edgeFrac;
    const ey = y1 + (y2 - y1) * edgeFrac;

    // 外层光学柔光描边
    if (minVis >= 0.65) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = Math.max(5, 7 * scale);
      ctx.strokeStyle = edgeColor;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
    }

    // 内层核心骨架线（中低置信度自动虚线淡化）
    ctx.save();
    if (minVis < 0.65) {
      ctx.globalAlpha = 0.72;
      ctx.setLineDash([4 * scale, 4 * scale]);
      ctx.lineWidth = Math.max(1.6, 2.1 * scale);
    } else {
      ctx.setLineDash([]);
      ctx.lineWidth = Math.max(2.1, 2.9 * scale);
    }
    ctx.strokeStyle = edgeColor;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
  }

  for (let i = 0; i < landmarks.length; i += 1) {
    const pt = landmarks[i];
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      continue;
    }
    const vis = getVisibility(pt);
    if (!colorByConfidence && vis < POSE_VISIBILITY_THRESHOLD) {
      continue;
    }
    if (clampedReveal < 0.35 && !CORE_RETICLE_JOINTS.has(i)) {
      continue;
    }

    const px = pt.x * width;
    const py = pt.y * height;
    const isLow = vis < POSE_VISIBILITY_THRESHOLD;
    const isCore = CORE_RETICLE_JOINTS.has(i);
    const nodeColor = colorByConfidence ? getConfidenceColor(vis) : '#2FD3C5';
    const radius = isLow ? Math.max(2.3, 3 * scale) : isCore ? Math.max(3.6, 4.8 * scale) : Math.max(2.6, 3.4 * scale);

    ctx.save();
    if (isLow) {
      ctx.globalAlpha = 0.5;
    }

    // 大关节绘制精密光学靶心环
    if (isCore && !isLow) {
      ctx.beginPath();
      ctx.arc(px, py, radius + 3.4 * scale, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1, 1.3 * scale);
      ctx.strokeStyle = nodeColor;
      ctx.globalAlpha = 0.55;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#081313';
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    ctx.strokeStyle = nodeColor;
    ctx.stroke();

    if (isCore && !isLow) {
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.4, 2 * scale), 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawAngleArcs(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedPoint[],
  angleArcs: PoseAngleArcSpec[],
  width: number,
  height: number,
  scale: number,
  maxBottomY: number,
  placedBoxes: LabelBox[]
): void {
  for (const arc of angleArcs) {
    if (!Number.isFinite(arc.angleDeg)) {
      continue;
    }
    const pa = landmarks[arc.a];
    const pb = landmarks[arc.b];
    const pc = landmarks[arc.c];
    if (!isVisiblePoint(pa) || !isVisiblePoint(pb) || !isVisiblePoint(pc)) {
      continue;
    }

    const ax = pa.x * width;
    const ay = pa.y * height;
    const bx = pb.x * width;
    const by = pb.y * height;
    const cx = pc.x * width;
    const cy = pc.y * height;

    const vAx = ax - bx;
    const vAy = ay - by;
    const vCx = cx - bx;
    const vCy = cy - by;
    const lenA = Math.hypot(vAx, vAy);
    const lenC = Math.hypot(vCx, vCy);
    if (lenA < 1e-3 || lenC < 1e-3) {
      continue;
    }

    const startAngle = Math.atan2(vAy, vAx);
    const endAngle = Math.atan2(vCy, vCx);
    let delta = endAngle - startAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;

    const arcRadius = Math.max(20, Math.min(38 * scale, Math.min(lenA, lenC) * 0.46));
    const color = getStatusColor(arc.status);

    ctx.save();
    // 扇形测量填充
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.arc(bx, by, arcRadius, startAngle, startAngle + delta, delta < 0);
    ctx.closePath();
    ctx.fillStyle =
      arc.status === 'good' ? 'rgba(47, 211, 197, 0.18)' : 'rgba(245, 158, 11, 0.22)';
    ctx.fill();

    // 精密量角器每 15° 刻度短线
    const degSpan = Math.abs((delta * 180) / Math.PI);
    const tickCount = Math.min(12, Math.floor(degSpan / 15));
    if (tickCount >= 1) {
      const sign = delta >= 0 ? 1 : -1;
      ctx.lineWidth = Math.max(1, 1.15 * scale);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.7;
      for (let t = 1; t <= tickCount; t += 1) {
        const theta = startAngle + sign * ((t * 15 * Math.PI) / 180);
        const innerR = arcRadius * 0.78;
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(theta) * innerR, by + Math.sin(theta) * innerR);
        ctx.lineTo(bx + Math.cos(theta) * arcRadius, by + Math.sin(theta) * arcRadius);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // 量角器主外弧线
    ctx.beginPath();
    ctx.arc(bx, by, arcRadius, startAngle, startAngle + delta, delta < 0);
    ctx.lineWidth = Math.max(1.8, 2.4 * scale);
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();

    // 沿角平分线向外偏移胶囊标签，并自动防碰撞避让
    const uAx = vAx / lenA;
    const uAy = vAy / lenA;
    const uCx = vCx / lenC;
    const uCy = vCy / lenC;
    let bisX = uAx + uCx;
    let bisY = uAy + uCy;
    let bisLen = Math.hypot(bisX, bisY);
    if (bisLen < 0.2) {
      bisX = -uAy;
      bisY = uAx;
      bisLen = Math.hypot(bisX, bisY) || 1;
    }
    const offset = Math.max(38, 50 * scale);
    const labelX = bx + (bisX / bisLen) * offset;
    const labelY = by + (bisY / bisLen) * offset;
    const degText = Number.isInteger(arc.angleDeg)
      ? `${arc.angleDeg}°`
      : `${arc.angleDeg.toFixed(1)}°`;

    drawRoundedPill(
      ctx,
      labelX,
      labelY,
      `${arc.label} ${degText}`,
      color,
      scale,
      width,
      maxBottomY,
      placedBoxes
    );
  }
}

function drawWatermarkBar(
  ctx: CanvasRenderingContext2D,
  report: PoseAnalysisReport,
  hasPose: boolean,
  width: number,
  height: number,
  barHeight: number,
  scale: number
): void {
  const top = height - barHeight;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 19, 19, 0.90)';
  ctx.fillRect(0, top, width, barHeight);

  // 顶部 1px 青玉高光线
  ctx.fillStyle = 'rgba(47, 211, 197, 0.45)';
  ctx.fillRect(0, top, width, Math.max(1, scale));

  const fontSize = Math.round(Math.max(11, 13 * scale));
  const padX = Math.round(14 * scale);
  const centerY = top + barHeight / 2;

  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textBaseline = 'middle';

  const rightText = '动衡 · AI 辅助测量参考';
  const rightTextWidth = ctx.measureText(rightText).width;
  ctx.fillStyle = '#2FD3C5';
  ctx.textAlign = 'right';
  ctx.fillText(rightText, width - padX, centerY);

  const metricSummary = hasPose
    ? report.metrics
        .filter((m) => m.valueDeg !== null && m.status !== 'unavailable')
        .slice(0, 3)
        .map((m) => `${m.label} ${m.displayValue}`)
        .join(' · ')
    : '未检测到完整人体关键点';

  const leftText = metricSummary
    ? `${report.presetTitle} · ${metricSummary}`
    : report.presetTitle;

  const maxLeftWidth = Math.max(0, width - padX * 2 - rightTextWidth - Math.round(16 * scale));
  if (maxLeftWidth > 0) {
    let clippedLeft = leftText;
    if (ctx.measureText(clippedLeft).width > maxLeftWidth) {
      while (clippedLeft.length > 1 && ctx.measureText(`${clippedLeft}…`).width > maxLeftWidth) {
        clippedLeft = clippedLeft.slice(0, -1);
      }
      clippedLeft = clippedLeft.length > 0 ? `${clippedLeft}…` : '';
    }
    if (clippedLeft) {
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'left';
      ctx.fillText(clippedLeft, padX, centerY, maxLeftWidth);
    }
  }
  ctx.restore();
}

export function renderPoseToCanvas(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource | null,
  sourceWidth: number,
  sourceHeight: number,
  detection: PoseDetectionOutput,
  report: PoseAnalysisReport,
  options?: Partial<PoseOverlayOptions>
): void {
  const opts: PoseOverlayOptions = {
    ...DEFAULT_POSE_OVERLAY_OPTIONS,
    ...options,
  };

  const { width, height } = computeExportDimensions(sourceWidth, sourceHeight, 1600);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  ctx.clearRect(0, 0, width, height);
  if (!opts.transparentBackdrop && source) {
    ctx.drawImage(source, 0, 0, width, height);
  }

  const scale = Math.max(0.75, Math.min(2.0, Math.min(width, height) / 720));
  const barHeight = opts.showWatermark
    ? Math.round(Math.max(42, Math.min(68, height * 0.065)))
    : 0;
  const maxBottomY = height - barHeight;
  const hasPose = detection.detected && detection.landmarks.length >= 33;
  const placedBoxes: LabelBox[] = [];
  const reveal =
    typeof opts.revealProgress === 'number' && Number.isFinite(opts.revealProgress)
      ? Math.max(0, Math.min(1, opts.revealProgress))
      : 1;

  if (hasPose) {
    if (opts.showReferenceLines && report.referenceLines.length > 0 && reveal >= 0.45) {
      drawReferenceLines(ctx, report.referenceLines, width, height, scale, maxBottomY, placedBoxes);
    }
    if (opts.showSkeleton) {
      drawSkeleton(
        ctx,
        detection.landmarks,
        width,
        height,
        scale,
        opts.colorByConfidence,
        reveal
      );
    }
    if (opts.showAngles && report.angleArcs.length > 0 && reveal >= 0.7) {
      drawAngleArcs(
        ctx,
        detection.landmarks,
        report.angleArcs,
        width,
        height,
        scale,
        maxBottomY,
        placedBoxes
      );
    }
  }

  if (opts.showWatermark) {
    drawWatermarkBar(ctx, report, hasPose, width, height, barHeight, scale);
  }
}

export function exportAnnotatedJpeg(
  canvas: {
    width: number;
    height: number;
    toDataURL: (type: string, quality?: number) => string;
  },
  maxBase64Bytes = 1_400_000
): { dataUrl: string; quality: number; byteLength: number } {
  let lastResult = {
    dataUrl: '',
    quality: EXPORT_QUALITIES[EXPORT_QUALITIES.length - 1],
    byteLength: 0,
  };

  for (const quality of EXPORT_QUALITIES) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const byteLength = dataUrl.length;
    lastResult = { dataUrl, quality, byteLength };
    if (byteLength <= maxBase64Bytes) {
      return lastResult;
    }
  }

  return lastResult;
}
