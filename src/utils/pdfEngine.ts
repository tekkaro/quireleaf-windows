import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  COMPRESSION_OPTIONS,
  MARGIN_OPTIONS,
  PdfExportConfig,
  ScanPage,
} from '../types/quireleaf';
import { renderProcessedPageCanvas } from './imaging';
import { encryptPdfBytes } from './pdfEncrypt';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function resolvePageSizePt(
  imgW: number,
  imgH: number,
  preset: PdfExportConfig['pageSize']
): [number, number] {
  const isLandscape = imgW > imgH;
  if (preset === 'A4') {
    return isLandscape ? [841.89, 595.28] : [595.28, 841.89];
  }
  if (preset === 'Letter') {
    return isLandscape ? [792, 612] : [612, 792];
  }
  const targetW = 595.28;
  const targetH = Math.max(120, (imgH / Math.max(1, imgW)) * targetW);
  return [targetW, targetH];
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function generatePdfDocument(
  pages: ScanPage[],
  config: PdfExportConfig
): Promise<{ pdfBytes: Uint8Array; firstPageThumbnail: string; isEncrypted: boolean }> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(config.title.trim() || 'QuireLeaf Scan');
  pdfDoc.setProducer('QuireLeaf by Tekkaro');
  pdfDoc.setCreator('QuireLeaf Offline PDF Engine');

  const comp =
    COMPRESSION_OPTIONS.find((c) => c.id === config.compression) ?? COMPRESSION_OPTIONS[1];
  const margin = MARGIN_OPTIONS.find((m) => m.id === config.margins)?.pt ?? 22;

  let firstPageThumbnail = '';

  for (let i = 0; i < pages.length; i++) {
    const canvas = await renderProcessedPageCanvas(pages[i], comp.maxDim);
    const jpegUrl = canvas.toDataURL('image/jpeg', comp.quality);
    if (i === 0) {
      firstPageThumbnail = canvas.toDataURL('image/jpeg', 0.72);
    }

    const jpgBytes = dataUrlToUint8Array(jpegUrl);
    const embeddedImage = await pdfDoc.embedJpg(jpgBytes);

    const [pageW, pageH] = resolvePageSizePt(canvas.width, canvas.height, config.pageSize);
    const pdfPage = pdfDoc.addPage([pageW, pageH]);

    const availW = Math.max(20, pageW - margin * 2);
    const availH = Math.max(20, pageH - margin * 2);
    const scale = Math.min(availW / embeddedImage.width, availH / embeddedImage.height);

    const drawW = embeddedImage.width * scale;
    const drawH = embeddedImage.height * scale;
    const x = margin + (availW - drawW) / 2;
    const y = margin + (availH - drawH) / 2;

    pdfPage.drawImage(embeddedImage, { x, y, width: drawW, height: drawH });
  }

  const password = config.password?.trim() || '';
  if (password) {
    const rawBytes = await pdfDoc.save({ useObjectStreams: false });
    const encrypted = encryptPdfBytes(rawBytes, password);
    return { pdfBytes: encrypted, firstPageThumbnail, isEncrypted: true };
  }

  const pdfBytes = await pdfDoc.save();
  return { pdfBytes, firstPageThumbnail, isEncrypted: false };
}

export function parsePageRange(input: string, totalPages: number): number[] {
  const selected = new Set<number>();
  const parts = input
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [aRaw, bRaw] = part.split('-').map((n) => parseInt(n.trim(), 10));
      if (!Number.isNaN(aRaw) && !Number.isNaN(bRaw)) {
        const start = Math.max(1, Math.min(aRaw, bRaw));
        const end = Math.min(totalPages, Math.max(aRaw, bRaw));
        for (let p = start; p <= end; p++) selected.add(p - 1);
      }
    } else {
      const n = parseInt(part, 10);
      if (!Number.isNaN(n) && n >= 1 && n <= totalPages) {
        selected.add(n - 1);
      }
    }
  }
  return Array.from(selected).sort((a, b) => a - b);
}

export async function splitPdfBytes(
  sourcePdfBytes: Uint8Array,
  zeroBasedIndices: number[],
  newTitle: string,
  password?: string
): Promise<{ pdfBytes: Uint8Array; thumbnail: string; pageCount: number; isEncrypted: boolean }> {
  const srcDoc = await PDFDocument.load(sourcePdfBytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  outDoc.setTitle(newTitle);
  outDoc.setProducer('QuireLeaf by Tekkaro');

  const validIndices = zeroBasedIndices.filter((i) => i >= 0 && i < srcDoc.getPageCount());
  if (validIndices.length === 0) {
    throw new Error('Select at least one valid page to extract.');
  }

  const copiedPages = await outDoc.copyPages(srcDoc, validIndices);
  copiedPages.forEach((p) => outDoc.addPage(p));

  const pwd = password?.trim() || '';
  const outBytes = pwd
    ? encryptPdfBytes(await outDoc.save({ useObjectStreams: false }), pwd)
    : await outDoc.save();

  const previewImgs = await extractPdfPagesAsImages(outBytes, 0.7, pwd || undefined).catch(() => []);
  return {
    pdfBytes: outBytes,
    thumbnail: previewImgs[0] || '',
    pageCount: validIndices.length,
    isEncrypted: Boolean(pwd),
  };
}

export async function extractPdfPagesAsImages(
  pdfBytes: Uint8Array,
  scale = 1.6,
  password?: string
): Promise<string[]> {
  const copy = new Uint8Array(pdfBytes);
  const loadingTask = pdfjsLib.getDocument({ data: copy, password });
  const pdf = await loadingTask.promise;
  const results: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      results.push(canvas.toDataURL('image/jpeg', 0.9));
    }
  }

  return results;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
