import { useRef, useState } from "react";
import { Upload, FileText } from "lucide-react";

interface UploadZoneProps {
  onFile: (file: File) => void;
  loading: boolean;
  triggerId?: string;
}

export default function UploadZone({ onFile, loading, triggerId }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDrag(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) onFile(file);
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer
                  transition-all duration-200
                  ${drag
                    ? "border-primary bg-accent scale-[1.01]"
                    : "border-border bg-card hover:border-primary/40 hover:bg-accent/30"}`}
    >
      <input
        ref={inputRef}
        id={triggerId}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        className="hidden"
        onChange={handleChange}
      />

      <div className="flex flex-col items-center gap-3">
        <div className="w-14 h-14 rounded-2xl bg-accent flex items-center justify-center">
          {drag ? (
            <FileText className="w-7 h-7 text-accent-foreground" />
          ) : (
            <Upload className="w-7 h-7 text-accent-foreground" />
          )}
        </div>

        <div>
          <p className="text-foreground font-semibold">
            Drop your OMR sheet here
          </p>
          <p className="text-muted-foreground text-sm mt-1">
            Supports PDF, JPG, PNG — single or multi-page
          </p>
        </div>

        <button
          disabled={loading}
          className="mt-1 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-medium
                     hover:bg-primary/90 active:scale-[0.97] transition-all disabled:opacity-50"
        >
          {loading ? "Processing…" : "Browse Files"}
        </button>
      </div>
    </div>
  );
}
