// Istraži / Tabla: u Modu Učenik kartice mentora, u Modu Mentor tabla signala.

const app = document.getElementById("app");
const FILTER_KEYS = ["kat", "tag", "nivo", "stil"];

// Filteri žive u adresi (npr. istrazi.html?kat=it), pa link može da se podeli.
function getFilters() {
  const p = new URLSearchParams(location.search);
  const f = {};
  for (const k of FILTER_KEYS) if (p.get(k)) f[k] = p.get(k);
  return f;
}

function setFilter(key, value) {
  const f = getFilters();
  if (value) f[key] = value;
  else delete f[key];
  if (key === "kat") delete f.tag; // pod-tag pripada jednoj kategoriji
  history.replaceState(null, "", "?" + new URLSearchParams(f));
  refresh();
}

// ---------- Mod Učenik ----------
function mentorCard(m) {
  const status = state.requests[m.id];
  const unlocked = status === "accepted" || status === "rated";
  let actions = "";
  if (!status)
    actions = `<div class="card-btns">
      <button type="button" class="btn btn-outline" data-skip="${m.id}">${ic("x")}Preskoči</button>
      <button type="button" class="btn btn-primary" data-request="${m.id}">${ic("check")}Zatraži mentorstvo</button>
    </div>`;
  if (status === "pending")
    actions = `<p class="info-box">Zahtev poslat. Čeka se odgovor mentora…<span class="mono xxs muted block mt-4">Demo simulacija uparivanja</span></p>`;
  if (status === "accepted")
    actions = `<div class="stack-sm">
      <p class="ok-box ok-strong">Obostrano prihvaćeno — kontakt otključan (demo)</p>
      <button type="button" class="btn btn-primary btn-block" data-rate="${m.id}">Simuliraj završetak sesije</button>
    </div>`;
  if (status === "rated") actions = `<p class="info-box">Sesija završena i ocenjena u demo prikazu.</p>`;

  return `<article class="card item">
    <div class="who">
      ${geoAvatar(m.id)}
      <div class="who-text">
        ${unlocked
          ? `<h3>${ic("lock-open", "c-success")}${m.realName}</h3><p class="muted xs">${m.realMeta}</p>`
          : `<h3>${ic("lock", "muted")}Mentor #${m.id}</h3><p class="muted xs">Identitet skriven do obostranog prihvatanja</p>`}
      </div>
    </div>
    <div class="chips mt-16">${matchPill(matchPercent(m, state.profile))}${catBadge(m.category)}</div>
    <p class="small mt-12">${m.why}</p>
    <div class="chips chips-tight mt-12">${m.subtags.map(tagSpan).join("")}</div>
    <p class="muted xs mt-8">${m.levels.map(levelLabel).join(" · ")} — ${m.styles.map(styleLabel).join(", ")}</p>
    <div class="stats">
      <span class="stat">${ic("trophy", "c-success")}${m.score} pts</span>
      <span class="stat">${ic("star", "c-star")}${m.rating.toFixed(1)}</span>
      ${m.badges.map(verifiedBadge).join("")}
    </div>
    <div class="item-foot" aria-live="polite">${actions}</div>
  </article>`;
}

function studentDashboard() {
  const f = getFilters();
  const subtags = f.kat ? getCategory(f.kat)?.subtags ?? [] : CATEGORIES.flatMap((c) => c.subtags);
  const visible = filterMentors(MENTORS, f)
    .filter((m) => !state.skipped.includes(m.id))
    .sort((a, b) => matchPercent(b, state.profile) - matchPercent(a, state.profile));
  const own = state.signals.filter((s) => s.own);
  const selects = [
    { key: "kat", label: "Kategorija", options: CATEGORIES.map((c) => [c.id, c.label]) },
    { key: "tag", label: "Pod-tag", options: subtags.map((t) => [t, t]) },
    { key: "nivo", label: "Nivo", options: LEVELS.map((l) => [l.id, l.label]) },
    { key: "stil", label: "Stil učenja", options: STYLES.map((s) => [s.id, s.label]) },
  ];

  return `<div class="stack-lg">
    <div class="page-head">
      <div>
        <p class="eye">Mod Učenik</p>
        <h1 class="page-title mt-4">Mentori za tebe</h1>
        <p class="muted small mt-4 measure">Vidiš znanje, stil i rezultate — ne ime, školu ni lice. Identitet se otključava tek kad oboje prihvatite.</p>
      </div>
      <button type="button" class="btn btn-primary" data-a="signal">${ic("plus")}Pošalji Signal</button>
    </div>

    ${state.profile ? "" : `<div class="card notice">
      <p class="small">Procenat podudaranja je trenutno opšti. Popuni anketu od 3 koraka da ga prilagodiš sebi.</p>
      <a href="anketa.html" class="btn btn-outline">Popuni anketu</a>
    </div>`}

    <section aria-label="Filteri mentora" class="card pad">
      <div class="row-between mb-12">
        <h2 class="small strong icon-text">${ic("sliders-horizontal")}Filteri</h2>
        ${Object.keys(f).length ? `<button type="button" class="btn btn-ghost btn-sm" data-a="reset">Poništi filtere</button>` : ""}
      </div>
      <div class="filters">
        ${selects.map((s) => `<div>
          <label for="f-${s.key}" class="label-sm">${s.label}</label>
          <select id="f-${s.key}" class="field" data-filter="${s.key}">
            <option value="">Sve</option>
            ${s.options.map(([v, l]) => `<option value="${v}" ${f[s.key] === v ? "selected" : ""}>${l}</option>`).join("")}
          </select>
        </div>`).join("")}
      </div>
    </section>

    ${own.length ? `<section aria-label="Tvoji signali" class="card pad">
      <h2 class="small strong icon-text mb-8">${ic("radio")}Tvoji poslati signali</h2>
      <ul class="stack-sm">${own.map((s) => `<li class="chips small">${catBadge(s.category)}${tagSpan(s.tag)}<span class="muted">${esc(s.text)}</span></li>`).join("")}</ul>
      ${demoNote("Signal je dodat u lokalnu tablu — vidi ga u Modu Mentor", "mt-12")}
    </section>` : ""}

    <div class="row-between">
      <p class="muted small" role="status">Prikazano mentora: <span class="mono strong fg">${visible.length}</span></p>
      ${state.skipped.length ? `<button type="button" class="btn btn-ghost btn-sm" data-a="restore">Vrati preskočene (${state.skipped.length})</button>` : ""}
    </div>

    ${visible.length === 0
      ? `<div class="card empty"><p class="strong">Nema mentora za ove filtere.</p><p class="muted small mt-4">Poništi neki filter ili pošalji signal da te mentori sami pronađu.</p></div>`
      : `<ul class="cards cards-3">${visible.map((m) => `<li>${mentorCard(m)}</li>`).join("")}</ul>`}
  </div>`;
}

// ---------- Mod Mentor ----------
function mentorDashboard() {
  const verified = state.mentorBadges.length > 0;
  return `<div class="stack-lg">
    <div>
      <p class="eye">Mod Mentor</p>
      <h1 class="page-title mt-4">Mentorska tabla</h1>
      <p class="muted small mt-4 measure">Signali učenika stižu bez imena. Biraš po oblasti, nivou i stilu učenja.</p>
    </div>

    <section aria-label="Status mentora" class="pro">
      <div class="pro-top">
        <div class="stack-sm">
          <p class="pro-pill">${ic("shield-check")}Pro Mentor</p>
          <p class="small" role="status">Status verifikacije: <strong>${verified ? "Verifikovan (demo)" : "Verifikacija nije završena"}</strong></p>
          <div class="chips">${state.mentorBadges.map((b) => `<span class="pro-badge">${getCategory(b.category)?.label}${verifiedBadge(b.kind)}</span>`).join("")}</div>
        </div>
        <dl class="pro-stats">
          <div><dt>Mentor Score</dt><dd>${ic("trophy", "c-success-light")}1,250 pts</dd></div>
          <div><dt>Prosečna ocena</dt><dd>${ic("star", "c-star")}4.95</dd></div>
          <div class="span-2"><dt>Pohvale učenika</dt><dd class="chips chips-tight">${["Strpljiv", "Odlični primeri"].map((p) => `<span class="pro-tag">${p}</span>`).join("")}</dd></div>
        </dl>
      </div>
      <div class="pro-foot">
        <p class="mono xxs">Simulirani podaci — bodovi i rang su demo prikaz</p>
        <button type="button" class="btn btn-outline" data-a="verify">${ic("plus")}Verifikuj novu kategoriju</button>
      </div>
    </section>

    <section aria-labelledby="signali-naslov" class="stack">
      <div class="page-head">
        <h2 id="signali-naslov" class="h-xl">Signali učenika</h2>
        ${demoNote("Primeri signala — prihvatanje menja samo status u ovom prikazu")}
      </div>
      <ul class="cards cards-2">
        ${state.signals.map((s) => `<li><article class="card item ${s.own ? "own" : ""}">
          <div class="who who-3">
            ${geoAvatar(s.id + 1, "avatar-sm")}
            <div class="who-text"><h3 class="truncate">${esc(s.code)}</h3><p class="muted xs truncate">${esc(s.meta)}</p></div>
            ${matchPill(s.match)}
          </div>
          <p class="small mt-12">${esc(s.text)}</p>
          <div class="chips chips-tight mt-12">${catBadge(s.category)}${tagSpan(s.tag)}${tagSpan(levelLabel(s.level))}${tagSpan(styleLabel(s.style))}</div>
          <div class="item-foot" aria-live="polite">
            ${state.acceptedSignals.includes(s.id)
              ? `<p class="ok-box ok-strong icon-text">${ic("check")}Prihvaćen — čeka se potvrda učenika (demo)</p>`
              : `<button type="button" class="btn btn-primary" data-accept="${s.id}">${ic("check")}Prihvati signal (Demo)</button>`}
          </div>
        </article></li>`).join("")}
      </ul>
    </section>
  </div>`;
}

// ---------- Prozor: Pošalji signal ----------
const FALLBACK = [
  { category: "it", tag: "C++ i algoritmi" },
  { category: "nauka", tag: "Priprema za prijemni iz matematike" },
  { category: "dizajn", tag: "UI/UX u Figmi" },
];

function openSignal() {
  let text = "";
  let picked = null;
  let level = state.profile?.level ?? "pocetnik";
  let style = state.profile?.styles[0] ?? "prakticni";
  const m = openModal({ title: "Pošalji signal", description: "Opiši oblast ili problem. Mentori vide signal bez tvog imena.", wide: true, onClose: refresh });

  m.body.innerHTML = `<form class="signal-form">
    <div class="stack">
      <div>
        <label for="sig-text" class="label">Šta ti treba?</label>
        <textarea id="sig-text" rows="4" class="field" placeholder="npr. Zaglavio sam sa rekurzijom u C++ pred takmičenje"></textarea>
      </div>
      <div class="grid-2">
        <div><label for="sig-level" class="label">Tvoj nivo</label>
          <select id="sig-level" class="field">${LEVELS.map((l) => `<option value="${l.id}" ${l.id === level ? "selected" : ""}>${l.label}</option>`).join("")}</select></div>
        <div><label for="sig-style" class="label">Stil učenja</label>
          <select id="sig-style" class="field">${STYLES.map((s) => `<option value="${s.id}" ${s.id === style ? "selected" : ""}>${s.label}</option>`).join("")}</select></div>
      </div>
    </div>
    <aside class="suggest">
      ${aiLabel("Demo predlozi tagova")}
      <div id="sug"></div>
      ${demoNote("Lokalni demonstracioni predlozi — tekst se nikome ne šalje")}
    </aside>
    <div class="span-2">
      <button type="submit" class="btn btn-primary btn-block wrap" id="sig-send">${ic("radio")}Pošalji signal (Demo simulacija — zahtev se dodaje u lokalnu tablu)</button>
    </div>
  </form>`;

  const sug = m.body.querySelector("#sug");
  const send = m.body.querySelector("#sig-send");

  // Crta samo predloge, da kucanje u polju ne izgubi fokus.
  function drawSuggestions() {
    const found = suggestTags(text);
    const list = found.length ? found : FALLBACK;
    sug.innerHTML = `
      <p class="muted xs mb-8">${found.length ? "Prepoznato iz tvog opisa. Klikni na predlog da ga izabereš." : "Počni da kucaš — ili izaberi neki od čestih predloga."}</p>
      <div class="chips-col">${list.map((s) => `<button type="button" class="chip ${picked?.tag === s.tag ? "on" : ""}" aria-pressed="${picked?.tag === s.tag}" data-cat="${s.category}" data-tag="${s.tag}">${ic("plus")}${getCategory(s.category).label} · ${s.tag}</button>`).join("")}</div>
      ${picked ? `<p class="muted xs chips mt-8">Izabrano: ${catBadge(picked.category)}</p>` : ""}`;
    send.disabled = !picked || !text.trim();
    m.draw();
  }

  m.body.querySelector("#sig-text").addEventListener("input", (e) => {
    text = e.target.value;
    drawSuggestions();
  });
  m.body.querySelector("#sig-level").addEventListener("change", (e) => (level = e.target.value));
  m.body.querySelector("#sig-style").addEventListener("change", (e) => (style = e.target.value));
  sug.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    picked = { category: b.dataset.cat, tag: b.dataset.tag };
    drawSuggestions();
  });
  m.body.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!picked || !text.trim()) return;
    state.nextId += 1;
    state.signals.unshift({ id: state.nextId, code: "Tvoj signal", meta: "Demo profil — poslato iz Moda Učenik", text: text.trim(), category: picked.category, tag: picked.tag, level, style, match: 88, own: true });
    save();
    m.close();
  });
  drawSuggestions();
}

// ---------- Crtanje i klikovi ----------
function render() {
  app.innerHTML = state.mode === "ucenik" ? studentDashboard() : mentorDashboard();
}

app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.a === "signal") return openSignal();
  if (d.a === "verify") return openVerification();
  if (d.a === "reset") {
    history.replaceState(null, "", location.pathname);
    return refresh();
  }
  if (d.a === "restore") state.skipped = [];
  if (d.skip) state.skipped.push(Number(d.skip));
  if (d.request) {
    const id = Number(d.request);
    state.requests[id] = "pending";
    // Umesto pravog mentora: druga strana "prihvati" posle kratke pauze.
    setTimeout(() => {
      state.requests[id] = "accepted";
      save();
      refresh();
    }, 1400);
  }
  if (d.rate) {
    const m = MENTORS.find((x) => x.id === Number(d.rate));
    return openRating({ title: m.realName, subtitle: `mentorstvo 1 na 1 · ${m.subtags[0] ?? ""}`, mentorId: m.id });
  }
  if (d.accept && !state.acceptedSignals.includes(Number(d.accept))) state.acceptedSignals.push(Number(d.accept));
  save();
  refresh();
});

app.addEventListener("change", (e) => {
  if (e.target.dataset.filter) setFilter(e.target.dataset.filter, e.target.value);
});

start(render);
