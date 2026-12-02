import type { ServiceGridItem } from "./ServicesGridSection";

export default function ServicesRows({ items, offset = 0 }: { items: ServiceGridItem[]; offset?: number }) {
  return (
    <ol className="home-service-list" start={offset + 1}>
      {items.map((item, index) => (
        <li key={item.slug}>
          <a href={item.href} className="ds-focus home-service-row">
            <span aria-hidden="true" className="home-mono home-brass">{String(offset + index + 1).padStart(2, "0")}</span>
            <span className="min-w-0">
              <strong>{item.title}</strong>
              <small>{item.tagline}</small>
            </span>
            <b>{item.priceFrom}</b>
            <span aria-hidden="true">→</span>
          </a>
        </li>
      ))}
    </ol>
  );
}
