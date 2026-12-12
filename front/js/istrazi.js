// Istraži / Tabla: za učenika mentori i moja mentorstva, za mentora tabla signala i zahtevi.

const app = document.getElementById("app");
const FILTER_KEYS = ["kat", "tag", "nivo", "stil"];
const SKIP_KEY = "mentorstvo2-preskoceni";
const skipped = () => JSON.parse(localStorage.getItem(SKIP_KEY) || "[]");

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

// ---------- Mentorstvo (ista kartica za obe strane) ----------
function contactBox(k) {
  return `<div class="ok-box small stack-sm">
    <p class="ok-title">${ic("lock-open")}${esc(k.ime)}${k.godine ? `, ${k.godine} god.` : ""}</p>
    <p>${[k.skola, k.grad].filter(Boolean).map(esc).join(" · ")}</p>
    <p>${ic("mail", "inline-ic")} <a href="mailto:${esc(k.email)}">${esc(k.email)}</a>${k.kontakt ? ` · ${esc(k.kontakt)}` : ""}</p>
  </div>`;
}

function mentorstvoCard(m) {
  const ucenik = m.moja_uloga === "ucenik";
  const ja = ucenik ? m.ucenik_prihvatio : m.mentor_prihvatio;
  let body = "";
  if (m.status === "ceka")
    body = ja
      ? `<p class="info-box">Čeka se odgovor druge strane.</p>`
      : `<p class="small">${ucenik ? "Mentor je prihvatio tvoj signal." : "Učenik traži mentorstvo."} Kad prihvatiš, oboje vidite kontakt.</p>
         <div class="card-btns mt-8">
           <button type="button" class="btn btn-outline" data-m="odbij" data-id="${m.id}">${ic("x")}Odbij</button>
           <button type="button" class="btn btn-primary" data-m="prihvati" data-id="${m.id}">${ic("check")}Prihvati</button>
         </div>`;
  if (m.status === "aktivno")
    body = `${contactBox(m.druga_strana)}
      <button type="button" class="btn btn-primary btn-block mt-8" data-m="zavrsi" data-id="${m.id}">${ic("calendar-check")}Čas je održan</button>`;
  if (m.status === "zavrseno")
    body = ucenik && !m.ocenjeno
      ? `<button type="button" class="btn btn-primary btn-block" data-m="oceni" data-id="${m.id}">${ic("star")}Oceni mentora</button>`
      : `<p class="info-box">${ucenik ? "Ocenio si ovog mentora. Hvala!" : "Čas je održan."}</p>`;
  if (m.status === "odbijeno") body = `<p class="info-box muted">Odbijeno.</p>`;

  return `<article class="card item">
    <div class="who">
      ${geoAvatar(m.druga_strana_code, "avatar-sm")}
      <div class="who-text"><h3>${ucenik ? "Mentor" : "Učenik"} ${esc(m.druga_strana_code)}</h3><p class="muted xs">${fmtDate(m.created_at)}</p></div>
    </div>
    <div class="chips mt-12">${catBadge(m.oblast.slug)}<span class="tag">${{ ceka: "na čekanju", aktivno: "aktivno", zavrseno: "završeno", odbijeno: "odbijeno" }[m.status]}</span></div>
    <div class="item-foot" aria-live="polite">${body}</div>
  </article>`;
}

