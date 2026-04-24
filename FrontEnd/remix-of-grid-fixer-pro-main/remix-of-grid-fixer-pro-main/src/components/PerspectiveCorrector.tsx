import { useState, useRef, useEffect, useCallback } from "react";
import { perspectiveWarp, autoDetectCorners } from "@/utils/perspective";
import { Loader2, RotateCcw, Check, Move } from "lucide-react";

type Point = [number, number];

interface PerspectiveCorrectorProps {
  file: File;
  onCorrected: (correctedFile: File) => void;
  onSkip: () => void;
}

export default function PerspectiveCorrector({
  file,
  onCorrected,
  onSkip,
}: PerspectiveCorrectorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [corners, setCorners] = useState<Point[]>([]);
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 });
  const [scale, setScale] = useState(1);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);

  const CORNER_LABELS = ["TL", "TR", "BR", "BL"];
  const CORNER_COLORS = [
    "hsl(0, 85%, 60%)",
    "hsl(30, 90%, 55%)",
    "hsl(200, 85%, 55%)",
    "hsl(145, 80%, 45%)",
  ];

  // Load image onto hidden source canvas and auto-detect corners
  useEffect(() => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      const srcCanvas = document.createElement("canvas");
      srcCanvas.width = img.naturalWidth;
      srcCanvas.height = img.naturalHeight;
      const ctx = srcCanvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      sourceCanvasRef.current = srcCanvas;

      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });

      // Auto-detect
      const detected = autoDetectCorners(srcCanvas);
      setCorners(detected);
      setLoading(false);

      URL.revokeObjectURL(url);
    };

    img.src = url;
  }, [file]);

  // Compute display scale
  useEffect(() => {
    if (!containerRef.current || imgSize.w === 0) return;

    const update = () => {
      const containerW = containerRef.current!.clientWidth;
      const maxH = window.innerHeight * 0.65;
      const s = Math.min(containerW / imgSize.w, maxH / imgSize.h, 1);
      setScale(s);
    };

    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [imgSize]);

  // Draw preview
  useEffect(() => {
    const canvas = canvasRef.current;
    const src = sourceCanvasRef.current;
    if (!canvas || !src || corners.length < 4) return;

    const displayW = Math.round(imgSize.w * scale);
    const displayH = Math.round(imgSize.h * scale);
    canvas.width = displayW;
    canvas.height = displayH;

    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(src, 0, 0, displayW, displayH);

    // Draw quadrilateral
    ctx.beginPath();
    corners.forEach(([x, y], i) => {
      const dx = x * scale;
      const dy = y * scale;
      if (i === 0) ctx.moveTo(dx, dy);
      else ctx.lineTo(dx, dy);
    });
    ctx.closePath();
    ctx.strokeStyle = "hsl(145, 90%, 55%)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Fill with semi-transparent overlay outside the quad
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(0, 0, displayW, displayH);
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    corners.forEach(([x, y], i) => {
      const dx = x * scale;
      const dy = y * scale;
      if (i === 0) ctx.moveTo(dx, dy);
      else ctx.lineTo(dx, dy);
    });
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Draw corner handles
    corners.forEach(([x, y], i) => {
      const dx = x * scale;
      const dy = y * scale;

      // Outer glow
      ctx.beginPath();
      ctx.arc(dx, dy, 14, 0, Math.PI * 2);
      ctx.fillStyle = CORNER_COLORS[i] + "33";
      ctx.fill();

      // Circle
      ctx.beginPath();
      ctx.arc(dx, dy, 10, 0, Math.PI * 2);
      ctx.fillStyle = CORNER_COLORS[i];
      ctx.fill();
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Label
      ctx.fillStyle = "white";
      ctx.font = "bold 10px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(CORNER_LABELS[i], dx, dy);
    });
  }, [corners, scale, imgSize]);

  // Pointer handlers
  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      // Find closest corner within 30px
      let closest = -1;
      let minDist = 30;
      corners.forEach(([x, y], i) => {
        const dist = Math.hypot(x * scale - mx, y * scale - my);
        if (dist < minDist) {
          minDist = dist;
          closest = i;
        }
      });

      if (closest >= 0) {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        setDragging(closest);
      }
    },
    [corners, scale]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (dragging === null) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const mx = (e.clientX - rect.left) / scale;
      const my = (e.clientY - rect.top) / scale;

      // Clamp to image bounds
      const cx = Math.max(0, Math.min(imgSize.w, mx));
      const cy = Math.max(0, Math.min(imgSize.h, my));

      setCorners((prev) => {
        const next = [...prev] as Point[];
        next[dragging] = [Math.round(cx), Math.round(cy)];
        return next;
      });
    },
    [dragging, scale, imgSize]
  );

  const handlePointerUp = useCallback(() => {
    setDragging(null);
  }, []);

  // Reset to auto-detected
  function handleReset() {
    if (sourceCanvasRef.current) {
      setCorners(autoDetectCorners(sourceCanvasRef.current));
    }
  }

  // Apply warp and send corrected file
  async function handleApply() {
    const src = sourceCanvasRef.current;
    if (!src || corners.length < 4) return;

    setApplying(true);

    // Use requestAnimationFrame to let UI update
    await new Promise((r) => requestAnimationFrame(r));

    try {
      // Compute output dimensions from the largest edge + safe margin
      const topW = Math.hypot(
        corners[1][0] - corners[0][0],
        corners[1][1] - corners[0][1]
      );
      const bottomW = Math.hypot(
        corners[2][0] - corners[3][0],
        corners[2][1] - corners[3][1]
      );
      const leftH = Math.hypot(
        corners[3][0] - corners[0][0],
        corners[3][1] - corners[0][1]
      );
      const rightH = Math.hypot(
        corners[2][0] - corners[1][0],
        corners[2][1] - corners[1][1]
      );

      // Add 2% padding to output so edge content isn't clipped
      const rawW = Math.max(topW, bottomW);
      const rawH = Math.max(leftH, rightH);
      const outW = Math.round(rawW * 1.02);
      const outH = Math.round(rawH * 1.02);

      const warped = perspectiveWarp(src, corners, outW, outH);

      // Convert to blob
      const blob = await new Promise<Blob>((resolve) => {
        warped.toBlob(
          (b) => resolve(b!),
          "image/jpeg",
          0.92
        );
      });

      const correctedFile = new File([blob], "corrected.jpg", {
        type: "image/jpeg",
      });
      onCorrected(correctedFile);
    } catch {
      // If warp fails, skip
      onSkip();
    } finally {
      setApplying(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Analyzing image…</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="text-center space-y-1">
        <h2
          className="text-xl font-bold text-foreground tracking-tight"
          style={{ lineHeight: "1.15" }}
        >
          Straighten Your Sheet
        </h2>
        <p
          className="text-muted-foreground text-sm max-w-md mx-auto"
          style={{ textWrap: "pretty" as never }}
        >
          Drag the corner handles to align with the sheet edges. The image will
          be perspective-corrected before grading.
        </p>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          onClick={onSkip}
          className="px-4 py-2 text-sm rounded-lg border border-border text-foreground
                     hover:bg-accent active:scale-[0.97] transition-all"
        >
          Skip →
        </button>

        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Move className="w-3.5 h-3.5" />
          Drag corners to match sheet edges
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleReset}
            className="px-4 py-2 text-sm rounded-lg border border-border text-foreground
                       hover:bg-accent active:scale-[0.97] transition-all flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            onClick={handleApply}
            disabled={applying}
            className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium
                       hover:bg-primary/90 active:scale-[0.97] transition-all disabled:opacity-50
                       flex items-center gap-2"
          >
            {applying ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            {applying ? "Warping…" : "Apply & Continue"}
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        className="relative flex justify-center rounded-xl border border-border bg-black overflow-hidden"
        style={{ maxHeight: "70vh" }}
      >
        <canvas
          ref={canvasRef}
          className="block cursor-crosshair select-none"
          style={{ touchAction: "none" }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      </div>

      {/* Corner legend */}
      <div className="flex justify-center gap-4 text-xs text-muted-foreground">
        {CORNER_LABELS.map((label, i) => (
          <span key={label} className="flex items-center gap-1.5">
            <span
              className="inline-block w-3 h-3 rounded-full"
              style={{ backgroundColor: CORNER_COLORS[i] }}
            />
            {label === "TL" ? "Top-Left" : label === "TR" ? "Top-Right" : label === "BR" ? "Bottom-Right" : "Bottom-Left"}
          </span>
        ))}
      </div>
    </div>
  );
}
