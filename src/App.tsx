import React, { useEffect, useRef, useState } from 'react';
import {
  DocumentFilter,
  DocumentFolder,
  DocumentItem,
  DocumentQuad,
  PdfExportConfig,
  ScanPage,
  ScreenId,
  UserPreferences,
} from './types/quireleaf';
import {
  detectDocumentEdges,
  fileToDataUrl,
  fullFrameQuad,
  renderProcessedPageDataUrl,
} from './utils/imaging';
import { extractPdfPagesAsImages, generatePdfDocument } from './utils/pdfEngine';
import {
  clearAllDocuments,
  deleteDocumentFromLibrary,
  loadPreferences,
  restoreSampleDocuments,
  saveDocumentToLibrary,
  savePreferences,
  seedInitialLibraryIfNeeded,
} from './utils/storage';
import { TopNav, WorkflowSteps } from './components/TopNav';
import { HomeScreen } from './components/HomeScreen';
import { CaptureScreen } from './components/CaptureScreen';
import { CropScreen } from './components/CropScreen';
import { FilterScreen } from './components/FilterScreen';
import { BuilderScreen } from './components/BuilderScreen';
import { PreviewScreen } from './components/PreviewScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { OfflineIndicator } from './components/OfflineIndicator';

const getInitialScreen = (): ScreenId => {
  if (typeof window === 'undefined') return 'home';
  const view = new URLSearchParams(window.location.search).get('view');
  if (view === 'capture' || view === 'builder' || view === 'settings') {
    return view;
  }
  return 'home';
};

