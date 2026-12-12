// Javni profil mentora: /mentor?code=M-XXXX. Sve što se vidi je anonimno — šifra, znanje, stil i rezultati.

const app = document.getElementById("app");
const code = new URLSearchParams(location.search).get("code") ?? "";

async function render() {
  if (!/^M-[A-Z0-9]{2,10}$/.test(code)) {
    app.innerHTML = `<div class="card empty"><p class="strong">Mentor nije pronađen.</p><a href="/signali" class="btn btn-outline mt-16">Nazad na mentore</a></div>`;
    return;
  }
  const [p, mentorstva] = await Promise.all([api("/mentori/" + encodeURIComponent(code)), me ? api("/mentorstva").catch(() => []) : []]);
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
        </div>
        ${ja ? "" : reportBtn(p.anon_code, "profil mentora")}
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
  if (b.dataset.zatrazi) {
    if (!me) return (location.href = "/nalog");
    return act(() => api("/mentorstva", { method: "POST", body: { mentor_code: code, oblast: b.dataset.zatrazi } }), "Zahtev je poslat mentoru");
  }
});

start(render, { snimak: true });
