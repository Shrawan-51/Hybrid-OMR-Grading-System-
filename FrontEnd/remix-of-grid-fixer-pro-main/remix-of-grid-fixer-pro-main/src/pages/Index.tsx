import { useState } from "react";
import Home from "@/pages/Home";
import Results from "@/pages/Results";
import AnswerKey from "@/pages/AnswerKey";
import { ArrowLeft } from "lucide-react";
import { type PageResult } from "@/utils/scoring";

type Step = "home" | "results" | "answerkey";

export default function Index() {
  const [step, setStep] = useState<Step>("home");
  const [gradingRes, setGradingRes] = useState<Record<string, PageResult> | null>(null);
  const [scoredRes, setScoredRes] = useState<Record<string, unknown> | null>(null);

  function reset() {
    setStep("home");
    setGradingRes(null);
    setScoredRes(null);
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl overflow-hidden border border-border/50 shadow-sm bg-card">
              <img
                src="/omr-icon.webp"
                alt="OMR-RANK"
                className="w-full h-full object-cover scale-110"
                style={{ objectPosition: "center 10%" }}
              />
            </div>
            <h1 className="text-lg font-black text-foreground tracking-tight">OMR-RANK</h1>
          </div>
          {step !== "home" && (
            <button
              onClick={reset}
              className="ml-auto flex items-center gap-1.5 text-sm text-muted-foreground
                         hover:text-foreground transition-colors active:scale-[0.97]"
            >
              <ArrowLeft className="w-4 h-4" />
              New Scan
            </button>
          )}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        {step === "home" && (
          <Home
            onGraded={(res) => {
              setGradingRes(res as Record<string, PageResult>);
              setStep("results");
            }}
          />
        )}

        {step === "results" && gradingRes && (
          <Results
            results={gradingRes as ResultsType["results"]}
            scored={scoredRes as import("@/utils/scoring").ScoredResults | null}
            onAddKey={() => setStep("answerkey")}
          />
        )}

        {step === "answerkey" && gradingRes && (
          <AnswerKey
            results={gradingRes as AnswerKeyPropsType["results"]}
            onScored={(res) => {
              setScoredRes(res);
              setStep("results");
            }}
          />
        )}
      </main>
    </div>
  );
}

type ResultsType = { results: Record<string, PageResult> };
type AnswerKeyPropsType = { results: Record<string, PageResult> };