// ---------- Mod Učenik ----------
function mentorCard(k, mojaMentorstva, f) {
  const predaje = k.vestine.filter((v) => v.uloga === "predaje");
  const oblast = predaje.find((v) => v.oblast.slug === f.kat) ?? predaje[0];
  const veza = mojaMentorstva.find((m) => m.druga_strana_code === k.anon_code && ["ceka", "aktivno"].includes(m.status));
  const st = k.statistika;
  const action = veza
    ? `<p class="info-box">${veza.status === "aktivno" ? "Mentorstvo je aktivno — vidi gore." : "Zahtev poslat. Čeka se odgovor mentora…"}</p>`
    : `<div class="card-btns">
        <button type="button" class="btn btn-outline" data-skip="${esc(k.anon_code)}">${ic("x")}Preskoči</button>
        <button type="button" class="btn btn-primary" data-request="${esc(k.anon_code)}" data-oblast="${oblast.oblast.slug}">${ic("check")}Zatraži mentorstvo</button>
      </div>`;
  return `<article class="card item">
    <div class="who">
      ${geoAvatar(k.anon_code)}
      <div class="who-text"><h3>${ic("lock", "muted")}Mentor ${esc(k.anon_code)}</h3><p class="muted xs">Identitet skriven do obostranog prihvatanja</p></div>
    </div>
    <div class="chips mt-16">${predaje.map((v) => catBadge(v.oblast.slug)).join("")}${reasonChips(matchReasons(k, me))}</div>
    ${k.profil?.ciljevi ? `<p class="small mt-12">${esc(k.profil.ciljevi)}</p>` : ""}
    <div class="chips chips-tight mt-12">${predaje.flatMap((v) => (v.teme ? v.teme.split(", ") : [])).map(tagSpan).join("")}</div>
    <p class="muted xs mt-8">${predaje.map((v) => `${v.oblast.naziv}: ${levelLabel(v.nivo)}`).join(" · ")}${k.profil ? ` — ${k.profil.stil.split(",").map(styleLabel).join(", ")}` : ""}</p>
    <div class="stats">
      <span class="stat">${ic("trophy", "c-success")}${st.poeni} poena · ${st.nivo}</span>
      <span class="stat">${ratingText(st)}</span>
    </div>
    <div class="chips chips-tight mt-8">${predaje.filter((v) => v.verifikacija === "potvrdjena").map(verifiedBadge).join("")}</div>
    <div class="item-foot" aria-live="polite">${action}</div>
  </article>`;
}

async function studentDashboard() {
  const f = getFilters();
  const q = new URLSearchParams({ ...(f.kat && { oblast: f.kat }), ...(f.nivo && { nivo: f.nivo }), ...(f.stil && { stil: f.stil }) });
  const [mentori, mentorstva, signali] = await Promise.all([
    api("/mentori?" + q),
    me ? api("/mentorstva") : [],
    me ? api("/signali/moji") : [],
  ]);
  const moja = mentorstva.filter((m) => m.moja_uloga === "ucenik");
  const skip = skipped();
  const visible = mentori.filter((k) => !skip.includes(k.anon_code) && (!f.tag || k.vestine.some((v) => v.uloga === "predaje" && v.teme.includes(f.tag))));
  // Prvo oni sa najviše razloga za poklapanje; server ih je već složio po skoru i poenima.
  visible.sort((a, b) => matchReasons(b, me).length - matchReasons(a, me).length);
  const subtags = f.kat ? getCategory(f.kat)?.subtags ?? [] : CATEGORIES.flatMap((c) => c.subtags);
  const selects = [
    { key: "kat", label: "Kategorija", options: CATEGORIES.map((c) => [c.id, c.label]) },
    { key: "tag", label: "Pod-tag", options: subtags.map((t) => [t, t]) },
    { key: "nivo", label: "Nivo", options: LEVELS.map((l) => [l.id, l.label]) },
    { key: "stil", label: "Stil učenja", options: STYLES.map((s) => [s.id, s.label]) },
  ];
  const otvoreni = signali.filter((s) => s.status === "otvoren");

  return `<div class="stack-lg">
    <div class="page-head">
      <div>
        <p class="eye">Učenik</p>
        <h1 class="page-title mt-4">Mentori za tebe</h1>
        <p class="muted small mt-4 measure">Vidiš znanje, stil i rezultate — ne ime, školu ni lice. Identitet se otključava tek kad oboje prihvatite.</p>
      </div>
      <button type="button" class="btn btn-primary" data-a="signal">${ic("plus")}Pošalji Signal</button>
    </div>

    ${!me ? loginNeeded("slanje signala i traženje mentora") : me.profil ? "" : `<div class="card notice">
      <p class="small">Popuni anketu od 3 koraka i videćeš zašto ti koji mentor odgovara.</p>
      <a href="anketa.html" class="btn btn-outline">Popuni anketu</a>
    </div>`}

    ${moja.length ? `<section aria-labelledby="moja-m" class="stack">
      <h2 id="moja-m" class="h-xl">Moja mentorstva</h2>
      <ul class="cards cards-3">${moja.map((m) => `<li>${mentorstvoCard(m)}</li>`).join("")}</ul>
    </section>` : ""}

    ${otvoreni.length ? `<section aria-label="Tvoji signali" class="card pad">
      <h2 class="small strong icon-text mb-8">${ic("radio")}Tvoji otvoreni signali</h2>
      <ul class="stack-sm">${otvoreni.map((s) => `<li class="chips small">${catBadge(s.oblast.slug)}${tagSpan(s.naslov)}<span class="muted">${esc(s.opis)}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-cancel="${s.id}">${ic("x")}Otkaži</button></li>`).join("")}</ul>
    </section>` : ""}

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

    <div class="row-between">
      <p class="muted small" role="status">Prikazano mentora: <span class="mono strong fg">${visible.length}</span></p>
      ${skip.length ? `<button type="button" class="btn btn-ghost btn-sm" data-a="restore">Vrati preskočene (${skip.length})</button>` : ""}
    </div>

    ${visible.length === 0
      ? `<div class="card empty"><p class="strong">${mentori.length ? "Nema mentora za ove filtere." : "Još nema mentora."}</p><p class="muted small mt-4">${mentori.length ? "Poništi neki filter ili pošalji signal da te mentori sami pronađu." : "Pošalji signal — stići će do svakog mentora te oblasti čim se prijavi. Znaš nešto dobro? Prebaci se na Mentor u vrhu stranice."}</p></div>`
      : `<ul class="cards cards-3">${visible.map((k) => `<li>${mentorCard(k, moja, f)}</li>`).join("")}</ul>`}
  </div>`;
}

