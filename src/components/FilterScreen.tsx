import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Eraser,
  Loader2,
  PenTool,
  RotateCcw,
  RotateCw,
  ScanText,
  SlidersHorizontal,
  Stamp,
  Trash2,
} from 'lucide-react';
import {
  DocumentFilter,
  FILTER_OPTIONS,
  PageStamp,
  ScanPage,
  StampColor,
  StampPreset,
} from '../types/quireleaf';
import { renderProcessedPageDataUrl } from '../utils/imaging';
import { extractTextFromImage } from '../utils/ocrEngine';
import {
  deleteSignaturePreset,
  loadSavedSignatures,
  SavedSignature,
  saveSignaturePreset,
} from '../utils/storage';

interface FilterScreenProps {
  pages: ScanPage[];
  selectedIndex: number;
  onSelectIndex: (idx: number) => void;
  onUpdatePage: (pageId: string, patch: Partial<ScanPage>) => void;
  onApplyFilterToAll: (filter: DocumentFilter) => void;
  onBackToCrop: () => void;
  onProceedToBuilder: () => void;
}

const STAMP_PRESETS: StampPreset[] = ['CONFIDENTIAL', 'PAID', 'APPROVED', 'COPY'];
const INK_COLORS = [
  { label: 'Navy Ink', hex: '#0f172a' },
  { label: 'Emerald Ink', hex: '#065f46' },
  { label: 'Blue Pen', hex: '#1d4ed8' },
];