export default function App() {
  const [screen, setScreen] = useState<ScreenId>(getInitialScreen);
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [lastDeleted, setLastDeleted] = useState<DocumentItem | null>(null);

  // Active scan-to-PDF workflow state
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [selectedPageIndex, setSelectedPageIndex] = useState(0);
  const [isImporting, setIsImporting] = useState(false);
  const [isBuildingPdf, setIsBuildingPdf] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);

  const [exportConfig, setExportConfig] = useState<PdfExportConfig>(() => ({
    title: `QuireLeaf_${new Date().toISOString().slice(0, 10)}`,
    folder: preferences.defaultFolder,
    pageSize: preferences.defaultPageSize,
    margins: preferences.defaultMargins,
    compression: preferences.defaultCompression,
    password: '',
  }));

  const [generatedPdf, setGeneratedPdf] = useState<{
    bytes: Uint8Array;
    thumbnail: string;
    pageCount: number;
    isEncrypted: boolean;
    savedDocId?: string;
    savedCreatedAt?: number;
  } | null>(null);

  const hiddenImportInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    seedInitialLibraryIfNeeded()
      .then((docs) => setDocuments(docs))
      .finally(() => setIsLoadingDocs(false));
  }, []);

  const handleUpdatePreferences = (patch: Partial<UserPreferences>) => {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    savePreferences(next);
    setExportConfig((prev) => ({
      ...prev,
      folder: patch.defaultFolder ?? prev.folder,
      pageSize: patch.defaultPageSize ?? prev.pageSize,
      margins: patch.defaultMargins ?? prev.margins,
      compression: patch.defaultCompression ?? prev.compression,
    }));
  };

  const appendCapturedImage = async (dataUrl: string, label: string, autoAdvance = true) => {
    const isIdSheet = label.toLowerCase().includes('id card');
    const quad = isIdSheet
      ? fullFrameQuad()
      : await detectDocumentEdges(dataUrl).catch(() => fullFrameQuad());

    const newPage: ScanPage = {
      id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      label,
      sourceDataUrl: dataUrl,
      quad,
      filter: isIdSheet ? 'original' : preferences.defaultFilter,
      rotationDegrees: 0,
    };
    const nextPages = [...pages, newPage];
    setPages(nextPages);
    setSelectedPageIndex(nextPages.length - 1);
    if (isIdSheet) {
      setExportConfig((prev) => ({ ...prev, folder: 'id_kyc', pageSize: 'A4' }));
    }
    if (autoAdvance) {
      setScreen(isIdSheet ? 'filter' : 'crop');
    }
  };

  const MAX_IMPORT_FILE_BYTES = 50 * 1024 * 1024;

  const sanitizeDownloadName = (raw: string, fallback = 'QuireLeaf_Document'): string => {
    const cleaned = raw
      .replace(/[\u0000-\u001F\u007F/\\:*?"<>|]/g, '_')
      .replace(/^\.+/, '')
      .trim()
      .slice(0, 90);
    return cleaned || fallback;
  };

  const isPdfMagicHeader = (buf: ArrayBuffer): boolean => {
    if (buf.byteLength < 5) return false;
    const head = new Uint8Array(buf, 0, 5);
    return (
      head[0] === 0x25 && // %
      head[1] === 0x50 && // P
      head[2] === 0x44 && // D
      head[3] === 0x46 && // F
      head[4] === 0x2d // -
    );
  };

  const handleImportFiles = async (fileList: FileList, navigateAfter = true) => {
    setIsImporting(true);
    setAppError(null);
    try {
      const incoming: ScanPage[] = [];
      for (const file of Array.from(fileList)) {
        if (file.size <= 0 || file.size > MAX_IMPORT_FILE_BYTES) {
          setAppError(`Skipped "${file.name}" (must be between 1 byte and 50 MB).`);
          continue;
        }
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const buffer = await file.arrayBuffer();
          if (!isPdfMagicHeader(buffer)) {
            setAppError(`"${file.name}" is not a valid PDF document.`);
            continue;
          }
          try {
            const pdfPages = await extractPdfPagesAsImages(new Uint8Array(buffer), 1.6);
            const safeBase = sanitizeDownloadName(file.name.replace(/\.pdf$/i, ''), 'Imported');
            pdfPages.forEach((imgUrl, idx) => {
              incoming.push({
                id: `pdf_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                label: `${safeBase} p.${idx + 1}`,
                sourceDataUrl: imgUrl,
                quad: fullFrameQuad(),
                filter: 'original',
                rotationDegrees: 0,
                processedPreviewUrl: imgUrl,
              });
            });
          } catch {
            setAppError(`Could not open "${file.name}". Password-protected external PDFs cannot be imported directly.`);
          }
        } else if (file.type.startsWith('image/')) {
          const dataUrl = await fileToDataUrl(file);
          if (!dataUrl.startsWith('data:image/')) continue;
          const quad = await detectDocumentEdges(dataUrl).catch(() => fullFrameQuad());
          const safeBase = sanitizeDownloadName(file.name.replace(/\.[^.]+$/, ''), 'Scan');
          incoming.push({
            id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            label: safeBase,
            sourceDataUrl: dataUrl,
            quad,
            filter: preferences.defaultFilter,
            rotationDegrees: 0,
          });
        }
      }

      if (incoming.length > 0) {
        const startIdx = pages.length;
        setPages([...pages, ...incoming]);
        setSelectedPageIndex(startIdx);
        if (navigateAfter) {
          const allFromPdf = incoming.every((p) => p.id.startsWith('pdf_'));
          setScreen(allFromPdf ? 'builder' : 'crop');
        }
      }
    } finally {
      setIsImporting(false);
    }
  };

  const handleMergeLibraryPdf = async (doc: DocumentItem) => {
    setAppError(null);
    try {
      const pageImages = await extractPdfPagesAsImages(doc.pdfBytes, 1.5);
      const appended: ScanPage[] = pageImages.map((imgUrl, idx) => ({
        id: `merge_${Date.now()}_${idx}`,
        label: `${doc.title} p.${idx + 1}`,
        sourceDataUrl: imgUrl,
        quad: fullFrameQuad(),
        filter: 'original',
        rotationDegrees: 0,
        processedPreviewUrl: imgUrl,
      }));
      setPages((prev) => [...prev, ...appended]);
    } catch {
      setAppError(`Could not load "${doc.title}.pdf" for merging.`);
    }
  };

  const handleOpenInBuilder = async (doc: DocumentItem) => {
    setAppError(null);
    try {
      const pageImages = await extractPdfPagesAsImages(doc.pdfBytes, 1.5);
      const loaded: ScanPage[] = pageImages.map((imgUrl, idx) => ({
        id: `edit_${Date.now()}_${idx}`,
        label: `${doc.title} p.${idx + 1}`,
        sourceDataUrl: imgUrl,
        quad: fullFrameQuad(),
        filter: 'original',
        rotationDegrees: 0,
        processedPreviewUrl: imgUrl,
      }));
      setPages(loaded);
      setSelectedPageIndex(0);
      setExportConfig((prev) => ({
        ...prev,
        title: `${doc.title}_edited`,
        folder: doc.folder,
        pageSize: doc.pageSizeLabel,
      }));
      setScreen('builder');
    } catch {
      setAppError(`Could not open "${doc.title}.pdf" in the PDF Builder.`);
    }
  };

  const handleUpdateQuad = (pageId: string, quad: DocumentQuad) => {
    setPages((prev) =>
      prev.map((p) => (p.id === pageId ? { ...p, quad, processedPreviewUrl: undefined } : p))
    );
  };

  const handleUpdatePage = (pageId: string, patch: Partial<ScanPage>) => {
    setPages((prev) => prev.map((p) => (p.id === pageId ? { ...p, ...patch } : p)));
  };

  const handleApplyFilterToAll = (filter: DocumentFilter) => {
    setPages((prev) => prev.map((p) => ({ ...p, filter, processedPreviewUrl: undefined })));
  };

  const handleMovePage = (fromIndex: number, toIndex: number) => {
    setPages((prev) => {
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) {
        return prev;
      }
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });
  };

  const handleRemovePage = (pageId: string) => {
    const next = pages.filter((p) => p.id !== pageId);
    setPages(next);
    setSelectedPageIndex((curr) => Math.max(0, Math.min(curr, next.length - 1)));
  };

  const handleProceedFromCropToFilter = async () => {
    const target = pages[selectedPageIndex];
    if (target && !target.processedPreviewUrl) {
      const url = await renderProcessedPageDataUrl(target, 1000, 0.85).catch(() => undefined);
      if (url) handleUpdatePage(target.id, { processedPreviewUrl: url });
    }
    setScreen('filter');
  };

  const handleBuildPdf = async () => {
    if (pages.length === 0) return;
    setIsBuildingPdf(true);
    setAppError(null);
    try {
      const { pdfBytes, firstPageThumbnail, isEncrypted } = await generatePdfDocument(
        pages,
        exportConfig
      );
      setGeneratedPdf({
        bytes: pdfBytes,
        thumbnail: firstPageThumbnail,
        pageCount: pages.length,
        isEncrypted,
      });
      setScreen('preview');
    } catch {
      setAppError('Unable to build PDF. Please check your pages and try again.');
    } finally {
      setIsBuildingPdf(false);
    }
  };

  const handleSaveGeneratedToLibrary = async () => {
    if (!generatedPdf) return;
    const now = Date.now();
    const docId =
      generatedPdf.savedDocId ?? `doc_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = generatedPdf.savedCreatedAt ?? now;
    const cleanTitle =
      exportConfig.title.trim() || `QuireLeaf_${new Date(now).toISOString().slice(0, 10)}`;
    const newDoc: DocumentItem = {
      id: docId,
      title: cleanTitle,
      folder: exportConfig.folder,
      pageCount: generatedPdf.pageCount,
      fileSizeBytes: generatedPdf.bytes.byteLength,
      pageSizeLabel: exportConfig.pageSize,
      isEncrypted: generatedPdf.isEncrypted,
      createdAt,
      updatedAt: now,
      thumbnailDataUrl: generatedPdf.thumbnail,
      pdfBytes: generatedPdf.bytes,
    };
    await saveDocumentToLibrary(newDoc);
    setGeneratedPdf((prev) =>
      prev ? { ...prev, savedDocId: docId, savedCreatedAt: createdAt } : prev
    );
    setDocuments((prev) => {
      const exists = prev.some((d) => d.id === docId);
      const next = exists ? prev.map((d) => (d.id === docId ? newDoc : d)) : [newDoc, ...prev];
      return next.sort((a, b) => b.updatedAt - a.updatedAt);
    });
  };

  const handleSaveNewDocument = async (newDoc: DocumentItem) => {
    await saveDocumentToLibrary(newDoc);
    setDocuments((prev) => [newDoc, ...prev]);
  };

  const triggerDownloadBytes = (bytes: Uint8Array, filename: string) => {
    const safeBase = sanitizeDownloadName(filename);
    const cleanName = safeBase.toLowerCase().endsWith('.pdf') ? safeBase : `${safeBase}.pdf`;
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = cleanName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const triggerShareBytes = async (bytes: Uint8Array, filename: string) => {
    const safeBase = sanitizeDownloadName(filename);
    const cleanName = safeBase.toLowerCase().endsWith('.pdf') ? safeBase : `${safeBase}.pdf`;
    const file = new File([new Uint8Array(bytes)], cleanName, { type: 'application/pdf' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: cleanName,
          files: [file],
        });
        return;
      } catch {
        // User cancelled or browser rejected share sheet; fall back to download
      }
    }
    triggerDownloadBytes(bytes, cleanName);
  };

  const runDirectTask = (label: string, run: () => void | Promise<void>) => {
    Promise.resolve(run()).catch(() => {
      setAppError(`Unable to complete "${label}". Please try again.`);
    });
  };

  const handleRenameDocument = async (
    doc: DocumentItem,
    newTitle: string,
    folder: DocumentFolder
  ) => {
    const updated: DocumentItem = {
      ...doc,
      title: newTitle,
      folder,
      updatedAt: Date.now(),
    };
    await saveDocumentToLibrary(updated);
    setDocuments((prev) => prev.map((d) => (d.id === doc.id ? updated : d)));
  };

  const handleDeleteDocument = async (doc: DocumentItem) => {
    await deleteDocumentFromLibrary(doc.id);
    setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
    setLastDeleted(doc);
  };

  const handleUndoDelete = async () => {
    if (!lastDeleted) return;
    await saveDocumentToLibrary(lastDeleted);
    setDocuments((prev) => [lastDeleted, ...prev].sort((a, b) => b.updatedAt - a.updatedAt));
    setLastDeleted(null);
  };

  const isWorkflowScreen =
    screen === 'capture' ||
    screen === 'crop' ||
    screen === 'filter' ||
    screen === 'builder' ||
    screen === 'preview';

  const totalStorageBytes = documents.reduce((sum, d) => sum + d.fileSizeBytes, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <TopNav
        activeScreen={screen}
        activePageCount={pages.length}
        onNavigate={setScreen}
        onStartQuickScan={() => setScreen('capture')}
      />

      {isWorkflowScreen && (
        <WorkflowSteps
          currentStep={screen}
          hasPages={pages.length > 0}
          hasGeneratedPdf={generatedPdf !== null}
          onSelectStep={setScreen}
        />
      )}

      <input
        ref={hiddenImportInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleImportFiles(e.target.files, true);
            e.target.value = '';
          }
        }}
      />

      {appError && (
        <div
          role="alert"
          className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4"
        >
          <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-900 rounded-lg text-sm flex items-center justify-between gap-4">
            <span>{appError}</span>
            <button
              type="button"
              onClick={() => setAppError(null)}
              className="text-xs font-semibold text-red-800 hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex-1">
        {screen === 'home' && (
          <HomeScreen
            documents={documents}
            isLoading={isLoadingDocs}
            onScanNew={() => setScreen('capture')}
            onImportFiles={() => hiddenImportInputRef.current?.click()}
            onRenameDocument={handleRenameDocument}
            onDeleteDocument={handleDeleteDocument}
            onSaveNewDocument={handleSaveNewDocument}
            onRunExportTask={runDirectTask}
            onUndoDelete={handleUndoDelete}
            lastDeleted={lastDeleted}
            onDismissUndo={() => setLastDeleted(null)}
            onOpenInBuilder={handleOpenInBuilder}
            onShareDocument={(doc) =>
              runDirectTask('Share PDF', () => triggerShareBytes(doc.pdfBytes, doc.title))
            }
            onDownloadDocument={(doc) =>
              runDirectTask('Download PDF', () => triggerDownloadBytes(doc.pdfBytes, doc.title))
            }
            onError={setAppError}
          />
        )}

        {screen === 'capture' && (
          <CaptureScreen
            existingPageCount={pages.length}
            isImporting={isImporting}
            onBack={() => setScreen('home')}
            onCaptureImageDataUrl={(url, label) => appendCapturedImage(url, label, true)}
            onImportFiles={(files) => handleImportFiles(files, true)}
            onProceedToCrop={() => setScreen('crop')}
          />
        )}

        {screen === 'crop' && (
          <CropScreen
            pages={pages}
            selectedIndex={selectedPageIndex}
            onSelectIndex={setSelectedPageIndex}
            onUpdateQuad={handleUpdateQuad}
            onBack={() => setScreen('capture')}
            onProceedToFilter={handleProceedFromCropToFilter}
          />
        )}

        {screen === 'filter' && (
          <FilterScreen
            pages={pages}
            selectedIndex={selectedPageIndex}
            onSelectIndex={setSelectedPageIndex}
            onUpdatePage={handleUpdatePage}
            onApplyFilterToAll={handleApplyFilterToAll}
            onBackToCrop={() => setScreen('crop')}
            onProceedToBuilder={() => setScreen('builder')}
          />
        )}

        {screen === 'builder' && (
          <BuilderScreen
            pages={pages}
            config={exportConfig}
            savedDocuments={documents}
            isBuilding={isBuildingPdf}
            onUpdateConfig={(patch) => setExportConfig((prev) => ({ ...prev, ...patch }))}
            onMovePage={handleMovePage}
            onRemovePage={handleRemovePage}
            onEditCrop={(idx) => {
              setSelectedPageIndex(idx);
              setScreen('crop');
            }}
            onEditFilter={(idx) => {
              setSelectedPageIndex(idx);
              setScreen('filter');
            }}
            onAddMoreFromCapture={() => setScreen('capture')}
            onImportFilesToMerge={(files) => handleImportFiles(files, false)}
            onMergeLibraryPdf={handleMergeLibraryPdf}
            onBuildPdf={handleBuildPdf}
          />
        )}

        {screen === 'preview' && (
          <PreviewScreen
            pdfBytes={generatedPdf?.bytes ?? null}
            title={exportConfig.title}
            folder={exportConfig.folder}
            password={exportConfig.password}
            isEncrypted={generatedPdf?.isEncrypted}
            pageCount={generatedPdf?.pageCount ?? pages.length}
            pageSizeLabel={exportConfig.pageSize}
            onTitleChange={(next) => setExportConfig((prev) => ({ ...prev, title: next }))}
            onFolderChange={(next) => setExportConfig((prev) => ({ ...prev, folder: next }))}
            onSaveToLibrary={handleSaveGeneratedToLibrary}
            onDownload={() =>
              generatedPdf &&
              runDirectTask('Download PDF', () =>
                triggerDownloadBytes(generatedPdf.bytes, exportConfig.title)
              )
            }
            onShare={() =>
              generatedPdf &&
              runDirectTask('Export & Share PDF', () =>
                triggerShareBytes(generatedPdf.bytes, exportConfig.title)
              )
            }
            onBackToBuilder={() => setScreen('builder')}
            onDoneToHome={() => setScreen('home')}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            preferences={preferences}
            totalStorageBytes={totalStorageBytes}
            documentCount={documents.length}
            onUpdatePreferences={handleUpdatePreferences}
            onClearLibrary={async () => {
              await clearAllDocuments();
              setDocuments([]);
            }}
            onRestoreSamples={async () => {
              const restored = await restoreSampleDocuments();
              setDocuments(restored);
            }}
          />
        )}
      </div>

      <OfflineIndicator />

      <footer className="hidden md:block border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-slate-500">
          <span>QuireLeaf by Tekkaro · Offline Document Scanner &amp; PDF Utility</span>
          <span>On-device processing · Zero telemetry</span>
        </div>
      </footer>
    </div>
  );
}
