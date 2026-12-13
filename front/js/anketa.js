// Anketa u 3 koraka. Učenik: šta već zna (veštine) i kako uči — šta želi da nauči ide u signal. Mentor: šta predaje.

const TOTAL = 3;
let step = 1;
let categories = [];
let subtags = [];
let level = null;
let goal = "";
let styles = [];
let otvorene = []; // oblasti kojima je razvijena cela lista užih tema
let odNule = false; // učenik: „još ne znam ništa“ — bez veština, preskače korak sa nivoom

const toggle = (list, item) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
const app = document.getElementById("app");
// Mod Mentor: anketa beleži šta predaješ; Mod Učenik: šta učiš.
const mentor = () => mode() === "mentor";

const PRVIH = 8; // koliko užih tema se vidi pre „Prikaži još“
function temeGrupa(c) {
  const sve = otvorene.includes(c.id);
  // izabrane teme se uvek vide, i kad je lista skupljena
  const vidljive = sve ? c.subtags : c.subtags.filter((t, i) => i < PRVIH || subtags.includes(t));
  const n = c.subtags.filter((t) => subtags.includes(t)).length;
  const skriveno = c.subtags.length - vidljive.length;
  return `<div class="teme-grupa">
    <div class="teme-head">${ic(c.icon, "c-" + c.id)}<h3>${c.label}</h3>${n ? `<span class="teme-broj">${n} izabrano</span>` : ""}</div>
    <div class="chips chips-tight">${vidljive.map((t) => `<button type="button" class="chip ${subtags.includes(t) ? "on" : ""}" aria-pressed="${subtags.includes(t)}" data-sub="${t}">${subtags.includes(t) ? ic("check") : ""}${t}</button>`).join("")}${
      skriveno ? `<button type="button" class="chip chip-vise" data-vise="${c.id}">${ic("plus")}još ${skriveno}</button>`
      : sve && c.subtags.length > PRVIH ? `<button type="button" class="chip chip-vise" data-vise="${c.id}">${ic("minus")}Prikaži manje</button>` : ""}</div>
  </div>`;
}

function stepOne() {
  return `<section>
    <h1 class="page-title">${mentor() ? "Šta želiš da predaješ?" : "Šta već znaš?"}</h1>
    <p class="muted small mt-4">${mentor() ? "Izaberi jednu ili više oblasti." : "Izaberi oblasti u kojima već nešto znaš. Šta želiš da naučiš napisaćeš u signalu."}</p>
    <div class="pick-grid pick-4">
      ${CATEGORIES.map((c) => `<button type="button" class="pick ${categories.includes(c.id) ? "on" : ""}" aria-pressed="${categories.includes(c.id)}" data-cat="${c.id}">${ic(c.icon, "icon-lg c-" + c.id)}<span class="pick-title">${c.label}</span></button>`).join("")}
    </div>
    ${mentor() ? "" : `<button type="button" class="pick pick-nula mt-12 ${odNule ? "on" : ""}" aria-pressed="${odNule}" data-a="nula">${ic("sprout", "icon-lg c-primary")}<span><span class="pick-title">Još ne znam ništa</span><span class="muted xs">Počinjem od nule, i to je sasvim u redu.</span></span></button>`}
    ${categories.length ? `<div class="mt-24">
      <h2 class="small strong">${mentor() ? "Uže oblasti (opciono)" : "Šta tačno znaš (opciono)"}</h2>
      ${CATEGORIES.filter((c) => categories.includes(c.id)).map(temeGrupa).join("")}
    </div>` : ""}
  </section>`;
}

function stepTwo() {
  return `<section>
    <h1 class="page-title">${mentor() ? "Koliko dobro znaš i kako predaješ?" : "Koliko dobro to znaš?"}</h1>
    <div class="pick-grid pick-3">
      ${LEVELS.map((l) => `<button type="button" class="pick ${level === l.id ? "on" : ""}" aria-pressed="${level === l.id}" data-level="${l.id}">${ic(l.icon, "icon-lg c-primary")}<span class="pick-title">${l.label}</span><span class="muted xs">${l.hint}</span></button>`).join("")}
    </div>
    <div class="mt-24">
      <label for="goal" class="label strong">${mentor() ? "Kako predaješ (opciono)" : "Tvoj cilj (opciono)"}</label>
      <input id="goal" class="field" maxlength="200" placeholder="Napiši svojim rečima ili klikni na primer ispod" value="${esc(goal)}">
      <div class="chips mt-8">${(mentor() ? NACIN_EXAMPLES : GOAL_EXAMPLES).map((g) => `<button type="button" class="chip" data-goal="${g}">„${g}“</button>`).join("")}</div>
    </div>
  </section>`;
}

function stepThree() {
  return `<section>
    <h1 class="page-title">${mentor() ? "Kako najradije objašnjavaš?" : "Kako najlakše učiš?"}</h1>
    <p class="muted small mt-4">Izaberi sve što važi za tebe.</p>
    <div class="chips mt-20">
      ${STYLES.map((s) => `<button type="button" class="chip chip-lg ${styles.includes(s.id) ? "on" : ""}" aria-pressed="${styles.includes(s.id)}" data-style="${s.id}">${ic(s.icon)}${s.label}</button>`).join("")}
    </div>
  </section>`;
}

