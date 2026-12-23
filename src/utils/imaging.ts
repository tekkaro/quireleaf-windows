import { DocumentFilter, DocumentQuad, Point2D, ScanPage } from '../types/quireleaf';

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (src.startsWith('http://') || src.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

export function fullFrameQuad(): DocumentQuad {
  return {
    topLeft: { x: 0, y: 0 },
    topRight: { x: 1, y: 0 },
    bottomRight: { x: 1, y: 1 },
    bottomLeft: { x: 0, y: 1 },
  };
}

/**
 * Offline Sobel gradient & bright-document boundary detector.
 * Estimates the 4 corners of a paper document sheet against a desk background.
 */
export async function detectDocumentEdges(imageSrc: string): Promise<DocumentQuad> {
  const img = await loadImageElement(imageSrc);
  const w = 180;
  const h = Math.max(24, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return defaultInsetQuad();

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const luma = new Float32Array(w * h);
  let totalLuma = 0;
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    const y = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    luma[i] = y;
    totalLuma += y;
  }
  const meanLuma = totalLuma / (w * h);
  const brightThreshold = Math.min(215, Math.max(128, meanLuma * 1.08));

  // Find candidate paper foreground pixels (high luminance + interior edge coherence)
  // and track extremal points closest to each of the 4 frame corners:
  // TL minimizes (x + y), TR maximizes (x - y), BR maximizes (x + y), BL minimizes (x - y)
  let tl: Point2D = { x: 0.08, y: 0.08 };
  let tr: Point2D = { x: 0.92, y: 0.08 };
  let br: Point2D = { x: 0.92, y: 0.92 };
  let bl: Point2D = { x: 0.08, y: 0.92 };

  let bestTL = Infinity;
  let bestTR = -Infinity;
  let bestBR = -Infinity;
  let bestBL = Infinity;
  let hits = 0;

  for (let y = 3; y < h - 3; y++) {
    for (let x = 3; x < w - 3; x++) {
      const center = luma[y * w + x];
      if (center < brightThreshold) continue;

      const gx =
        -luma[(y - 1) * w + (x - 1)] +
        luma[(y - 1) * w + (x + 1)] -
        2 * luma[y * w + (x - 1)] +
        2 * luma[y * w + (x + 1)] -
        luma[(y + 1) * w + (x - 1)] +
        luma[(y + 1) * w + (x + 1)];
      const gy =
        -luma[(y - 1) * w + (x - 1)] -
        2 * luma[(y - 1) * w + x] -
        luma[(y - 1) * w + (x + 1)] +
        luma[(y + 1) * w + (x - 1)] +
        2 * luma[(y + 1) * w + x] +
        luma[(y + 1) * w + (x + 1)];

      const grad = Math.abs(gx) + Math.abs(gy);
      if (grad > 65) {
        hits++;
        const nx = x / w;
        const ny = y / h;
        const sum = nx + ny;
        const diff = nx - ny;
        if (sum < bestTL) {
          bestTL = sum;
          tl = { x: clamp(nx, 0.02, 0.48), y: clamp(ny, 0.02, 0.48) };
        }
        if (diff > bestTR) {
          bestTR = diff;
          tr = { x: clamp(nx, 0.52, 0.98), y: clamp(ny, 0.02, 0.48) };
        }
        if (sum > bestBR) {
          bestBR = sum;
          br = { x: clamp(nx, 0.52, 0.98), y: clamp(ny, 0.52, 0.98) };
        }
        if (diff < bestBL) {
          bestBL = diff;
          bl = { x: clamp(nx, 0.02, 0.48), y: clamp(ny, 0.52, 0.98) };
        }
      }
    }
  }

  if (hits < 40) {
    return defaultInsetQuad();
  }

  return { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl };
}

function defaultInsetQuad(): DocumentQuad {
  return {
    topLeft: { x: 0.07, y: 0.07 },
    topRight: { x: 0.93, y: 0.07 },
    bottomRight: { x: 0.93, y: 0.93 },
    bottomLeft: { x: 0.07, y: 0.93 },
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Solves an 8x8 linear system (Gaussian elimination with partial pivoting)
 * to compute a 3x3 homography mapping destination rectangle -> source quad.
 */
function computeHomography(
  dstPts: [number, number][],
  srcPts: [number, number][]
): Float64Array {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const [x, y] = dstPts[i];
    const [u, v] = srcPts[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  // Gaussian elimination
  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[maxRow][col])) {
        maxRow = row;
      }
    }
    [A[col], A[maxRow]] = [A[maxRow], A[col]];
    [b[col], b[maxRow]] = [b[maxRow], b[col]];

    const pivot = A[col][col] || 1e-10;
    for (let row = col + 1; row < n; row++) {
      const factor = A[row][col] / pivot;
      for (let k = col; k < n; k++) {
        A[row][k] -= factor * A[col][k];
      }
      b[row] -= factor * b[col];
    }
  }

  const h = new Float64Array(9);
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < n; j++) {
      sum -= A[i][j] * h[j];
    }
    h[i] = sum / (A[i][i] || 1e-10);
  }
  h[8] = 1;
  return h;
}

