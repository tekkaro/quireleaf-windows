import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  FolderOpen,
  Lock,
  Pencil,
  ScanText,
  Scissors,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  DOCUMENT_FOLDERS,
  DocumentFolder,
  DocumentItem,
  SortOption,
} from '../types/quireleaf';
import { extractTextFromImage } from '../utils/ocrEngine';
import {
  extractPdfPagesAsImages,
  formatBytes,
  parsePageRange,
  splitPdfBytes,
} from '../utils/pdfEngine';

interface HomeScreenProps {
  documents: DocumentItem[];
  isLoading: boolean;
  onScanNew: () => void;
  onImportFiles: () => void;
  onRenameDocument: (doc: DocumentItem, newTitle: string, folder: DocumentFolder) => void;
  onDeleteDocument: (doc: DocumentItem) => void;
  onSaveNewDocument: (doc: DocumentItem) => Promise<void>;
  onRunExportTask: (taskLabel: string, task: () => void | Promise<void>) => void;
  onUndoDelete: () => void;
  lastDeleted: DocumentItem | null;
  onDismissUndo: () => void;
  onOpenInBuilder: (doc: DocumentItem) => void;
  onShareDocument: (doc: DocumentItem) => void;
  onDownloadDocument: (doc: DocumentItem) => void;
  onError?: (message: string) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  documents,
  isLoading,
  onScanNew,
  onImportFiles,
  onRenameDocument,
  onDeleteDocument,
  onSaveNewDocument,
  onRunExportTask,
  onUndoDelete,
  lastDeleted,
  onDismissUndo,
  onOpenInBuilder,
  onShareDocument,
  onDownloadDocument,
  onError,
}) => {
  const [query, setQuery] = useState('');
  const [sortOption, setSortOption] = useState<SortOption>('date_desc');
  const [activeFolder, setActiveFolder] = useState<'all' | DocumentFolder>('all');

  const [renameTarget, setRenameTarget] = useState<DocumentItem | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [folderDraft, setFolderDraft] = useState<DocumentFolder>('office');
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);

  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [previewPages, setPreviewPages] = useState<string[]>([]);
  const [isRenderingPreview, setIsRenderingPreview] = useState(false);
  const [previewPasswordError, setPreviewPasswordError] = useState<string | null>(null);
  const [unlockDocTarget, setUnlockDocTarget] = useState<DocumentItem | null>(null);
  const [unlockPasswordInput, setUnlockPasswordInput] = useState('');

  // Split PDF state
  const [splitTarget, setSplitTarget] = useState<DocumentItem | null>(null);
  const [splitRange, setSplitRange] = useState('1');
  const [splitTitle, setSplitTitle] = useState('');
  const [splitError, setSplitError] = useState<string | null>(null);
  const [isSplitting, setIsSplitting] = useState(false);

  // On-device OCR inside Quick Preview
  const [ocrPageIdx, setOcrPageIdx] = useState<number | null>(null);
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [ocrText, setOcrText] = useState<string>('');
  const [ocrCopied, setOcrCopied] = useState(false);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = activeFolder === 'all' ? [...documents] : documents.filter((d) => d.folder === activeFolder);
    if (q) {
      list = list.filter((d) => d.title.toLowerCase().includes(q));
    }

    if (sortOption === 'date_desc') {
      list.sort((a, b) => b.updatedAt - a.updatedAt);
    } else if (sortOption === 'name_asc') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      list.sort((a, b) => b.fileSizeBytes - a.fileSizeBytes);
    }
    return list;
  }, [documents, query, sortOption, activeFolder]);

  const totalBytes = useMemo(
    () => documents.reduce((acc, doc) => acc + doc.fileSizeBytes, 0),
    [documents]
  );

  const openQuickPreview = async (doc: DocumentItem, suppliedPassword?: string) => {
    if (doc.isEncrypted && suppliedPassword === undefined) {
      setUnlockDocTarget(doc);
      setUnlockPasswordInput('');
      setPreviewPasswordError(null);
      return;
    }

    setPreviewDoc(doc);
    setPreviewPages([]);
    setOcrPageIdx(null);
    setOcrText('');
    setIsRenderingPreview(true);
    setPreviewPasswordError(null);
    try {
      const imgs = await extractPdfPagesAsImages(doc.pdfBytes, 1.35, suppliedPassword);
      setPreviewPages(imgs);
      setUnlockDocTarget(null);
    } catch {
      if (doc.isEncrypted) {
        setPreviewDoc(null);
        setUnlockDocTarget(doc);
        setPreviewPasswordError('Incorrect PDF password. Please try again.');
      } else if (doc.thumbnailDataUrl) {
        setPreviewPages([doc.thumbnailDataUrl]);
      }
    } finally {
      setIsRenderingPreview(false);
    }
  };

  const handleRunPreviewOcr = async (pageIdx: number, imgSrc: string) => {
    setOcrPageIdx(pageIdx);
    setOcrProgress(0);
    setOcrText('');
    try {
      const res = await extractTextFromImage(imgSrc, (p) => setOcrProgress(p));
      setOcrText(res.text || 'No readable English text detected on this page.');
    } catch {
      setOcrText('On-device OCR could not initialize offline language pack in this browser session.');
    } finally {
      setOcrProgress(null);
    }
  };

  const handleSplitConfirm = () => {
    if (!splitTarget) return;
    setSplitError(null);
    const targetDoc = splitTarget;
    const indices = parsePageRange(splitRange, targetDoc.pageCount);
    if (indices.length === 0) {
      setSplitError(`Enter valid page numbers between 1 and ${targetDoc.pageCount} (e.g. 1-2).`);
      return;
    }
    const cleanName =
      splitTitle.trim() || `${targetDoc.title}_pages_${splitRange.replace(/\s+/g, '')}`;
    setSplitTarget(null);

    onRunExportTask('Extract Split PDF', async () => {
      setIsSplitting(true);
      try {
        const res = await splitPdfBytes(targetDoc.pdfBytes, indices, cleanName);
        const now = Date.now();
        const newDoc: DocumentItem = {
          id: `doc_${now}_${Math.random().toString(36).slice(2, 6)}`,
          title: cleanName,
          folder: targetDoc.folder,
          pageCount: res.pageCount,
          fileSizeBytes: res.pdfBytes.byteLength,
          pageSizeLabel: targetDoc.pageSizeLabel,
          isEncrypted: res.isEncrypted,
          createdAt: now,
          updatedAt: now,
          thumbnailDataUrl: res.thumbnail || targetDoc.thumbnailDataUrl,
          pdfBytes: res.pdfBytes,
        };
        await onSaveNewDocument(newDoc);
      } catch {
        onError?.(`Could not extract pages from "${targetDoc.title}.pdf".`);
      } finally {
        setIsSplitting(false);
      }
    });
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
      {/* Header & primary scan/import actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Saved PDFs
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Offline document library stored locally on your device by Tekkaro ·{' '}
            <span className="tabular-nums font-medium text-slate-800">
              {documents.length} {documents.length === 1 ? 'document' : 'documents'}
            </span>{' '}
            ·{' '}
            <span className="tabular-nums font-medium text-slate-800">
              {formatBytes(totalBytes)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onImportFiles}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4 text-slate-600" />
            Import Image or PDF
          </button>
          <button
            type="button"
            onClick={onScanNew}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            Scan Document
          </button>
        </div>
      </div>

      {/* Search & sort toolbar */}
      <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search saved PDFs by filename..."
            aria-label="Search saved PDFs"
            className="w-full pl-10 pr-4 py-2.5 min-h-[44px] text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-800"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'date_desc', label: 'Newest' },
              { id: 'name_asc', label: 'Name' },
              { id: 'size_desc', label: 'Size' },
            ] as { id: SortOption; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortOption(opt.id)}
              className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                sortOption === opt.id
                  ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Folder Tags Filter Row */}
      <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveFolder('all')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            activeFolder === 'all'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          All Folders ({documents.length})
        </button>
        {DOCUMENT_FOLDERS.map((folder) => {
          const count = documents.filter((d) => d.folder === folder.id).length;
          const active = activeFolder === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => setActiveFolder(folder.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${active ? 'bg-emerald-300' : folder.dotClass}`} />
              {folder.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Undo banner */}
      {lastDeleted && (
        <div
          role="status"
          className="mt-4 flex items-center justify-between gap-4 px-4 py-3 bg-slate-900 text-white rounded-lg text-sm"
        >
          <span className="truncate">
            Removed <strong className="font-semibold">{lastDeleted.title}.pdf</strong>
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onUndoDelete}
              className="px-3 py-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-2 whitespace-nowrap"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={onDismissUndo}
              aria-label="Dismiss notification"
              className="p-1 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Document Library */}
      {isLoading ? (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-36 bg-white border border-slate-200 rounded-xl p-4 animate-pulse flex gap-4"
            >
              <div className="w-20 h-full bg-slate-100 rounded-md shrink-0" />
              <div className="flex-1 space-y-2.5 py-1">
                <div className="h-4 bg-slate-100 rounded w-3/4" />
                <div className="h-3 bg-slate-100 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="mt-8 bg-white border border-slate-200 rounded-xl p-10 text-center">
          <FileText className="w-10 h-10 text-slate-400 mx-auto" />
          <h2 className="mt-3 font-display text-lg font-semibold text-slate-900">
            {query || activeFolder !== 'all'
              ? 'No matching PDFs found'
              : 'Your offline PDF library is empty'}
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
            {query || activeFolder !== 'all'
              ? 'Try clearing your search or folder filter, or scan a new document.'
              : 'Scan a document with your camera or import existing images and PDFs to store them securely on your device.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onScanNew}
              className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Scan First Document
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDocs.map((doc) => {
            const dateStr = new Intl.DateTimeFormat(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            }).format(new Date(doc.updatedAt));
            const folderInfo =
              DOCUMENT_FOLDERS.find((f) => f.id === doc.folder) ?? DOCUMENT_FOLDERS[0];

            return (
              <article
                key={doc.id}
                className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 flex flex-col justify-between transition-colors"
              >
                <div className="flex gap-4">
                  <button
                    type="button"
                    onClick={() => openQuickPreview(doc)}
                    className="w-20 h-26 bg-slate-100 border border-slate-200 rounded-md overflow-hidden shrink-0 group relative focus-visible:outline-2 focus-visible:outline-emerald-800"
                    aria-label={`Quick preview ${doc.title}`}
                  >
                    {doc.thumbnailDataUrl ? (
                      <img
                        src={doc.thumbnailDataUrl}
                        alt={doc.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <FileText className="w-7 h-7" />
                      </div>
                    )}
                    {doc.isEncrypted && (
                      <span
                        title="Password protected PDF"
                        className="absolute top-1 right-1 w-5 h-5 rounded bg-slate-900/85 text-white flex items-center justify-center"
                      >
                        <Lock className="w-3 h-3" />
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => openQuickPreview(doc)}
                      className="text-left w-full group"
                    >
                      <h2 className="font-display text-base font-semibold text-slate-900 group-hover:text-emerald-900 truncate">
                        {doc.title}.pdf
                      </h2>
                    </button>

                    <p className="mt-1 text-xs text-slate-600 tabular-nums">
                      {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                      {formatBytes(doc.fileSizeBytes)} · {doc.pageSizeLabel}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span>{dateStr}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                        <span className={`w-1.5 h-1.5 rounded-full ${folderInfo.dotClass}`} />
                        {folderInfo.label}
                      </span>
                      {doc.isEncrypted && (
                        <>
                          <span>·</span>
                          <span className="text-amber-700 font-medium">Locked</span>
                        </>
                      )}
                    </div>

                    <div className="mt-2.5 flex items-center gap-3">
                      {!doc.isEncrypted && (
                        <button
                          type="button"
                          onClick={() => onOpenInBuilder(doc)}
                          className="text-xs font-medium text-emerald-900 hover:text-emerald-700 underline underline-offset-2 whitespace-nowrap"
                        >
                          Edit or merge
                        </button>
                      )}
                      {!doc.isEncrypted && doc.pageCount > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSplitTarget(doc);
                            setSplitRange(`1-${Math.max(1, doc.pageCount - 1)}`);
                            setSplitTitle(`${doc.title}_part1`);
                            setSplitError(null);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 underline underline-offset-2 whitespace-nowrap"
                        >
                          <Scissors className="w-3 h-3" />
                          Split
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action footer */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openQuickPreview(doc)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTarget(doc);
                        setRenameDraft(doc.title);
                        setFolderDraft(doc.folder);
                      }}
                      title="Rename or move folder"
                      aria-label={`Rename ${doc.title}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadDocument(doc)}
                      title="Download PDF"
                      aria-label={`Download ${doc.title}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onShareDocument(doc)}
                      title="Share PDF"
                      aria-label={`Share ${doc.title}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 hover:text-emerald-900 hover:bg-emerald-50 rounded-md transition-colors"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(doc)}
                      title="Delete PDF"
                      aria-label={`Delete ${doc.title}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Rename & Folder Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-dialog-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h2 id="rename-dialog-title" className="font-display text-lg font-semibold text-slate-900">
              Rename &amp; Organize PDF
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Update filename or move document to a local folder tag.
            </p>
            <input
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              autoFocus
              className="mt-4 w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-800"
            />
            <div className="mt-4">
              <div className="text-xs font-semibold text-slate-700 mb-2">Folder Tag</div>
              <div className="grid grid-cols-2 gap-2">
                {DOCUMENT_FOLDERS.map((folder) => (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setFolderDraft(folder.id)}
                    className={`flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border ${
                      folderDraft === folder.id
                        ? 'bg-emerald-50 border-emerald-800 text-emerald-950'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${folder.dotClass}`} />
                    {folder.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!renameDraft.trim()}
                onClick={() => {
                  onRenameDocument(renameTarget, renameDraft.trim(), folderDraft);
                  setRenameTarget(null);
                }}
                className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 rounded-lg"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Split / Extract Pages Modal */}
      {splitTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="split-dialog-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <div>
              <h2 id="split-dialog-title" className="font-display text-lg font-semibold text-slate-900">
                Split PDF Pages
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Extract specific pages from <strong className="font-medium">{splitTarget.title}.pdf</strong>{' '}
                ({splitTarget.pageCount} total pages).
              </p>
            </div>

            <div>
              <label htmlFor="split-range-input" className="block text-xs font-semibold text-slate-700">
                Page Range (e.g. 1-2 or 1, 3)
              </label>
              <input
                id="split-range-input"
                type="text"
                value={splitRange}
                onChange={(e) => setSplitRange(e.target.value)}
                placeholder="1-2"
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            <div>
              <label htmlFor="split-title-input" className="block text-xs font-semibold text-slate-700">
                New PDF Filename
              </label>
              <input
                id="split-title-input"
                type="text"
                value={splitTitle}
                onChange={(e) => setSplitTitle(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            {splitError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {splitError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSplitTarget(null)}
                className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSplitting}
                onClick={handleSplitConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 rounded-lg"
              >
                <Scissors className="w-4 h-4" />
                {isSplitting ? 'Extracting...' : 'Extract New PDF'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Password Unlock Modal for Locked PDFs */}
      {unlockDocTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unlock-dialog-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h2 id="unlock-dialog-title" className="font-display text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-700" />
              Password-Protected PDF
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Enter the password to preview <strong className="font-medium">{unlockDocTarget.title}.pdf</strong>.
            </p>
            <input
              type="password"
              value={unlockPasswordInput}
              onChange={(e) => setUnlockPasswordInput(e.target.value)}
              placeholder="Enter PDF password"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && unlockPasswordInput) {
                  openQuickPreview(unlockDocTarget, unlockPasswordInput);
                }
              }}
              className="mt-4 w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-800"
            />
            {previewPasswordError && (
              <p className="mt-2 text-xs text-red-700">{previewPasswordError}</p>
            )}
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setUnlockDocTarget(null)}
                className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!unlockPasswordInput}
                onClick={() => openQuickPreview(unlockDocTarget, unlockPasswordInput)}
                className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-emerald-900 hover:bg-emerald-800 disabled:opacity-50 rounded-lg"
              >
                Unlock &amp; Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h2 id="delete-dialog-title" className="font-display text-lg font-semibold text-slate-900">
              Delete PDF?
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              &ldquo;{deleteTarget.title}.pdf&rdquo; will be removed from your local library. You can
              undo immediately after deletion.
            </p>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 min-h-[40px] text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteDocument(deleteTarget);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 min-h-[40px] text-sm font-medium text-white bg-red-700 hover:bg-red-800 rounded-lg"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick PDF Preview Drawer/Modal with On-Device OCR */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-dialog-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2
                  id="preview-dialog-title"
                  className="font-display text-base font-semibold text-slate-900 truncate"
                >
                  {previewDoc.title}.pdf
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  {previewDoc.pageCount} {previewDoc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                  {formatBytes(previewDoc.fileSizeBytes)} · {previewDoc.pageSizeLabel}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onDownloadDocument(previewDoc)}
                  className="px-3 py-2 min-h-[40px] text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => onShareDocument(previewDoc)}
                  className="px-3 py-2 min-h-[40px] text-xs font-medium text-white bg-emerald-900 hover:bg-emerald-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label="Close preview"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-100 p-6 space-y-6">
              {isRenderingPreview ? (
                <div className="py-16 text-center text-sm text-slate-600">
                  Rendering PDF pages locally...
                </div>
              ) : (
                previewPages.map((src, idx) => (
                  <div
                    key={idx}
                    className="max-w-xl mx-auto bg-white border border-slate-200 shadow-sm rounded-md overflow-hidden"
                  >
                    <img
                      src={src}
                      alt={`Page ${idx + 1} of ${previewDoc.title}`}
                      className="w-full h-auto block"
                    />
                    <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleRunPreviewOcr(idx, src)}
                        disabled={ocrProgress !== null}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded"
                      >
                        <ScanText className="w-3.5 h-3.5" />
                        {ocrPageIdx === idx && ocrProgress !== null
                          ? `Extracting (${ocrProgress}%)...`
                          : 'Extract OCR Text'}
                      </button>
                      <span className="text-xs text-slate-500 tabular-nums">
                        Page {idx + 1} of {previewPages.length}
                      </span>
                    </div>

                    {ocrPageIdx === idx && ocrText && (
                      <div className="p-3 bg-white border-t border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700">
                            On-Device OCR Result
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(ocrText);
                              setOcrCopied(true);
                              setTimeout(() => setOcrCopied(false), 1800);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-900 hover:text-emerald-700"
                          >
                            {ocrCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {ocrCopied ? 'Copied' : 'Copy Text'}
                          </button>
                        </div>
                        <textarea
                          readOnly
                          rows={5}
                          value={ocrText}
                          className="w-full p-2.5 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-md"
                        />
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