export const FilterScreen: React.FC<FilterScreenProps> = ({
  pages,
  selectedIndex,
  onSelectIndex,
  onUpdatePage,
  onApplyFilterToAll,
  onBackToCrop,
  onProceedToBuilder,
}) => {
  const page = pages[selectedIndex];
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [appliedAllNotice, setAppliedAllNotice] = useState(false);
  const [activeToolTab, setActiveToolTab] = useState<'enhance' | 'sign_stamp' | 'ocr'>('enhance');

  // Signature drawing pad state
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [hasInkStrokes, setHasInkStrokes] = useState(false);
  const [inkHex, setInkHex] = useState('#0f172a');
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>(() =>
    loadSavedSignatures()
  );

  // Stamp draft state
  const [customStampText, setCustomStampText] = useState('');
  const [stampColor, setStampColor] = useState<StampColor>('crimson');
  const [diagonalWatermark, setDiagonalWatermark] = useState(false);

  // OCR state
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [ocrCopied, setOcrCopied] = useState(false);

  useEffect(() => {
    if (!page) return;
    let cancelled = false;
    setIsRendering(true);

    renderProcessedPageDataUrl(page, 1100, 0.88)
      .then((url) => {
        if (!cancelled) {
          setPreviewUrl(url);
          onUpdatePage(page.id, { processedPreviewUrl: url });
        }
      })
      .finally(() => {
        if (!cancelled) setIsRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    page?.id,
    page?.quad,
    page?.filter,
    page?.rotationDegrees,
    page?.sourceDataUrl,
    page?.signature,
    page?.stamp,
  ]);

  if (!page) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-12 text-center">
        <p className="text-sm text-slate-600">No pages available to enhance.</p>
      </main>
    );
  }

  const rotateBy = (delta: number) => {
    const next = (((page.rotationDegrees + delta) % 360) + 360) % 360;
    onUpdatePage(page.id, { rotationDegrees: next as ScanPage['rotationDegrees'] });
  };

  // Signature Pad drawing handlers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleSigPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.strokeStyle = inkHex;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setHasInkStrokes(true);
  };

  const handleSigPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !sigCanvasRef.current) return;
    const ctx = sigCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleSigPointerUp = () => {
    isDrawingRef.current = false;
  };

  const clearSigPad = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasInkStrokes(false);
  };

  const applyDrawnSignature = (savePreset: boolean) => {
    const canvas = sigCanvasRef.current;
    if (!canvas || !hasInkStrokes) return;
    const dataUrl = canvas.toDataURL('image/png');
    if (savePreset) {
      setSavedSignatures(saveSignaturePreset(`Signature ${savedSignatures.length + 1}`, dataUrl));
    }
    onUpdatePage(page.id, {
      signature: {
        dataUrl,
        xNorm: page.signature?.xNorm ?? 0.72,
        yNorm: page.signature?.yNorm ?? 0.84,
        widthNorm: page.signature?.widthNorm ?? 0.28,
      },
    });
  };

  const applyStampPreset = (preset: StampPreset, textOverride?: string) => {
    const text = (textOverride ?? preset).trim();
    if (!text) return;
    const nextStamp: PageStamp = {
      text,
      preset,
      color: stampColor,
      diagonalWatermark,
      xNorm: page.stamp?.xNorm ?? 0.76,
      yNorm: page.stamp?.yNorm ?? 0.16,
    };
    onUpdatePage(page.id, { stamp: nextStamp });
  };

  const handleRunOcr = async () => {
    const targetUrl = previewUrl || page.sourceDataUrl;
    setOcrProgress(0);
    setOcrConfidence(null);
    try {
      const res = await extractTextFromImage(targetUrl, (p) => setOcrProgress(p));
      setOcrText(res.text || 'No readable text detected on this page.');
      setOcrConfidence(res.confidence);
    } catch {
      setOcrText(
        'On-device OCR could not load English traineddata while completely offline. Connect once to cache the OCR language model and try again.'
      );
    } finally {
      setOcrProgress(null);
    }
  };

  const downloadOcrTxt = () => {
    const safeBase =
      page.label.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '').slice(0, 70) || 'page';
    const blob = new Blob([ocrText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeBase}_ocr.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Enhance, Sign &amp; OCR
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Apply crisp document filters, add signatures or watermarks, and extract text offline.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBackToCrop}
            className="px-4 py-2 min-h-[44px] text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            Adjust Crop
          </button>
          <button
            type="button"
            onClick={onProceedToBuilder}
            className="inline-flex items-center gap-2 px-5 py-2 min-h-[44px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            PDF Builder
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {pages.length > 1 && (
        <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          {pages.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectIndex(idx)}
              className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${
                idx === selectedIndex
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Page {idx + 1} · {p.label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Deskewed & Filtered Page Preview */}
        <div className="lg:col-span-7 bg-slate-100 border border-slate-200 rounded-xl p-4 sm:p-6 min-h-[440px] flex items-center justify-center relative">
          {isRendering && (
            <div className="absolute top-3 right-3 px-3 py-1.5 bg-white border border-slate-200 rounded-md text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 shadow-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-800" />
              Rendering page...
            </div>
          )}

          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`${page.label} enhanced preview`}
              className="max-h-[68vh] w-auto bg-white border border-slate-300 shadow-sm rounded"
            />
          ) : (
            <div className="text-sm text-slate-500">Rendering deskewed preview...</div>
          )}
        </div>

        {/* Right Controls Panel with 3 Workflow Tabs */}
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveToolTab('enhance')}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium rounded-lg transition-colors ${
                activeToolTab === 'enhance'
                  ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filter
            </button>
            <button
              type="button"
              onClick={() => setActiveToolTab('sign_stamp')}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium rounded-lg transition-colors ${
                activeToolTab === 'sign_stamp'
                  ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              Sign &amp; Stamp
            </button>
            <button
              type="button"
              onClick={() => setActiveToolTab('ocr')}
              className={`inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium rounded-lg transition-colors ${
                activeToolTab === 'ocr'
                  ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ScanText className="w-3.5 h-3.5" />
              OCR Text
            </button>
          </div>

          <div className="p-5 space-y-5">
            {activeToolTab === 'enhance' && (
              <>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Document Filter
                  </h2>
                  <div className="mt-3 space-y-2">
                    {FILTER_OPTIONS.map((opt) => {
                      const selected = page.filter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdatePage(page.id, { filter: opt.id })}
                          className={`w-full text-left px-3.5 py-2.5 min-h-[48px] rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                            selected
                              ? 'bg-emerald-50 border-emerald-800 text-emerald-950'
                              : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div>
                            <div className="text-sm font-medium">{opt.label}</div>
                            <div className="text-xs text-slate-500">{opt.summary}</div>
                          </div>
                          {selected && <Check className="w-4 h-4 text-emerald-800 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {pages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyFilterToAll(page.filter);
                      setAppliedAllNotice(true);
                      setTimeout(() => setAppliedAllNotice(false), 2000);
                    }}
                    className="w-full px-3.5 py-2 min-h-[40px] text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                  >
                    {appliedAllNotice
                      ? 'Applied to all pages'
                      : `Apply "${FILTER_OPTIONS.find((f) => f.id === page.filter)?.label}" to all ${pages.length} pages`}
                  </button>
                )}

                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <h2 className="font-display text-sm font-semibold text-slate-900">Orientation</h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => rotateBy(-90)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Rotate Left
                    </button>
                    <button
                      type="button"
                      onClick={() => rotateBy(90)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                    >
                      <RotateCw className="w-4 h-4" />
                      Rotate Right
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePage(page.id, { filter: 'original', rotationDegrees: 0 })
                    }
                    className="w-full px-3 py-2 min-h-[40px] text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    Reset Filter &amp; Rotation
                  </button>
                </div>
              </>
            )}

            {activeToolTab === 'sign_stamp' && (
              <div className="space-y-6">
                {/* Signature Pad */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-semibold text-slate-900">
                      Handwritten Signature
                    </h2>
                    <div className="flex items-center gap-1.5">
                      {INK_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => setInkHex(c.hex)}
                          title={c.label}
                          aria-label={c.label}
                          className={`w-5 h-5 rounded-full border-2 ${
                            inkHex === c.hex ? 'border-slate-900 scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <canvas
                    ref={sigCanvasRef}
                    width={460}
                    height={150}
                    onPointerDown={handleSigPointerDown}
                    onPointerMove={handleSigPointerMove}
                    onPointerUp={handleSigPointerUp}
                    onPointerCancel={handleSigPointerUp}
                    className="w-full h-28 bg-slate-50 border border-dashed border-slate-300 rounded-lg touch-none cursor-crosshair"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={clearSigPad}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      Clear
                    </button>
                    <button
                      type="button"
                      disabled={!hasInkStrokes}
                      onClick={() => applyDrawnSignature(false)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-900 hover:bg-emerald-800 disabled:opacity-40 rounded-md"
                    >
                      Place on Page
                    </button>
                    <button
                      type="button"
                      disabled={!hasInkStrokes}
                      onClick={() => applyDrawnSignature(true)}
                      className="px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-40 rounded-md"
                    >
                      Save &amp; Place
                    </button>
                  </div>

                  {savedSignatures.length > 0 && (
                    <div className="pt-1">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                        Saved Signatures (1-Tap Reuse)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {savedSignatures.map((sig) => (
                          <div
                            key={sig.id}
                            className="inline-flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-md p-1"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onUpdatePage(page.id, {
                                  signature: {
                                    dataUrl: sig.dataUrl,
                                    xNorm: page.signature?.xNorm ?? 0.72,
                                    yNorm: page.signature?.yNorm ?? 0.84,
                                    widthNorm: page.signature?.widthNorm ?? 0.28,
                                  },
                                })
                              }
                              className="px-1.5 py-0.5 hover:bg-white rounded"
                              title="Apply saved signature"
                            >
                              <img src={sig.dataUrl} alt={sig.label} className="h-6 w-auto" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setSavedSignatures(deleteSignaturePreset(sig.id))}
                              aria-label="Delete saved signature"
                              className="p-1 text-slate-400 hover:text-red-700"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {page.signature && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">
                          Signature Placement
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdatePage(page.id, { signature: undefined })}
                          className="text-xs font-medium text-red-700 hover:underline"
                        >
                          Remove Signature
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-600">
                        <label>
                          Left ↔ Right
                          <input
                            type="range"
                            min={0.15}
                            max={0.85}
                            step={0.02}
                            value={page.signature.xNorm}
                            onChange={(e) =>
                              onUpdatePage(page.id, {
                                signature: { ...page.signature!, xNorm: Number(e.target.value) },
                              })
                            }
                            className="w-full accent-emerald-900"
                          />
                        </label>
                        <label>
                          Top ↕ Bottom
                          <input
                            type="range"
                            min={0.12}
                            max={0.9}
                            step={0.02}
                            value={page.signature.yNorm}
                            onChange={(e) =>
                              onUpdatePage(page.id, {
                                signature: { ...page.signature!, yNorm: Number(e.target.value) },
                              })
                            }
                            className="w-full accent-emerald-900"
                          />
                        </label>
                        <label>
                          Size
                          <input
                            type="range"
                            min={0.14}
                            max={0.5}
                            step={0.02}
                            value={page.signature.widthNorm}
                            onChange={(e) =>
                              onUpdatePage(page.id, {
                                signature: {
                                  ...page.signature!,
                                  widthNorm: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full accent-emerald-900"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Office Stamp & Watermark */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      <Stamp className="w-4 h-4 text-emerald-800" />
                      Stamp &amp; Watermark
                    </h2>
                    {page.stamp && (
                      <button
                        type="button"
                        onClick={() => onUpdatePage(page.id, { stamp: undefined })}
                        className="text-xs font-medium text-red-700 hover:underline"
                      >
                        Remove Stamp
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {STAMP_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => applyStampPreset(preset)}
                        className={`px-2.5 py-1.5 text-[11px] font-semibold rounded border ${
                          page.stamp?.text === preset
                            ? 'bg-emerald-900 text-white border-emerald-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customStampText}
                      onChange={(e) => setCustomStampText(e.target.value)}
                      placeholder="Custom stamp (e.g. KYC ONLY)"
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-emerald-800"
                    />
                    <button
                      type="button"
                      disabled={!customStampText.trim()}
                      onClick={() => applyStampPreset('CUSTOM', customStampText)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded-md"
                    >
                      Apply
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'crimson', label: 'Red', cls: 'bg-red-700' },
                          { id: 'emerald', label: 'Green', cls: 'bg-emerald-800' },
                          { id: 'navy', label: 'Navy', cls: 'bg-slate-900' },
                        ] as { id: StampColor; label: string; cls: string }[]
                      ).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setStampColor(c.id);
                            if (page.stamp) {
                              onUpdatePage(page.id, { stamp: { ...page.stamp, color: c.id } });
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded border ${
                            stampColor === c.id
                              ? 'border-slate-900 bg-slate-100 font-semibold'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${c.cls}`} />
                          {c.label}
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={diagonalWatermark}
                        onChange={(e) => {
                          setDiagonalWatermark(e.target.checked);
                          if (page.stamp) {
                            onUpdatePage(page.id, {
                              stamp: { ...page.stamp, diagonalWatermark: e.target.checked },
                            });
                          }
                        }}
                        className="accent-emerald-900"
                      />
                      Diagonal Watermark
                    </label>
                  </div>
                </div>
              </div>
            )}

            {activeToolTab === 'ocr' && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    On-Device Text Extraction (OCR)
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    Recognize text from this scanned page locally inside your browser/device. Zero
                    images are sent to any server.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={ocrProgress !== null}
                  onClick={handleRunOcr}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                >
                  {ocrProgress !== null ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Recognizing Text ({ocrProgress}%)...
                    </>
                  ) : (
                    <>
                      <ScanText className="w-4 h-4" />
                      Extract Text from Page
                    </>
                  )}
                </button>

                {ocrText && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>
                        Extracted Text
                        {ocrConfidence !== null ? ` · Confidence ${ocrConfidence}%` : ''}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(ocrText);
                            setOcrCopied(true);
                            setTimeout(() => setOcrCopied(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 font-medium text-emerald-900 hover:underline"
                        >
                          {ocrCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {ocrCopied ? 'Copied' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={downloadOcrTxt}
                          className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          .TXT
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={ocrText}
                      onChange={(e) => setOcrText(e.target.value)}
                      rows={9}
                      className="w-full p-3 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-800"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
};