// ---------- Mod Mentor ----------
async function mentorDashboard() {
  if (!me) return `<div class="stack-lg"><div><p class="eye">Mentor</p><h1 class="page-title mt-4">Mentorska tabla</h1></div>${loginNeeded("mentorsku tablu")}</div>`;
  me = await api("/auth/ja");
  const [tabla, mentorstva, pravila, admin] = await Promise.all([
    api("/signali/tabla"),
    api("/mentorstva"),
    api("/poeni"),
    me.admin ? api("/admin/verifikacije") : [],
  ]);
  const moja = mentorstva.filter((m) => m.moja_uloga === "mentor" && m.status !== "odbijeno");
  const st = me.statistika;
  const predaje = me.vestine.filter((v) => v.uloga === "predaje");
  const potvrdjene = predaje.filter((v) => v.verifikacija === "potvrdjena");
  const next = [...pravila.nivoi].reverse().find((n) => n.min > st.poeni);
  const P = pravila.poeni;

  return `<div class="stack-lg">
    <div>
      <p class="eye">Mentor</p>
      <h1 class="page-title mt-4">Mentorska tabla</h1>
      <p class="muted small mt-4 measure">Signali učenika stižu bez imena. Vidiš samo signale iz oblasti koje predaješ.</p>
    </div>

    <section aria-label="Status mentora" class="pro">
      <div class="pro-top">
        <div class="stack-sm">
          <p class="pro-pill">${ic("shield-check")}${st.nivo}</p>
          <p class="small" role="status">Potvrđene oblasti: <strong>${potvrdjene.length ? potvrdjene.map((v) => v.oblast.naziv).join(", ") : "još nijedna"}</strong></p>
          ${predaje.some((v) => v.verifikacija === "ceka") ? `<p class="xs">Na proveri: ${predaje.filter((v) => v.verifikacija === "ceka").map((v) => v.oblast.naziv).join(", ")}</p>` : ""}
        </div>
        <dl class="pro-stats">
          <div><dt>Poeni (od rada)</dt><dd>${ic("trophy", "c-success-light")}${st.poeni}</dd></div>
          <div><dt>Ocena učenika</dt><dd class="small-dd">${st.prosek === null ? `${ic("star", "c-star")}${st.broj_ocena ? `${st.broj_ocena} ocena — prosek od ${pravila.min_ocena}` : "još nema ocena"}` : `${ic("star", "c-star")}${st.prosek.toFixed(2)} (${st.broj_ocena})`}</dd></div>
        </dl>
      </div>
      <div class="pro-foot">
        <p class="xs">${next ? `Sledeći nivo: ${next.naziv} na ${next.min} poena (još ${next.min - st.poeni})` : "Najviši nivo"}</p>
        <button type="button" class="btn btn-outline" data-a="verify">${ic("plus")}Potvrdi oblast</button>
      </div>
    </section>

    <section class="card pad" aria-labelledby="poeni-naslov">
      <h2 id="poeni-naslov" class="small strong icon-text mb-8">${ic("trophy")}Kako dobijaš poene</h2>
      <p class="muted xs mb-8">Poeni dolaze od tvog rada. Ocene učenika su posebno — vidi se prosek zvezdica i ne menja poene.</p>
      <ul class="points-table">
        <li><span>Održan čas 1 na 1</span><strong>+${P.cas}</strong></li>
        <li><span>Svaki učenik na tvojoj održanoj radionici</span><strong>+${P.ucenik_na_radionici}</strong></li>
        <li><span>Potvrđena oblast (mini-test ili sertifikat)</span><strong>+${P.provera}</strong></li>
        <li><span>Signal prihvaćen za manje od 24 h</span><strong>+${P.brz_odgovor}</strong></li>
      </ul>
      ${st.istorija.length ? `<h3 class="kicker mt-16 mb-8">Tvoji poeni</h3><ul class="points-table">${st.istorija.map((e) => `<li><span>${esc(e.tekst)}</span><strong>+${e.poeni}</strong></li>`).join("")}</ul>` : ""}
    </section>

    ${moja.length ? `<section aria-labelledby="moja-m" class="stack">
      <h2 id="moja-m" class="h-xl">Moji učenici</h2>
      <ul class="cards cards-3">${moja.map((m) => `<li>${mentorstvoCard(m)}</li>`).join("")}</ul>
    </section>` : ""}

    <section aria-labelledby="signali-naslov" class="stack">
      <h2 id="signali-naslov" class="h-xl">Signali učenika</h2>
      ${!predaje.length
        ? `<div class="card empty"><p class="strong">Prvo potvrdi oblast koju predaješ.</p><p class="muted small mt-4">Signali stižu samo iz oblasti koje predaješ.</p><button type="button" class="btn btn-primary mt-16" data-a="verify">Potvrdi oblast</button></div>`
        : !tabla.length
          ? `<div class="card empty"><p class="strong">Trenutno nema otvorenih signala u tvojim oblastima.</p></div>`
          : `<ul class="cards cards-2">${tabla.map((s) => `<li><article class="card item">
              <div class="who">
                ${geoAvatar(s.autor_code, "avatar-sm")}
                <div class="who-text"><h3>Učenik ${esc(s.autor_code)}</h3><p class="muted xs">${fmtDate(s.created_at)}</p></div>
              </div>
              <p class="small strong mt-12">${esc(s.naslov)}</p>
              ${s.opis ? `<p class="small mt-4">${esc(s.opis)}</p>` : ""}
              <div class="chips chips-tight mt-12">${catBadge(s.oblast.slug)}${tagSpan(levelLabel(s.nivo))}</div>
              <div class="item-foot"><button type="button" class="btn btn-primary" data-accept="${s.id}">${ic("check")}Prihvati signal</button></div>
            </article></li>`).join("")}</ul>`}
    </section>

    ${me.admin ? `<section aria-labelledby="admin-naslov" class="card pad">
      <h2 id="admin-naslov" class="small strong icon-text mb-8">${ic("shield")}Admin: dokazi na proveri</h2>
      ${admin.length ? `<ul class="stack-sm">${admin.map((v) => `<li class="row-between small">
        <span>${catBadge(v.oblast.slug)} ${esc(v.ime)} (${esc(v.anon_code)}) — ${/^https?:\/\//.test(v.dokaz) ? `<a href="${esc(v.dokaz)}" target="_blank" rel="noopener noreferrer">${esc(v.dokaz)}</a>` : esc(v.dokaz)}</span>
        <span class="row-actions"><button type="button" class="btn btn-outline btn-sm" data-admin="${v.id}" data-ok="0">Odbij</button><button type="button" class="btn btn-primary btn-sm" data-admin="${v.id}" data-ok="1">Potvrdi</button></span>
      </li>`).join("")}</ul>` : `<p class="muted small">Nema dokaza na čekanju.</p>`}
    </section>` : ""}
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
  let level = me.vestine.find((v) => v.uloga === "uci")?.nivo ?? "pocetni";
  const m = openModal({ title: "Pošalji signal", description: "Opiši oblast ili problem. Mentori vide signal bez tvog imena.", wide: true, onClose: refresh });

  m.body.innerHTML = `<form class="signal-form">
    <div class="stack">
      <div>
        <label for="sig-text" class="label">Šta ti treba?</label>
        <textarea id="sig-text" rows="4" class="field" maxlength="2000" placeholder="npr. Zaglavio sam sa rekurzijom u C++ pred takmičenje"></textarea>
      </div>
      <div><label for="sig-level" class="label">Tvoj nivo</label>
        <select id="sig-level" class="field">${LEVELS.map((l) => `<option value="${l.id}" ${l.id === level ? "selected" : ""}>${l.label}</option>`).join("")}</select></div>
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
      <div class="chips-col">${list.map((s, i) => `<button type="button" class="chip ${picked?.tag === s.tag ? "on" : ""}" aria-pressed="${picked?.tag === s.tag}" data-i="${i}">${ic("plus")}${getCategory(s.category).label} · ${s.tag}</button>`).join("")}</div>`;
    sug.dataset.list = JSON.stringify(list);
    send.disabled = !picked || !text.trim();
    m.draw();
  }

  m.body.querySelector("#sig-text").addEventListener("input", (e) => {
    text = e.target.value;
    drawSuggestions();
  });
  m.body.querySelector("#sig-level").addEventListener("change", (e) => (level = e.target.value));
  sug.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    picked = JSON.parse(sug.dataset.list)[Number(b.dataset.i)];
    drawSuggestions();
  });
  m.body.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!picked || !text.trim()) return;
    send.disabled = true;
    try {
      await api("/signali", { method: "POST", body: { oblast: picked.category, naslov: picked.tag, opis: text.trim(), nivo: level } });
      flash("Signal je poslat mentorima te oblasti");
      m.close();
    } catch (err) {
      flash(err.message, true);
      send.disabled = false;
    }
  });
  drawSuggestions();
}

// ---------- Crtanje i klikovi ----------
async function render() {
  app.innerHTML = `<p class="muted small">Učitavanje…</p>`;
  app.innerHTML = mode() === "mentor" ? await mentorDashboard() : await studentDashboard();
}

app.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.a === "signal") return me ? openSignal() : (location.href = "nalog.html");
  if (d.a === "verify") return openVerification();
  if (d.a === "reset") {
    history.replaceState(null, "", location.pathname);
    return refresh();
  }
  if (d.a === "restore") {
    localStorage.removeItem(SKIP_KEY);
    return refresh();
  }
  if (d.skip) {
    localStorage.setItem(SKIP_KEY, JSON.stringify([...skipped(), d.skip]));
    return refresh();
  }
  if (d.request) {
    if (!me) return (location.href = "nalog.html");
    return act(() => api("/mentorstva", { method: "POST", body: { mentor_code: d.request, oblast: d.oblast } }), "Zahtev je poslat mentoru");
  }
  if (d.m === "oceni") {
    const id = Number(d.id);
    return openRating({ title: "Mentorstvo", subtitle: "čas 1 na 1", send: (o) => api(`/mentorstva/${id}/ocena`, { method: "POST", body: o }) });
  }
  if (d.m) {
    const poruke = { prihvati: "Prihvaćeno", odbij: "Odbijeno", zavrsi: "Čas je označen kao održan" };
    return act(() => api(`/mentorstva/${d.id}/${d.m}`, { method: "POST" }), poruke[d.m]);
  }
  if (d.cancel) return act(() => api(`/signali/${d.cancel}/otkazi`, { method: "POST" }), "Signal je otkazan");
  if (d.accept) return act(() => api(`/signali/${d.accept}/prihvati`, { method: "POST" }), "Prihvaćeno — čeka se potvrda učenika");
  if (d.admin) return act(() => api(`/admin/verifikacije/${d.admin}`, { method: "POST", body: { potvrdi: d.ok === "1" } }), "Sačuvano");
});

app.addEventListener("change", (e) => {
  if (e.target.dataset.filter) setFilter(e.target.dataset.filter, e.target.value);
});

start(render);