/**
 * Performs 4-corner perspective warp (deskew), rotation, and document filter
 * completely offline using HTML5 Canvas pixel manipulation.
 */
export async function renderProcessedPageCanvas(
  page: ScanPage,
  maxDimensionPx = 1500
): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(page.sourceDataUrl);
  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true })!;
  srcCtx.drawImage(img, 0, 0, srcW, srcH);
  const srcImgData = srcCtx.getImageData(0, 0, srcW, srcH);
  const srcPixels = srcImgData.data;

  const q = page.quad;
  const sTL: [number, number] = [q.topLeft.x * srcW, q.topLeft.y * srcH];
  const sTR: [number, number] = [q.topRight.x * srcW, q.topRight.y * srcH];
  const sBR: [number, number] = [q.bottomRight.x * srcW, q.bottomRight.y * srcH];
  const sBL: [number, number] = [q.bottomLeft.x * srcW, q.bottomLeft.y * srcH];

  const topW = Math.hypot(sTR[0] - sTL[0], sTR[1] - sTL[1]);
  const botW = Math.hypot(sBR[0] - sBL[0], sBR[1] - sBL[1]);
  const leftH = Math.hypot(sBL[0] - sTL[0], sBL[1] - sTL[1]);
  const rightH = Math.hypot(sBR[0] - sTR[0], sBR[1] - sTR[1]);

  let outW = Math.max(64, Math.round(Math.max(topW, botW)));
  let outH = Math.max(64, Math.round(Math.max(leftH, rightH)));

  const longest = Math.max(outW, outH);
  if (longest > maxDimensionPx) {
    const scale = maxDimensionPx / longest;
    outW = Math.max(32, Math.round(outW * scale));
    outH = Math.max(32, Math.round(outH * scale));
  }

  const dstPts: [number, number][] = [
    [0, 0],
    [outW - 1, 0],
    [outW - 1, outH - 1],
    [0, outH - 1],
  ];

  const H = computeHomography(dstPts, [sTL, sTR, sBR, sBL]);
  const warpedCanvas = document.createElement('canvas');
  warpedCanvas.width = outW;
  warpedCanvas.height = outH;
  const warpedCtx = warpedCanvas.getContext('2d', { willReadFrequently: true })!;
  const outImgData = warpedCtx.createImageData(outW, outH);
  const outPixels = outImgData.data;

  // Inverse homography mapping with bilinear interpolation
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const denom = H[6] * x + H[7] * y + H[8];
      const u = (H[0] * x + H[1] * y + H[2]) / denom;
      const v = (H[3] * x + H[4] * y + H[5]) / denom;

      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const dx = u - x0;
      const dy = v - y0;

      const cx0 = Math.max(0, Math.min(srcW - 1, x0));
      const cy0 = Math.max(0, Math.min(srcH - 1, y0));
      const cx1 = Math.max(0, Math.min(srcW - 1, x0 + 1));
      const cy1 = Math.max(0, Math.min(srcH - 1, y0 + 1));

      const i00 = (cy0 * srcW + cx0) * 4;
      const i10 = (cy0 * srcW + cx1) * 4;
      const i01 = (cy1 * srcW + cx0) * 4;
      const i11 = (cy1 * srcW + cx1) * 4;

      const w00 = (1 - dx) * (1 - dy);
      const w10 = dx * (1 - dy);
      const w01 = (1 - dx) * dy;
      const w11 = dx * dy;

      const dstIdx = (y * outW + x) * 4;
      outPixels[dstIdx] =
        srcPixels[i00] * w00 + srcPixels[i10] * w10 + srcPixels[i01] * w01 + srcPixels[i11] * w11;
      outPixels[dstIdx + 1] =
        srcPixels[i00 + 1] * w00 +
        srcPixels[i10 + 1] * w10 +
        srcPixels[i01 + 1] * w01 +
        srcPixels[i11 + 1] * w11;
      outPixels[dstIdx + 2] =
        srcPixels[i00 + 2] * w00 +
        srcPixels[i10 + 2] * w10 +
        srcPixels[i01 + 2] * w01 +
        srcPixels[i11 + 2] * w11;
      outPixels[dstIdx + 3] = 255;
    }
  }

  // Apply selected document enhancement filter
  applyFilterInPlace(outImgData, page.filter);
  warpedCtx.putImageData(outImgData, 0, 0);

  // Apply 90-degree rotation steps
  let finalCanvas = warpedCanvas;
  if (page.rotationDegrees !== 0) {
    const rotCanvas = document.createElement('canvas');
    const swap = page.rotationDegrees === 90 || page.rotationDegrees === 270;
    rotCanvas.width = swap ? outH : outW;
    rotCanvas.height = swap ? outW : outH;
    const rCtx = rotCanvas.getContext('2d')!;
    rCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
    rCtx.rotate((page.rotationDegrees * Math.PI) / 180);
    rCtx.drawImage(warpedCanvas, -outW / 2, -outH / 2);
    finalCanvas = rotCanvas;
  }

  const finalCtx = finalCanvas.getContext('2d');
  if (finalCtx) {
    // Draw optional office stamp or diagonal watermark
    if (page.stamp && page.stamp.text.trim()) {
      const palette =
        page.stamp.color === 'crimson'
          ? '#b91c1c'
          : page.stamp.color === 'navy'
            ? '#0f172a'
            : '#065f46';
      const label = page.stamp.text.trim().toUpperCase();
      finalCtx.save();
      if (page.stamp.diagonalWatermark) {
        finalCtx.translate(finalCanvas.width / 2, finalCanvas.height / 2);
        finalCtx.rotate(-Math.PI / 6);
        const fontSize = Math.max(28, Math.round(finalCanvas.width * 0.085));
        finalCtx.font = `700 ${fontSize}px sans-serif`;
        finalCtx.textAlign = 'center';
        finalCtx.textBaseline = 'middle';
        finalCtx.globalAlpha = 0.16;
        finalCtx.fillStyle = palette;
        finalCtx.fillText(label, 0, 0);
      } else {
        const cx = page.stamp.xNorm * finalCanvas.width;
        const cy = page.stamp.yNorm * finalCanvas.height;
        const fontSize = Math.max(16, Math.round(finalCanvas.width * 0.032));
        finalCtx.font = `700 ${fontSize}px sans-serif`;
        const textWidth = finalCtx.measureText(label).width;
        const padX = fontSize * 0.65;
        const padY = fontSize * 0.42;
        const boxW = textWidth + padX * 2;
        const boxH = fontSize + padY * 2;
        finalCtx.translate(cx, cy);
        finalCtx.rotate(-0.1);
        finalCtx.globalAlpha = 0.88;
        finalCtx.strokeStyle = palette;
        finalCtx.lineWidth = Math.max(2, Math.round(fontSize * 0.12));
        finalCtx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
        finalCtx.fillStyle = palette;
        finalCtx.textAlign = 'center';
        finalCtx.textBaseline = 'middle';
        finalCtx.fillText(label, 0, 1);
      }
      finalCtx.restore();
    }

    // Draw optional handwritten signature overlay
    if (page.signature?.dataUrl) {
      try {
        const sigImg = await loadImageElement(page.signature.dataUrl);
        const drawW = Math.max(40, finalCanvas.width * page.signature.widthNorm);
        const drawH = drawW * (sigImg.naturalHeight / Math.max(1, sigImg.naturalWidth));
        const cx = page.signature.xNorm * finalCanvas.width;
        const cy = page.signature.yNorm * finalCanvas.height;
        finalCtx.drawImage(sigImg, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
      } catch {
        // Ignore broken signature URL
      }
    }
  }

  return finalCanvas;
}

