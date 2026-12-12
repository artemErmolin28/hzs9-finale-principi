// Kursevi: mentor objavljuje kurs, učenik se upisuje. Kad se kurs poklapa sa anketom učenika
// (ista oblast i bar jedna ista tema), server mu šalje obaveštenje u zvonce i ovde je označen "Za tebe".

const app = document.getElementById("app");
let filter = "sve"; // sve | za-tebe | moji
// oblast može da stigne iz adrese, npr. /kursevi?oblast=it (pločice na početnoj)
let oblastFilter = new URLSearchParams(location.search).get("oblast") ?? "";
if (!CATEGORIES.some((c) => c.id === oblastFilter)) oblastFilter = "";

function courseCard(k) {
  let actions;
  if (k.moj)
    actions = `<p class="muted small">Upisanih učenika: ${k.broj_upisanih}</p>
      <button type="button" class="btn btn-ghost btn-sm" data-ukloni="${k.id}">${ic("trash-2")}Ukloni kurs</button>`;
  else if (k.upisan)
    actions = `<p class="ok-box ok-strong icon-text">${ic("check")}Upisan si</p>
      ${k.link ? `<p class="small">${ic("link", "inline-ic")} ${/^https?:\/\//.test(k.link) ? `<a href="${esc(k.link)}" target="_blank" rel="noopener noreferrer">Otvori materijal kursa</a>` : esc(k.link)}</p>` : ""}
      <button type="button" class="btn btn-outline btn-block" data-ispis="${k.id}">Ispiši se</button>`;
  else actions = `<button type="button" class="btn btn-primary btn-block" data-upis="${k.id}">${ic("book-open-check")}Upiši se</button>`;

  return `<article class="card item ${k.moj ? "own" : ""}" id="kurs-${k.id}">
    <div class="row-between">
      <div class="chips chips-tight">${catBadge(k.oblast.slug)}${k.za_tebe.length ? `<span class="za-tebe">${ic("bell-ring")}Za tebe</span>` : ""}</div>
      ${k.moj ? "" : reportBtn(k.mentor_code, "kurs: " + k.naslov)}
    </div>
    <h2 class="h-lg mt-12">${esc(k.naslov)}</h2>
    ${k.opis ? `<p class="muted small mt-4">${esc(k.opis)}</p>` : ""}
    ${k.teme.length || k.stilovi.length ? `<div class="chips chips-tight mt-12">${k.teme.map(tagSpan).join("")}${k.stilovi.map((s) => tagSpan(styleLabel(s))).join("")}</div>` : ""}
    ${k.za_tebe.length ? reasonLine(k.za_tebe) : ""}
    <dl class="meta">
      <div class="icon-text">${ic("presentation", "muted")}<dt class="sr-only">Mentor</dt><dd>${k.moj ? "Ti" : `Mentor ${esc(k.mentor_code)}`} · ${levelLabel(k.nivo)}</dd></div>
      ${k.trajanje ? `<div class="icon-text">${ic("clock", "muted")}<dt class="sr-only">Trajanje</dt><dd class="xs">${esc(k.trajanje)}</dd></div>` : ""}
      <div class="icon-text">${ic("users", "muted")}<dt class="sr-only">Upisani</dt><dd class="xs">${k.broj_upisanih} upisanih</dd></div>
    </dl>
    <div class="item-foot stack-sm" aria-live="polite">${actions}
      ${je_mod() && !k.moj ? `<button type="button" class="btn btn-ghost btn-sm" data-ukloni="${k.id}">${ic("trash-2")}Ukloni kurs (moderator)</button>` : ""}</div>
  </article>`;
}

async function render() {
  const kursevi = await api("/kursevi" + (oblastFilter ? `?oblast=${oblastFilter}` : ""));
  const zaTebe = kursevi.filter((k) => k.za_tebe.length);
  const moji = kursevi.filter((k) => k.moj);
  if (filter === "moji" && mode() !== "mentor") filter = "sve";
  const prikaz = filter === "za-tebe" ? zaTebe : filter === "moji" ? moji : kursevi;
  const imaAnketu = me?.vestine.some((v) => v.uloga === "uci");
  const chip = (id, text, n) => `<button type="button" class="chip ${filter === id ? "on" : ""}" data-filter="${id}" aria-pressed="${filter === id}">${text}${n === undefined ? "" : ` <span class="xs">(${n})</span>`}</button>`;

  let prazno;
  if (filter === "za-tebe")
    prazno = imaAnketu
      ? `<p class="strong">Još nema kurseva za tvoje teme.</p><p class="muted small mt-4">Čim mentor objavi kurs koji se poklapa sa tvojom anketom, stiže ti obaveštenje.</p>`
      : `<p class="strong">Popuni anketu da bismo znali šta te zanima.</p><a href="/anketa" class="btn btn-primary mt-16">${ic("list-checks")}Anketa u 3 koraka</a>`;
  else if (filter === "moji") prazno = `<p class="strong">Još nisi objavio nijedan kurs.</p>`;
  else prazno = `<p class="strong">Još nema kurseva${oblastFilter ? " u ovoj oblasti" : ""}.</p><p class="muted small mt-4">Mentori ih objavljuju kad se prebace na Mentor u vrhu stranice.</p>`;

  app.innerHTML = `<div class="stack-lg">
    <div class="page-head">
      <div>
        <p class="eye">Kursevi</p>
        <h1 class="page-title mt-4">Kursevi mentora</h1>
        <p class="muted small mt-4 measure">Lekcije i materijali koje mentori objavljuju za svoju oblast. Kad se pojavi kurs sa temama iz tvoje ankete, javljamo ti u zvoncetu.</p>
      </div>
      ${mode() === "mentor" ? `<button type="button" class="btn btn-primary" data-a="new">${ic("plus")}Objavi kurs</button>` : ""}
    </div>
    ${me ? "" : loginNeeded("upis na kurs i obaveštenja")}
    <div class="row-between">
      <div class="filter-chips" role="group" aria-label="Prikaz">
        ${chip("sve", "Svi kursevi", kursevi.length)}
        ${me ? chip("za-tebe", `${ic("bell-ring")}Za tebe`, zaTebe.length) : ""}
        ${me && mode() === "mentor" ? chip("moji", "Moji kursevi", moji.length) : ""}
      </div>
      <label class="sr-only" for="k-oblast">Oblast</label>
      <select id="k-oblast" class="field field-auto" data-in="oblast">
        <option value="">Sve oblasti</option>
        ${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === oblastFilter ? "selected" : ""}>${c.label}</option>`).join("")}
      </select>
    </div>
    ${prikaz.length
      ? `<ul class="cards cards-2">${prikaz.map((k) => `<li>${courseCard(k)}</li>`).join("")}</ul>`
      : `<div class="card empty">${prazno}</div>`}
  </div>`;
}

// Iz obaveštenja se dolazi na /kursevi#kurs-12: skroluj do kursa i kratko ga istakni.
function istakniIzAdrese() {
  const el = location.hash.startsWith("#kurs-") && document.getElementById(location.hash.slice(1));
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("istaknut");
  setTimeout(() => el.classList.remove("istaknut"), 2500);
}

function openCourseForm() {
  const potvrdjene = me.vestine.filter((v) => v.uloga === "predaje" && v.verifikacija === "potvrdjena");
  const m = openModal({ title: "Objavi kurs", description: "Učenici čija se anketa poklapa sa temama kursa dobiće obaveštenje.", wide: true, onClose: refresh });
  if (!potvrdjene.length) {
    m.body.innerHTML = `<div class="stack"><p class="small">Kurs objavljuju mentori sa potvrđenom oblašću (mini-test ili sertifikat).</p>
      <button type="button" class="btn btn-primary btn-block">Potvrdi oblast</button></div>`;
    m.body.querySelector("button").onclick = () => {
      m.close();
      openVerification();
    };
    return m.draw();
  }
  let oblast = potvrdjene[0].oblast.slug;
  let teme = [];
  let stilovi = [];
  const opts = (list, sel) => list.map(([v, l]) => `<option value="${v}" ${v === sel ? "selected" : ""}>${l}</option>`).join("");
  const chipBtn = (attr, val, text, on) => `<button type="button" class="chip ${on ? "on" : ""}" data-${attr}="${esc(val)}" aria-pressed="${on}">${esc(text)}</button>`;

  m.body.innerHTML = `<form class="stack">
    <div><label for="k-title" class="label">Naziv kursa</label>
      <input id="k-title" name="naslov" required minlength="3" maxlength="160" class="field" placeholder="npr. Python od nule kroz male igre"></div>
    <div><label for="k-opis" class="label">Opis (opciono)</label><textarea id="k-opis" name="opis" rows="3" maxlength="5000" class="field" placeholder="Šta će učenik znati na kraju, kako izgleda jedna lekcija…"></textarea></div>
    <div class="grid-2">
      <div><label for="k-cat" class="label">Oblast</label><select id="k-cat" name="oblast" class="field">${opts(potvrdjene.map((v) => [v.oblast.slug, v.oblast.naziv]), oblast)}</select></div>
      <div><label for="k-level" class="label">Nivo</label><select id="k-level" name="nivo" class="field">${opts(LEVELS.map((l) => [l.id, l.label]), "pocetni")}</select></div>
    </div>
    <fieldset><legend class="label">Teme kursa — po njima tražimo učenike za obaveštenje</legend><div class="chips mt-8" data-box="teme"></div></fieldset>
    <fieldset><legend class="label">Stil rada (opciono)</legend>
      <div class="chips mt-8">${STYLES.map((s) => chipBtn("stil", s.id, s.label, false)).join("")}</div></fieldset>
    <div class="grid-2">
      <div><label for="k-traj" class="label">Trajanje (opciono)</label><input id="k-traj" name="trajanje" maxlength="60" class="field" placeholder="npr. 6 lekcija · 4 nedelje"></div>
      <div><label for="k-link" class="label">Link ka materijalu (vide samo upisani)</label><input id="k-link" name="link" maxlength="255" class="field" placeholder="https://…"></div>
    </div>
    <p class="muted small" data-box="broj"></p>
    <button type="submit" class="btn btn-primary btn-block">${ic("send")}Objavi kurs</button>
  </form>`;

  const drawTeme = () => {
    m.body.querySelector('[data-box="teme"]').innerHTML = getCategory(oblast).subtags.map((t) => chipBtn("tema", t, t, teme.includes(t))).join("");
    m.body.querySelector('[data-box="broj"]').textContent = teme.length
      ? `Obaveštenje dobijaju učenici oblasti ${getCategory(oblast).label} koji su u anketi izabrali: ${teme.join(", ")} (i oni bez užih tema).`
      : `Bez izabranih tema obaveštenje dobijaju svi učenici oblasti ${getCategory(oblast).label}.`;
  };
  drawTeme();
  m.draw();

  m.body.addEventListener("change", (e) => {
    if (e.target.id === "k-cat") {
      oblast = e.target.value;
      teme = [];
      drawTeme();
    }
  });
  m.body.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tema], button[data-stil]");
    if (!b) return;
    const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
    if (b.dataset.tema) {
      teme = toggle(teme, b.dataset.tema);
      drawTeme();
    } else {
      stilovi = toggle(stilovi, b.dataset.stil);
      b.classList.toggle("on");
      b.setAttribute("aria-pressed", stilovi.includes(b.dataset.stil));
    }
  });
  m.body.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const btn = e.target.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      const k = await api("/kursevi", {
        method: "POST",
        body: { oblast, nivo: f.nivo, naslov: f.naslov.trim(), opis: f.opis.trim(), teme, stilovi, trajanje: f.trajanje.trim(), link: f.link.trim() || null },
      });
      flash(k.obavesteno ? `Kurs je objavljen · obaveštenje je dobilo ${k.obavesteno} učenika` : "Kurs je objavljen");
      m.close();
    } catch (err) {
      flash(err.message, true);
      btn.disabled = false;
    }
  });
}

