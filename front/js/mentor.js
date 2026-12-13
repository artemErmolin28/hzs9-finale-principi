// Javni profil mentora: /mentor?code=M-XXXX. Sve što se vidi je anonimno — šifra, znanje, stil i rezultati.

const app = document.getElementById("app");
const code = new URLSearchParams(location.search).get("code") ?? "";

const nemaProfila = `<div class="card empty"><p class="strong">Profil nije pronađen.</p><a href="/signali" class="btn btn-outline mt-16">Nazad na Signale</a></div>`;

// Dugme za prijateljstvo zavisi od toga da li već postoji veza sa ovom šifrom
function prijateljDugme(prijatelji) {
  if (me?.anon_code === code) return "";
  const v = prijatelji.find((x) => x.code === code);
  if (!v) return `<button type="button" class="btn btn-outline btn-sm" data-prijatelj="dodaj">${ic("user-plus")}Dodaj za prijatelja</button>`;
  if (v.status === "prihvaceno") return `<a class="btn btn-outline btn-sm" href="/poruke#prijatelj-${v.id}">${ic("message-circle")}Prijatelji ste · Piši poruku</a>`;
  if (v.smer === "primljen") return `<button type="button" class="btn btn-primary btn-sm" data-prijatelj="prihvati" data-id="${v.id}">${ic("user-check")}Prihvati prijateljstvo</button>`;
  return `<button type="button" class="btn btn-outline btn-sm" disabled>${ic("clock")}Zahtev je poslat</button>`;
}

// Učenik nema javni mentorski profil: vidi se samo šifra, oblasti iz ankete i dugme za prijateljstvo
function renderUcenik(u, prijatelji) {
  if (!u) return (app.innerHTML = nemaProfila);
  document.title = `Učenik ${u.anon_code} — MentorHub`;
  app.innerHTML = `<div class="stack-lg">
    <a href="/signali" class="btn btn-ghost btn-sm back-link">${ic("arrow-left")}Nazad na Signale</a>
    <section class="card pad profil-head">
      <div class="who who-3">
        ${geoAvatar(u.anon_code, "avatar-lg")}
        <div class="who-text">
          <p class="eye">Učenik</p>
          <h1 class="page-title icon-text">${ic("lock", "muted")}${esc(u.anon_code)}</h1>
          <p class="muted small">Ime se vidi tek kad oboje prihvatite prijateljstvo.</p>
        </div>
        <div class="profil-akcije">${prijateljDugme(prijatelji)}${me?.anon_code === u.anon_code ? "" : reportBtn(u.anon_code, "profil učenika")}</div>
      </div>
      ${u.oblasti.length ? `<div class="mt-16"><h2 class="kicker">Oblasti</h2><div class="chips chips-tight mt-8">${u.oblasti.map(tagSpan).join("")}</div></div>` : ""}
    </section>
  </div>`;
}

