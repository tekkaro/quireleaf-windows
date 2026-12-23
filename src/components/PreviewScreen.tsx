import React, { useEffect, useState } from 'react';
import { Check, Download, FolderCheck, Lock, Share2 } from 'lucide-react';
import { DOCUMENT_FOLDERS, DocumentFolder, PageSizePreset } from '../types/quireleaf';
import { extractPdfPagesAsImages, formatBytes } from '../utils/pdfEngine';

interface PreviewScreenProps {
  pdfBytes: Uint8Array | null;
  title: string;
  folder: DocumentFolder;
  password?: string;
  isEncrypted?: boolean;
  pageCount: number;
  pageSizeLabel: PageSizePreset;
  onTitleChange: (next: string) => void;
  onFolderChange: (next: DocumentFolder) => void;
  onSaveToLibrary: () => Promise<void>;
  onDownload: () => void;
  onShare: () => void;
  onBackToBuilder: () => void;
  onDoneToHome: () => void;
}

export const PreviewScreen: React.FC<PreviewScreenProps> = ({
  pdfBytes,
  title,
  folder,
  password,
  isEncrypted,
  pageCount,
  pageSizeLabel,
  onTitleChange,
  onFolderChange,
  onSaveToLibrary,
  onDownload,
  onShare,
  onBackToBuilder,
  onDoneToHome,
}) => {
  const [renderedPages, setRenderedPages] = useState<string[]>([]);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!pdfBytes) return;
    let cancelled = false;
    setIsRendering(true);
    setRenderError(null);
    extractPdfPagesAsImages(pdfBytes, 1.4, password?.trim() || undefined)
      .then((imgs) => {
        if (!cancelled) setRenderedPages(imgs);
      })
      .catch(() => {
        if (!cancelled) {
          setRenderedPages([]);
          setRenderError('Preview could not render in-browser, but your PDF file is ready to save or download.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pdfBytes, password]);

  if (!pdfBytes) {
    return (
      <main className="max-w-4xl mx-auto px-4 py-12 text-center">
        <p className="text-sm text-slate-600">No generated PDF to preview yet.</p>
        <button
          type="button"
          onClick={onBackToBuilder}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg"
        >
          Go to PDF Builder
        </button>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            PDF Preview &amp; Export
            {isEncrypted && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-900 rounded">
                <Lock className="w-3 h-3" />
                Password Locked
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {pageCount} {pageCount === 1 ? 'page' : 'pages'} · {formatBytes(pdfBytes.byteLength)} ·{' '}
            {pageSizeLabel}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBackToBuilder}
            className="px-4 py-2 min-h-[44px] text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            Back to Builder
          </button>
          <button
            type="button"
            onClick={onDoneToHome}
            className="px-4 py-2 min-h-[44px] text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
          >
            Library
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Rendered PDF Preview */}
        <section className="lg:col-span-8 bg-slate-100 border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {isRendering ? (
            <div className="py-16 text-center text-sm text-slate-600">
              Rendering generated PDF pages...
            </div>
          ) : renderError ? (
            <div className="py-16 text-center text-sm text-slate-600">
              {renderError}
            </div>
          ) : (
            renderedPages.map((src, idx) => (
              <div
                key={idx}
                className="max-w-xl mx-auto bg-white border border-slate-300 shadow-sm rounded overflow-hidden"
              >
                <img src={src} alt={`Generated PDF page ${idx + 1}`} className="w-full h-auto block" />
                <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 tabular-nums text-right">
                  Page {idx + 1} of {renderedPages.length}
                </div>
              </div>
            ))
          )}
        </section>

        {/* Filename, Folder & Export Actions */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div>
            <label htmlFor="export-filename" className="block text-xs font-semibold text-slate-700">
              PDF Filename
            </label>
            <div className="mt-1.5 flex items-center">
              <input
                id="export-filename"
                type="text"
                value={title}
                onChange={(e) => onTitleChange(e.target.value)}
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm border border-slate-300 rounded-l-lg focus:outline-none focus:border-emerald-800"
              />
              <span className="px-3 py-2.5 text-sm font-mono text-slate-500 bg-slate-50 border border-l-0 border-slate-300 rounded-r-lg">
                .pdf
              </span>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-700 mb-2">Save to Folder</div>
            <div className="grid grid-cols-2 gap-2">
              {DOCUMENT_FOLDERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onFolderChange(f.id)}
                  className={`flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border ${
                    folder === f.id
                      ? 'bg-emerald-50 border-emerald-800 text-emerald-950'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${f.dotClass}`} />
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={async () => {
                await onSaveToLibrary();
                setSavedNotice(true);
                setTimeout(() => setSavedNotice(false), 2500);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg transition-colors"
            >
              {savedNotice ? <Check className="w-4 h-4" /> : <FolderCheck className="w-4 h-4" />}
              {savedNotice ? 'Saved to Local Library' : 'Save to Local Library'}
            </button>

            <button
              type="button"
              onClick={onShare}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-medium text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
            >
              <Share2 className="w-4 h-4 text-emerald-800" />
              Share via System Sheet
            </button>

            <button
              type="button"
              onClick={onDownload}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
            >
              <Download className="w-4 h-4 text-slate-600" />
              Download PDF File
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
            Generated 100% locally via QuireLeaf PDF engine. No network transmission or cloud
            conversion is used.
          </div>
        </aside>
      </div>
    </main>
  );
};
