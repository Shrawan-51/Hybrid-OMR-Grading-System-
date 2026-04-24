import { useRef, useEffect, useState, useCallback } from "react";

const NUM_COLS = 4;
const NUM_ROWS = 45;

interface GridOverlayProps {
  onCapture: (file: File) => void;
  loading: boolean;
}

export default function GridOverlay({ onCapture, loading }: GridOverlayProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, []);

  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 960 } }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setReady(true);
      }
    } catch (e) {
      console.error("Camera error:", e);
      setError("Could not access camera. Please allow camera permissions.");
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach(t => t.stop());
  }

  const capture = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], "capture.jpg", { type: "image/jpeg" });
      stopCamera();
      onCapture(file);
    }, "image/jpeg", 0.95);
  }, [onCapture]);

  if (error) {
    return (
      <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center">
        <p className="text-destructive font-medium">{error}</p>
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl overflow-hidden bg-black">
      <video
        ref={videoRef}
        playsInline
        muted
        className="w-full block"
        style={{ maxHeight: "70vh" }}
      />

      {ready && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {/* Outer border */}
          <rect
            x="5" y="5" width="90" height="90"
            fill="none" stroke="hsl(0, 72%, 51%)" strokeWidth="0.4" strokeDasharray="1.5,1"
          />

          {/* Column lines */}
          {Array.from({ length: NUM_COLS - 1 }).map((_, i) => {
            const x = 5 + (90 / NUM_COLS) * (i + 1);
            return (
              <line
                key={`col-${i}`}
                x1={x} y1={5} x2={x} y2={95}
                stroke="hsl(210, 100%, 60%)" strokeWidth="0.2" strokeDasharray="0.8,0.8"
              />
            );
          })}

          {/* Row lines every 5 rows */}
          {Array.from({ length: NUM_ROWS }).map((_, i) => {
            if (i % 5 !== 0) return null;
            const y = 5 + (90 / NUM_ROWS) * i;
            return (
              <line
                key={`row-${i}`}
                x1={5} y1={y} x2={95} y2={y}
                stroke="hsl(210, 100%, 60%)" strokeWidth="0.15" strokeDasharray="0.6,0.8"
              />
            );
          })}

          {/* Corner markers */}
          {[
            [5, 5], [95, 5], [5, 95], [95, 95]
          ].map(([cx, cy], i) => (
            <circle
              key={`corner-${i}`}
              cx={cx} cy={cy} r="1.8"
              fill="none" stroke="hsl(0, 72%, 51%)" strokeWidth="0.4"
            />
          ))}

          <text
            x="50" y="3"
            textAnchor="middle"
            fill="hsl(0, 72%, 51%)"
            fontSize="2"
            fontWeight="bold"
          >
            Align sheet corners to red circles
          </text>
        </svg>
      )}

      <canvas ref={canvasRef} className="hidden" />

      {ready && (
        <div className="absolute bottom-6 left-0 right-0 flex justify-center">
          <button
            onClick={capture}
            disabled={loading}
            className="w-16 h-16 rounded-full bg-white/90 backdrop-blur border-4 border-primary
                       flex items-center justify-center hover:bg-white active:scale-95
                       transition-all shadow-lg disabled:opacity-50"
          >
            <span className="text-2xl">📸</span>
          </button>
        </div>
      )}
    </div>
  );
}
