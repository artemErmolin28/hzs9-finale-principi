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
  const unlocked = status && status !== "pending";
  const st = mentorStats(m);
  const myRating = state.ratings.find((r) => r.mentorId === m.id && r.workshopId === undefined);
  const reasons = matchReasons(m, state.profile);

  let actions = "";
  if (!status)
    actions = `<div class="card-btns">
      <button type="button" class="btn btn-outline" data-skip="${m.id}">${ic("x")}Preskoči</button>
      <button type="button" class="btn btn-primary" data-request="${m.id}">${ic("check")}Zatraži mentorstvo</button>
    </div>`;
  if (status === "pending") actions = `<p class="info-box">Zahtev poslat. Čeka se odgovor mentora…</p>`;
  if (status === "accepted")
    actions = `<div class="stack-sm">
      <p class="ok-box ok-strong">Mentor je prihvatio — dogovorite prvi čas.</p>
      <button type="button" class="btn btn-primary btn-block" data-held="${m.id}">${ic("calendar-check")}Čas je održan</button>
    </div>`;
  if (status === "done")
    actions = `<button type="button" class="btn btn-primary btn-block" data-rate="${m.id}">${ic("star")}Oceni mentora</button>`;
  if (status === "rated")
    actions = `<p class="info-box">Tvoja ocena: <span class="c-star">${starsText(myRating.stars)}</span>${myRating.comment ? `<span class="block muted small mt-4">„${esc(myRating.comment)}“</span>` : ""}</p>`;

  return `<article class="card item">
    <div class="who">
      ${geoAvatar(m.id)}
      <div class="who-text">
        ${unlocked
          ? `<h3>${ic("lock-open", "c-success")}${m.realName}</h3><p class="muted xs">${m.realMeta}</p>`
          : `<h3>${ic("lock", "muted")}Mentor #${m.id}</h3><p class="muted xs">Identitet skriven do obostranog prihvatanja</p>`}
      </div>
    </div>
    <div class="chips mt-16">${catBadge(m.category)}${reasonChips(reasons)}</div>
    <p class="small mt-12">${m.why}</p>
    <div class="chips chips-tight mt-12">${m.subtags.map(tagSpan).join("")}</div>
    <p class="muted xs mt-8">${m.levels.map(levelLabel).join(" · ")} — ${m.styles.map(styleLabel).join(", ")}</p>
    <div class="stats">
      <span class="stat" title="${st.level}">${ic("trophy", "c-success")}${st.points} poena · ${st.level}</span>
      <span class="stat">${ic("star", "c-star")}${st.count >= MIN_OCENA_ZA_PROSEK ? `${st.avg.toFixed(1)} <span class="muted xs">(${st.count})</span>` : `<span class="muted xs">premalo ocena</span>`}</span>
    </div>
    <div class="chips chips-tight mt-8">${m.badges.map(verifiedBadge).join("")}</div>
    <div class="item-foot" aria-live="polite">${actions}</div>
  </article>`;
}

function studentDashboard() {
  const f = getFilters();
  const subtags = f.kat ? getCategory(f.kat)?.subtags ?? [] : CATEGORIES.flatMap((c) => c.subtags);
  // Prvo oni sa najviše razloga za poklapanje, pa po poenima.
  const visible = filterMentors(MENTORS, f)
    .filter((m) => !state.skipped.includes(m.id))
    .sort((a, b) => matchReasons(b, state.profile).length - matchReasons(a, state.profile).length || mentorStats(b).points - mentorStats(a).points);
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
      <p class="small">Popuni anketu od 3 koraka i videćeš zašto ti koji mentor odgovara.</p>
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
      <ul class="stack-sm">${own.map((s) => `<li class="chips small">${catBadge(s.category)}${tagSpan(s.tag)}<span class="muted">${esc(s.text)}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-delsignal="${s.id}">${ic("trash-2")}Obriši</button></li>`).join("")}</ul>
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
function signalCard(s) {
  const status = state.signalStatus[s.id];
  const verified = state.mentorBadges.some((b) => b.category === s.category);
  let actions;
  if (s.own) actions = `<p class="info-box">Ovo je tvoj signal iz Moda Učenik.</p>`;
  else if (status === "done") actions = `<p class="ok-box ok-strong icon-text">${ic("check")}Čas održan · +${POENI.sesija} poena</p>`;
  else if (status === "accepted")
    actions = `<div class="stack-sm">
      <p class="ok-box ok-strong icon-text">${ic("check")}Prihvaćen — dogovorite termin</p>
      <button type="button" class="btn btn-primary btn-block" data-sdone="${s.id}">${ic("calendar-check")}Čas je održan</button>
    </div>`;
  else if (!verified)
    actions = `<button type="button" class="btn btn-outline btn-block" data-a="verify">${ic("lock")}Položi proveru za ${getCategory(s.category).label} da prihvatiš</button>`;
  else actions = `<button type="button" class="btn btn-primary" data-accept="${s.id}">${ic("check")}Prihvati signal</button>`;

  return `<article class="card item ${s.own ? "own" : ""}">
    <div class="who">
      ${geoAvatar(s.id + 1, "avatar-sm")}
      <div class="who-text"><h3 class="truncate">${esc(s.code)}</h3><p class="muted xs truncate">${esc(s.meta)}</p></div>
    </div>
    <p class="small mt-12">${esc(s.text)}</p>
    <div class="chips chips-tight mt-12">${catBadge(s.category)}${tagSpan(s.tag)}${tagSpan(levelLabel(s.level))}${tagSpan(styleLabel(s.style))}${verified && !s.own ? reasonChips(["Tvoja oblast"]) : ""}</div>
    <div class="item-foot" aria-live="polite">${actions}</div>
  </article>`;
}

function mentorDashboard() {
  const events = myMentorEvents();
  const points = events.reduce((s, e) => s + e.pts, 0);
  const next = NIVOI.slice().reverse().find((n) => n.min > points);
  const sessions = Object.values(state.signalStatus).filter((x) => x === "done").length;
  const sorted = [...state.signals].sort((a, b) => state.mentorBadges.some((x) => x.category === b.category) - state.mentorBadges.some((x) => x.category === a.category));

  return `<div class="stack-lg">
    <div>
      <p class="eye">Mod Mentor</p>
      <h1 class="page-title mt-4">Mentorska tabla</h1>
      <p class="muted small mt-4 measure">Signali učenika stižu bez imena. Biraš po oblasti, nivou i stilu učenja.</p>
    </div>

    <section aria-label="Status mentora" class="pro">
      <div class="pro-top">
        <div class="stack-sm">
          <p class="pro-pill">${ic("shield-check")}${nivo(points)}</p>
          <p class="small" role="status">Potvrđene oblasti: <strong>${state.mentorBadges.length ? state.mentorBadges.map((b) => getCategory(b.category).label).join(", ") : "još nijedna"}</strong></p>
          ${state.certificates.length ? `<p class="xs">Sertifikata na proveri: ${state.certificates.length}</p>` : ""}
        </div>
        <dl class="pro-stats">
          <div><dt>Poeni</dt><dd>${ic("trophy", "c-success-light")}${points}</dd></div>
          <div><dt>Održani časovi</dt><dd>${ic("calendar-check")}${sessions}</dd></div>
          <div><dt>Prosečna ocena</dt><dd class="small-dd">${ic("star", "c-star")}još nema ocena</dd></div>
        </dl>
      </div>
      <div class="pro-foot">
        <p class="xs">${next ? `Sledeći nivo: ${next.naziv} na ${next.min} poena` : "Najviši nivo"}</p>
        <button type="button" class="btn btn-outline" data-a="verify">${ic("plus")}Potvrdi novu oblast</button>
      </div>
    </section>

    <section class="card pad" aria-labelledby="poeni-naslov">
      <h2 id="poeni-naslov" class="small strong icon-text mb-8">${ic("trophy")}Kako dobijaš poene</h2>
      <ul class="points-table">
        <li><span>Održan čas 1 na 1</span><strong>+${POENI.sesija}</strong></li>
        <li><span>Učenik na tvojoj radionici</span><strong>+${POENI.radionicaPoUceniku}</strong></li>
        <li><span>Ocena 5★ / 4★ / 3★ / 2★ / 1★</span><strong>${[5, 4, 3, 2, 1].map((n) => (POENI.ocena[n] > 0 ? "+" : "") + POENI.ocena[n]).join(" / ")}</strong></li>
        <li><span>Pohvala uz ocenu</span><strong>+${POENI.pohvala}</strong></li>
        <li><span>Položena provera znanja (po oblasti)</span><strong>+${POENI.proveraZnanja}</strong></li>
      </ul>
      ${events.length ? `<h3 class="kicker mt-16 mb-8">Tvoji poeni</h3><ul class="points-table">${events.map((e) => `<li><span>${esc(e.text)}</span><strong>+${e.pts}</strong></li>`).join("")}</ul>` : ""}
    </section>

    <section aria-labelledby="signali-naslov" class="stack">
      <h2 id="signali-naslov" class="h-xl">Signali učenika</h2>
      <ul class="cards cards-2">${sorted.map((s) => `<li>${signalCard(s)}</li>`).join("")}</ul>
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
        <textarea id="sig-text" rows="4" class="field" maxlength="500" placeholder="npr. Zaglavio sam sa rekurzijom u C++ pred takmičenje"></textarea>
      </div>
      <div class="grid-2">
        <div><label for="sig-level" class="label">Tvoj nivo</label>
          <select id="sig-level" class="field">${LEVELS.map((l) => `<option value="${l.id}" ${l.id === level ? "selected" : ""}>${l.label}</option>`).join("")}</select></div>
        <div><label for="sig-style" class="label">Stil učenja</label>
          <select id="sig-style" class="field">${STYLES.map((s) => `<option value="${s.id}" ${s.id === style ? "selected" : ""}>${s.label}</option>`).join("")}</select></div>
      </div>
    </div>
    <aside class="suggest">
      ${label("Predlozi tagova", "tags")}
      <div id="sug"></div>
    </aside>
    <div class="span-2">
      <button type="submit" class="btn btn-primary btn-block" id="sig-send">${ic("radio")}Pošalji signal</button>
    </div>
  </form>`;

  const sug = m.body.querySelector("#sug");
  const send = m.body.querySelector("#sig-send");

  // Crta samo predloge, da kucanje u polju ne izgubi fokus.
  function drawSuggestions() {
    const found = suggestTags(text);
    const list = found.length ? found : FALLBACK;
    sug.innerHTML = `
      <p class="muted xs mb-8">${found.length ? "Prepoznato iz ključnih reči u tvom opisu. Klikni na predlog da ga izabereš." : "Počni da kucaš — ili izaberi neki od čestih predloga."}</p>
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
    state.signals.unshift({ id: state.nextId, code: "Tvoj signal", meta: "Poslato iz Moda Učenik", text: text.trim(), category: picked.category, tag: picked.tag, level, style, own: true });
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
    // shortcut: primer-mentori nemaju nalog pa "prihvate" sami posle pauze; sa back/ prihvata pravi mentor.
    setTimeout(() => {
      if (state.requests[id] !== "pending") return;
      state.requests[id] = "accepted";
      save();
      refresh();
    }, 1400);
  }
  if (d.held) state.requests[Number(d.held)] = "done";
  if (d.rate) {
    const m = MENTORS.find((x) => x.id === Number(d.rate));
    return openRating({ title: m.realName, subtitle: `čas 1 na 1 · ${m.subtags[0] ?? ""}`, mentorId: m.id });
  }
  if (d.delsignal) state.signals = state.signals.filter((s) => s.id !== Number(d.delsignal));
  if (d.accept) state.signalStatus[Number(d.accept)] = "accepted";
  if (d.sdone) state.signalStatus[Number(d.sdone)] = "done";
  save();
  refresh();
});

app.addEventListener("change", (e) => {
  if (e.target.dataset.filter) setFilter(e.target.dataset.filter, e.target.value);
});

start(render);
