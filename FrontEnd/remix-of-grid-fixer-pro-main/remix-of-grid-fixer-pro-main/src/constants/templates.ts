export interface ScoringTemplate {
  id: string;
  name: string;
  correct: number;
  wrong: number;
  blank: number;
  description: string;
  maxMarks?: number;
  totalQ?: number;
}

export const SCORING_TEMPLATES: ScoringTemplate[] = [
  {
    id: "NEET",
    name: "NEET (+4 / −1)",
    correct: 4, wrong: -1, blank: 0,
    description: "180 questions × 4 marks. −1 for wrong.",
    maxMarks: 720, totalQ: 180
  }
];
