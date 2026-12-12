// Grupe: lista radionica; učenik se prijavljuje i posle održane ocenjuje, mentor zakazuje svoje.

const app = document.getElementById("app");

function workshopCard(w) {
  const full = w.broj_ucesnika >= w.max_ucesnika;
  let actions;
  if (w.moja)
    actions = w.status === "odrzana"
      ? `<p class="ok-box ok-strong icon-text">${ic("check")}Održana · ${w.broj_ucesnika} učenika</p>`
      : `<p class="muted small">Prijavljenih učenika: ${w.broj_ucesnika}</p>
         <button type="button" class="btn btn-primary btn-block" data-wdone="${w.id}">${ic("calendar-check")}Radionica je održana</button>`;
  else if (w.status === "odrzana")
    actions = !w.prijavljen
      ? `<p class="info-box muted">Radionica je održana.</p>`
      : w.ocenjeno
        ? `<p class="info-box">Ocenio si ovu radionicu. Hvala!</p>`
        : `<button type="button" class="btn btn-primary btn-block" data-rate="${w.id}">${ic("star")}Oceni mentora radionice</button>`;
  else if (w.prijavljen)
    actions = `<p class="ok-box ok-strong icon-text">${ic("check")}Mesto ti je rezervisano</p>
      ${w.link ? `<p class="small">${ic("link", "inline-ic")} ${/^https?:\/\//.test(w.link) ? `<a href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">${esc(w.link)}</a>` : esc(w.link)}</p>` : ""}
      <button type="button" class="btn btn-outline btn-block" data-leave="${w.id}">Odjavi se</button>`;
  else actions = `<button type="button" class="btn btn-primary btn-block" data-join="${w.id}" ${full ? "disabled" : ""}>${full ? "Popunjeno" : "Pridruži se grupi"}</button>`;

  const kal = (w.prijavljen || w.moja) && w.status !== "odrzana"
    ? gcalBtn({ naslov: `MentorHub radionica — ${w.naslov}`, vreme: w.vreme, minuta: w.trajanje_min, opis: w.opis, mesto: w.link ?? "" }) : "";
  return `<article class="card item ${w.moja ? "own" : ""}" id="r-${w.id}">
    <div class="row-between">
      ${catBadge(w.oblast.slug)}
      ${w.moja ? "" : reportBtn(w.mentor_code, "radionica: " + w.naslov)}
    </div>
    <h2 class="h-lg mt-12">${esc(w.naslov)}</h2>
    ${w.opis ? `<p class="muted small mt-4">${esc(w.opis)}</p>` : ""}
    <div class="seats mt-12" title="${w.broj_ucesnika} od ${w.max_ucesnika} mesta">
      <span class="xs muted icon-text">${ic("users")}${full ? "Popunjeno" : `Slobodno ${w.max_ucesnika - w.broj_ucesnika} od ${w.max_ucesnika} mesta`}</span>
      <span class="bar" role="presentation"><span style="width:${Math.round((100 * w.broj_ucesnika) / w.max_ucesnika)}%"></span></span>
    </div>
    <dl class="meta">
      <div class="icon-text">${ic("presentation", "muted")}<dt class="sr-only">Mentor</dt><dd>${w.moja ? "Ti" : `<a href="${mentorHref(w.mentor_code)}" class="who-link">Mentor ${esc(w.mentor_code)}</a>`} · ${levelLabel(w.nivo)}</dd></div>
      <div class="icon-text">${ic("calendar", "muted")}<dt class="sr-only">Termin</dt><dd class="xs">${fmtDate(w.vreme)} · ${w.trajanje_min} min</dd></div>
    </dl>
    <div class="item-foot stack-sm" aria-live="polite">${actions}${kal}
      ${je_mod() && !w.moja && w.status !== "odrzana" ? `<button type="button" class="btn btn-ghost btn-sm" data-ukloni="${w.id}">${ic("trash-2")}Otkaži radionicu (moderator)</button>` : ""}</div>
  </article>`;
}

async function render() {
  const radionice = await api("/radionice");
  const predstojece = radionice.filter((w) => w.status !== "odrzana").sort((a, b) => new Date(a.vreme) - new Date(b.vreme));
  const odrzane = radionice.filter((w) => w.status === "odrzana");
  // kalendar: predstojeće grupisane po danu
  const poDanu = new Map();
  for (const w of predstojece) {
    const dan = new Date(w.vreme).toDateString();
    poDanu.set(dan, [...(poDanu.get(dan) ?? []), w]);
  }
  const naslovDana = (w) => {
    const k = kadJe(w.vreme);
    const dan = new Date(w.vreme).toLocaleDateString("sr-Latn-RS", { weekday: "long", day: "numeric", month: "long" });
    return ["danas", "sutra"].includes(k) ? `${k[0].toUpperCase() + k.slice(1)} · ${dan}` : dan[0].toUpperCase() + dan.slice(1);
  };
  app.innerHTML = `<div class="stack-lg">
    <div class="page-head">
      <div>
        <p class="eye">Grupe</p>
        <h1 class="page-title mt-4">Grupne radionice</h1>
        <p class="muted small mt-4 measure">Nekoliko učenika sličnog nivoa, jedan mentor, jedan termin.</p>
      </div>
      ${mode() === "mentor" ? `<button type="button" class="btn btn-primary" data-a="new">${ic("plus")}Zakaži grupnu radionicu</button>` : ""}
    </div>
    ${me ? "" : loginNeeded("prijavu na radionicu")}
    ${predstojece.length
      ? [...poDanu.values()].map((dan) => `<section class="dan" aria-label="${esc(naslovDana(dan[0]))}">
          <h2 class="dan-naslov">${ic("calendar-days")}${esc(naslovDana(dan[0]))} <span class="muted xs">${dan.length === 1 ? "1 radionica" : dan.length + " radionice"}</span></h2>
          <ul class="cards cards-2">${dan.map((w) => `<li>${workshopCard(w)}</li>`).join("")}</ul>
        </section>`).join("")
      : `<div class="card empty"><p class="strong">Još nema zakazanih radionica.</p><p class="muted small mt-4">Mentori ih zakazuju kad se prebace na Mentor u vrhu stranice.</p></div>`}
    ${odrzane.length ? `<details class="card pad"><summary class="small strong icon-text">${ic("history")}Održane radionice (${odrzane.length})</summary>
      <ul class="cards cards-2 mt-12">${odrzane.map((w) => `<li>${workshopCard(w)}</li>`).join("")}</ul></details>` : ""}
  </div>`;
}

function openWorkshopForm() {
  const potvrdjene = me.vestine.filter((v) => v.uloga === "predaje" && v.verifikacija === "potvrdjena");
  const m = openModal({ title: "Zakaži grupnu radionicu", description: "Radionicu vode samo mentori u potvrđenoj oblasti.", onClose: refresh });
  if (!potvrdjene.length) {
    m.body.innerHTML = `<div class="stack"><p class="small">Prvo potvrdi oblast koju predaješ (mini-test ili sertifikat).</p>
      <button type="button" class="btn btn-primary btn-block">Potvrdi oblast</button></div>`;
    m.body.querySelector("button").onclick = () => {
      m.close();
      openVerification();
    };
    return m.draw();
  }
  const opts = (list, sel) => list.map(([v, l]) => `<option value="${v}" ${v === sel ? "selected" : ""}>${l}</option>`).join("");
  m.body.innerHTML = `<form class="stack">
    <div><label for="w-title" class="label">Naziv radionice</label>
      <input id="w-title" name="naslov" required minlength="3" maxlength="160" class="field" placeholder="npr. Uvod u Python kroz male igre"></div>
    <div><label for="w-opis" class="label">Opis (opciono)</label><textarea id="w-opis" name="opis" rows="2" maxlength="2000" class="field"></textarea></div>
    <div class="grid-2">
      <div><label for="w-cat" class="label">Oblast</label><select id="w-cat" name="oblast" class="field">${opts(potvrdjene.map((v) => [v.oblast.slug, v.oblast.naziv]))}</select></div>
      <div><label for="w-level" class="label">Nivo grupe</label><select id="w-level" name="nivo" class="field">${opts(LEVELS.map((l) => [l.id, l.label]), "pocetni")}</select></div>
      <div><label for="w-cap" class="label">Broj mesta</label><select id="w-cap" name="max_ucesnika" class="field">${opts(["4", "5", "6", "8", "10", "12"].map((n) => [n, n]), "6")}</select></div>
      <div><label for="w-dur" class="label">Trajanje</label><select id="w-dur" name="trajanje_min" class="field">${opts([["45", "45 min"], ["60", "60 min"], ["90", "90 min"], ["120", "120 min"]], "60")}</select></div>
    </div>
    <div><label for="w-when" class="label">Termin</label><input id="w-when" name="vreme" type="datetime-local" required class="field"></div>
    <div><label for="w-link" class="label">Link za poziv ili adresa (vide samo prijavljeni)</label><input id="w-link" name="link" maxlength="255" class="field" placeholder="https://meet.google.com/…"></div>
    <button type="submit" class="btn btn-primary btn-block">Zakaži radionicu</button>
  </form>`;
  m.draw();

  m.body.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const body = {
      ...f,
      naslov: f.naslov.trim(),
      opis: f.opis.trim(),
      link: f.link.trim() || null,
      max_ucesnika: Number(f.max_ucesnika),
      min_ucesnika: 1,
      trajanje_min: Number(f.trajanje_min),
      vreme: new Date(f.vreme).toISOString(), // lokalno vreme → UTC
    };
    try {
      await api("/radionice", { method: "POST", body });
      flash("Radionica je zakazana");
      m.close();
    } catch (err) {
      flash(err.message, true);
    }
  });
}

app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.a === "new") return me ? openWorkshopForm() : (location.href = "/nalog");
  if (d.join) return me ? act(() => api(`/radionice/${d.join}/prijava`, { method: "POST" }), "Prijavljen si na radionicu") : (location.href = "/nalog");
  if (d.leave) return act(() => api(`/radionice/${d.leave}/prijava`, { method: "DELETE" }), "Odjavljen si");
  if (d.wdone) return act(() => api(`/radionice/${d.wdone}/odrzana`, { method: "POST" }), "Radionica je označena kao održana");
  if (d.report) return openReport(d.report, d.gde);
  if (d.ukloni && confirm("Otkazati ovu radionicu? Upisuje se u dnevnik moderacije."))
    return act(() => api(`/admin/radionice/${d.ukloni}`, { method: "DELETE" }), "Radionica je otkazana");
  if (d.rate) {
    const id = Number(d.rate);
    openRating({ title: "Grupna radionica", subtitle: "posle održane radionice", send: (o) => api(`/radionice/${id}/ocena`, { method: "POST", body: o }) });
  }
});

// /grupe#r-12 (sa profila mentora) → skroluj do radionice i istakni je
function istakniIzAdrese() {
  const el = location.hash.startsWith("#r-") && document.getElementById(location.hash.slice(1));
  if (!el) return;
  el.closest("details")?.setAttribute("open", "");
  el.scrollIntoView?.({ block: "center", behavior: "smooth" });
  el.classList.add("istaknut");
  setTimeout(() => el.classList.remove("istaknut"), 2500);
}
window.addEventListener("hashchange", istakniIzAdrese);

start(async () => {
  await render();
  istakniIzAdrese();
});
