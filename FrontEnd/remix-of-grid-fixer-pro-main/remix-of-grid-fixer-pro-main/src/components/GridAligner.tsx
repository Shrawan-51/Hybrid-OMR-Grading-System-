import { useState, useRef, useEffect, useCallback } from "react";
import { gradeAligned } from "@/utils/api";
import { Loader2, CheckCircle2 } from "lucide-react";

interface GridAlignerProps {
  imgB64: string;
  imgW: number;
  imgH: number;
  initialColX: number[][];
  initialRowY: number[];
  onGraded: (results: Record<string, unknown>) => void;
  onBack: () => void;
}

interface GradedQuestion {
  q: number;
  ans: string;
  conf: number;
  note?: string;
}

/**
 * Per-column skew model:
 *   colX[blockIdx][bubbleIdx]  — the center x for each bubble column
 *   colTopDelta[blockIdx]      — additional x offset applied at the top row
 *   colBottomDelta[blockIdx]   — additional x offset applied at the bottom row
 *
 * Actual x at row index i:
 *   t = i / (rowCount - 1)
 *   effectiveX[blockIdx][bubbleIdx][i] = colX[blockIdx][bubbleIdx]
 *                                        + lerp(colTopDelta[blockIdx], colBottomDelta[blockIdx], t)
 */
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/** Convert answer letter(s) to 0-based column indices within a block */
function answerToColIndices(ans: string): number[] {
  return ans
    .toUpperCase()
    .split("")
    .filter((c) => c >= "A" && c <= "Z")
    .map((c) => c.charCodeAt(0) - 65); // A→0, B→1, C→2 …
}

