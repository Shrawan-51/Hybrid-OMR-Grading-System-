import { useRef, useEffect, useState, useCallback } from "react";
import { X, Zap, ZapOff, RotateCcw, Check } from "lucide-react";

type Point = [number, number];

interface DocumentScannerProps {
  onCapture: (file: File) => void;
  onClose: () => void;
  loading: boolean;
}

// Lazy-load OpenCV to avoid blocking the main thread on mount
let cvLoadPromise: Promise<any> | null = null;
function loadCV(): Promise<any> {
  if (cvLoadPromise) return cvLoadPromise;
  cvLoadPromise = import("@/utils/opencv-detect").then((mod) => mod.loadOpenCV());
  return cvLoadPromise;
}

export default function DocumentScanner({ onCapture, onClose, loading }: DocumentScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animRef = useRef<number>(0);
  const cornersRef = useRef<Point[] | null>(null);
  const cvModRef = useRef<typeof import("@/utils/opencv-detect") | null>(null);
  const cvReadyRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flashOn, setFlashOn] = useState(false);
  const [hasFlash, setHasFlash] = useState(false);
  const [captured, setCaptured] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [cvLoading, setCvLoading] = useState(true);
  const [detected, setDetected] = useState(false);

  // Load OpenCV lazily (non-blocking)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Load the module dynamically
        const mod = await import("@/utils/opencv-detect");
        if (cancelled) return;
        cvModRef.current = mod;
        await mod.loadOpenCV();
        if (cancelled) return;
        cvReadyRef.current = true;
      } catch {
        // Fallback to full-frame capture
      } finally {
        if (!cancelled) setCvLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
      cancelAnimationFrame(animRef.current);
    };
  }, []);

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
      });
      streamRef.current = stream;

      const track = stream.getVideoTracks()[0];
      const caps = track.getCapabilities?.();
      if (caps && "torch" in caps) setHasFlash(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setReady(true);
        detectLoop();
      }
    } catch {
      setError("Could not access camera. Please allow camera permissions.");
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
  }

  async function toggleFlash() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const newVal = !flashOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: newVal } as any] });
      setFlashOn(newVal);
    } catch {}
  }

  // Throttled detection loop — runs every ~150ms to avoid blocking
  function detectLoop() {
    const video = videoRef.current;
    const overlay = overlayRef.current;
    if (!video || !overlay) return;

    let detecting = false;
    let lastDetectTime = 0;

    const detect = () => {
      const now = performance.now();

      if (video.readyState < 2 || !cvReadyRef.current || detecting || (now - lastDetectTime < 150)) {
        animRef.current = requestAnimationFrame(detect);
        return;
      }

      detecting = true;
      lastDetectTime = now;

      const vw = video.videoWidth;
      const vh = video.videoHeight;

      // Downscale for performance
      const detectCanvas = document.createElement("canvas");
      const scale = Math.min(1, 480 / vw); // smaller for speed
      detectCanvas.width = Math.round(vw * scale);
      detectCanvas.height = Math.round(vh * scale);
      const dCtx = detectCanvas.getContext("2d")!;
      dCtx.drawImage(video, 0, 0, detectCanvas.width, detectCanvas.height);

      // Run detection async
      const mod = cvModRef.current;
      if (mod) {
        mod.detectDocument(detectCanvas, 0.05)
          .then((corners) => {
            if (corners) {
              const scaledCorners: Point[] = corners.map(([x, y]) => [x / scale, y / scale]);
              cornersRef.current = scaledCorners;
              setDetected(true);
              drawOverlay(overlay, scaledCorners, vw, vh, true);
            } else {
              cornersRef.current = null;
              setDetected(false);
              drawOverlay(overlay, null, vw, vh, false);
            }
            detecting = false;
          })
          .catch(() => {
            detecting = false;
          });
      } else {
        detecting = false;
      }

      animRef.current = requestAnimationFrame(detect);
    };

    animRef.current = requestAnimationFrame(detect);
  }

  function drawOverlay(
    overlay: HTMLCanvasElement,
    corners: Point[] | null,
    vw: number,
    vh: number,
    hasDoc: boolean
  ) {
    overlay.width = overlay.clientWidth * (window.devicePixelRatio || 1);
    overlay.height = overlay.clientHeight * (window.devicePixelRatio || 1);
    const ctx = overlay.getContext("2d")!;
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    const sx = overlay.width / vw;
    const sy = overlay.height / vh;

    if (corners && hasDoc) {
      const mapped = corners.map(([x, y]) => [x * sx, y * sy]);

      // Dark overlay outside document
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
      ctx.fillRect(0, 0, overlay.width, overlay.height);
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.moveTo(mapped[0][0], mapped[0][1]);
      for (let i = 1; i < mapped.length; i++) ctx.lineTo(mapped[i][0], mapped[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Edge highlight
      ctx.strokeStyle = "hsl(192, 75%, 50%)";
      ctx.lineWidth = 3 * (window.devicePixelRatio || 1);
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(mapped[0][0], mapped[0][1]);
      for (let i = 1; i < mapped.length; i++) ctx.lineTo(mapped[i][0], mapped[i][1]);
      ctx.closePath();
      ctx.stroke();

      // Corner dots
      ctx.fillStyle = "hsl(192, 75%, 60%)";
      mapped.forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x, y, 7 * (window.devicePixelRatio || 1), 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      // No document — show guide frame
      const pad = 0.1;
      const x1 = overlay.width * pad;
      const y1 = overlay.height * pad;
      const x2 = overlay.width * (1 - pad);
      const y2 = overlay.height * (1 - pad);
      const r = 16 * (window.devicePixelRatio || 1);

      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 2 * (window.devicePixelRatio || 1);
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.roundRect(x1, y1, x2 - x1, y2 - y1, r);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  const capture = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(video, 0, 0);

    cancelAnimationFrame(animRef.current);
    stopCamera();

    const corners = cornersRef.current;
    const mod = cvModRef.current;

    if (corners && mod && cvReadyRef.current) {
      const aspectRatio = 8.5 / 11;
      const outH = 1400;
      const outW = Math.round(outH * aspectRatio);

      try {
        const warped = await mod.warpDocument(canvas, corners, outW, outH);

        // Enhance for OMR: adaptive threshold
        const wCtx = warped.getContext("2d")!;
        const imgData = wCtx.getImageData(0, 0, outW, outH);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const val = gray > 160 ? 255 : gray < 80 ? 0 : Math.round((gray - 80) * (255 / 80));
          d[i] = val;
          d[i + 1] = val;
          d[i + 2] = val;
        }
        wCtx.putImageData(imgData, 0, 0);

        finishCapture(warped);
      } catch {
        finishCapture(canvas);
      }
    } else {
      finishCapture(canvas);
    }
  }, []);

  function finishCapture(resultCanvas: HTMLCanvasElement) {
    const dataUrl = resultCanvas.toDataURL("image/jpeg", 0.92);
    setCaptured(dataUrl);
    resultCanvas.toBlob(
      (blob) => { if (blob) setCapturedBlob(blob); },
      "image/jpeg",
      0.92
    );
  }

  function retake() {
    setCaptured(null);
    setCapturedBlob(null);
    cornersRef.current = null;
    setDetected(false);
    startCamera();
  }

  function confirm() {
    if (!capturedBlob) return;
    const file = new File([capturedBlob], "scan.jpg", { type: "image/jpeg" });
    onCapture(file);
  }

  if (error) {
    return (
      <div className="fixed inset-0 z-[100] bg-background flex items-center justify-center p-6">
        <div className="text-center space-y-4 max-w-sm">
          <p className="text-destructive font-medium">{error}</p>
          <button onClick={onClose} className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium">
            Go Back
          </button>
        </div>
      </div>
    );
  }

  // Post-capture review
  if (captured) {
    return (
      <div className="fixed inset-0 z-[100] bg-foreground/95 flex flex-col">
        <div className="flex-1 flex items-center justify-center p-4">
          <img src={captured} alt="Scanned document" className="max-w-full max-h-[75vh] rounded-2xl shadow-2xl" />
        </div>
        <div className="p-6 flex justify-center gap-4">
          <button
            onClick={retake}
            disabled={loading}
            className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-secondary text-secondary-foreground font-medium text-sm
                       hover:bg-secondary/80 active:scale-[0.97] transition-all disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            Retake
          </button>
          <button
            onClick={confirm}
            disabled={loading}
            className="flex items-center gap-2 px-8 py-3 rounded-2xl bg-primary text-primary-foreground font-semibold text-sm
                       hover:bg-primary/90 active:scale-[0.97] transition-all shadow-lg disabled:opacity-50"
          >
            {loading ? (
              "Processing…"
            ) : (
              <>
                <Check className="w-4 h-4" />
                Use This Scan
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // Camera view
  return (
    <div className="fixed inset-0 z-[100] bg-foreground/95 flex flex-col">
      {/* Top bar */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between p-4">
        <button
          onClick={() => { stopCamera(); cancelAnimationFrame(animRef.current); onClose(); }}
          className="w-10 h-10 rounded-full bg-foreground/30 backdrop-blur-sm flex items-center justify-center
                     text-background hover:bg-foreground/50 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2">
          {cvLoading && (
            <span className="text-xs text-background/60 bg-foreground/20 px-3 py-1 rounded-full backdrop-blur-sm">
              Loading scanner…
            </span>
          )}
          {hasFlash && (
            <button
              onClick={toggleFlash}
              className="w-10 h-10 rounded-full bg-foreground/30 backdrop-blur-sm flex items-center justify-center
                         text-background hover:bg-foreground/50 transition-colors"
            >
              {flashOn ? <Zap className="w-5 h-5" /> : <ZapOff className="w-5 h-5" />}
            </button>
          )}
        </div>
      </div>

      {/* Camera feed */}
      <div className="flex-1 relative overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover"
        />
        <canvas
          ref={overlayRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>

      {/* Bottom controls */}
      {ready && (
        <div className="absolute bottom-8 left-0 right-0 flex flex-col items-center gap-3">
          <p className="text-background/70 text-xs font-medium tracking-wide">
            {detected ? "Document detected — tap to scan" : "Position document in frame"}
          </p>
          <button
            onClick={capture}
            disabled={loading || cvLoading}
            className="relative w-[72px] h-[72px] rounded-full flex items-center justify-center
                       active:scale-90 transition-transform disabled:opacity-50"
          >
            <span className="absolute inset-0 rounded-full border-[3px] border-background/90" />
            <span className="w-[58px] h-[58px] rounded-full bg-background/90 hover:bg-background transition-colors" />
            {detected && (
              <span className="absolute inset-0 rounded-full border-2 border-primary/50 animate-pulse-ring" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}
