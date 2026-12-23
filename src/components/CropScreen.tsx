import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Maximize2, RotateCcw, ScanLine } from 'lucide-react';
import { DocumentQuad, Point2D, ScanPage } from '../types/quireleaf';
import { detectDocumentEdges, fullFrameQuad } from '../utils/imaging';

interface CropScreenProps {
  pages: ScanPage[];
  selectedIndex: number;
  onSelectIndex: (idx: number) => void;
  onUpdateQuad: (pageId: string, quad: DocumentQuad) => void;
  onBack: () => void;
  onProceedToFilter: () => void;
}

type CornerKey = keyof DocumentQuad;

const CORNER_KEYS: { key: CornerKey; label: string }[] = [
  { key: 'topLeft', label: 'TL' },
  { key: 'topRight', label: 'TR' },
  { key: 'bottomRight', label: 'BR' },
  { key: 'bottomLeft', label: 'BL' },
];

export const CropScreen: React.FC<CropScreenProps> = ({
  pages,
  selectedIndex,
  onSelectIndex,
  onUpdateQuad,
  onBack,
  onProceedToFilter,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeCorner, setActiveCorner] = useState<CornerKey | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const page = pages[selectedIndex];

  useEffect(() => {
    if (!activeCorner) return;
    const handlePointerUp = () => setActiveCorner(null);
    window.addEventListener('pointerup', handlePointerUp);
    return () => window.removeEventListener('pointerup', handlePointerUp);
  }, [activeCorner]);

  if (!page) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-12 text-center">
        <p className="text-sm text-slate-600">No pages loaded yet.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg"
        >
          Capture or Import Pages
        </button>
      </main>
    );
  }

  const updateCornerFromPointer = (clientX: number, clientY: number) => {
    if (!activeCorner || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    const nextQuad: DocumentQuad = {
      ...page.quad,
      [activeCorner]: { x: nx, y: ny },
    };
    onUpdateQuad(page.id, nextQuad);
  };

  const handleAutoDetect = async () => {
    setIsDetecting(true);
    try {
      const detected = await detectDocumentEdges(page.sourceDataUrl);
      onUpdateQuad(page.id, detected);
    } finally {
      setIsDetecting(false);
    }
  };

  const q = page.quad;
  const polygonPoints = `${q.topLeft.x * 100},${q.topLeft.y * 100} ${q.topRight.x * 100},${
    q.topRight.y * 100
  } ${q.bottomRight.x * 100},${q.bottomRight.y * 100} ${q.bottomLeft.x * 100},${
    q.bottomLeft.y * 100
  }`;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Crop &amp; Perspective
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Drag any of the 4 corner handles to align the document boundary for perspective deskew.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 min-h-[44px] text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onProceedToFilter}
            className="inline-flex items-center gap-2 px-5 py-2 min-h-[44px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            Apply &amp; Enhance
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Page Strip if multiple pages */}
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
        {/* Interactive Quad Canvas */}
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-6 flex items-center justify-center">
          <div
            ref={containerRef}
            onPointerMove={(e) => updateCornerFromPointer(e.clientX, e.clientY)}
            className="relative inline-block max-h-[68vh] select-none touch-none"
          >
            <img
              src={page.sourceDataUrl}
              alt={page.label}
              draggable={false}
              className="max-h-[65vh] w-auto block rounded pointer-events-none"
            />

            {/* SVG Polygon Overlay */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              <polygon
                points={polygonPoints}
                fill="rgba(20, 83, 45, 0.14)"
                stroke="#16A34A"
                strokeWidth="0.65"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* 4 Draggable Corner Handles (>= 44px touch hitbox) */}
            {CORNER_KEYS.map(({ key, label }) => {
              const pt: Point2D = q[key];
              const isDragging = activeCorner === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={`Adjust ${label} corner`}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setActiveCorner(key);
                  }}
                  style={{
                    left: `${pt.x * 100}%`,
                    top: `${pt.y * 100}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center cursor-grab active:cursor-grabbing focus:outline-none"
                >
                  <span
                    className={`w-5 h-5 rounded-full border-2 border-white shadow-md transition-transform ${
                      isDragging ? 'bg-emerald-500 scale-125' : 'bg-emerald-700'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Controls & Corner Coordinates */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Boundary Controls
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              QuireLeaf detects sheet edges locally using Sobel luminance gradients and applies a
              bilinear homography warp.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isDetecting}
              onClick={handleAutoDetect}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg"
            >
              <ScanLine className="w-4 h-4 text-emerald-800" />
              {isDetecting ? 'Detecting Edges...' : 'Auto-Detect Edges'}
            </button>

            <button
              type="button"
              onClick={() => onUpdateQuad(page.id, fullFrameQuad())}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg"
            >
              <Maximize2 className="w-4 h-4 text-slate-600" />
              Use Full Frame
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateQuad(page.id, {
                  topLeft: { x: 0.08, y: 0.08 },
                  topRight: { x: 0.92, y: 0.08 },
                  bottomRight: { x: 0.92, y: 0.92 },
                  bottomLeft: { x: 0.08, y: 0.92 },
                })
              }
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-700 hover:bg-slate-50 border border-slate-200 rounded-lg"
            >
              <RotateCcw className="w-4 h-4 text-slate-500" />
              Reset Inset Quad
            </button>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-500 tracking-wide">
              Normalized Corner Coordinates
            </h3>
            <dl className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
              {CORNER_KEYS.map(({ key, label }) => (
                <div key={key} className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="text-slate-900 font-medium">
                    {(q[key].x * 100).toFixed(1)}%, {(q[key].y * 100).toFixed(1)}%
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </aside>
      </div>
    </main>
  );
};
