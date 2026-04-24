/**
 * OpenCV.js-based document detection.
 * Loads OpenCV.js from CDN, then uses Canny + findContours + approxPolyDP
 * to find the largest quadrilateral in the frame — just like CamScanner.
 */

type Point = [number, number];

let cvReady: Promise<any> | null = null;

/** Load OpenCV.js once, returns the global `cv` object */
export function loadOpenCV(): Promise<any> {
  if (cvReady) return cvReady;

  cvReady = new Promise((resolve, reject) => {
    if ((window as any).cv?.Mat) {
      resolve((window as any).cv);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://docs.opencv.org/4.9.0/opencv.js";
    script.async = true;

    // Set Module config before load so OpenCV knows to call onRuntimeInitialized
    (window as any).Module = {
      onRuntimeInitialized: () => {
        resolve((window as any).cv);
      },
    };

    script.onload = () => {
      // Fallback check in case onRuntimeInitialized already fired
      const checkCv = (attempts = 0) => {
        const cv = (window as any).cv;
        if (cv?.Mat) {
          resolve(cv);
        } else if (attempts < 100) {
          setTimeout(() => checkCv(attempts + 1), 100);
        } else {
          reject(new Error("OpenCV.js timed out"));
        }
      };
      // Give onRuntimeInitialized a chance first
      setTimeout(() => checkCv(), 200);
    };

    script.onerror = () => {
      cvReady = null;
      reject(new Error("Failed to load OpenCV.js"));
    };

    document.head.appendChild(script);
  });

  return cvReady;
}

/**
 * Order 4 points as: top-left, top-right, bottom-right, bottom-left.
 */
function orderPoints(pts: Point[]): Point[] {
  const sorted = [...pts].sort((a, b) => a[1] - b[1]);
  const topTwo = sorted.slice(0, 2).sort((a, b) => a[0] - b[0]);
  const bottomTwo = sorted.slice(2, 4).sort((a, b) => a[0] - b[0]);
  return [topTwo[0], topTwo[1], bottomTwo[1], bottomTwo[0]]; // TL, TR, BR, BL
}

/**
 * Detect the largest quadrilateral document in a canvas using OpenCV.js.
 * Returns 4 corners [TL, TR, BR, BL] in canvas coordinates, or null if none found.
 */
export async function detectDocument(
  canvas: HTMLCanvasElement,
  minAreaFraction = 0.05
): Promise<Point[] | null> {
  const cv = await loadOpenCV();

  const src = cv.imread(canvas);
  const gray = new cv.Mat();
  const blur = new cv.Mat();
  const edges = new cv.Mat();
  const hierarchy = new cv.Mat();
  const contours = new cv.MatVector();

  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

    const ksize = new cv.Size(5, 5);
    cv.GaussianBlur(gray, blur, ksize, 0);

    cv.Canny(blur, edges, 50, 150);

    const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
    cv.dilate(edges, edges, kernel);
    kernel.delete();

    cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const totalArea = canvas.width * canvas.height;
    const minArea = totalArea * minAreaFraction;
    let bestApprox: any = null;
    let bestArea = 0;

    for (let i = 0; i < contours.size(); i++) {
      const cnt = contours.get(i);
      const area = cv.contourArea(cnt);

      if (area < minArea) {
        cnt.delete();
        continue;
      }

      const peri = cv.arcLength(cnt, true);
      const approx = new cv.Mat();
      cv.approxPolyDP(cnt, approx, 0.02 * peri, true);

      if (approx.rows === 4 && area > bestArea) {
        if (bestApprox) bestApprox.delete();
        bestApprox = approx;
        bestArea = area;
      } else {
        approx.delete();
      }
      cnt.delete();
    }

    if (!bestApprox) return null;

    const pts: Point[] = [];
    for (let i = 0; i < 4; i++) {
      pts.push([bestApprox.data32S[i * 2], bestApprox.data32S[i * 2 + 1]]);
    }
    bestApprox.delete();

    return orderPoints(pts);
  } finally {
    src.delete();
    gray.delete();
    blur.delete();
    edges.delete();
    hierarchy.delete();
    contours.delete();
  }
}

/**
 * Warp + crop document using OpenCV's getPerspectiveTransform + warpPerspective.
 */
export async function warpDocument(
  sourceCanvas: HTMLCanvasElement,
  corners: Point[],
  outW: number,
  outH: number
): Promise<HTMLCanvasElement> {
  const cv = await loadOpenCV();

  const src = cv.imread(sourceCanvas);
  const dst = new cv.Mat();

  try {
    const srcPts = cv.matFromArray(4, 1, cv.CV_32FC2, [
      corners[0][0], corners[0][1],
      corners[1][0], corners[1][1],
      corners[2][0], corners[2][1],
      corners[3][0], corners[3][1],
    ]);

    const dstPts = cv.matFromArray(4, 1, cv.CV_32FC2, [
      0, 0,
      outW, 0,
      outW, outH,
      0, outH,
    ]);

    const M = cv.getPerspectiveTransform(srcPts, dstPts);
    const dsize = new cv.Size(outW, outH);
    cv.warpPerspective(src, dst, M, dsize, cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar());

    M.delete();
    srcPts.delete();
    dstPts.delete();

    const outCanvas = document.createElement("canvas");
    outCanvas.width = outW;
    outCanvas.height = outH;
    cv.imshow(outCanvas, dst);

    return outCanvas;
  } finally {
    src.delete();
    dst.delete();
  }
}
