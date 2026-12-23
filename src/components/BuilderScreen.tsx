import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Crop,
  Eye,
  EyeOff,
  FilePlus2,
  FolderPlus,
  Loader2,
  Lock,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  COMPRESSION_OPTIONS,
  DOCUMENT_FOLDERS,
  DocumentItem,
  FILTER_OPTIONS,
  MARGIN_OPTIONS,
  PAGE_SIZE_OPTIONS,
  PdfExportConfig,
  ScanPage,
} from '../types/quireleaf';

interface BuilderScreenProps {
  pages: ScanPage[];
  config: PdfExportConfig;
  savedDocuments: DocumentItem[];
  isBuilding: boolean;
  onUpdateConfig: (patch: Partial<PdfExportConfig>) => void;
  onMovePage: (fromIndex: number, toIndex: number) => void;
  onRemovePage: (pageId: string) => void;
  onEditCrop: (index: number) => void;
  onEditFilter: (index: number) => void;
  onAddMoreFromCapture: () => void;
  onImportFilesToMerge: (files: FileList) => Promise<void>;
  onMergeLibraryPdf: (doc: DocumentItem) => Promise<void>;
  onBuildPdf: () => Promise<void>;
}

export const BuilderScreen: React.FC<BuilderScreenProps> = ({
  pages,
  config,
  savedDocuments,
  isBuilding,
  onUpdateConfig,
  onMovePage,
  onRemovePage,
  onEditCrop,
  onEditFilter,
  onAddMoreFromCapture,
  onImportFilesToMerge,
  onMergeLibraryPdf,
  onBuildPdf,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showMergePicker, setShowMergePicker] = useState(false);
  const [isMergingId, setIsMergingId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            PDF Builder &amp; Merge
          </h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            Reorder pages, append existing PDFs, assign folders, and optionally password-lock your
            export. ({pages.length} {pages.length === 1 ? 'page' : 'pages'} queued)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onAddMoreFromCapture}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4 text-slate-600" />
            Add Pages
          </button>
          <button
            type="button"
            onClick={() => setShowMergePicker(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4 text-emerald-800" />
            Merge Saved PDF
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportFilesToMerge(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Page Sequence List */}
        <section className="lg:col-span-8 space-y-3">
          {pages.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                No pages in builder yet
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Scan a new page, import local images/PDFs, or merge a document from your saved
                library.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onAddMoreFromCapture}
                  className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg"
                >
                  Scan or Import Pages
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Upload PDF / Image
                </button>
              </div>
            </div>
          ) : (
            pages.map((page, index) => {
              const filterName =
                FILTER_OPTIONS.find((f) => f.id === page.filter)?.label ?? 'Original';
              return (
                <div
                  key={page.id}
                  className="bg-white border border-slate-200 rounded-xl p-3.5 flex items-center gap-4"
                >
                  <div className="w-16 h-20 bg-slate-100 border border-slate-200 rounded overflow-hidden shrink-0">
                    <img
                      src={page.processedPreviewUrl || page.sourceDataUrl}
                      alt={`Page ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="font-display text-sm font-semibold text-slate-900 truncate">
                      Page {index + 1} · {page.label}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600 tabular-nums">
                      Filter: {filterName} · Rotation: {page.rotationDegrees}°
                      {page.signature ? ' · Signed' : ''}
                      {page.stamp ? ` · ${page.stamp.text}` : ''}
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEditCrop(index)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded"
                      >
                        <Crop className="w-3.5 h-3.5" />
                        Crop
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditFilter(index)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Filter / Sign / OCR
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => onMovePage(index, index - 1)}
                      aria-label={`Move page ${index + 1} up`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 rounded-lg"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={index === pages.length - 1}
                      onClick={() => onMovePage(index, index + 1)}
                      aria-label={`Move page ${index + 1} down`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 rounded-lg"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemovePage(page.id)}
                      aria-label={`Remove page ${index + 1}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Output Settings Panel */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div>
            <label htmlFor="pdf-title-input" className="block text-xs font-semibold text-slate-700">
              Output Filename
            </label>
            <input
              id="pdf-title-input"
              type="text"
              value={config.title}
              onChange={(e) => onUpdateConfig({ title: e.target.value })}
              placeholder="QuireLeaf_Scan"
              className="mt-1.5 w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-800"
            />
          </div>

          <div>
            <h2 className="text-xs font-semibold text-slate-700">Folder Tag</h2>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {DOCUMENT_FOLDERS.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => onUpdateConfig({ folder: folder.id })}
                  className={`flex items-center gap-2 px-3 py-2 min-h-[38px] rounded-lg border text-xs transition-colors ${
                    config.folder === folder.id
                      ? 'bg-emerald-50 border-emerald-800 text-emerald-950 font-semibold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${folder.dotClass}`} />
                  {folder.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-slate-700">Page Size</h2>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateConfig({ pageSize: opt.id })}
                  className={`px-2.5 py-2 min-h-[44px] rounded-lg border text-center transition-colors ${
                    config.pageSize === opt.id
                      ? 'bg-emerald-50 border-emerald-800 text-emerald-950 font-semibold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs">{opt.label}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-slate-700">Page Margins</h2>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {MARGIN_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateConfig({ margins: opt.id })}
                  className={`px-2 py-2 min-h-[44px] rounded-lg border text-xs transition-colors ${
                    config.margins === opt.id
                      ? 'bg-emerald-50 border-emerald-800 text-emerald-950 font-semibold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-slate-700">Compression Preset</h2>
            <div className="mt-2 space-y-2">
              {COMPRESSION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateConfig({ compression: opt.id })}
                  className={`w-full px-3 py-2 min-h-[44px] rounded-lg border text-left transition-colors ${
                    config.compression === opt.id
                      ? 'bg-emerald-50 border-emerald-800 text-emerald-950'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[11px] text-slate-500">{opt.hint}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Optional Offline PDF Password Lock */}
          <div className="pt-2 border-t border-slate-100">
            <label
              htmlFor="pdf-password-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <Lock className="w-3.5 h-3.5 text-amber-700" />
              Password Protection (Optional)
            </label>
            <div className="mt-1.5 relative">
              <input
                id="pdf-password-input"
                type={showPassword ? 'text' : 'password'}
                value={config.password ?? ''}
                onChange={(e) => onUpdateConfig({ password: e.target.value })}
                placeholder="Leave blank for unlocked PDF"
                className="w-full pr-10 pl-3.5 py-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Encrypts the PDF locally with 128-bit Standard PDF Security before export.
            </p>
          </div>

          <button
            type="button"
            disabled={pages.length === 0 || isBuilding}
            onClick={onBuildPdf}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] text-sm font-semibold text-white bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors"
          >
            {isBuilding ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Building PDF Offline...
              </>
            ) : (
              <>
                Build &amp; Preview PDF
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </aside>
      </div>

      {/* Merge Existing Saved PDF Modal */}
      {showMergePicker && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="merge-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="merge-modal-title" className="font-display text-base font-semibold text-slate-900">
                Merge Existing PDF
              </h2>
              <button
                type="button"
                onClick={() => setShowMergePicker(false)}
                aria-label="Close merge dialog"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              <button
                type="button"
                onClick={() => {
                  setShowMergePicker(false);
                  fileInputRef.current?.click();
                }}
                className="w-full px-4 py-3 min-h-[48px] text-sm font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
              >
                Choose PDF or Image from Device...
              </button>

              <div className="pt-2">
                <h3 className="text-xs font-semibold text-slate-500 mb-2">
                  From Your Local Library
                </h3>
                {savedDocuments.filter((d) => !d.isEncrypted).length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">No unlocked PDFs in library.</p>
                ) : (
                  <div className="space-y-2">
                    {savedDocuments
                      .filter((d) => !d.isEncrypted)
                      .map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          disabled={isMergingId !== null}
                          onClick={async () => {
                            setIsMergingId(doc.id);
                            try {
                              await onMergeLibraryPdf(doc);
                              setShowMergePicker(false);
                            } finally {
                              setIsMergingId(null);
                            }
                          }}
                          className="w-full flex items-center justify-between gap-3 p-3 text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 truncate">
                              {doc.title}.pdf
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                              {doc.pageSizeLabel}
                            </div>
                          </div>
                          <span className="text-xs font-medium text-emerald-900 shrink-0">
                            {isMergingId === doc.id ? 'Extracting...' : 'Append'}
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
