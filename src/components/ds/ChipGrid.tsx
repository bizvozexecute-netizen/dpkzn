import { cn } from "@/lib/utils";

/**
 * Сетка марок/моделей (бывшие sections/BrandsGrid и sections/CarBrandGrid —
 * два одинаковых компонента с разными списками). Один DS-компонент на токенах:
 * моно-номер секции, капсулы-чипы с тап-зоной 44 px.
 */
interface ChipGridProps {
  title: string;
  lead?: string;
  items: string[];
  /** Номер секции в стиле v10 («04»); не обязателен */
  num?: string;
  className?: string;
}

export default function ChipGrid({ title, lead, items, num, className }: ChipGridProps) {
  return (
    <section className={cn("ds-section", className)}>
      <div className="ds-container">
        {num ? <p className="ds-mono ds-section-num mb-3">{num}</p> : null}
        <h2 className="font-display text-h3 text-ink">{title}</h2>
        {lead ? <p className="mt-3 text-body text-ink-secondary">{lead}</p> : null}
        <ul className="mt-8 flex flex-wrap gap-2.5">
          {items.map((item) => (
            <li
              key={item}
              className="ds-tap inline-flex items-center rounded-pill border border-line bg-surface px-5 text-body-sm font-medium text-ink"
            >
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Марки под русификацию (страница /rusifikaciya) */
export const CHINESE_BRANDS = ["Haval", "Chery", "Geely", "Exeed", "Changan", "Omoda", "Jetour", "Dongfeng"];

/** Модели под установку линз (/ustanovka-linz) */
export const LENS_CAR_MODELS = [
  "Kia Rio", "Kia Ceed", "Hyundai Solaris", "Hyundai Creta", "Lada Vesta",
  "Lada Granta", "VW Polo", "Skoda Rapid", "Toyota Camry", "Ford Focus",
];

export function BrandsGrid() {
  return <ChipGrid title="Поддерживаемые марки" lead="Русифицируем все популярные китайские автомобили" items={CHINESE_BRANDS} />;
}

export function CarBrandGrid() {
  return <ChipGrid title="Устанавливаем на все марки" lead="Подбираем модуль под вашу фару" items={LENS_CAR_MODELS} />;
}
