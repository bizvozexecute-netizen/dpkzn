"use client";

import Link from "next/link";
import { reachGoal, goals } from "@/lib/analytics";

/** Кнопка сезонного блока: переход на хаб сигнализаций + цель Метрики. */
export default function SeasonAlarmLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      data-goal={goals.SEASON_ALARM_CLICK}
      onClick={() => reachGoal(goals.SEASON_ALARM_CLICK, { place: "home" })}
      className="ds-btn-primary ds-focus inline-flex min-h-12 items-center justify-center rounded-pill bg-accent px-6 text-body-sm font-semibold text-bg"
    >
      Подобрать сигнализацию →
    </Link>
  );
}
