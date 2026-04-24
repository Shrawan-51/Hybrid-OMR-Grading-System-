import { SCORING_TEMPLATES } from "@/constants/templates";

interface TemplateSelectorProps {
  selected: string;
  onChange: (id: string) => void;
}

export default function TemplateSelector({ selected, onChange }: TemplateSelectorProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {SCORING_TEMPLATES.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`p-3 rounded-xl border text-left transition-all active:scale-[0.97]
            ${selected === t.id
              ? "border-primary bg-primary/5 text-primary ring-1 ring-primary/30"
              : "border-border bg-card text-foreground hover:border-primary/30"}`}
        >
          <p className="text-sm font-semibold">{t.name}</p>
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
            {t.description}
          </p>
        </button>
      ))}
    </div>
  );
}
