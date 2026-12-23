import {
  DocumentFolder,
  DocumentItem,
  SAMPLE_DOCUMENTS,
  ScanPage,
  UserPreferences,
} from '../types/quireleaf';
import { detectDocumentEdges, fullFrameQuad } from './imaging';
import { generatePdfDocument } from './pdfEngine';

const DB_NAME = 'quireleaf_offline_db';
const DB_VERSION = 1;
const STORE_DOCS = 'pdf_documents';
const PREFS_KEY = 'quireleaf_user_preferences_v1';
const SEEDED_KEY = 'quireleaf_seeded_v1';
const SIGNATURES_KEY = 'quireleaf_saved_signatures_v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  defaultPageSize: 'A4',
  defaultCompression: 'balanced',
  defaultFilter: 'high_contrast',
  defaultMargins: 'narrow',
  defaultFolder: 'office',
};

export interface SavedSignature {
  id: string;
  label: string;
  dataUrl: string;
}

const VALID_PAGE_SIZES = new Set(['A4', 'Letter', 'Auto']);
const VALID_COMPRESSIONS = new Set(['high', 'balanced', 'compact']);
const VALID_FILTERS = new Set(['original', 'crisp_bw', 'high_contrast', 'grayscale']);
const VALID_MARGINS = new Set(['none', 'narrow', 'standard']);
const VALID_FOLDERS = new Set(['office', 'invoice', 'id_kyc', 'personal']);

