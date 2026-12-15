// Пояснительные строки тестов (console.log) идут в stderr, а не в stdout.
// Раннер node:test передаёт через stdout дочернего процесса свои служебные
// сообщения; обычный текст в том же потоке он изредка разбирает неверно и роняет
// файл целиком: «Unable to deserialize cloned data due to invalid or unsupported
// version» (на tests/lead-intake.test.ts — 6 падений из 40 прогонов). В stderr
// строки так же видны в выводе `npm test`.
console.log = (...args: unknown[]) => { console.error(...args); };
