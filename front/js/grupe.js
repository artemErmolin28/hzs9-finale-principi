// Grupe: svako učenje je grupa (mentorstvo 1 na 1, radionica, kurs). Gore „Moje grupe“ u svim ulogama,
// ispod radionice: učenik se prijavljuje i posle održane ocenjuje, mentor zakazuje svoje.

const app = document.getElementById("app");
let radionice = [];
let mojeGrupe = [];

const VRSTE = { mentorstvo: ["handshake", "Mentorstvo 1 na 1"], radionica: ["calendar-days", "Radionica"], kurs: ["book-open", "Kurs"] };
const STATUSI = { ceka: "Čeka potvrdu", aktivno: "Aktivno", zavrseno: "Završeno", otvorena: "Prijave otvorene", popunjena: "Popunjena", odrzana: "Održana", aktivan: "Aktivan" };
const otvoriHref = (g) => (g.tip === "mentorstvo" ? `/signali#m-${g.id}` : g.tip === "kurs" ? `/kursevi#kurs-${g.id}` : `#r-${g.id}`);
const razgovorHref = (g) => (g.tip === "mentorstvo" ? `/poruke#mentor-${g.id}` : `/poruke#grupa-${g.id}`);

// Prazan spisak radionica: ako već imaš grupe (npr. kurs u IT), ne piše "nema ničega", nego da nema novih
function prazno() {
  const oblasti = [...new Set(mojeGrupe.map((g) => g.oblast.naziv))];
  return mojeGrupe.length
    ? `<div class="card empty"><p class="strong">Nema novih radionica${oblasti.length === 1 ? ` u oblasti ${esc(oblasti[0])}` : ""}.</p>
        <p class="muted small mt-4">Tvoje grupe su gore. Radionice su časovi uživo sa datumom i pojaviće se ovde čim ih neki mentor zakaže.</p></div>`
    : `<div class="card empty"><p class="strong">Još nema zakazanih radionica.</p><p class="muted small mt-4">Mentori ih zakazuju kad se prebace na Mentor u vrhu stranice.</p></div>`;
}