app.addEventListener("change", (e) => {
  if (e.target.dataset.in === "oblast") {
    oblastFilter = e.target.value;
    const u = new URL(location.href);
    oblastFilter ? u.searchParams.set("oblast", oblastFilter) : u.searchParams.delete("oblast");
    history.replaceState(null, "", u);
    refresh();
  }
});

app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.filter) {
    filter = d.filter;
    return refresh();
  }
  if (d.a === "new") return me ? openCourseForm() : (location.href = "/nalog");
  if (d.upis) return me ? act(() => api(`/kursevi/${d.upis}/upis`, { method: "POST" }), "Upisan si na kurs") : (location.href = "/nalog");
  if (d.ispis) return act(() => api(`/kursevi/${d.ispis}/upis`, { method: "DELETE" }), "Ispisan si sa kursa");
  if (d.report) return openReport(d.report, d.gde);
  if (d.ukloni && confirm("Ukloniti ovaj kurs?")) return act(() => api(`/kursevi/${d.ukloni}`, { method: "DELETE" }), "Kurs je uklonjen");
});

// posle prvog crtanja istakni kurs iz obaveštenja; i kad se klikne obaveštenje dok si već ovde
start(render).then(istakniIzAdrese);
window.addEventListener("hashchange", istakniIzAdrese);
