interface QuestionResult {
  q: number;
  ans: string;
  conf: number;
  note?: string;
}

interface ScoredQuestion {
  q: number;
  status: string;
}

interface SheetCardProps {
  pageKey: string;
  questions: QuestionResult[];
  scored?: ScoredQuestion[];
}

const STATUS_COLOR: Record<string, string> = {
  correct: "bg-green-500 text-white",
  wrong: "bg-red-500 text-white",
  blank: "bg-muted text-muted-foreground",
  default: "bg-primary/10 text-primary",
};

export default function SheetCard({ pageKey, questions, scored }: SheetCardProps) {
  const scoredMap: Record<number, ScoredQuestion> = {};
  scored?.forEach((s) => {
    scoredMap[s.q] = s;
  });

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold text-foreground mb-4">
        Answer Grid — {pageKey.replace("_", " ").toUpperCase()}
      </h3>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-1.5">
        {questions.map((r) => {
          const s = scoredMap[r.q];
          const status = s?.status || "default";
          const color = STATUS_COLOR[status] || STATUS_COLOR.default;
          const label = r.ans === "BLANK" ? "–" : r.ans;

          return (
            <div key={r.q} className="flex flex-col items-center gap-0.5">
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {r.q}
              </span>
              <span
                className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold ${color}`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 mt-4 pt-3 border-t border-border">
        {Object.entries({
          Correct: STATUS_COLOR.correct,
          Wrong: STATUS_COLOR.wrong,
          Blank: STATUS_COLOR.blank,
          Detected: STATUS_COLOR.default,
        }).map(([label, cls]) => (
          <div key={label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={`w-3 h-3 rounded-sm ${cls}`} />
            {label}
          </div>
        ))}
      </div>
    </div>
  );
}
