import React, { useState } from 'react';
import { Camera, ImagePlus, Loader2, ScanLine, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { resolvePresetIdForMovement } from '../lib/poseMetrics';
import { BottomSheet } from './BottomSheet';
import { PoseAnalyzerWorkbench, type PoseSavePayload } from './PoseAnalyzerWorkbench';

interface Props {
  urls: string[];
  onChange: (urls: string[]) => void;
  movementCode?: string;
  movementTitle?: string;
  sampleImageUrl?: string;
  onAppendNote?: (summaryText: string) => void;
}

async function compressImageIfNeeded(file: File): Promise<{ name: string; mimeType: string; dataBase64: string }> {
  const isImage = file.type.startsWith('image/');
  if (!isImage || file.size <= 1.2 * 1024 * 1024) {
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('文件读取失败'));
      reader.readAsDataURL(file);
    });
    return { name: file.name, mimeType: file.type, dataBase64 };
  }

  // Client-side Canvas compression for large mobile camera photos (max side 1600px, JPEG 0.82)
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片解码失败'));
      el.src = bitmapUrl;
    });

    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 不可用');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const dataBase64 = canvas.toDataURL('image/jpeg', 0.82);
    const safeName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return { name: safeName, mimeType: 'image/jpeg', dataBase64 };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export const MediaUploadField: React.FC<Props> = ({
  urls,
  onChange,
  movementCode,
  movementTitle,
  sampleImageUrl,
  onAppendNote,
}) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [analyzerOpen, setAnalyzerOpen] = useState(false);
  const [analyzerSaving, setAnalyzerSaving] = useState(false);
  const [activeSourceUrl, setActiveSourceUrl] = useState<string | null>(null);
  const [activeSourceType, setActiveSourceType] = useState<'image' | 'video' | undefined>(undefined);
  const [analyzerSessionKey, setAnalyzerSessionKey] = useState(0);

  const isVideo = (url: string) =>
    /^data:video\//i.test(url) || /\.(mp4|webm|mov)(?:$|[?#])/i.test(url);

  const openAnalyzer = (sourceUrl: string | null) => {
    setError('');
    setActiveSourceUrl(sourceUrl);
    setActiveSourceType(sourceUrl ? (isVideo(sourceUrl) ? 'video' : 'image') : undefined);
    setAnalyzerSessionKey((prev) => prev + 1);
    setAnalyzerOpen(true);
  };

  const handleSaveAnnotated = async (payload: PoseSavePayload) => {
    setAnalyzerSaving(true);
    setError('');
    try {
      const res = await api.uploadMedia(payload.filename, payload.mimeType, payload.dataBase64);
      onChange([...urls, res.url]);
      if (payload.appendNote && payload.summaryText && onAppendNote) {
        onAppendNote(payload.summaryText);
      }
      setAnalyzerOpen(false);
    } catch (err: any) {
      setError(err?.message || '保存 AI 标注图失败');
      throw err;
    } finally {
      setAnalyzerSaving(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/') && file.size > 9 * 1024 * 1024) {
      setError('短视频请控制在 9MB 以内');
      return;
    }
    if (file.size > 24 * 1024 * 1024) {
      setError('原始文件过大，请选择 24MB 以内的影像');
      return;
    }

    setError('');
    setUploading(true);
    try {
      const prepared = await compressImageIfNeeded(file);
      const res = await api.uploadMedia(prepared.name, prepared.mimeType, prepared.dataBase64);
      onChange([...urls, res.url]);
    } catch (err: any) {
      setError(err?.message || '上传失败');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#3a4b4a]">现场实拍照片 / 短视频留档</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="pressable inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#176C6B]/25 bg-[#176C6B]/8 px-3 py-1.5 text-xs font-semibold text-[#176C6B] transition hover:bg-[#176C6B]/14">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            现场拍照
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={handleFileChange}
              disabled={uploading || analyzerSaving}
            />
          </label>
          <label className="pressable inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#102626]/12 bg-[#fafdfc] px-3 py-1.5 text-xs font-semibold text-[#3a4b4a] transition hover:border-[#176C6B]/30 hover:text-[#176C6B]">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
            {uploading ? '处理中...' : '选图/视频'}
            <input
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={handleFileChange}
              disabled={uploading || analyzerSaving}
            />
          </label>
          <button
            type="button"
            onClick={() => openAnalyzer(null)}
            disabled={uploading || analyzerSaving}
            className="pressable inline-flex items-center gap-1.5 rounded-xl border border-[#C4633F]/30 bg-[#C4633F]/10 px-3 py-1.5 text-xs font-semibold text-[#9a4628] transition hover:bg-[#C4633F]/18 disabled:opacity-55"
          >
            <ScanLine className="h-3.5 w-3.5" />
            AI 骨骼分析
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}

      {urls.length > 0 && (
        <div className="flex flex-wrap gap-2.5 pt-1">
          {urls.map((url, idx) => (
            <div key={url + idx} className="group relative h-20 w-28 overflow-hidden rounded-xl border border-[#102626]/10 bg-[#eef3f2]">
              {isVideo(url) ? (
                <video src={url} controls className="h-full w-full object-cover" aria-label="动作视频记录" />
              ) : (
                <img src={url} alt="评估实拍图" className="h-full w-full object-cover" />
              )}
              <button
                type="button"
                onClick={() => openAnalyzer(url)}
                disabled={uploading || analyzerSaving}
                className="pressable absolute bottom-1 left-1 z-10 inline-flex items-center gap-1 rounded-full bg-[#0f2322]/78 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs transition hover:bg-[#176C6B] disabled:opacity-55"
                title="使用 AI 骨骼分析该影像"
              >
                <ScanLine className="h-2.5 w-2.5" />
                AI 分析
              </button>
              <button
                type="button"
                onClick={() => onChange(urls.filter((_, i) => i !== idx))}
                disabled={uploading || analyzerSaving}
                className="pressable absolute right-1 top-1 z-10 rounded-lg bg-[#0f2322]/75 p-1 text-white opacity-95 transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-45"
                title="移除媒体"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={analyzerOpen}
        onClose={() => {
          if (!analyzerSaving) {
            setAnalyzerOpen(false);
            setError('');
          }
        }}
        title="AI 骨骼与角度分析"
        subtitle={movementTitle || '端侧 MediaPipe 辅助测量'}
        allowExpand
      >
        <PoseAnalyzerWorkbench
          key={`${movementCode || 'GENERAL'}-${activeSourceUrl || 'empty'}-${analyzerSessionKey}`}
          mode="assessment"
          initialPresetId={resolvePresetIdForMovement(movementCode)}
          initialSourceUrl={activeSourceUrl}
          initialSourceType={activeSourceType}
          defaultSampleUrl={sampleImageUrl || null}
          movementTitle={movementTitle}
          saving={analyzerSaving}
          onSaveAnnotated={handleSaveAnnotated}
        />
      </BottomSheet>
    </div>
  );
};