function profileCard() {
  return `<section>
    <h1 class="page-title">Tvoj profil je spreman</h1>
    <article class="card profile mt-20">
      <header class="profile-head">${ic("clipboard-list", "c-primary")}<h2>${mentor() ? "Profil mentora" : "Tvoje veštine"}</h2></header>
      <div class="profile-body">
        <div><h3 class="kicker">${mentor() ? "Oblasti" : "Znaš"}</h3>${odNule ? `<p class="display-strong mt-4">Počinješ od nule</p>` : `<div class="chips mt-8">${categories.map(catBadge).join("")}${subtags.map(tagSpan).join("")}</div>`}</div>
        <div class="grid-2">
          ${odNule ? "" : `<div><h3 class="kicker">Nivo</h3><p class="display-strong mt-4">${levelLabel(level)}</p></div>`}
          <div><h3 class="kicker">Preporučen format</h3><p class="display-strong mt-4">${styles.includes("grupa") ? "Radionica u maloj grupi" : "Mentorstvo 1 na 1"}</p></div>
        </div>
        <div><h3 class="kicker">${mentor() ? "Stil rada" : "Stil učenja"}</h3><div class="chips mt-8">${styles.map((s) => tagSpan(styleLabel(s))).join("")}</div></div>
        ${goal.trim() ? `<div><h3 class="kicker">${mentor() ? "Kako predaješ" : "Cilj"}</h3><p class="small mt-4">„${esc(goal.trim())}“</p></div>` : ""}
      </div>
    </article>
    <div class="survey-nav end-actions">
      <button type="button" class="btn btn-outline" data-a="edit">${ic("arrow-left")}Izmeni odgovore</button>
      <button type="button" class="btn btn-primary" data-a="enter">${me ? "Sačuvaj i uđi u tablu" : "Napravi nalog i sačuvaj"}${ic("arrow-right")}</button>
    </div>
  </section>`;
}

function render() {
  const done = step > TOTAL;
  if (mentor()) odNule = false; // mentor ne može „od nule“ (npr. promenio mod usred ankete)
  const canNext = (step === 1 && (categories.length > 0 || odNule)) || (step === 2 && level !== null) || (step === 3 && styles.length > 0);
  app.innerHTML = `
    ${done ? "" : `<div>
      <p class="mono small strong" aria-live="polite">Korak ${step} od ${TOTAL}</p>
      <div class="progress" role="progressbar" aria-label="Napredak ankete" aria-valuemin="1" aria-valuemax="${TOTAL}" aria-valuenow="${step}">
        ${[1, 2, 3].map((n) => `<span class="${n <= step ? "on" : ""}"></span>`).join("")}
      </div>
    </div>`}
    <div class="survey-step mt-24">${[stepOne, stepTwo, stepThree, profileCard][step - 1]()}</div>
    ${done ? "" : `<div class="survey-nav">
      <button type="button" class="btn btn-outline" data-a="back">${ic("arrow-left")}Nazad</button>
      <button type="button" class="btn btn-primary" data-a="next" ${canNext ? "" : "disabled"}>${step === TOTAL ? "Prikaži moj profil" : "Dalje"}${ic("arrow-right")}</button>
    </div>`}`;
}

app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.a === "nula") {
    odNule = !odNule;
    categories = [];
    subtags = [];
    level = null;
  }
  if (d.cat) {
    odNule = false;
    categories = toggle(categories, d.cat);
    const allowed = CATEGORIES.filter((c) => categories.includes(c.id)).flatMap((c) => c.subtags);
    subtags = subtags.filter((t) => allowed.includes(t));
  }
  if (d.sub) subtags = toggle(subtags, d.sub);
  if (d.vise) otvorene = toggle(otvorene, d.vise);
  if (d.level) level = d.level;
  if (d.goal) goal = d.goal;
  if (d.style) styles = toggle(styles, d.style);
  if (d.a === "back" && step === 1) return (location.href = "/"); // sa prvog koraka nazad na početnu
  if (d.a === "back") step -= odNule && step === 3 ? 2 : 1; // od nule: nema koraka sa nivoom
  if (d.a === "next") step += odNule && step === 1 ? 2 : 1;
  if (d.a === "edit") step = TOTAL;
  if (d.a === "enter") {
    const uloga = mentor() ? "predaje" : "zna";
    const anketa = {
      vestine: categories.map((c) => ({ oblast: c, uloga, nivo: level, teme: subtags.filter((t) => getCategory(c).subtags.includes(t)).join(", ") })),
      profil: { stilovi: styles, ciljevi: goal.trim() },
    };
    if (!me) {
      // bez naloga: anketa čeka u ovom tabu i šalje se odmah posle registracije
      sessionStorage.setItem("mentorstvo2-anketa", JSON.stringify(anketa));
      location.href = "/nalog?tab=registracija";
      return;
    }
    // veštine druge uloge ostaju (anketa zamenjuje sve veštine)
    anketa.vestine.push(...me.vestine.filter((v) => v.uloga !== uloga).map((v) => ({ oblast: v.oblast.slug, uloga: v.uloga, nivo: v.nivo, teme: v.teme })));
    return act(async () => {
      me = await api("/anketa", { method: "PUT", body: anketa });
      location.href = "/signali";
    });
  }
  refresh();
});

app.addEventListener("input", (e) => {
  if (e.target.id === "goal") goal = e.target.value;
});

start(render);