function mojaGrupaRed(g) {
  const [ikona, vrsta] = VRSTE[g.tip];
  const kad = g.vreme ? ` · ${g.tip === "mentorstvo" ? "čas " : ""}${dan(g.vreme)} u ${sat(g.vreme)}h` : "";
  return `<li class="mg-red">
    <span class="mg-ik" aria-hidden="true">${ic(ikona)}</span>
    <div class="mg-txt">
      <p class="xs muted">${vrsta} · <span class="mg-uloga ${g.uloga === "mentor" ? "vodis" : ""}">${g.uloga === "mentor" ? "vodiš" : "učiš"}</span>${g.ceka_mene ? ` · <span class="mg-ceka">čeka tvoju potvrdu</span>` : ""}</p>
      <p class="strong mg-naslov">${esc(g.naslov)}</p>
      <p class="xs muted">${esc(g.oblast.naziv)} · ${g.tip === "mentorstvo" ? (g.drugi_code ? `sa ${esc(g.drugi_code)}` : brojClanova(g.clanova)) : ["otkazana", "uklonjen"].includes(g.status) ? brojClanova(g.clanova) : clanoviBtn(g.id, brojClanova(g.clanova))} · ${STATUSI[g.status] ?? esc(g.status)}${kad}</p>
    </div>
    <div class="mg-akcije">
      ${g.razgovor ? `<a class="btn btn-ghost btn-sm" href="${razgovorHref(g)}">${ic("message-circle")}Razgovor</a>` : ""}
      <a class="btn ${g.ceka_mene ? "btn-primary" : "btn-outline"} btn-sm" href="${g.ceka_mene ? `/signali#m-${g.id}` : otvoriHref(g)}">${g.ceka_mene ? "Potvrdi" : "Otvori"}</a>
    </div>
  </li>`;
}

const dan = (iso) => {
  const d = new Date(iso).toLocaleDateString("sr-Latn-RS", { weekday: "long", day: "numeric", month: "long" });
  return d[0].toUpperCase() + d.slice(1);
};
const sat = (iso) => new Date(iso).toLocaleTimeString("sr-Latn-RS", { hour: "2-digit", minute: "2-digit" });

// Otključano posle prijave (i mentoru): tačan termin + kako se učestvuje.
const pristup = (w) => `<div class="pristup">
  <p class="xs muted">Termin</p>
  <p class="strong icon-text">${ic("calendar-clock")}${dan(w.vreme)} u ${sat(w.vreme)}h <span class="xs muted">(${kadJe(w.vreme)} · ${w.trajanje_min} min)</span></p>
  <p class="xs muted mt-8">Kako da učestvuješ</p>
  ${w.link ? `<p class="small icon-text">${ic(/^https?:\/\//.test(w.link) ? "video" : "map-pin")}${/^https?:\/\//.test(w.link) ? `<a href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">Uđi u poziv</a> <span class="xs muted pristup-link">${esc(w.link)}</span>` : esc(w.link)}</p>` : ""}
  ${w.uputstvo ? `<p class="small pristup-uputstvo">${esc(w.uputstvo)}</p>` : ""}
  ${!w.link && !w.uputstvo ? `<p class="small muted">Mentor još nije dodao link ni uputstvo.</p>` : ""}
</div>`;

function workshopCard(w) {
  const otkljucano = (w.prijavljen || w.moja) && w.status !== "odrzana"; // termin je tada u bloku "pristup"
  const full = w.broj_ucesnika >= w.max_ucesnika;
  let actions;
  if (w.moja)
    actions = w.status === "odrzana"
      ? `<p class="ok-box ok-strong icon-text">${ic("check")}Održana · ${w.broj_ucesnika} učenika</p>`
      : `<p class="muted small">Prijavljenih učenika: ${w.broj_ucesnika ? clanoviBtn(w.id, w.broj_ucesnika) : 0}</p>
         <button type="button" class="btn btn-primary btn-block" data-wdone="${w.id}">${ic("calendar-check")}Radionica je održana</button>
         <button type="button" class="btn btn-outline btn-block" data-izmeni="${w.id}">${ic("pencil")}Izmeni radionicu</button>`;
  else if (w.status === "odrzana")
    actions = !w.prijavljen
      ? `<p class="info-box muted">Radionica je održana.</p>`
      : w.ocenjeno
        ? `<p class="info-box">Ocenio si ovu radionicu. Hvala!</p>`
        : `<button type="button" class="btn btn-primary btn-block" data-rate="${w.id}">${ic("star")}Oceni mentora radionice</button>`;
  else if (w.prijavljen)
    actions = `${pristup(w)}
      <button type="button" class="btn btn-ghost btn-sm" data-leave="${w.id}">Odjavi se sa radionice</button>`;
  else actions = `<button type="button" class="btn btn-primary btn-block" data-join="${w.id}" ${full ? "disabled" : ""}>${full ? `${ic("lock")}Popunjeno` : `${ic("user-plus")}Prijavi se na radionicu`}</button>
    <p class="xs muted icon-text">${ic("lock-keyhole", "inline-ic")}Tačno vreme i pristup se otključavaju posle prijave</p>`;
  if (w.moja && w.status !== "odrzana") actions = pristup(w) + actions;
  // razgovor grupe: prijavljeni i mentor (kad ima bar jednog učenika)
  if ((w.prijavljen || (w.moja && w.broj_ucesnika)) && w.status !== "otkazana")
    actions += `<a class="btn btn-outline btn-block" href="/poruke#grupa-${w.id}">${ic("message-circle")}Razgovor grupe</a>`;

  const kal = (w.prijavljen || w.moja) && w.status !== "odrzana"
    ? gcalBtn({ naslov: `MentorHub radionica — ${w.naslov}`, vreme: w.vreme, minuta: w.trajanje_min, opis: w.opis, mesto: w.link ?? "" }) : "";
  return `<article class="card item ${w.moja ? "own" : ""}" id="r-${w.id}">
    <div class="row-between">
      <div class="chips chips-tight">${catBadge(w.oblast.slug)}${w.prijavljen && w.status !== "odrzana" ? `<span class="prijavljen-bedz">${ic("circle-check")}Prijavljen si</span>`
        : w.za_moj_signal && w.status !== "odrzana" ? `<span class="prijavljen-bedz poziv-bedz">${ic("radio")}Za tvoj signal</span>` : ""}</div>
      ${w.moja ? "" : reportBtn(w.mentor_code, "radionica: " + w.naslov)}
    </div>
    <h2 class="h-lg mt-12">${esc(w.naslov)}</h2>
    ${w.opis ? `<p class="muted small mt-4">${esc(w.opis)}</p>` : ""}
    <div class="seats mt-12" title="${w.broj_ucesnika} od ${w.max_ucesnika} mesta">
      <span class="row-between">${(w.prijavljen || w.moja) && w.status !== "otkazana"
        ? `<span class="xs">${clanoviBtn(w.id, `<strong>${w.broj_ucesnika} / ${w.max_ucesnika}</strong>&nbsp;mesta popunjeno`)}</span>`
        : `<span class="xs icon-text"><span class="muted">${ic("users")}</span><strong>${w.broj_ucesnika} / ${w.max_ucesnika}</strong>&nbsp;mesta popunjeno</span>`}
        <span class="xs ${full ? "c-danger strong" : "muted"}">${full ? "Popunjeno" : `još ${w.max_ucesnika - w.broj_ucesnika} slobodno`}</span></span>
      <span class="bar ${full ? "bar-pun" : ""}" role="progressbar" aria-label="Popunjenost" aria-valuemin="0" aria-valuemax="${w.max_ucesnika}" aria-valuenow="${w.broj_ucesnika}"><span style="width:${Math.round((100 * w.broj_ucesnika) / w.max_ucesnika)}%"></span></span>
    </div>
    <dl class="meta">
      <div class="icon-text">${ic("presentation", "muted")}<dt class="sr-only">Mentor</dt><dd>${w.moja ? "Ti" : `<a href="${mentorHref(w.mentor_code)}" class="who-link">Mentor ${esc(w.mentor_code)}</a>`} · ${levelLabel(w.nivo)}</dd></div>
      ${otkljucano ? "" : `<div class="icon-text">${ic("calendar", "muted")}<dt class="sr-only">Termin</dt><dd class="xs">${w.status === "odrzana" ? fmtDate(w.vreme) : dan(w.vreme)} · ${w.trajanje_min} min</dd></div>`}
    </dl>
    <div class="item-foot stack-sm" aria-live="polite">${actions}${kal}
      ${je_mod() && !w.moja && w.status !== "odrzana" ? `<button type="button" class="btn btn-ghost btn-sm" data-ukloni="${w.id}">${ic("trash-2")}Otkaži radionicu (moderator)</button>` : ""}</div>
  </article>`;
}

async function render() {
  [radionice, mojeGrupe] = await Promise.all([api("/radionice"), me ? api("/grupe/moje").catch(() => []) : []]);
  const sve = radionice.filter((w) => w.status !== "odrzana").sort((a, b) => new Date(a.vreme) - new Date(b.vreme));
  const moje = sve.filter((w) => w.prijavljen || w.moja || w.za_moj_signal);
  const predstojece = sve.filter((w) => !moje.includes(w));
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
        <h1 class="page-title mt-4">Grupe</h1>
        <p class="muted small mt-4 measure">Svako učenje je grupa: mentorstvo 1 na 1, radionica ili kurs. Gore su sve tvoje, u ulozi u kojoj si u njima. Ispod su radionice — prijavi se i otključaj tačno vreme i link za učešće.</p>
      </div>
      ${mode() === "mentor" || mozeDaVodi() ? `<button type="button" class="btn btn-primary" data-a="new">${ic("plus")}Kreiraj radionicu</button>` : ""}
    </div>
    ${me ? "" : loginNeeded("prijavu na radionicu")}
    ${mojeGrupe.length ? `<section class="stack-sm" aria-labelledby="moje-g">
      <h2 id="moje-g" class="h-xl icon-text">${ic("layers")}Moje grupe <span class="muted xs">${mojeGrupe.length}</span></h2>
      <ul class="mg-lista">${mojeGrupe.map(mojaGrupaRed).join("")}</ul>
    </section>` : ""}
    ${moje.length ? `<section class="dan moje-radionice" aria-labelledby="moje-r">
      <h2 id="moje-r" class="h-xl icon-text">${ic("circle-check")}Moje radionice <span class="muted xs">${moje.length}</span></h2>
      <ul class="cards cards-2">${moje.map((w) => `<li>${workshopCard(w)}</li>`).join("")}</ul>
    </section>` : ""}
    ${moje.length && predstojece.length ? `<h2 class="h-xl">Sve radionice</h2>` : ""}
    ${predstojece.length
      ? [...poDanu.values()].map((dan) => `<section class="dan" aria-label="${esc(naslovDana(dan[0]))}">
          <h2 class="dan-naslov">${ic("calendar-days")}${esc(naslovDana(dan[0]))} <span class="muted xs">${dan.length === 1 ? "1 radionica" : dan.length + " radionice"}</span></h2>
          <ul class="cards cards-2">${dan.map((w) => `<li>${workshopCard(w)}</li>`).join("")}</ul>
        </section>`).join("")
      : moje.length ? "" : prazno()}
    ${odrzane.length ? `<details class="card pad"><summary class="small strong icon-text">${ic("history")}Održane radionice (${odrzane.length})</summary>
      <ul class="cards cards-2 mt-12">${odrzane.map((w) => `<li>${workshopCard(w)}</li>`).join("")}</ul></details>` : ""}
  </div>`;
}

// Lokalno vreme za <input type="datetime-local">: "2026-12-20T18:00".
const zaPolje = (iso) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

// Bez argumenta pravi novu radionicu, sa radionicom (w) je menja.
// iz = { signali, oblast, tema, nivo }: radionica od više sličnih signala sa table mentora; autori dobijaju poziv.
function openWorkshopForm(w = null, iz = null) {
  const potvrdjene = me.vestine.filter((v) => v.uloga === "predaje" && (v.verifikacija === "potvrdjena" || me.statistika?.dokazan_ocenama || v.oblast.slug === w?.oblast.slug));
  const m = openModal({ title: w ? "Izmeni radionicu" : "Kreiraj radionicu", description: "Termin i pristupni podaci se prikazuju samo prijavljenim učenicima.", wide: true, onClose: refresh });
  if (!potvrdjene.length) {
    m.body.innerHTML = `<div class="stack"><p class="small">Radionicu vodi mentor sa odobrenim dokazom znanja (GitHub, portfolio, sertifikat) ili onaj koga su 3 učenika ocenila sa prosekom 4 ili više.</p>
      <button type="button" class="btn btn-primary btn-block">Dodaj dokaz znanja</button></div>`;
    m.body.querySelector("button").onclick = () => {
      m.close();
      openVerification();
    };
    return m.draw();
  }
  const opts = (list, sel) => list.map(([v, l]) => `<option value="${v}" ${v === sel ? "selected" : ""}>${l}</option>`).join("");
  const trajanja = [...new Set([45, 60, 90, 120, w?.trajanje_min ?? 60])].sort((a, b) => a - b).map((t) => [String(t), `${t} min`]);
  m.body.innerHTML = `<form class="stack">
    ${iz ? `<p class="poziv-info icon-text">${ic("users")}<span>Pozivaš <strong>${iz.signali.length} učenika</strong> čiji signali imaju <span class="sig-oznaka">#${esc(iz.tema)}</span>. Dobiće obaveštenje i sami biraju da li se prijavljuju.</span></p>` : ""}
    <div><label for="w-title" class="label">Naziv radionice</label>
      <input id="w-title" name="naslov" required minlength="3" maxlength="160" class="field" placeholder="npr. Uvod u Python kroz male igre" value="${esc(w?.naslov ?? (iz ? `${iz.tema} — grupna radionica` : ""))}"></div>
    <div><label for="w-opis" class="label">Šta ćemo raditi</label><textarea id="w-opis" name="opis" rows="3" maxlength="2000" class="field" placeholder="npr. Pravimo igru pogađanja brojeva od nule. Za početnike, bez prethodnog znanja.">${esc(w?.opis ?? "")}</textarea></div>
    <div class="grid-2">
      <div><label for="w-cat" class="label">Oblast (tvoje potvrđene)</label><select id="w-cat" name="oblast" class="field" ${iz ? "disabled" : ""}>${opts(potvrdjene.map((v) => [v.oblast.slug, v.oblast.naziv]), w?.oblast.slug ?? iz?.oblast)}</select></div>
      <div><label for="w-level" class="label">Nivo grupe</label><select id="w-level" name="nivo" class="field">${opts(LEVELS.map((l) => [l.id, l.label]), w?.nivo ?? iz?.nivo ?? "pocetni")}</select></div>
      <div><label for="w-cap" class="label">Maksimalan broj učesnika</label><input id="w-cap" name="max_ucesnika" type="number" min="${Math.max(2, w?.broj_ucesnika ?? 0)}" max="50" step="1" value="${w?.max_ucesnika ?? (iz ? Math.max(6, iz.signali.length + 2) : 20)}" required class="field" inputmode="numeric"></div>
      <div><label for="w-dur" class="label">Trajanje</label><select id="w-dur" name="trajanje_min" class="field">${opts(trajanja, String(w?.trajanje_min ?? 60))}</select></div>
    </div>
    <div><label for="w-when" class="label">Datum i vreme održavanja</label><input id="w-when" name="vreme" type="datetime-local" required class="field" value="${w ? zaPolje(w.vreme) : ""}"></div>
    <fieldset class="stack-sm"><legend class="label icon-text">${ic("lock-keyhole")}Način učestvovanja — vide samo prijavljeni</legend>
      <div><label for="w-link" class="label-sm">Link (Google Meet, Zoom, Discord) ili adresa</label><input id="w-link" name="link" maxlength="255" class="field" placeholder="https://meet.google.com/… ili Biblioteka grada, sala 2" value="${esc(w?.link ?? "")}"></div>
      <div><label for="w-upu" class="label-sm">Uputstvo za pripremu (opciono)</label><textarea id="w-upu" name="uputstvo" rows="2" maxlength="2000" class="field" placeholder="npr. Instaliraj Python 3 i ponesi slušalice. Uđi 5 minuta ranije.">${esc(w?.uputstvo ?? "")}</textarea></div>
    </fieldset>
    <button type="submit" class="btn btn-primary btn-block">${w ? `${ic("save")}Sačuvaj izmene` : `${ic("calendar-plus")}Kreiraj radionicu`}</button>
  </form>`;
  m.draw();

  m.body.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const body = {
      ...f,
      ...(iz ? { oblast: iz.oblast, signali: iz.signali } : {}),
      naslov: f.naslov.trim(),
      opis: f.opis.trim(),
      link: f.link.trim() || null,
      uputstvo: f.uputstvo.trim(),
      max_ucesnika: Number(f.max_ucesnika),
      min_ucesnika: 1,
      trajanje_min: Number(f.trajanje_min),
      vreme: new Date(f.vreme).toISOString(), // lokalno vreme → UTC
    };
    try {
      await api(w ? `/radionice/${w.id}` : "/radionice", { method: w ? "PATCH" : "POST", body });
      flash(w ? "Izmene su sačuvane" : iz ? `Radionica je zakazana, poziv je poslat učenicima (${iz.signali.length})` : "Radionica je zakazana");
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
  if (d.a === "new") return me ? predjiURezim("mentor").then(() => openWorkshopForm()) : (location.href = "/nalog");
  if (d.izmeni) return openWorkshopForm(radionice.find((w) => w.id === Number(d.izmeni)));
  if (d.join) return me ? act(() => api(`/radionice/${d.join}/prijava`, { method: "POST" }), "Prijavljen si! Termin i pristup su otključani.") : (location.href = "/nalog");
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

// /grupe?od_signala=1,2&oblast=it&tema=Python&nivo=pocetni (sa table mentora) → odmah otvori formu
function formaIzSignala() {
  const p = new URLSearchParams(location.search);
  if (!p.get("od_signala")) return;
  history.replaceState(null, "", location.pathname + location.hash);
  if (!me || mode() !== "mentor") return;
  const signali = p.get("od_signala").split(",").map(Number).filter(Boolean);
  if (signali.length) openWorkshopForm(null, { signali, oblast: p.get("oblast"), tema: p.get("tema") || "", nivo: p.get("nivo") || "pocetni" });
}

start(async () => {
  await render();
  istakniIzAdrese();
  formaIzSignala();
}, { snimak: true });
