import Reveal from "./Reveal";

/**
 * «Как мы работаем» — таймлайн этапов (03-template-service.md §1.5).
 * Колонок столько же, сколько шагов (3–5). На мобайле — вертикальный список.
 */
interface ProcessTimelineProps {
  steps: { title: string; description: string }[];
  /** Узкая колонка (половина контейнера): не больше двух колонок шагов */
  compact?: boolean;
}

export default function ProcessTimeline({ steps, compact = false }: ProcessTimelineProps) {
  if (steps.length === 0) return null;

  return (
    <div className="divide-y divide-line border-y border-line">
      {steps.map((step, i) => (
        <Reveal key={step.title} delay={i * 80} className={compact ? "py-5" : "grid gap-x-10 py-5 md:grid-cols-[2fr_3fr]"}>
          <h3 className=" font-display text-[min(1.35rem,5.6vw)] font-medium leading-snug text-ink">{step.title}</h3>
          <p className="mt-2 text-body-sm text-ink-secondary">{step.description}</p>
        </Reveal>
      ))}
    </div>
  );
}
