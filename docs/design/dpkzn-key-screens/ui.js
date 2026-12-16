const menu = document.querySelector(".menu");
const nav = document.querySelector("nav");
function toggleMenu(open) {
  nav.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.onclick = () => {
  toggleMenu(!nav.classList.contains("open"));
  if (nav.classList.contains("open")) nav.querySelector("summary").focus();
};
const services = nav.querySelector("details");
document.addEventListener("click", event => {
  if (!services.contains(event.target)) services.open = false;
  if (!event.target.closest("header")) toggleMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && services.open) {
    services.open = false;
    services.querySelector("summary").focus();
    return;
  }
  if (event.key === "Escape" && nav.classList.contains("open")) {
    toggleMenu(false);
    menu.focus();
  }
});
const dialog = document.querySelector("dialog");
const quiz = document.querySelector("#quiz");
const packages = [...document.querySelectorAll("main section:first-of-type > .row")]
  .filter(row => row.querySelector("b"));
const selection = document.createElement("output");
dialog.querySelector("h2").after(selection);
if (packages.length) {
  const label = document.createElement("label");
  label.textContent = "Пакет";
  const list = document.createElement("select");
  list.id = "package";
  list.add(new Option("Нужна консультация"));
  packages.forEach(row => list.add(new Option(row.querySelector("strong").textContent)));
  label.append(list);
  dialog.querySelector("label").after(label);
  const price = document.createElement("output");
  label.after(price);
  list.onchange = () => {
    price.textContent = packages[list.selectedIndex - 1]?.querySelector("b").textContent || "";
  };
  dialog.querySelector("select").onchange = event => {
    list.selectedIndex = 0;
    price.textContent = "";
    label.hidden = !event.target.selectedOptions[0].defaultSelected;
  };
}
if (quiz) {
  const steps = [...quiz.querySelectorAll("label")];
  if (document.body.classList.contains("portfolio")) {
    const service = dialog.querySelector("label").cloneNode(true);
    steps[1].after(service);
    steps.splice(2, 0, service);
  }
  const back = document.createElement("button");
  const next = document.createElement("button");
  const counter = document.createElement("p");
  counter.setAttribute("aria-live", "polite");
  back.textContent = "← Назад";
  next.textContent = "Далее →";
  back.className = next.className = "outline";
  steps[0].before(counter);
  quiz.querySelector("[data-open]").before(back, next);
  let step = 0;
  function showStep(index) {
    step = index;
    steps.forEach((element, i) => element.hidden = i !== index);
    counter.textContent = "Шаг " + (step + 1) + " из " + steps.length;
    back.hidden = !step;
    next.hidden = step === steps.length - 1;
    quiz.querySelector("[data-open]").hidden = !next.hidden;
  }
  next.onclick = () => showStep(step + 1);
  back.onclick = () => showStep(step - 1);
  showStep(0);
}
document.querySelectorAll(".primary,[data-open]").forEach(button => button.onclick = () => {
  toggleMenu(false);
  const fromQuiz = button.closest("#quiz");
  const details = fromQuiz ? [...quiz.querySelectorAll("input,select")].map(e => e.value) : [];
  if (details.length === 4) dialog.querySelector("select").value = details.splice(2, 1)[0];
  if (car && fromQuiz) {
    car.selectedIndex = quiz.querySelector("select").selectedIndex;
    car.dispatchEvent(new Event("change"));
  }
  if (car && !fromQuiz) details.push(car.value);
  selection.textContent = details.filter(Boolean).join(" · ");
  dialog.querySelector("#package")?.dispatchEvent(new Event("change"));
  dialog.showModal();
});
dialog.querySelector("button").onclick = () => dialog.close();

const filters = document.querySelectorAll(".filters button");
function filterWorks(selected) {
  filters.forEach(button => button.setAttribute("aria-pressed", String(selected === button)));
  let first = true;
  document.querySelectorAll("[data-tags]").forEach(work => {
    work.hidden = selected !== filters[0] && !work.dataset.tags.split(" · ").includes(selected.textContent);
    work.classList.toggle("feature", first && !work.hidden);
    if (!work.hidden) first = false;
  });
}
filters.forEach(button => button.onclick = () => filterWorks(button));
if (filters.length) filterWorks(filters[0]);

const car = document.querySelector("#car");
car?.addEventListener("change", () => {
  if (quiz) quiz.querySelector("select").selectedIndex = car.selectedIndex;
  document.querySelectorAll("[data-prices]").forEach(price => {
    price.textContent = price.dataset.prices.split("|")[car.selectedIndex] || "по осмотру";
  });
});
document.querySelector("#callback")?.addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  const digits = form.querySelector("input").value.replace(/\D/g, "");
  form.querySelector("output").textContent = /^[78]?\d{10}$/.test(digits)
    ? "Заявка не отправлена. Для связи со студией позвоните или напишите мастеру."
    : "Проверьте номер телефона";
});
