import { QUIZ_PRESET_EVENT, type QuizPresetDetail } from "./events";

/**
 * Прокрутка к единственной форме страницы (по умолчанию квиз #quiz).
 * Вторую форму не создаёт. Если формы на странице нет — уводит на /#<target>.
 * Учитывает prefers-reduced-motion и переносит фокус в форму.
 */
export function scrollToForm(target = "quiz", packageName?: string): void {
  const form = document.getElementById(target);
  if (!form) {
    window.location.assign(`/#${target}`);
    return;
  }
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (packageName) {
    window.dispatchEvent(new CustomEvent<QuizPresetDetail>(QUIZ_PRESET_EVENT, { detail: { packageName } }));
  }
  form.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  // Фокус — первому интерактиву формы, чтобы клавиатурный путь продолжался в ней
  const first = form.querySelector<HTMLElement>("button, input, select, textarea, [tabindex]");
  first?.focus({ preventScroll: true });
}
