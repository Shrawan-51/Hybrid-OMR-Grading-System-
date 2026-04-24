import { useState, useRef } from "react";
import { gradeFile } from "@/utils/api";
import UploadZone from "@/components/UploadZone";
import ScannerSpinner from "@/components/ScannerSpinner";
import DocumentScanner from "@/components/DocumentScanner";
import { Camera, Upload, Zap, Layers, Target, Info, FileSearch, ClipboardCheck, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";

interface HomeProps {
  onGraded: (res: Record<string, unknown>) => void;
}

export default function Home({ onGraded }: HomeProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoAlign, setAutoAlign] = useState(true);
  const [showScanner, setShowScanner] = useState(false);
  const [showModeDialog, setShowModeDialog] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    try {
      setLoading(true);
      setError(null);
      const res = await gradeFile(file, autoAlign, true);
      onGraded(res);
    } catch (e: unknown) {
      if (e instanceof Error) {
        const msg = e.message.toLowerCase();
        if (msg.includes("alignment")) {
          setError("Image alignment failed. Try a clearer photo or disable auto-align.");
        } else if (msg.includes("decode") || msg.includes("invalid image")) {
          setError("Could not read image. Please upload a valid JPG, PNG, or PDF.");
        } else {
          setError(`Grading failed. Please try again. (${e.message})`);
        }
      } else {
        setError("Something went wrong");
      }
    } finally {
      setLoading(false);
    }
  }

  function handleUploadClick() {
    setShowModeDialog(true);
  }

  function handleModeSelect(mode: "detect" | "evaluate") {
    setShowModeDialog(false);
    if (mode === "detect") {
      fileInputRef.current?.click();
    } else {
      fileInputRef.current?.click();
    }
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    if (e.target) e.target.value = "";
  }

  if (showScanner) {
    return (
      <DocumentScanner
        onCapture={(file) => {
          setShowScanner(false);
          handleFile(file);
        }}
        onClose={() => setShowScanner(false)}
        loading={loading}
      />
    );
  }

  const features = [
    { icon: Zap, title: "Instant Grading", desc: "Results in seconds" },
    { icon: Target, title: "Auto Alignment", desc: "Smart perspective fix" },
    { icon: Layers, title: "Multi-Sheet", desc: "Batch processing" },
  ];

  return (
    <div className="max-w-lg mx-auto space-y-10">
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        className="hidden"
        onChange={handleFileSelected}
      />

      {/* Hero */}
      <div className="text-center space-y-5 pt-4">
        <div className="mx-auto w-20 h-20 rounded-2xl overflow-hidden shadow-xl border-2 border-border bg-card">
          <img
            src="/omr-icon.webp"
            alt="OMR-RANK Logo"
            className="w-full h-full object-cover"
            style={{ objectPosition: "center 10%" }}
          />
        </div>
        <div>
          <h1 className="text-4xl font-black text-foreground tracking-tight sm:text-5xl">
            OMR-RANK
          </h1>
          <p className="text-muted-foreground text-base mt-2 max-w-sm mx-auto leading-relaxed">
            Grade your OMR sheets instantly. Upload a scan or use your camera for live detection.
          </p>
        </div>
      </div>

      {/* Feature highlights */}
      <div className="grid grid-cols-3 gap-3">
        {features.map((f) => (
          <div
            key={f.title}
            className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-card border border-border
                       hover:border-primary/30 hover:shadow-sm transition-all text-center"
          >
            <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center">
              <f.icon className="w-5 h-5 text-accent-foreground" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{f.title}</p>
              <p className="text-xs text-muted-foreground">{f.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={handleUploadClick}
          className="flex flex-col items-center gap-3 p-6 rounded-2xl bg-card border border-border
                     hover:border-primary/40 hover:shadow-md active:scale-[0.98] transition-all group"
        >
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center
                          group-hover:bg-primary/15 transition-colors">
            <Upload className="w-7 h-7 text-primary" />
          </div>
          <div>
            <p className="font-semibold text-foreground">Upload File</p>
            <p className="text-xs text-muted-foreground">PDF, JPG, PNG</p>
          </div>
        </button>

        <button
          onClick={() => setShowScanner(true)}
          className="flex flex-col items-center gap-3 p-6 rounded-2xl bg-primary text-primary-foreground
                     hover:bg-primary/90 active:scale-[0.98] transition-all shadow-lg group"
        >
          <div className="w-14 h-14 rounded-2xl bg-primary-foreground/15 flex items-center justify-center">
            <Camera className="w-7 h-7" />
          </div>
          <div>
            <p className="font-semibold">Scan Document</p>
            <p className="text-xs opacity-80">Live edge detection</p>
          </div>
        </button>
      </div>


      {/* Auto-align toggle */}
      <div className="flex items-center justify-between p-4 rounded-2xl bg-card border border-border">
        <div className="flex items-center gap-3">
          <div>
            <p className="text-sm font-semibold text-foreground">Auto-align image</p>
            <p className="text-xs text-muted-foreground">Corrects rotation & perspective for phone photos</p>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Info className="w-4 h-4 text-muted-foreground cursor-help" />
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-[200px] text-xs">
              Enable for phone photos. Disable for clean scanner images.
            </TooltipContent>
          </Tooltip>
        </div>
        <Switch checked={autoAlign} onCheckedChange={setAutoAlign} />
      </div>

      {/* Error */}
      {error && (
        <div className="px-4 py-3 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-sm text-center">
          ⚠️ {error}
        </div>
      )}

      {/* Loading */}
      {loading && <ScannerSpinner />}

      {/* Mode selection dialog */}
      {showModeDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-sm p-4"
          onClick={() => setShowModeDialog(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-foreground">Choose Mode</h3>
              <button
                onClick={() => setShowModeDialog(false)}
                className="w-8 h-8 rounded-full bg-accent flex items-center justify-center hover:bg-accent/80 transition-colors"
              >
                <X className="w-4 h-4 text-accent-foreground" />
              </button>
            </div>
            <p className="text-sm text-muted-foreground">What would you like to do with this sheet?</p>

            <div className="grid grid-cols-1 gap-3">
              <button
                onClick={() => handleModeSelect("detect")}
                className="flex items-center gap-4 p-4 rounded-xl bg-accent/50 border border-border
                           hover:border-primary/40 hover:bg-accent active:scale-[0.98] transition-all text-left group"
              >
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0
                                group-hover:bg-primary/15 transition-colors">
                  <FileSearch className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">Answer Detection</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Detect and extract filled answers from the OMR sheet</p>
                </div>
              </button>

              <button
                onClick={() => handleModeSelect("evaluate")}
                className="flex items-center gap-4 p-4 rounded-xl bg-accent/50 border border-border
                           hover:border-primary/40 hover:bg-accent active:scale-[0.98] transition-all text-left group"
              >
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0
                                group-hover:bg-primary/15 transition-colors">
                  <ClipboardCheck className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">Evaluate OMR</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Grade against an answer key and get scores</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
