/**
 * 4-point perspective transform using a 3×3 homography matrix.
 * Maps arbitrary quadrilateral → axis-aligned rectangle on a canvas.
 */

type Point = [number, number];

/**
 * Solve the 8-parameter homography that maps src[i] → dst[i].
 * Uses direct linear transform (DLT) with Gaussian elimination.
 */
export function computeHomography(src: Point[], dst: Point[]): number[] {
  // Build 8×8 system  A·h = b
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const [sx, sy] = src[i];
    const [dx, dy] = dst[i];

    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  // Gaussian elimination
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[maxRow][col])) maxRow = row;
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];

    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-10) return [1, 0, 0, 0, 1, 0, 0, 0]; // degenerate
    for (let j = col; j <= n; j++) M[col][j] /= pivot;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) M[row][j] -= factor * M[col][j];
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Warp the source image so that the quadrilateral defined by `corners`
 * maps to a `outW × outH` rectangle. Returns a new canvas.
 */
export function perspectiveWarp(
  sourceCanvas: HTMLCanvasElement,
  corners: Point[],
  outW: number,
  outH: number
): HTMLCanvasElement {
  const dst: Point[] = [
    [0, 0],
    [outW, 0],
    [outW, outH],
    [0, outH],
  ];

  // We need the *inverse* mapping: for each output pixel, find the source pixel
  const h = computeHomography(dst, corners);

  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;

  const srcCtx = sourceCanvas.getContext("2d")!;
  const srcData = srcCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
  const outCtx = out.getContext("2d")!;
  const outData = outCtx.createImageData(outW, outH);

  const src32 = new Uint32Array(srcData.data.buffer);
  const out32 = new Uint32Array(outData.data.buffer);
  
  const sw = sourceCanvas.width;
  const sh = sourceCanvas.height;

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const denom = h[6] * x + h[7] * y + 1;
      const srcX = (h[0] * x + h[1] * y + h[2]) / denom;
      const srcY = (h[3] * x + h[4] * y + h[5]) / denom;

      // Extremely fast Nearest Neighbor interpolation using 32-bit buffer access
      const vx = Math.round(srcX);
      const vy = Math.round(srcY);

      if (vx >= 0 && vy >= 0 && vx < sw && vy < sh) {
        out32[y * outW + x] = src32[vy * sw + vx];
      }
    }
  }

  outCtx.putImageData(outData, 0, 0);
  return out;
}

/**
 * Improved auto-detect: find the sheet boundary using adaptive thresholding
 * and Sobel-like edge gradient analysis. Adds outward padding so edge bubbles
 * are never cropped.
 *
 * Returns 4 corners in order: TL, TR, BR, BL.
 */
export function autoDetectCorners(
  canvas: HTMLCanvasElement,
  paddingFraction = 0.02
): Point[] {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d")!;
  const data = ctx.getImageData(0, 0, w, h).data;

  // Convert to grayscale
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    gray[i] = Math.round(
      0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]
    );
  }

  // Compute horizontal and vertical gradients (simplified Sobel)
  const gradMag = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const gx =
        -gray[(y - 1) * w + (x - 1)] +
        gray[(y - 1) * w + (x + 1)] +
        -2 * gray[y * w + (x - 1)] +
        2 * gray[y * w + (x + 1)] +
        -gray[(y + 1) * w + (x - 1)] +
        gray[(y + 1) * w + (x + 1)];
      const gy =
        -gray[(y - 1) * w + (x - 1)] +
        -2 * gray[(y - 1) * w + x] +
        -gray[(y - 1) * w + (x + 1)] +
        gray[(y + 1) * w + (x - 1)] +
        2 * gray[(y + 1) * w + x] +
        gray[(y + 1) * w + (x + 1)];
      gradMag[y * w + x] = Math.sqrt(gx * gx + gy * gy);
    }
  }

  // Find gradient threshold (top 15% of gradient values indicate strong edges)
  const sorted = Array.from(gradMag).sort((a, b) => b - a);
  const gradThresh = sorted[Math.floor(sorted.length * 0.15)] || 30;

  // Also compute brightness threshold for fallback
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i];
  const mean = sum / gray.length;
  const brightThresh = mean * 0.7;

  // Combined edge detection: gradient-based + brightness-based
  function isEdgeRow(y: number, xStart: number, xEnd: number): boolean {
    let edgeCount = 0;
    let darkCount = 0;
    const span = xEnd - xStart;
    for (let x = xStart; x < xEnd; x++) {
      if (gradMag[y * w + x] > gradThresh) edgeCount++;
      if (gray[y * w + x] < brightThresh) darkCount++;
    }
    return edgeCount > span * 0.08 || darkCount > span * 0.1;
  }

  function isEdgeCol(x: number, yStart: number, yEnd: number): boolean {
    let edgeCount = 0;
    let darkCount = 0;
    const span = yEnd - yStart;
    for (let y = yStart; y < yEnd; y++) {
      if (gradMag[y * w + x] > gradThresh) edgeCount++;
      if (gray[y * w + x] < brightThresh) darkCount++;
    }
    return edgeCount > span * 0.08 || darkCount > span * 0.1;
  }

  const scanW = { s: Math.round(w * 0.15), e: Math.round(w * 0.85) };
  const scanH = { s: Math.round(h * 0.15), e: Math.round(h * 0.85) };

  // Defaults with small margins
  let top = Math.round(h * 0.03);
  let bottom = Math.round(h * 0.97);
  let left = Math.round(w * 0.03);
  let right = Math.round(w * 0.97);

  // Scan top
  for (let y = 0; y < Math.round(h * 0.45); y++) {
    if (isEdgeRow(y, scanW.s, scanW.e)) { top = y; break; }
  }

  // Scan bottom
  for (let y = h - 1; y > Math.round(h * 0.55); y--) {
    if (isEdgeRow(y, scanW.s, scanW.e)) { bottom = y; break; }
  }

  // Scan left
  for (let x = 0; x < Math.round(w * 0.45); x++) {
    if (isEdgeCol(x, scanH.s, scanH.e)) { left = x; break; }
  }

  // Scan right
  for (let x = w - 1; x > Math.round(w * 0.55); x--) {
    if (isEdgeCol(x, scanH.s, scanH.e)) { right = x; break; }
  }

  // Add outward padding so edge bubbles are never cut
  const padX = Math.round(w * paddingFraction);
  const padY = Math.round(h * paddingFraction);

  top = Math.max(0, top - padY);
  bottom = Math.min(h - 1, bottom + padY);
  left = Math.max(0, left - padX);
  right = Math.min(w - 1, right + padX);

  return [
    [left, top],       // TL
    [right, top],      // TR
    [right, bottom],   // BR
    [left, bottom],    // BL
  ];
}