export async function renderProcessedPageDataUrl(
  page: ScanPage,
  maxDimensionPx = 1400,
  jpegQuality = 0.88
): Promise<string> {
  const canvas = await renderProcessedPageCanvas(page, maxDimensionPx);
  return canvas.toDataURL('image/jpeg', jpegQuality);
}

/**
 * Combines front and back ID card captures onto a single crisp A4 sheet (1240 x 1754).
 */
export async function composeIdCardA4Sheet(
  frontDataUrl: string,
  backDataUrl: string,
  includeCutGuide = true
): Promise<string> {
  const [frontImg, backImg] = await Promise.all([
    loadImageElement(frontDataUrl),
    loadImageElement(backDataUrl),
  ]);

  const sheetW = 1240;
  const sheetH = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const cardSlotW = sheetW * 0.68;
  const cardSlotH = sheetH * 0.31;

  const drawCard = (img: HTMLImageElement, centerY: number, caption: string) => {
    const scale = Math.min(cardSlotW / img.naturalWidth, cardSlotH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const x = (sheetW - drawW) / 2;
    const y = centerY - drawH / 2;

    ctx.drawImage(img, x, y, drawW, drawH);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, drawW, drawH);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(caption, sheetW / 2, y - 16);
  };

  drawCard(frontImg, sheetH * 0.27, 'FRONT SIDE');
  drawCard(backImg, sheetH * 0.72, 'BACK SIDE');

  if (includeCutGuide) {
    ctx.save();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.moveTo(96, sheetH / 2);
    ctx.lineTo(sheetW - 96, sheetH / 2);
    ctx.stroke();
    ctx.restore();
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}

function applyFilterInPlace(imgData: ImageData, filter: DocumentFilter): void {
  if (filter === 'original') return;
  const { data, width: w, height: h } = imgData;

  if (filter === 'grayscale') {
    for (let i = 0; i < data.length; i += 4) {
      const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const lifted = clamp((y - 12) * 1.12, 0, 255);
      data[i] = lifted;
      data[i + 1] = lifted;
      data[i + 2] = lifted;
    }
    return;
  }

  if (filter === 'high_contrast') {
    const contrast = 1.45;
    const brightness = 18;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = clamp((data[i] - 128) * contrast + 128 + brightness, 0, 255);
      data[i + 1] = clamp((data[i + 1] - 128) * contrast + 128 + brightness, 0, 255);
      data[i + 2] = clamp((data[i + 2] - 128) * contrast + 128 + brightness, 0, 255);
    }
    return;
  }

  // Crisp B&W using integral-image adaptive local thresholding
  const total = w * h;
  const luma = new Uint8Array(total);
  const integral = new Float64Array((w + 1) * (h + 1));

  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const yVal = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
      luma[y * w + x] = yVal;
      rowSum += yVal;
      integral[(y + 1) * (w + 1) + (x + 1)] = integral[y * (w + 1) + (x + 1)] + rowSum;
    }
  }

  const radius = Math.max(8, Math.min(26, Math.round(Math.min(w, h) / 28)));
  const bias = 11;

  for (let y = 0; y < h; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(w - 1, x + radius);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[(y2 + 1) * (w + 1) + (x2 + 1)] -
        integral[y1 * (w + 1) + (x2 + 1)] -
        integral[(y2 + 1) * (w + 1) + x1] +
        integral[y1 * (w + 1) + x1];
      const localMean = sum / count;
      const isInk = luma[y * w + x] < localMean - bias;
      const val = isInk ? 14 : 255;
      const idx = (y * w + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
    }
  }
}

export async function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}
