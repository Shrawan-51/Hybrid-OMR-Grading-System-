import { SCORING_TEMPLATES, type ScoringTemplate } from "@/constants/templates";

export interface QuestionResult {
  q: number;
  ans: string;
  conf: number;
  note?: string;
  page: number;
}

export interface PageResult {
  summary: {
    page: number;
    total_q: number;
    answered: number;
    blank: number;
    avg_conf: number;
  };
  questions: QuestionResult[];
  overlay_b64?: string;
}

export interface ScoredQuestion {
  q: number;
  given: string;
  correct_ans: string;
  status: "correct" | "wrong" | "blank";
  delta: number;
  conf: number;
  note: string;
}

export interface ScoredPage {
  template: string;
  marks: number;
  max_marks: number;
  percentage: number;
  correct: number;
  wrong: number;
  blank: number;
  total_q: number;
  questions: ScoredQuestion[];
}

export type ScoredResults = Record<string, ScoredPage>;

export function computeFrontendScore(
  results: Record<string, PageResult>,
  answerKey: Record<string, string[]>,
  templateId: string
): ScoredResults {
  const template = SCORING_TEMPLATES.find((t) => t.id === templateId) || SCORING_TEMPLATES[0];
  const scored: ScoredResults = {};

  Object.entries(results).forEach(([pageKey, pageData]) => {
    const key = answerKey[pageKey];
    if (!key) return;

    const questions = pageData.questions || [];
    let marks = 0;
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    const qDetails: ScoredQuestion[] = [];

    questions.forEach((r) => {
      const qIdx = r.q - 1;
      const given = r.ans || "BLANK";
      const note = r.note || "";
      const conf = r.conf || 0;

      // Skip if no answer key for this question index
      if (qIdx < 0 || qIdx >= key.length) return;

      const correctAns = key[qIdx].trim().toUpperCase();
      let status: "correct" | "wrong" | "blank" = "wrong";
      let delta = 0;

      // Rule: Student left it blank -> Status "blank", 0 marks
      if (given === "BLANK" || given === "" || given === "–") {
        status = "blank";
        delta = template.blank;
        blank++;
      } 
      // Rule: Student answer matches key -> Status "correct", Positive marks
      else if (given === correctAns) {
        status = "correct";
        delta = template.correct;
        correct++;
      } 
      // Rule: Student answer exists but doesn't match key -> Status "wrong", Negative marks
      else {
        status = "wrong";
        delta = template.wrong;
        wrong++;
      }

      marks += delta;

      qDetails.push({
        q: r.q,
        given,
        correct_ans: correctAns,
        status,
        delta,
        conf,
        note,
      });
    });

    const totalQCount = qDetails.length;
    const maxMarks = template.maxMarks || totalQCount * template.correct;
    const percentage = maxMarks > 0 ? (marks / maxMarks) * 100 : 0;

    scored[pageKey] = {
      template: template.name,
      marks: Math.round(marks * 100) / 100,
      max_marks: maxMarks,
      percentage: Math.round(percentage * 100) / 100,
      correct,
      wrong,
      blank,
      total_q: totalQCount,
      questions: qDetails,
    };
  });

  return scored;
}
