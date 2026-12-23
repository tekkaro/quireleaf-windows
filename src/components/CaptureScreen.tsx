import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  CreditCard,
  FileUp,
  Grid3X3,
  ImagePlus,
  Loader2,
  ShieldCheck,
  VideoOff,
} from 'lucide-react';
import { SAMPLE_DOCUMENTS } from '../types/quireleaf';
import { composeIdCardA4Sheet, fileToDataUrl } from '../utils/imaging';

interface CaptureScreenProps {
  existingPageCount: number;
  isImporting: boolean;
  onBack: () => void;
  onCaptureImageDataUrl: (dataUrl: string, label: string) => Promise<void>;
  onImportFiles: (files: FileList) => Promise<void>;
  onProceedToCrop: () => void;
}

export const CaptureScreen: React.FC<CaptureScreenProps> = ({
  existingPageCount,
  isImporting,
  onBack,
  onCaptureImageDataUrl,
  onImportFiles,
  onProceedToCrop,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const idFrontInputRef = useRef<HTMLInputElement | null>(null);
  const idBackInputRef = useRef<HTMLInputElement | null>(null);

  const [captureMode, setCaptureMode] = useState<'document' | 'id_card'>('document');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<'page' | 'id_front' | 'id_back'>('page');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);

  // 2-in-1 ID Card Front + Back state
  const [idFrontUrl, setIdFrontUrl] = useState<string | null>(null);
  const [idBackUrl, setIdBackUrl] = useState<string | null>(null);
  const [includeCutGuide, setIncludeCutGuide] = useState(true);
  const [isComposingId, setIsComposingId] = useState(false);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCamera = async (target: 'page' | 'id_front' | 'id_back' = 'page') => {
    stopCamera();
    setCameraTarget(target);
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera API is unavailable in this browser context. Import an image or test with a sample sheet.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setCameraError(
        'Camera permission was denied or no camera device was detected. You can still upload images, PDFs, or use a sample sheet.'
      );
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const captureFrame = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopCamera();

    if (cameraTarget === 'id_front') {
      setIdFrontUrl(dataUrl);
    } else if (cameraTarget === 'id_back') {
      setIdBackUrl(dataUrl);
    } else {
      await onCaptureImageDataUrl(dataUrl, `Camera Scan ${existingPageCount + 1}`);
    }
  };

  const handleLoadSample = async (sample: (typeof SAMPLE_DOCUMENTS)[number]) => {
    setLoadingSampleId(sample.id);
    setCameraError(null);
    try {
      const resp = await fetch(sample.url);
      if (!resp.ok) throw new Error('Failed to load sample');
      const blob = await resp.blob();
      const dataUrl = await fileToDataUrl(blob);
      await onCaptureImageDataUrl(dataUrl, sample.title.replace(' (Sample)', ''));
    } catch {
      setCameraError('Could not load sample sheet while offline. Import a local image or PDF instead.');
    } finally {
      setLoadingSampleId(null);
    }
  };

  const handleComposeIdSheet = async () => {
    if (!idFrontUrl || !idBackUrl) return;
    setIsComposingId(true);
    try {
      const combinedUrl = await composeIdCardA4Sheet(idFrontUrl, idBackUrl, includeCutGuide);
      await onCaptureImageDataUrl(combinedUrl, 'ID Card (Front & Back A4)');
      setIdFrontUrl(null);
      setIdBackUrl(null);
    } finally {
      setIsComposingId(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Capture &amp; Import
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Capture documents or 2-in-1 ID cards, or import images and PDFs locally.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 min-h-[44px] text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            Back to Library
          </button>
          {existingPageCount > 0 && (
            <button
              type="button"
              onClick={onProceedToCrop}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              Continue ({existingPageCount} {existingPageCount === 1 ? 'page' : 'pages'})
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher: Standard Document vs 2-in-1 ID Card */}
      <div className="mt-5 inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            setCaptureMode('document');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors ${
            captureMode === 'document'
              ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          Document / Batch Scan
        </button>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            setCaptureMode('id_card');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 min-h-[38px] text-xs font-medium rounded-md transition-colors ${
            captureMode === 'id_card'
              ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          ID Card 2-in-1 (Front + Back)
        </button>
      </div>

      {captureMode === 'id_card' ? (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                2-in-1 ID Card Layout on A4
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Select or capture the Front and Back sides of your NID, Driver License, or Passport
                to arrange both neatly onto a single printable A4 page.
              </p>
            </div>

            <input
              ref={idFrontInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file || !file.type.startsWith('image/') || file.size > 50 * 1024 * 1024) return;
                const url = await fileToDataUrl(file).catch(() => '');
                if (url.startsWith('data:image/')) setIdFrontUrl(url);
              }}
            />
            <input
              ref={idBackInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file || !file.type.startsWith('image/') || file.size > 50 * 1024 * 1024) return;
                const url = await fileToDataUrl(file).catch(() => '');
                if (url.startsWith('data:image/')) setIdBackUrl(url);
              }}
            />

            {cameraActive && (
              <div className="rounded-xl overflow-hidden border border-slate-300 bg-slate-900">
                <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-80 object-cover" />
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={captureFrame}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-md"
                  >
                    Capture {cameraTarget === 'id_front' ? 'Front Side' : 'Back Side'}
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Front Side Slot */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
                <div className="text-xs font-semibold text-slate-800">1. Front Side</div>
                <div className="aspect-[1.6/1] bg-white border border-dashed border-slate-300 rounded-lg overflow-hidden flex items-center justify-center">
                  {idFrontUrl ? (
                    <img src={idFrontUrl} alt="ID Card Front" className="w-full h-full object-contain" />
                  ) : (
                    <span className="text-xs text-slate-400">No front image selected</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => startCamera('id_front')}
                    className="px-2.5 py-2 min-h-[38px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
                  >
                    Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => idFrontInputRef.current?.click()}
                    className="px-2.5 py-2 min-h-[38px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
                  >
                    Pick Image
                  </button>
                </div>
              </div>

              {/* Back Side Slot */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
                <div className="text-xs font-semibold text-slate-800">2. Back Side</div>
                <div className="aspect-[1.6/1] bg-white border border-dashed border-slate-300 rounded-lg overflow-hidden flex items-center justify-center">
                  {idBackUrl ? (
                    <img src={idBackUrl} alt="ID Card Back" className="w-full h-full object-contain" />
                  ) : (
                    <span className="text-xs text-slate-400">No back image selected</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => startCamera('id_back')}
                    className="px-2.5 py-2 min-h-[38px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
                  >
                    Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => idBackInputRef.current?.click()}
                    className="px-2.5 py-2 min-h-[38px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
                  >
                    Pick Image
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCutGuide}
                  onChange={(e) => setIncludeCutGuide(e.target.checked)}
                  className="accent-emerald-900"
                />
                Include dashed center fold / cut guide
              </label>

              <button
                type="button"
                disabled={!idFrontUrl || !idBackUrl || isComposingId}
                onClick={handleComposeIdSheet}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 rounded-lg"
              >
                {isComposingId ? 'Combining A4 Sheet...' : 'Combine onto A4 Sheet'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>

          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              ID &amp; KYC Best Practices
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Both sides are automatically centered on a crisp 1240×1754 A4 canvas entirely inside
              device memory. After combining, you can apply a <strong>COPY</strong> watermark or
              password-lock the exported PDF before sharing.
            </p>
          </aside>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 columns: Camera Capture Viewport */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Document Camera
              </h2>
              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border ${
                  showGrid
                    ? 'bg-slate-100 border-slate-300 text-slate-900'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
                Alignment Grid
              </button>
            </div>

            <div className="relative bg-slate-900 aspect-[4/3] flex items-center justify-center overflow-hidden">
              {cameraActive ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {showGrid && (
                    <div className="absolute inset-6 border border-emerald-400/70 pointer-events-none grid grid-cols-3 grid-rows-3">
                      {Array.from({ length: 9 }).map((_, idx) => (
                        <div key={idx} className="border border-white/15" />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="p-8 text-center max-w-md">
                  {cameraError ? (
                    <VideoOff className="w-10 h-10 text-slate-400 mx-auto" />
                  ) : (
                    <Camera className="w-10 h-10 text-slate-300 mx-auto" />
                  )}
                  <h3 className="mt-3 font-display text-base font-semibold text-white">
                    {cameraError ? 'Camera Unavailable' : 'Runtime Camera Permission'}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">
                    {cameraError ??
                      'Camera access is requested only when you tap Open Camera. All frames are processed offline on your device.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => startCamera('page')}
                    className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                    Open Camera
                  </button>
                </div>
              )}
            </div>

            {cameraActive && (
              <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-4 py-2 min-h-[44px] text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Close Camera
                </button>
                <button
                  type="button"
                  onClick={captureFrame}
                  className="px-6 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg inline-flex items-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  Capture Page
                </button>
              </div>
            )}
          </section>

          {/* Right 5 columns: Local File Import & Quick Test Sheets */}
          <section className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Import from Device
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Select photos or existing PDFs via system picker without broad storage permissions.
              </p>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onImportFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onImportFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => imageInputRef.current?.click()}
                  className="flex items-center justify-center gap-2.5 px-4 py-3 min-h-[48px] text-sm font-medium text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
                >
                  {isImporting ? (
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-800" />
                  ) : (
                    <ImagePlus className="w-4 h-4 text-emerald-800" />
                  )}
                  Import Images (JPG, PNG, WebP)
                </button>

                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => pdfInputRef.current?.click()}
                  className="flex items-center justify-center gap-2.5 px-4 py-3 min-h-[48px] text-sm font-medium text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
                >
                  {isImporting ? (
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-800" />
                  ) : (
                    <FileUp className="w-4 h-4 text-emerald-800" />
                  )}
                  Import Existing PDF (Merge / Edit)
                </button>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                <span>
                  Scoped storage compliant: files remain inside your local browser/app sandbox with
                  zero cloud uploads.
                </span>
              </div>
            </div>

            {/* Sample Office Sheets for instant 1-tap testing */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Sample Desk Scans
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Load an angled desk photograph to test automatic edge detection and perspective
                correction immediately.
              </p>

              <div className="mt-4 space-y-2.5">
                {SAMPLE_DOCUMENTS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={loadingSampleId !== null}
                    onClick={() => handleLoadSample(sample)}
                    className="w-full flex items-center gap-3 p-2.5 text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                  >
                    <img
                      src={sample.url}
                      alt={sample.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-16 object-cover rounded border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {sample.title.replace(' (Sample)', '')}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{sample.subtitle}</div>
                    </div>
                    <span className="text-xs font-medium text-emerald-900 px-2.5 py-1 whitespace-nowrap shrink-0">
                      {loadingSampleId === sample.id ? 'Detecting...' : 'Scan'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </main>
  );
};
