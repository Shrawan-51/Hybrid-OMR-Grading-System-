interface ScoreBoardProps {
  data: {
    template: string;
    marks: number;
    max_marks: number;
    percentage: number;
    correct: number;
    wrong: number;
    blank: number;
  };
}

export default function ScoreBoard({ data }: ScoreBoardProps) {
  const pct = data.percentage;
  const barColor =
    pct >= 70 ? "bg-green-500" : pct >= 40 ? "bg-yellow-400" : "bg-red-500";

  return (
    <div className="rounded-xl border border-border bg-card p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-foreground">Score Summary</h3>
        <span className="text-xs px-2.5 py-1 rounded-full bg-accent text-accent-foreground font-medium">
          {data.template}
        </span>
      </div>

      {/* Big score */}
      <div className="text-center">
        <span className="text-5xl font-bold text-foreground tabular-nums">{data.marks}</span>
        <span className="text-lg text-muted-foreground ml-1">/ {data.max_marks}</span>
        <p className={`text-lg font-semibold mt-1 ${barColor.replace("bg-", "text-")}`}>
          {pct}%
        </p>
      </div>

      {/* Progress bar */}
      <div className="h-2.5 rounded-full bg-secondary overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${barColor}`}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Correct", value: data.correct, color: "text-green-600" },
          { label: "Wrong", value: data.wrong, color: "text-red-500" },
          { label: "Blank", value: data.blank, color: "text-muted-foreground" },
        ].map(({ label, value, color }) => (
          <div key={label} className="text-center">
            <p className={`text-xl font-bold tabular-nums ${color}`}>{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
