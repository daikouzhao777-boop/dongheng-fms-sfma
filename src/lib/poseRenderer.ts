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
}

export const DEFAULT_POSE_OVERLAY_OPTIONS: PoseOverlayOptions = {
  showSkeleton: true,
  showAngles: true,
  showReferenceLines: true,
  colorByConfidence: true,
  showWatermark: true,
};

/**
 * MediaPipe 33 点标准骨架连接对（内置常量，避免在渲染模块引入 @mediapipe/tasks-vision）
 */
export const POSE_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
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
  // 躯干框
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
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
];

const EXPORT_QUALITIES = [0.84, 0.72, 0.6];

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
  if (vis >= 0.75) return '#22C55E';
  if (vis >= POSE_VISIBILITY_THRESHOLD) return '#F59E0B';
  return '#94A3B8';
}

function getStatusColor(status: PoseMetricStatus): string {
  if (status === 'good') return '#22C55E';
  if (status === 'attention') return '#F59E0B';
  return '#94A3B8';
}

function drawRoundedPill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  text: string,
  borderColor: string,
  scale: number,
  canvasWidth: number,
  maxBottomY: number
): void {
  const fontSize = Math.round(13 * scale);
  const padX = 8 * scale;
  const padY = 4 * scale;
  const radius = 8 * scale;

  ctx.save();
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
  const textWidth = ctx.measureText(text).width;
  const boxW = textWidth + padX * 2;
  const boxH = fontSize + padY * 2;

  const margin = 8 * scale;
  const clampedX = Math.max(
    margin + boxW / 2,
    Math.min(canvasWidth - margin - boxW / 2, cx)
  );
  const clampedY = Math.max(
    margin + boxH / 2,
    Math.min(maxBottomY - margin - boxH / 2, cy)
  );

  const left = clampedX - boxW / 2;
  const top = clampedY - boxH / 2;

  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(left, top, boxW, boxH, radius);
  } else {
    ctx.rect(left, top, boxW, boxH);
  }
  ctx.fillStyle = 'rgba(15, 35, 34, 0.88)';
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, 1.5 * scale);
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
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
  maxBottomY: number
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
    ctx.setLineDash([6 * scale, 5 * scale]);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, 2 * scale);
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
        scale * 0.88,
        width,
        maxBottomY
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
  colorByConfidence: boolean
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, 3 * scale);

  for (const [i, j] of POSE_CONNECTIONS) {
    const a = landmarks[i];
    const b = landmarks[j];
    if (!isVisiblePoint(a) || !isVisiblePoint(b)) {
      continue;
    }
    const edgeColor = colorByConfidence
      ? getConfidenceColor(Math.min(getVisibility(a), getVisibility(b)))
      : '#2FD3C5';
    ctx.strokeStyle = edgeColor;
    ctx.beginPath();
    ctx.moveTo(a.x * width, a.y * height);
    ctx.lineTo(b.x * width, b.y * height);
    ctx.stroke();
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
    const px = pt.x * width;
    const py = pt.y * height;
    const isLow = vis < POSE_VISIBILITY_THRESHOLD;
    const radius = isLow ? Math.max(2.5, 3.2 * scale) : Math.max(3.5, 4.8 * scale);

    ctx.save();
    if (isLow) {
      ctx.globalAlpha = 0.55;
    }
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fillStyle = colorByConfidence ? getConfidenceColor(vis) : '#176C6B';
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, 1.8 * scale);
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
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
  maxBottomY: number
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

    const arcRadius = Math.max(18, Math.min(34 * scale, Math.min(lenA, lenC) * 0.45));
    const color = getStatusColor(arc.status);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.arc(bx, by, arcRadius, startAngle, startAngle + delta, delta < 0);
    ctx.closePath();
    ctx.fillStyle = arc.status === 'good' ? 'rgba(34, 197, 94, 0.22)' : 'rgba(245, 158, 11, 0.24)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bx, by, arcRadius, startAngle, startAngle + delta, delta < 0);
    ctx.lineWidth = Math.max(1.8, 2.4 * scale);
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();

    // 沿角平分线向外偏移胶囊标签，避免遮挡关节顶点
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
    const offset = Math.max(36, 48 * scale);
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
      maxBottomY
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
  ctx.fillStyle = 'rgba(15, 35, 34, 0.84)';
  ctx.fillRect(0, top, width, barHeight);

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
  source: CanvasImageSource,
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
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);

  const scale = Math.max(0.75, Math.min(2.0, Math.min(width, height) / 720));
  const barHeight = opts.showWatermark
    ? Math.round(Math.max(42, Math.min(68, height * 0.065)))
    : 0;
  const maxBottomY = height - barHeight;
  const hasPose = detection.detected && detection.landmarks.length >= 33;

  if (hasPose) {
    if (opts.showReferenceLines && report.referenceLines.length > 0) {
      drawReferenceLines(ctx, report.referenceLines, width, height, scale, maxBottomY);
    }
    if (opts.showSkeleton) {
      drawSkeleton(ctx, detection.landmarks, width, height, scale, opts.colorByConfidence);
    }
    if (opts.showAngles && report.angleArcs.length > 0) {
      drawAngleArcs(
        ctx,
        detection.landmarks,
        report.angleArcs,
        width,
        height,
        scale,
        maxBottomY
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