export function loadSavedSignatures(): SavedSignature[] {
  try {
    const raw = localStorage.getItem(SIGNATURES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedSignature =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.label === 'string' &&
          typeof item.dataUrl === 'string' &&
          /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(item.dataUrl)
      )
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function saveSignaturePreset(label: string, dataUrl: string): SavedSignature[] {
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
    return loadSavedSignatures();
  }
  const existing = loadSavedSignatures();
  const safeLabel = label.replace(/[<>]/g, '').trim().slice(0, 40) || 'My Signature';
  const next: SavedSignature[] = [
    { id: `sig_${Date.now()}`, label: safeLabel, dataUrl },
    ...existing,
  ].slice(0, 6);
  localStorage.setItem(SIGNATURES_KEY, JSON.stringify(next));
  return next;
}

export function deleteSignaturePreset(id: string): SavedSignature[] {
  const next = loadSavedSignatures().filter((s) => s.id !== id);
  localStorage.setItem(SIGNATURES_KEY, JSON.stringify(next));
  return next;
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return DEFAULT_PREFERENCES;
    return {
      defaultPageSize: VALID_PAGE_SIZES.has(p.defaultPageSize)
        ? p.defaultPageSize
        : DEFAULT_PREFERENCES.defaultPageSize,
      defaultCompression: VALID_COMPRESSIONS.has(p.defaultCompression)
        ? p.defaultCompression
        : DEFAULT_PREFERENCES.defaultCompression,
      defaultFilter: VALID_FILTERS.has(p.defaultFilter)
        ? p.defaultFilter
        : DEFAULT_PREFERENCES.defaultFilter,
      defaultMargins: VALID_MARGINS.has(p.defaultMargins)
        ? p.defaultMargins
        : DEFAULT_PREFERENCES.defaultMargins,
      defaultFolder: VALID_FOLDERS.has(p.defaultFolder)
        ? p.defaultFolder
        : DEFAULT_PREFERENCES.defaultFolder,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_DOCS)) {
        db.createObjectStore(STORE_DOCS, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

interface StoredRecord {
  id: string;
  title: string;
  folder?: DocumentFolder;
  pageCount: number;
  fileSizeBytes: number;
  pageSizeLabel: DocumentItem['pageSizeLabel'];
  isEncrypted?: boolean;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl: string;
  pdfBuffer: ArrayBuffer;
}

function fromRecord(rec: StoredRecord): DocumentItem {
  return {
    id: rec.id,
    title: rec.title,
    folder: rec.folder ?? 'office',
    pageCount: rec.pageCount,
    fileSizeBytes: rec.fileSizeBytes,
    pageSizeLabel: rec.pageSizeLabel,
    isEncrypted: rec.isEncrypted ?? false,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    thumbnailDataUrl: rec.thumbnailDataUrl,
    pdfBytes: new Uint8Array(rec.pdfBuffer),
  };
}

function toRecord(doc: DocumentItem): StoredRecord {
  const copy = new Uint8Array(doc.pdfBytes);
  return {
    id: doc.id,
    title: doc.title,
    folder: doc.folder,
    pageCount: doc.pageCount,
    fileSizeBytes: doc.fileSizeBytes,
    pageSizeLabel: doc.pageSizeLabel,
    isEncrypted: doc.isEncrypted ?? false,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    thumbnailDataUrl: doc.thumbnailDataUrl,
    pdfBuffer: copy.buffer,
  };
}

export async function getAllDocuments(): Promise<DocumentItem[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOCS, 'readonly');
    const store = tx.objectStore(STORE_DOCS);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as StoredRecord[]).map(fromRecord);
      resolve(items.sort((a, b) => b.updatedAt - a.updatedAt));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveDocumentToLibrary(doc: DocumentItem): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOCS, 'readwrite');
    tx.objectStore(STORE_DOCS).put(toRecord(doc));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteDocumentFromLibrary(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOCS, 'readwrite');
    tx.objectStore(STORE_DOCS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllDocuments(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DOCS, 'readwrite');
    tx.objectStore(STORE_DOCS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function fetchSampleAsDataUrl(url: string): Promise<string> {
  const resp = await fetch(url);
  const blob = await resp.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to load sample'));
    reader.readAsDataURL(blob);
  });
}

export async function seedInitialLibraryIfNeeded(): Promise<DocumentItem[]> {
  const existing = await getAllDocuments();
  if (existing.length > 0 || localStorage.getItem(SEEDED_KEY) === 'true') {
    return existing;
  }

  const now = Date.now();
  const seeds: DocumentItem[] = [];

  try {
    const invoiceUrl = await fetchSampleAsDataUrl(SAMPLE_DOCUMENTS[0].url);
    const invoiceQuad = await detectDocumentEdges(invoiceUrl).catch(() => fullFrameQuad());
    const invoicePage: ScanPage = {
      id: 'seed_p1',
      label: 'Invoice Sheet',
      sourceDataUrl: invoiceUrl,
      quad: invoiceQuad,
      filter: 'high_contrast',
      rotationDegrees: 0,
    };
    const invoicePdf = await generatePdfDocument([invoicePage], {
      title: 'ABC_Supplies_Invoice_4567',
      folder: 'invoice',
      pageSize: 'A4',
      margins: 'narrow',
      compression: 'balanced',
    });
    const doc1: DocumentItem = {
      id: 'doc_seed_invoice',
      title: 'ABC_Supplies_Invoice_4567',
      folder: 'invoice',
      pageCount: 1,
      fileSizeBytes: invoicePdf.pdfBytes.byteLength,
      pageSizeLabel: 'A4',
      createdAt: now - 3600_000 * 4,
      updatedAt: now - 3600_000 * 4,
      thumbnailDataUrl: invoicePdf.firstPageThumbnail,
      pdfBytes: invoicePdf.pdfBytes,
    };
    await saveDocumentToLibrary(doc1);
    seeds.push(doc1);

    const notesUrl = await fetchSampleAsDataUrl(SAMPLE_DOCUMENTS[2].url);
    const contractUrl = await fetchSampleAsDataUrl(SAMPLE_DOCUMENTS[1].url);
    const notesQuad = await detectDocumentEdges(notesUrl).catch(() => fullFrameQuad());
    const contractQuad = await detectDocumentEdges(contractUrl).catch(() => fullFrameQuad());
    const packetPdf = await generatePdfDocument(
      [
        {
          id: 'seed_p2',
          label: 'Legal Service Agreement',
          sourceDataUrl: contractUrl,
          quad: contractQuad,
          filter: 'crisp_bw',
          rotationDegrees: 0,
        },
        {
          id: 'seed_p3',
          label: 'Q4 Strategy Notes',
          sourceDataUrl: notesUrl,
          quad: notesQuad,
          filter: 'high_contrast',
          rotationDegrees: 0,
        },
      ],
      {
        title: 'Q4_Agreement_and_Notes',
        folder: 'office',
        pageSize: 'Letter',
        margins: 'narrow',
        compression: 'balanced',
      }
    );
    const doc2: DocumentItem = {
      id: 'doc_seed_packet',
      title: 'Q4_Agreement_and_Notes',
      folder: 'office',
      pageCount: 2,
      fileSizeBytes: packetPdf.pdfBytes.byteLength,
      pageSizeLabel: 'Letter',
      createdAt: now - 86400_000,
      updatedAt: now - 86400_000,
      thumbnailDataUrl: packetPdf.firstPageThumbnail,
      pdfBytes: packetPdf.pdfBytes,
    };
    await saveDocumentToLibrary(doc2);
    seeds.push(doc2);
    localStorage.setItem(SEEDED_KEY, 'true');
  } catch {
    // Ignore seeding error if assets aren't reachable in offline test
  }

  return seeds;
}

export async function restoreSampleDocuments(): Promise<DocumentItem[]> {
  localStorage.removeItem(SEEDED_KEY);
  return seedInitialLibraryIfNeeded();
}