async function render() {
  if (!/^M-[A-Z0-9]{2,10}$/.test(code)) {
    app.innerHTML = nemaProfila;
    return;
  }
  const bez404 = (e) => { if (e.status === 404) return null; throw e; };
  const [p, mentorstva, prijatelji] = await Promise.all([
    api("/mentori/" + encodeURIComponent(code)).catch(bez404),
    me ? api("/mentorstva").catch(() => []) : [],
    me ? api("/prijatelji").catch(() => []) : [],
  ]);
  if (!p) return renderUcenik(await api("/korisnici/" + encodeURIComponent(code)).catch(bez404), prijatelji);
  document.title = `Mentor ${p.anon_code} — MentorHub`;
  const st = p.statistika;
  const predaje = p.vestine.filter((v) => v.uloga === "predaje");
  const ja = me?.anon_code === p.anon_code;
  const veza = (slug) => mentorstva.find((m) => m.druga_strana_code === p.anon_code && m.oblast.slug === slug && ["ceka", "aktivno"].includes(m.status));
  const stilovi = p.profil?.stil ? p.profil.stil.split(",").filter(Boolean).map(styleLabel) : [];

  app.innerHTML = `<div class="stack-lg">
    <a href="/signali" class="btn btn-ghost btn-sm back-link">${ic("arrow-left")}Svi mentori</a>

    <section class="card pad profil-head">
      <div class="who who-3">
        ${geoAvatar(p.anon_code, "avatar-lg")}
        <div class="who-text">
          <p class="eye">Mentor</p>
          <h1 class="page-title icon-text">${ic("lock", "muted")}${esc(p.anon_code)}</h1>
          <p class="muted small">Ime, škola i grad se otkrivaju tek kad oboje prihvatite mentorstvo.</p>
          ${st.dokazan_ocenama || st.nov ? `<p class="mt-8">${st.nov ? `<span class="tag">${ic("sprout")}Nov mentor</span>` : ocenamaBadge(st)}</p>` : ""}
        </div>
        <div class="profil-akcije">${me ? prijateljDugme(prijatelji) : ""}${ja ? "" : reportBtn(p.anon_code, "profil mentora")}</div>
      </div>
      <dl class="profil-stats mt-16">
        <div><dt>Poeni od rada</dt><dd>${ic("trophy", "c-success")}${st.poeni}</dd></div>
        <div><dt>Nivo</dt><dd>${esc(st.nivo)}</dd></div>
        <div><dt>Održanih časova</dt><dd>${ic("calendar-check", "muted")}${p.broj_casova}</dd></div>
        <div><dt>Ocena učenika</dt><dd>${ratingText(st)}</dd></div>
      </dl>
    </section>

    <div class="profil-grid">
      <section class="card pad stack" aria-labelledby="p-oblasti">
        <h2 id="p-oblasti" class="h-lg">Šta predaje</h2>
        <ul class="stack">${predaje.map((v) => {
          const m = veza(v.oblast.slug);
          return `<li class="oblast-red">
            <div class="row-between">${catBadge(v.oblast.slug)}<span class="xs muted">${levelLabel(v.nivo)}</span></div>
            ${v.teme ? `<div class="chips chips-tight mt-8">${v.teme.split(", ").map(tagSpan).join("")}</div>` : ""}
            ${v.verifikacija === "potvrdjena" ? `<div class="mt-8">${verifiedBadge(v)}</div>` : ""}
            ${ja ? "" : `<div class="mt-12">${m
              ? `<p class="info-box small">${m.status === "aktivno" ? `Mentorstvo je aktivno — <a href="/signali#m-${m.id}">otvori</a>` : "Zahtev je poslat. Čeka se odgovor."}</p>`
              : `<button type="button" class="btn btn-primary btn-sm" data-zatrazi="${v.oblast.slug}">${ic("send")}Zatraži mentorstvo — ${esc(v.oblast.naziv)}</button>`}</div>`}
          </li>`;
        }).join("")}</ul>
      </section>

      <section class="card pad stack" aria-labelledby="p-stil">
        <h2 id="p-stil" class="h-lg">Kako radi</h2>
        ${stilovi.length ? `<div class="chips chips-tight">${stilovi.map(tagSpan).join("")}</div>` : `<p class="muted small">Mentor još nije opisao svoj stil.</p>`}
        ${p.profil?.ciljevi ? `<p class="small">„${esc(p.profil.ciljevi)}“</p>` : ""}
        <h3 class="kicker mt-8">Šta učenici kažu</h3>
        ${Object.keys(p.pohvale).length || p.komentari.length
          ? `${Object.keys(p.pohvale).length ? `<div class="chips chips-tight">${Object.entries(p.pohvale).map(([t, n]) => `<span class="tag">${esc(t)} · ${n}</span>`).join("")}</div>` : ""}
             ${p.komentari.map((k) => `<blockquote class="komentar">„${esc(k)}“</blockquote>`).join("")}`
          : `<p class="muted small">${st.broj_ocena ? `Utisci se prikazuju od ${3} ocena (sada ${st.broj_ocena}).` : "Još nema ocena."}</p>`}
      </section>
    </div>

    ${p.kursevi.length ? `<section class="stack" aria-labelledby="p-kursevi">
      <h2 id="p-kursevi" class="h-xl">Kursevi</h2>
      <ul class="cards cards-2">${p.kursevi.map((k) => `<li><a class="card item mini-link" href="/kursevi#kurs-${k.id}">
        <div class="chips chips-tight">${catBadge(k.oblast.slug)}<span class="tag">${levelLabel(k.nivo)}</span></div>
        <h3 class="h-lg mt-8">${esc(k.naslov)}</h3>
        ${k.opis ? `<p class="muted small mt-4">${esc(k.opis)}</p>` : ""}
        <p class="xs muted mt-8">${k.trajanje ? esc(k.trajanje) + " · " : ""}${k.broj_upisanih} upisanih</p>
      </a></li>`).join("")}</ul>
    </section>` : ""}

    ${p.radionice.length ? `<section class="stack" aria-labelledby="p-radionice">
      <h2 id="p-radionice" class="h-xl">Predstojeće radionice</h2>
      <ul class="cards cards-2">${p.radionice.map((r) => `<li><a class="card item mini-link" href="/grupe#r-${r.id}">
        <div class="chips chips-tight">${catBadge(r.oblast.slug)}<span class="tag">${levelLabel(r.nivo)}</span></div>
        <h3 class="h-lg mt-8">${esc(r.naslov)}</h3>
        <p class="small mt-8 icon-text">${ic("calendar", "muted")}${new Date(r.vreme).toLocaleDateString("sr-Latn-RS", { weekday: "long", day: "numeric", month: "long" })} · ${r.trajanje_min} min</p>
        <p class="xs muted mt-4">Slobodno ${r.max_ucesnika - r.broj_ucesnika} od ${r.max_ucesnika} mesta</p>
      </a></li>`).join("")}</ul>
    </section>` : ""}
  </div>`;
}

app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.report) return openReport(b.dataset.report, b.dataset.gde);
  if (b.dataset.prijatelj) {
    if (!me) return (location.href = "/nalog");
    return b.dataset.prijatelj === "prihvati"
      ? act(() => api(`/prijatelji/${b.dataset.id}/prihvati`, { method: "POST" }), "Sada ste prijatelji")
      : act(() => api("/prijatelji", { method: "POST", body: { code } }), "Zahtev za prijateljstvo je poslat");
  }
  if (b.dataset.zatrazi) {
    if (!me) return (location.href = "/nalog");
    return act(() => api("/mentorstva", { method: "POST", body: { mentor_code: code, oblast: b.dataset.zatrazi } }), "Zahtev je poslat mentoru");
  }
});

start(render, { snimak: true });
