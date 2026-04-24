import { useState } from "react";
import SheetCard from "@/components/SheetCard";
import ScoreBoard from "@/components/ScoreBoard";
import { Key, Eye, X } from "lucide-react";
import { type PageResult, type ScoredResults } from "@/utils/scoring";

interface ResultsProps {
  results: Record<string, PageResult>;
  scored: ScoredResults | null;
  onAddKey: () => void;
}

export default function Results({ results, scored, onAddKey }: ResultsProps) {
  const pages = Object.keys(results);
  const [activeTab, setActiveTab] = useState(pages[0]);
  const [showOverlay, setShowOverlay] = useState(false);

  if (!activeTab || !results[activeTab]) return null;
  const current = results[activeTab];
  const currentScored = scored?.[activeTab];
  const overlayB64 = current.overlay_b64;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="text-xl font-bold text-foreground">
          Grading Results — {pages.length} sheet{pages.length > 1 ? "s" : ""}
        </h2>
        <div className="flex items-center gap-2">
          {overlayB64 && (
            <button
              onClick={() => setShowOverlay(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-accent text-accent-foreground text-sm
                         font-medium hover:bg-accent/80 active:scale-[0.97] transition-all border border-border"
            >
              <Eye className="w-4 h-4" />
              View Overlay
            </button>
          )}
          <button
            onClick={onAddKey}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm
                       font-medium hover:bg-primary/90 active:scale-[0.97] transition-all"
          >
            <Key className="w-4 h-4" />
            Add Answer Key
          </button>
        </div>
      </div>

      {/* Page tabs */}
      {pages.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {pages.map((p) => (
            <button
              key={p}
              onClick={() => setActiveTab(p)}
              className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap transition-all active:scale-[0.97]
                ${activeTab === p
                  ? "bg-primary text-primary-foreground"
                  : "bg-card border border-border text-foreground hover:bg-accent"}`}
            >
              {p.replace("_", " ").toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {/* Summary bar */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Answered", value: current.summary.answered, color: "text-green-600" },
          { label: "Blank", value: current.summary.blank, color: "text-muted-foreground" },
          {
            label: "Avg Conf",
            value: isNaN(current.summary.avg_conf) || current.summary.avg_conf == null
              ? "N/A"
              : (current.summary.avg_conf * 100).toFixed(1) + "%",
            color: "text-primary",
          },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-xl bg-card border border-border p-4 text-center">
            <p className={`text-xl font-bold tabular-nums ${color}`}>{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      {/* Scored results */}
      {currentScored && (
        <ScoreBoard data={currentScored as ScoreBoardType["data"]} />
      )}

      {/* Question grid */}
      <div className="space-y-6">
        <SheetCard
          pageKey={activeTab}
          questions={current.questions}
          scored={(currentScored as { questions?: Array<{ q: number; status: string }> })?.questions}
        />
      </div>

      {/* Overlay modal */}
      {showOverlay && overlayB64 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-sm p-4"
          onClick={() => setShowOverlay(false)}
        >
          <div
            className="relative max-w-2xl w-full max-h-[85vh] rounded-2xl bg-card border border-border shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-border">
              <h3 className="text-sm font-semibold text-foreground">Grading Overlay</h3>
              <button
                onClick={() => setShowOverlay(false)}
                className="w-8 h-8 rounded-full bg-accent flex items-center justify-center hover:bg-accent/80 transition-colors"
              >
                <X className="w-4 h-4 text-accent-foreground" />
              </button>
            </div>
            <div className="p-4 overflow-auto max-h-[calc(85vh-60px)]">
              <img
                src={`data:image/png;base64,${overlayB64}`}
                alt="Grading overlay"
                className="w-full rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type ScoreBoardType = { data: { template: string; marks: number; max_marks: number; percentage: number; correct: number; wrong: number; blank: number } };
