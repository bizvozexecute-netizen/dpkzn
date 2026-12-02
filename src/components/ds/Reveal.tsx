"use client";

import { useEffect, useRef, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Появление секции при скролле — единственная анимация входа на сайте (ДС §5).
 *
 * Контент по умолчанию ВИДЕН (SSR, без JS, при сбое наблюдателя). Скрипт «взводит»
 * только элементы ниже первого экрана (data-reveal-armed), их показывает
 * IntersectionObserver с запасом rootMargin (высокие секции тоже срабатывают),
 * а запасной таймер показывает всё через REVEAL_FALLBACK_MS. Элементы первого
 * экрана не взводятся вовсе — ни мигания, ни задержки LCP.
 * При prefers-reduced-motion CSS сразу показывает контент (см. tokens.css).
 */
const REVEAL_FALLBACK_MS = 2500;

interface RevealProps {
  as?: ElementType;
  /** Задержка ступеньки внутри группы, мс (ДС: stagger 80ms) */
  delay?: number;
  /** Хореография: up — подъём (дефолт), line — «из-под линии» для заголовков,
   *  scale — лёгкое приближение для фото */
  variant?: "up" | "line" | "scale";
  className?: string;
  children: ReactNode;
}

export default function Reveal({ as: Tag = "div", delay = 0, variant = "up", className, children }: RevealProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Уже на экране или выше — оставляем видимым, без анимации.
    if (el.getBoundingClientRect().top < window.innerHeight) return;

    const show = () => {
      el.dataset.revealed = "true";
      io.disconnect();
      window.clearTimeout(timer);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) show();
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0 },
    );
    el.dataset.revealArmed = "";
    io.observe(el);
    const timer = window.setTimeout(show, REVEAL_FALLBACK_MS);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <Tag
      ref={ref}
      className={cn("ds-reveal", variant !== "up" && `ds-reveal--${variant}`, className)}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {variant === "line" ? <span className="ds-reveal-line-inner">{children}</span> : children}
    </Tag>
  );
}
