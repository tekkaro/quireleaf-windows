import { createWorker } from 'tesseract.js';

export interface OcrResult {
  text: string;
  confidence: number;
}

/**
 * Runs client-side on-device Optical Character Recognition via Tesseract.js WASM.
 * Images never leave the user's device.
 */
export async function extractTextFromImage(
  imageDataUrl: string,
  onProgress?: (percent: number) => void
): Promise<OcrResult> {
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(Math.round(m.progress * 100));
      }
    },
  });

  try {
    const { data } = await worker.recognize(imageDataUrl);
    return {
      text: (data.text || '').trim(),
      confidence: Math.round(data.confidence || 0),
    };
  } finally {
    await worker.terminate();
  }
}