export default function GridAligner({
  imgB64,
  imgW,
  imgH,
  initialColX,
  initialRowY,
  onGraded,
  onBack,
}: GridAlignerProps) {
  const [colX, setColX] = useState<number[][]>(initialColX);
  const [rowY, setRowY] = useState<number[]>(initialRowY);
  // Per-block skew: delta at top and bottom of image (in image pixels)
  const [colTopDelta, setColTopDelta] = useState<number[]>(() => initialColX.map(() => 0));
  const [colBottomDelta, setColBottomDelta] = useState<number[]>(() => initialColX.map(() => 0));

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Grading results overlay
  const [gradedQuestions, setGradedQuestions] = useState<GradedQuestion[] | null>(null);
  const [gradedRaw, setGradedRaw] = useState<Record<string, unknown> | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [scale, setScale] = useState({ sx: 1, sy: 1, renderedW: 0, renderedH: 0 });

  type DragType =
    | "row"
    | "col"
    | "colTop"
    | "colBottom"
    | "rowGlobal"
    | "rowSpacingTop"
    | "rowSpacingBottom";

  const dragRef = useRef<{
    type: DragType;
    colIdx?: number;
    rowIdx?: number;
    startX: number;
    startY: number;
    origColX?: number[][];
    origRowY?: number[];
    origTopDeltas?: number[];
    origBottomDeltas?: number[];
  } | null>(null);

  const imgSrc = imgB64.startsWith("data:") ? imgB64 : `data:image/jpeg;base64,${imgB64}`;

  const updateScale = useCallback(() => {
    const img = imgRef.current;
    if (!img) return;
    const rw = img.clientWidth;
    const rh = img.clientHeight;
    if (rw > 0 && rh > 0) {
      setScale({ sx: rw / imgW, sy: rh / imgH, renderedW: rw, renderedH: rh });
    }
  }, [imgW, imgH]);

  useEffect(() => {
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, [updateScale]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent, type: DragType, index?: number) => {
      e.preventDefault();
      (e.target as Element).setPointerCapture(e.pointerId);
      
      const isRow = type === "row";
      
      dragRef.current = {
        type,
        colIdx: !isRow ? index : undefined,
        rowIdx: isRow ? index : undefined,
        startX: e.clientX,
        startY: e.clientY,
        origColX: colX.map((c) => [...c]),
        origRowY: [...rowY],
        origTopDeltas: [...colTopDelta],
        origBottomDeltas: [...colBottomDelta],
      };
    },
    [colX, rowY, colTopDelta, colBottomDelta]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;

      const dx = (e.clientX - d.startX) / scale.sx;
      const dy = (e.clientY - d.startY) / scale.sy;

      if (d.type === "row" && d.rowIdx !== undefined && d.origRowY) {
        setRowY((prev) => {
          const next = [...prev];
          next[d.rowIdx!] = Math.round(Math.max(0, Math.min(imgH - 1, d.origRowY![d.rowIdx!] + dy)));
          return next;
        });
      } else if (d.type === "col" && d.colIdx !== undefined && d.origColX) {
        setColX((prev) => {
          const next = prev.map((c) => [...c]);
          const orig = d.origColX![d.colIdx!];
          next[d.colIdx!] = orig.map((v) => Math.round(v + dx));
          return next;
        });
      } else if (d.type === "colTop" && d.colIdx !== undefined && d.origTopDeltas) {
        setColTopDelta((prev) => {
          const next = [...prev];
          next[d.colIdx!] = Math.round(d.origTopDeltas![d.colIdx!] + dx);
          return next;
        });
      } else if (d.type === "colBottom" && d.colIdx !== undefined && d.origBottomDeltas) {
        setColBottomDelta((prev) => {
          const next = [...prev];
          next[d.colIdx!] = Math.round(d.origBottomDeltas![d.colIdx!] + dx);
          return next;
        });
      } else if (d.type === "rowGlobal" && d.origRowY) {
        setRowY(d.origRowY.map((v) => Math.round(v + dy)));
      } else if (d.type === "rowSpacingTop" && d.origRowY) {
        const orig = d.origRowY;
        const bottom = orig[orig.length - 1];
        const topOrig = orig[0];
        const newTop = topOrig + dy;
        const count = orig.length;
        if (count > 1) {
          const newSpacing = (bottom - newTop) / (count - 1);
          if (newSpacing > 2) {
            setRowY(Array.from({ length: count }, (_, i) => Math.round(newTop + i * newSpacing)));
          }
        }
      } else if (d.type === "rowSpacingBottom" && d.origRowY) {
        const orig = d.origRowY;
        const top = orig[0];
        const bottomOrig = orig[orig.length - 1];
        const newBottom = bottomOrig + dy;
        const count = orig.length;
        if (count > 1) {
          const newSpacing = (newBottom - top) / (count - 1);
          if (newSpacing > 2) {
            setRowY(Array.from({ length: count }, (_, i) => Math.round(top + i * newSpacing)));
          }
        }
      }
    },
    [scale.sx, scale.sy]
  );

  const handlePointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  /** Compute the effective x positions for a column block at a given row index */
  function effectiveColXAt(blockIdx: number, rowIdx: number): number[] {
    const count = rowY.length;
    const t = count > 1 ? rowIdx / (count - 1) : 0;
    const offset = lerp(colTopDelta[blockIdx] ?? 0, colBottomDelta[blockIdx] ?? 0, t);
    return colX[blockIdx].map((x) => x + offset);
  }

  function buildApiColX(): number[][] {
    return colX.map((cols, blockIdx) => {
      const midOffset = lerp(colTopDelta[blockIdx] ?? 0, colBottomDelta[blockIdx] ?? 0, 0.5);
      return cols.map((x) => Math.round(x + midOffset));
    });
  }

  /**
   * Build a lookup: rowIndex → Set of {blockIdx, bubbleIdx} that are filled.
   * Each question maps to a row. We spread bubbles across all blocks per row.
   * Layout assumption: questions go row by row, and each row has one question
   * whose bubbles span block 0 columns (A,B,C,D...).
   * If blocks > 1, questions continue: block1 row 0, block1 row 1, etc.
   */
  function buildFilledSet(questions: GradedQuestion[]): Map<string, "single" | "multi"> {
    const filled = new Map<string, "single" | "multi">();
    if (!questions) return filled;

    const rowCount = rowY.length;
    const blockCount = colX.length;

    questions.forEach((q) => {
      const qIdx = q.q - 1; // 0-based question index
      // Which block and row does this question belong to?
      const blockIdx = Math.floor(qIdx / rowCount) % blockCount;
      const rowIdx = qIdx % rowCount;

      if (rowIdx >= rowY.length) return;
      if (!q.ans || q.ans === "-" || q.ans === "") return;

      const colIndices = answerToColIndices(q.ans);
      const isMulti = colIndices.length > 1;

      colIndices.forEach((bubbleIdx) => {
        if (bubbleIdx < colX[blockIdx]?.length) {
          const key = `${blockIdx}-${bubbleIdx}-${rowIdx}`;
          filled.set(key, isMulti ? "multi" : "single");
        }
      });
    });

    return filled;
  }

  async function handleRun() {
    try {
      setLoading(true);
      setError(null);
      setGradedQuestions(null);
      const result = await gradeAligned(imgB64, { colX: buildApiColX(), rowY });
      setGradedRaw(result);

      // Extract questions from the first page key
      const firstPage = Object.values(result as Record<string, unknown>)[0] as {
        questions?: GradedQuestion[];
      } | undefined;
      if (firstPage?.questions) {
        setGradedQuestions(firstPage.questions);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Grading failed");
    } finally {
      setLoading(false);
    }
  }

  function handleViewResults() {
    if (gradedRaw) onGraded(gradedRaw);
  }

  const { sx, sy, renderedW, renderedH } = scale;
  const rowCount = rowY.length;

  const filledSet = gradedQuestions ? buildFilledSet(gradedQuestions) : null;

  // Count multi-filled for summary badge
  const multiCount = filledSet
    ? Array.from(filledSet.values()).filter((v) => v === "multi").length / 1 // dedupe later
    : 0;
  // Actually count distinct questions with multi fills
  const multiQCount = gradedQuestions
    ? gradedQuestions.filter((q) => q.ans && answerToColIndices(q.ans).length > 1).length
    : 0;

  return (
    <div className="space-y-4">
      {/* Controls bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          onClick={onBack}
          className="px-4 py-2 text-sm rounded-lg border border-border text-foreground hover:bg-accent
                     active:scale-[0.97] transition-all"
        >
          ← Back
        </button>

        <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
          <span className="inline-block w-3 h-3 rounded-sm bg-purple-500" />
          Center shift
          <span className="inline-block w-3 h-3 rounded-sm bg-violet-400 ml-2" />
          Top edge
          <span className="inline-block w-3 h-3 rounded-sm bg-fuchsia-500 ml-2" />
          Bottom edge
          <span className="inline-block w-3 h-3 rounded-sm bg-blue-500 ml-2" />
          Global rows
          <span className="inline-block w-3 h-3 rounded-sm bg-amber-500 ml-2" />
          Single row
          {gradedQuestions && (
            <>
              <span className="inline-block w-3 h-3 rounded-full bg-green-500 ml-2" />
              Filled
              <span className="inline-block w-3 h-3 rounded-full bg-orange-500 ml-2" />
              Multi-filled
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {gradedQuestions && (
            <button
              onClick={handleViewResults}
              className="px-5 py-2.5 rounded-lg bg-green-600 text-white text-sm font-medium
                         hover:bg-green-500 active:scale-[0.97] transition-all flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              View Results
            </button>
          )}
          <button
            onClick={handleRun}
            disabled={loading}
            className="px-6 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-medium
                       hover:bg-primary/90 active:scale-[0.97] transition-all disabled:opacity-50
                       flex items-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? "Running…" : gradedQuestions ? "Re-run" : "Run Scoring Engine"}
          </button>
        </div>
      </div>

      {/* Multi-filled warning banner */}
      {gradedQuestions && multiQCount > 0 && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-600 dark:text-orange-400 text-sm">
          <span className="text-lg">⚠️</span>
          <div>
            <span className="font-semibold">{multiQCount} question{multiQCount > 1 ? "s" : ""} with multiple bubbles filled</span>
            <span className="text-orange-500/80 ml-2">— shown in orange on the grid below</span>
          </div>
        </div>
      )}

      {/* No multi-filled success banner */}
      {gradedQuestions && multiQCount === 0 && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-green-500/10 border border-green-500/30 text-green-600 dark:text-green-400 text-sm">
          <CheckCircle2 className="w-4 h-4" />
          <span>All questions detected cleanly — no multi-filled bubbles found</span>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
          {error}
        </div>
      )}

      {/* Image + overlay container */}
      <div
        ref={containerRef}
        className="relative overflow-auto rounded-xl border border-border bg-black"
        style={{ maxHeight: "80vh" }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <img
          ref={imgRef}
          src={imgSrc}
          alt="OMR Sheet crop"
          className="block w-full h-auto select-none"
          onLoad={updateScale}
          draggable={false}
        />

        {renderedW > 0 && (
          <svg
            width={renderedW}
            height={renderedH}
            className="absolute top-0 left-0 pointer-events-none"
            style={{ touchAction: "none" }}
          >
            {/* Row guide lines */}
            {rowY.map((y, i) => (
              <g key={`row-${i}`}>
                <line
                  x1={0}
                  y1={y * sy}
                  x2={renderedW}
                  y2={y * sy}
                  stroke="hsl(190, 100%, 50%)"
                  strokeWidth={0.5}
                  strokeOpacity={0.25}
                />
                <line
                  x1={18}
                  y1={y * sy}
                  x2={renderedW}
                  y2={y * sy}
                  stroke="#f59e0b"
                  strokeWidth={0.4}
                  strokeDasharray="3 6"
                  strokeOpacity={0.25}
                />
              </g>
            ))}

            {/* Skewed column guide lines */}
            {colX.map((cols, blockIdx) =>
              cols.map((_, bubbleIdx) => {
                const topEff = effectiveColXAt(blockIdx, 0);
                const botEff = effectiveColXAt(blockIdx, rowCount - 1);
                const x1 = topEff[bubbleIdx] * sx;
                const x2 = botEff[bubbleIdx] * sx;
                const y1 = (rowY[0] ?? 0) * sy;
                const y2 = (rowY[rowCount - 1] ?? renderedH / sy) * sy;
                return (
                  <line
                    key={`col-line-${blockIdx}-${bubbleIdx}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="hsl(190, 100%, 50%)"
                    strokeWidth={0.5}
                    strokeOpacity={0.3}
                  />
                );
              })
            )}

            {/* Bubble circles at every intersection */}
            {colX.map((cols, blockIdx) =>
              cols.map((_, bubbleIdx) =>
                rowY.map((y, rowIdx) => {
                  const effX = effectiveColXAt(blockIdx, rowIdx);
                  const cx = effX[bubbleIdx] * sx;
                  const cy = y * sy;

                  const bubbleR = (() => {
                    const colSpacings =
                      cols.length > 1
                        ? cols.slice(1).map((c, i) => Math.abs(c - cols[i]) * sx)
                        : [24];
                    const rowSpacings =
                      rowY.length > 1 ? [Math.abs(rowY[1] - rowY[0]) * sy] : [24];
                    const minGap = Math.min(...colSpacings, ...rowSpacings);
                    return Math.max(4, Math.min(minGap * 0.38, 14));
                  })();

                  const key = `${blockIdx}-${bubbleIdx}-${rowIdx}`;
                  const fillStatus = filledSet?.get(key);
                  const isFilled = !!fillStatus;
                  const isMulti = fillStatus === "multi";

                  if (isFilled) {
                    // Filled bubble — solid with glow ring
                    const fillColor = isMulti
                      ? "hsl(30, 100%, 55%)"   // orange for multi
                      : "hsl(142, 76%, 48%)";  // green for single
                    const glowColor = isMulti
                      ? "hsl(30, 100%, 55%)"
                      : "hsl(142, 76%, 48%)";

                    return (
                      <g key={`bubble-${blockIdx}-${bubbleIdx}-${rowIdx}`}>
                        {/* Outer glow ring */}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={bubbleR + 3}
                          fill="none"
                          stroke={glowColor}
                          strokeWidth={2}
                          strokeOpacity={0.4}
                        />
                        {/* Filled circle */}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={bubbleR}
                          fill={fillColor}
                          fillOpacity={0.75}
                          stroke={fillColor}
                          strokeWidth={1.5}
                        />
                        {/* Answer letter label */}
                        <text
                          x={cx}
                          y={cy + 1}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize={Math.max(6, bubbleR * 0.9)}
                          fill="white"
                          fontWeight="bold"
                          style={{ pointerEvents: "none", userSelect: "none" }}
                        >
                          {String.fromCharCode(65 + bubbleIdx)}
                        </text>
                      </g>
                    );
                  }

                  // Default unfilled bubble
                  return (
                    <g key={`bubble-${blockIdx}-${bubbleIdx}-${rowIdx}`}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={bubbleR}
                        fill="none"
                        stroke="hsl(145, 90%, 55%)"
                        strokeWidth={1.8}
                        strokeOpacity={0.85}
                      />
                      <circle cx={cx} cy={cy} r={2} fill="hsl(145, 90%, 55%)" fillOpacity={0.7} />
                    </g>
                  );
                })
              )
            )}
          </svg>
        )}

        {/* ── Column handles ── */}
        {renderedW > 0 &&
          colX.map((cols, blockIdx) => {
            const avgBaseX = cols.reduce((a, b) => a + b, 0) / cols.length;
            const midOffset = lerp(colTopDelta[blockIdx] ?? 0, colBottomDelta[blockIdx] ?? 0, 0.5);
            const centerX = (avgBaseX + midOffset) * sx;
            const centerY = renderedH / 2;

            const topOffset = colTopDelta[blockIdx] ?? 0;
            const topX = (avgBaseX + topOffset) * sx;
            const topY = (rowY[0] ?? 0) * sy;

            const botOffset = colBottomDelta[blockIdx] ?? 0;
            const botX = (avgBaseX + botOffset) * sx;
            const botY = (rowY[rowCount - 1] ?? renderedH / sy) * sy;

            return (
              <div key={`col-handles-${blockIdx}`}>
                {/* Center shift handle (purple) */}
                <div
                  onPointerDown={(e) => handlePointerDown(e, "col", blockIdx)}
                  className="absolute w-6 h-6 rounded-full bg-purple-500 border-2 border-white shadow-lg
                             cursor-ew-resize pointer-events-auto flex items-center justify-center
                             hover:bg-purple-400 active:scale-110 transition-transform"
                  style={{ left: centerX - 12, top: centerY - 12, touchAction: "none" }}
                  title={`Column block ${blockIdx + 1} — drag to shift entire block`}
                >
                  <span className="text-[9px] text-white font-bold">{blockIdx + 1}</span>
                </div>

                {/* Top-edge handle (violet) */}
                <div
                  onPointerDown={(e) => handlePointerDown(e, "colTop", blockIdx)}
                  className="absolute w-5 h-5 rounded-full bg-violet-400 border-2 border-white shadow-md
                             cursor-ew-resize pointer-events-auto flex items-center justify-center
                             hover:bg-violet-300 active:scale-110 transition-transform"
                  style={{ left: topX - 10, top: topY - 10, touchAction: "none" }}
                  title={`Column ${blockIdx + 1} top edge — drag to skew top`}
                >
                  <span className="text-[8px] text-white font-bold">▲</span>
                </div>

                {/* Bottom-edge handle (fuchsia) */}
                <div
                  onPointerDown={(e) => handlePointerDown(e, "colBottom", blockIdx)}
                  className="absolute w-5 h-5 rounded-full bg-fuchsia-500 border-2 border-white shadow-md
                             cursor-ew-resize pointer-events-auto flex items-center justify-center
                             hover:bg-fuchsia-400 active:scale-110 transition-transform"
                  style={{ left: botX - 10, top: botY - 10, touchAction: "none" }}
                  title={`Column ${blockIdx + 1} bottom edge — drag to skew bottom`}
                >
                  <span className="text-[8px] text-white font-bold">▼</span>
                </div>
              </div>
            );
          })}

        {/* Row global shift handle (blue) */}
        {renderedH > 0 && (
          <div
            onPointerDown={(e) => handlePointerDown(e, "rowGlobal")}
            className="absolute w-6 h-6 rounded-full bg-blue-500 border-2 border-white shadow-lg
                       cursor-ns-resize pointer-events-auto flex items-center justify-center
                       hover:bg-blue-400 active:scale-110 transition-transform"
            style={{ right: 4, top: renderedH / 2 - 12, touchAction: "none" }}
            title="Global row shift — drag up/down"
          >
            <span className="text-[9px] text-white font-bold">M</span>
          </div>
        )}

        {/* Row spacing handle — top anchor */}
        {renderedH > 0 && (
          <div
            onPointerDown={(e) => handlePointerDown(e, "rowSpacingTop")}
            className="absolute w-6 h-6 rounded-full bg-blue-400 border-2 border-white shadow-lg
                       cursor-ns-resize pointer-events-auto flex items-center justify-center
                       hover:bg-blue-300 active:scale-110 transition-transform"
            style={{ right: 4, top: (rowY[0] ?? 0) * sy - 12, touchAction: "none" }}
            title="Top spacing — drag to adjust (anchors bottom)"
          >
            <span className="text-[9px] text-white font-bold">T</span>
          </div>
        )}

        {/* Row spacing handle — bottom anchor */}
        {renderedH > 0 && (
          <div
            onPointerDown={(e) => handlePointerDown(e, "rowSpacingBottom")}
            className="absolute w-6 h-6 rounded-full bg-blue-400 border-2 border-white shadow-lg
                       cursor-ns-resize pointer-events-auto flex items-center justify-center
                       hover:bg-blue-300 active:scale-110 transition-transform"
            style={{ right: 4, top: (rowY[rowY.length - 1] ?? 0) * sy - 12, touchAction: "none" }}
            title="Bottom spacing — drag to adjust (anchors top)"
          >
            <span className="text-[9px] text-white font-bold">B</span>
          </div>
        )}

        {/* Per-row drag handles (left edge) */}
        {renderedH > 0 &&
          rowY.map((y, rIdx) => {
            const cy = y * sy;
            if (cy < 0 || cy > renderedH) return null;
            return (
              <div
                key={`rh-${rIdx}`}
                onPointerDown={(e) => handlePointerDown(e, "row", rIdx)}
                className="absolute w-[18px] h-[18px] rounded-full bg-amber-500 border-[1.5px] border-white shadow-sm
                           cursor-ns-resize pointer-events-auto flex items-center justify-center
                           hover:bg-amber-400 active:scale-110 transition-transform"
                style={{ left: 2, top: cy - 9, touchAction: "none" }}
                title={`Row ${rIdx + 1} — drag up/down`}
              >
                <span className="text-[7px] text-white font-bold opacity-0 hover:opacity-100">{rIdx + 1}</span>
              </div>
            );
          })}
      </div>
    </div>
  );
}
