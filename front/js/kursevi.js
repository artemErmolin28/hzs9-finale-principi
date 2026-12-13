// Kursevi: mentor objavljuje kurs, učenik se upisuje. Kad se kurs poklapa sa anketom učenika
// (ista oblast i bar jedna ista tema), server mu šalje obaveštenje u zvonce i ovde je označen "Za tebe".

const app = document.getElementById("app");
let filter = "sve"; // sve | za-tebe | moji
// oblast može da stigne iz adrese, npr. /kursevi?oblast=it (pločice na početnoj)
let oblastFilter = new URLSearchParams(location.search).get("oblast") ?? "";
if (!CATEGORIES.some((c) => c.id === oblastFilter)) oblastFilter = "";
let pretraga = "";
let kursevi = [];

// ---------- prilozi: samo .pdf i .pptx do 10 MB (server proverava isto) ----------
const MAX_MB = 10;
const tipFajla = (ime) => (/\.pdf$/i.test(ime) ? "pdf" : /\.pptx$/i.test(ime) ? "pptx" : null);
const fajlIkona = (tip) => ic(tip === "pdf" ? "file-text" : "presentation");
const velicina = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const fajlUrl = (f) => `${API}/kursevi/fajlovi/${f.id}`;

// Zona za prevlačenje: zove onFiles sa ispravnim fajlovima, a za ostale vraća razlog odbijanja.
function dropZona(id) {
  return `<div class="drop-zona" data-drop tabindex="0" role="button" aria-describedby="${id}-pomoc">
    <input type="file" id="${id}" accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation" multiple hidden>
    ${ic("upload")}
    <p class="small strong">Prevuci fajlove ovde ili <span class="link-like">izaberi sa računara</span></p>
    <p id="${id}-pomoc" class="xs muted">Samo .pdf i .pptx, do ${MAX_MB} MB po fajlu</p>
  </div>`;
}
function vezajDropZonu(root, onFiles) {
  const zona = root.querySelector("[data-drop]");
  const input = zona.querySelector("input");
  const primi = (lista) => {
    const dobri = [], losi = [];
    for (const f of lista) {
      if (!tipFajla(f.name)) losi.push(`${f.name}: dozvoljeni su samo .pdf i .pptx`);
      else if (f.size > MAX_MB * 1024 * 1024) losi.push(`${f.name}: veći od ${MAX_MB} MB`);
      else dobri.push(f);
    }
    if (losi.length) flash(losi.join(" · "), true);
    if (dobri.length) onFiles(dobri);
  };
  zona.onclick = () => input.click();
  zona.onkeydown = (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.click());
  input.onchange = () => (primi([...input.files]), (input.value = ""));
  zona.ondragover = (e) => (e.preventDefault(), zona.classList.add("nad"));
  zona.ondragleave = () => zona.classList.remove("nad");
  zona.ondrop = (e) => {
    e.preventDefault();
    zona.classList.remove("nad");
    primi([...e.dataTransfer.files]);
  };
}
const posalji = (kursId, f) => api(`/kursevi/${kursId}/fajlovi?naziv=${encodeURIComponent(f.name)}`, { method: "POST", body: f });

// Pisani vodič, red po red: "# " = podnaslov, "- " = lista, "1. " = numerisana lista, prazan red = novi pasus.
function vodicHtml(tekst) {
  const out = [];
  let lista = null; // { tag, stavke }
  let pasus = [];
  const zatvori = () => {
    if (lista) out.push(`<${lista.tag}>${lista.stavke.map((x) => `<li>${linkIfHttp(x)}</li>`).join("")}</${lista.tag}>`);
    if (pasus.length) out.push(`<p>${pasus.map(linkIfHttp).join("<br>")}</p>`);
    lista = null;
    pasus = [];
  };
  for (const red of tekst.split("\n")) {
    const t = red.trim();
    const ul = t.match(/^[-*•]\s+(.*)/), ol = t.match(/^\d+[.)]\s+(.*)/);
    if (!t) zatvori();
    else if (/^#+\s/.test(t)) (zatvori(), out.push(`<h3>${esc(t.replace(/^#+\s+/, ""))}</h3>`));
    else if (ul || ol) {
      const tag = ul ? "ul" : "ol";
      if (pasus.length || lista?.tag !== tag) zatvori();
      lista ??= { tag, stavke: [] };
      lista.stavke.push((ul || ol)[1]);
    } else {
      if (lista) zatvori();
      pasus.push(t);
    }
  }
  zatvori();
  return out.join("");
}

const autor = (k) => `${k.moj ? "Ti" : `<a href="${mentorHref(k.mentor_code)}" class="who-link">Mentor ${esc(k.mentor_code)}</a>`}
  <span class="xs muted">· ${ic("trophy", "inline-ic")}${k.mentor_poeni} poena · ${esc(k.mentor_nivo)}</span>
  ${k.potvrdjen ? `<span class="potvrdjen" title="Mentor je potvrdio ovu oblast">${ic("badge-check")}Potvrđen</span>` : ""}`;

function courseCard(k) {
  let actions;
  if (k.moj)
    actions = `<p class="muted small">Upisanih učenika: ${k.broj_upisanih ? clanoviBtn(k.id, k.broj_upisanih) : 0}</p>
      <button type="button" class="btn btn-outline btn-block" data-izmeni="${k.id}">${ic("pencil")}Izmeni kurs</button>
      <button type="button" class="btn btn-ghost btn-sm" data-ukloni="${k.id}">${ic("trash-2")}Ukloni kurs</button>`;
  else if (k.upisan)
    actions = `<p class="ok-box ok-strong icon-text">${ic("check")}Upisan si</p>
      ${k.link ? `<p class="small">${ic("link", "inline-ic")} ${/^https?:\/\//.test(k.link) ? `<a href="${esc(k.link)}" target="_blank" rel="noopener noreferrer">Otvori materijal kursa</a>` : esc(k.link)}</p>` : ""}
      <button type="button" class="btn btn-outline btn-block" data-ispis="${k.id}">Ispiši se</button>`;
  else actions = `<button type="button" class="btn btn-primary btn-block" data-upis="${k.id}">${ic("book-open-check")}Upiši se</button>`;

  const sadrzi = [
    k.vodic ? `<span class="mat">${ic("scroll-text")}Pisani vodič</span>` : "",
    k.fajlovi.some((f) => f.tip === "pdf") ? `<span class="mat">${ic("file-text")}PDF</span>` : "",
    k.fajlovi.some((f) => f.tip === "pptx") ? `<span class="mat">${ic("presentation")}PPTX</span>` : "",
  ].join("");
  return `<article class="card item ${k.moj ? "own" : ""}" id="kurs-${k.id}">
    <div class="row-between">
      <div class="chips chips-tight">${catBadge(k.oblast.slug)}${k.za_tebe.length ? `<span class="za-tebe">${ic("bell-ring")}Za tebe</span>` : ""}</div>
      ${k.moj ? "" : reportBtn(k.mentor_code, "kurs: " + k.naslov)}
    </div>
    <h2 class="h-lg mt-12"><button type="button" class="naslov-btn" data-otvori="${k.id}">${esc(k.naslov)}</button></h2>
    ${k.opis ? `<p class="muted small mt-4">${esc(k.opis)}</p>` : ""}
    ${sadrzi ? `<div class="mat-red mt-12" aria-label="Sadrži">${sadrzi}</div>` : ""}
    ${k.teme.length || k.stilovi.length ? `<div class="chips chips-tight mt-12">${k.teme.map(tagSpan).join("")}${k.stilovi.map((s) => tagSpan(styleLabel(s))).join("")}</div>` : ""}
    ${k.za_tebe.length ? reasonLine(k.za_tebe) : ""}
    <dl class="meta">
      <div class="icon-text">${ic("user-round", "muted")}<dt class="sr-only">Autor</dt><dd>${autor(k)}</dd></div>
      <div class="icon-text">${ic("signal", "muted")}<dt class="sr-only">Nivo</dt><dd class="xs">${levelLabel(k.nivo)}</dd></div>
      ${k.trajanje ? `<div class="icon-text">${ic("clock", "muted")}<dt class="sr-only">Trajanje</dt><dd class="xs">${esc(k.trajanje)}</dd></div>` : ""}
      <div class="icon-text">${ic("users", "muted")}<dt class="sr-only">Upisani</dt><dd class="xs">${k.moj || k.upisan ? clanoviBtn(k.id, `${k.broj_upisanih} upisanih`, false) : `${k.broj_upisanih} upisanih`}</dd></div>
    </dl>
    <div class="item-foot stack-sm" aria-live="polite">
      <button type="button" class="btn btn-outline btn-block" data-otvori="${k.id}">${ic("book-open")}Otvori kurs</button>
      ${actions}
      ${je_mod() && !k.moj ? `<button type="button" class="btn btn-ghost btn-sm" data-ukloni="${k.id}">${ic("trash-2")}Ukloni kurs (moderator)</button>` : ""}</div>
  </article>`;
}

const pogadja = (k) => {
  const q = pretraga.trim().toLowerCase();
  return !q || [k.naslov, k.opis, k.vodic, k.mentor_code, ...k.teme].join(" ").toLowerCase().includes(q);
};

async function render() {
  kursevi = await api("/kursevi" + (oblastFilter ? `?oblast=${oblastFilter}` : ""));
  const zaTebe = kursevi.filter((k) => k.za_tebe.length);
  const moji = kursevi.filter((k) => k.moj);
  if (filter === "moji" && mode() !== "mentor") filter = "sve";
  const prikaz = (filter === "za-tebe" ? zaTebe : filter === "moji" ? moji : kursevi).filter(pogadja);
  const imaInteresovanja = kursevi.some((k) => k.za_tebe.length) || me?.vestine.some((v) => v.uloga === "uci");
  const chip = (id, text, n) => `<button type="button" class="chip ${filter === id ? "on" : ""}" data-filter="${id}" aria-pressed="${filter === id}">${text}${n === undefined ? "" : ` <span class="xs">(${n})</span>`}</button>`;

  let prazno;
  if (filter === "za-tebe")
    prazno = imaInteresovanja
      ? `<p class="strong">Još nema kurseva za tvoje oznake.</p><p class="muted small mt-4">Čim mentor objavi kurs sa oznakama iz tvojih signala, stiže ti obaveštenje.</p>`
      : `<p class="strong">Pošalji signal sa oznakama — po njima ti javljamo nove kurseve.</p><a href="/signali" class="btn btn-primary mt-16">${ic("radio")}Pošalji signal</a>`;
  else if (filter === "moji") prazno = `<p class="strong">Još nisi objavio nijedan kurs.</p>`;
  else if (pretraga.trim()) prazno = `<p class="strong">Nema kurseva za „${esc(pretraga.trim())}“.</p><p class="muted small mt-4">Probaj drugu reč ili skini filter oblasti.</p>`;
  else prazno = `<p class="strong">Još nema kurseva${oblastFilter ? " u ovoj oblasti" : ""}.</p><p class="muted small mt-4">Mentori ih objavljuju kad se prebace na Mentor u vrhu stranice.</p>`;

  app.innerHTML = `<div class="stack-lg">
    <div class="page-head">
      <div>
        <p class="eye">Kursevi</p>
        <h1 class="page-title mt-4">Kursevi i vodiči</h1>
        <p class="muted small mt-4 measure">Pisana uputstva „kako se to radi“, PDF materijali i prezentacije mentora. Kad se pojavi kurs sa oznakama iz tvojih signala, javljamo ti u zvoncetu.</p>
      </div>
      ${mode() === "mentor" || mozeDaVodi() ? `<button type="button" class="btn btn-primary" data-a="new">${ic("plus")}Dodaj kurs ili vodič</button>` : ""}
    </div>
    ${me ? "" : loginNeeded("upis na kurs i obaveštenja")}
    <div class="row-between">
      <div class="filter-chips" role="group" aria-label="Prikaz">
        ${chip("sve", "Svi kursevi", kursevi.length)}
        ${me ? chip("za-tebe", `${ic("bell-ring")}Za tebe`, zaTebe.length) : ""}
        ${me && mode() === "mentor" ? chip("moji", "Moji kursevi", moji.length) : ""}
      </div>
      <div class="pretraga-red">
        <label class="sr-only" for="k-trazi">Pretraga kurseva</label>
        <span class="pretraga">${ic("search")}<input id="k-trazi" type="search" class="field" data-in="trazi" value="${esc(pretraga)}" placeholder="Pretraži kurseve…"></span>
        <label class="sr-only" for="k-oblast">Oblast</label>
        <select id="k-oblast" class="field field-auto" data-in="oblast">
          <option value="">Sve oblasti</option>
          ${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === oblastFilter ? "selected" : ""}>${c.label}</option>`).join("")}
        </select>
      </div>
    </div>
    <div data-lista>${prikaz.length
      ? `<ul class="cards cards-2">${prikaz.map((k) => `<li>${courseCard(k)}</li>`).join("")}</ul>`
      : `<div class="card empty">${prazno}</div>`}</div>
  </div>`;
}

// ---------- pregled kursa: pisani vodič + prilozi ----------
function openKurs(id) {
  let k = kursevi.find((x) => x.id === id);
  if (!k) return;
  const m = openModal({ title: k.naslov, description: `${getCategory(k.oblast.slug)?.label ?? k.oblast.naziv} · ${levelLabel(k.nivo)}`, wide: true, onClose: refresh });
  const crtaj = () => {
    m.body.innerHTML = `<div class="stack kurs-pregled">
      <p class="small icon-text">${autor(k)}</p>
      ${k.opis ? `<p class="muted">${esc(k.opis)}</p>` : ""}
      <section aria-labelledby="v-nasl">
        <h3 id="v-nasl" class="kicker icon-text">${ic("scroll-text")}Kako se to radi</h3>
        ${k.vodic ? `<div class="vodic mt-8">${vodicHtml(k.vodic)}</div>` : `<p class="muted small mt-8">Mentor još nije napisao vodič za ovaj kurs.</p>`}
      </section>
      <section aria-labelledby="f-nasl">
        <h3 id="f-nasl" class="kicker icon-text">${ic("paperclip")}Materijali</h3>
        ${k.fajlovi.length ? `<ul class="fajlovi mt-8">${k.fajlovi.map((f) => `<li class="fajl">
          <span class="fajl-ik fajl-${f.tip}">${fajlIkona(f.tip)}</span>
          <span class="fajl-ime"><span class="small strong">${esc(f.naziv)}</span><span class="block xs muted">${f.tip.toUpperCase()} · ${velicina(f.velicina)}</span></span>
          <span class="row-actions">
            ${f.tip === "pdf" ? `<a class="btn btn-outline btn-sm" href="${fajlUrl(f)}" target="_blank" rel="noopener">${ic("eye")}Pregledaj</a>` : ""}
            <a class="btn btn-outline btn-sm" href="${fajlUrl(f)}" download="${esc(f.naziv)}">${ic("download")}Preuzmi</a>
            ${k.moj ? `<button type="button" class="btn btn-ghost btn-sm" data-obrisi-fajl="${f.id}" aria-label="Obriši ${esc(f.naziv)}">${ic("trash-2")}</button>` : ""}
          </span></li>`).join("")}</ul>` : `<p class="muted small mt-8">Nema PDF ni PPTX priloga.</p>`}
        ${k.moj && k.fajlovi.length < 5 ? `<div class="mt-12">${dropZona("k-dodaj")}</div>` : ""}
      </section>
      ${k.moj ? "" : k.upisan
        ? `<p class="ok-box ok-strong icon-text">${ic("check")}Upisan si${k.link ? ` · ${linkIfHttp(k.link)}` : ""}</p>`
        : `<button type="button" class="btn btn-primary btn-block" data-upis-m>${ic("book-open-check")}Upiši se — dobijaš link i obaveštenja</button>`}
    </div>`;
    m.draw();
    if (k.moj && k.fajlovi.length < 5)
      vezajDropZonu(m.body, async (fajlovi) => {
        for (const f of fajlovi.slice(0, 5 - k.fajlovi.length)) {
          try {
            k = await posalji(k.id, f);
          } catch (err) {
            flash(`${f.name}: ${err.message}`, true);
          }
        }
        crtaj();
      });
  };
  m.body.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    try {
      if (b.dataset.obrisiFajl) k = await api(`/kursevi/fajlovi/${b.dataset.obrisiFajl}`, { method: "DELETE" });
      else if ("upisM" in b.dataset) {
        if (!me) return (location.href = "/nalog");
        k = await api(`/kursevi/${k.id}/upis`, { method: "POST" });
        flash("Upisan si na kurs");
      } else return;
      crtaj();
    } catch (err) {
      flash(err.message, true);
    }
  });
  crtaj();
}

// Iz obaveštenja se dolazi na /kursevi#kurs-12: skroluj do kursa i kratko ga istakni.
function istakniIzAdrese() {
  const el = location.hash.startsWith("#kurs-") && document.getElementById(location.hash.slice(1));
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("istaknut");
  setTimeout(() => el.classList.remove("istaknut"), 2500);
}

// Bez argumenta objavljuje novi kurs, sa kursom (izm) ga menja. Prilozi se pri izmeni dodaju i brišu u pregledu kursa.
function openCourseForm(izm = null) {
  const potvrdjene = me.vestine.filter((v) => v.uloga === "predaje" && (v.verifikacija === "potvrdjena" || me.statistika?.dokazan_ocenama));
  const m = openModal(izm
    ? { title: "Izmeni kurs", description: "Izmena ne šalje nova obaveštenja. PDF i PPTX dodaješ i brišeš u pregledu kursa.", wide: true, onClose: refresh }
    : { title: "Dodaj kurs ili vodič", description: "Napiši uputstvo i/ili dodaj PDF i PPTX. Učenici čija se anketa poklapa sa temama dobiće obaveštenje.", wide: true, onClose: refresh });
  if (!potvrdjene.length) {
    m.body.innerHTML = `<div class="stack"><p class="small">Kurs objavljuje mentor sa odobrenim dokazom znanja (GitHub, portfolio, sertifikat) ili onaj koga su 3 učenika ocenila sa prosekom 4 ili više.</p>
      <button type="button" class="btn btn-primary btn-block">Dodaj dokaz znanja</button></div>`;
    m.body.querySelector("button").onclick = () => {
      m.close();
      openVerification();
    };
    return m.draw();
  }
  let oblast = izm?.oblast.slug ?? potvrdjene[0].oblast.slug;
  let teme = izm ? [...izm.teme] : [];
  let stilovi = izm ? [...izm.stilovi] : [];
  let prilozi = [];
  const opts = (list, sel) => list.map(([v, l]) => `<option value="${v}" ${v === sel ? "selected" : ""}>${l}</option>`).join("");
  const chipBtn = (attr, val, text, on) => `<button type="button" class="chip ${on ? "on" : ""}" data-${attr}="${esc(val)}" aria-pressed="${on}">${esc(text)}</button>`;

  m.body.innerHTML = `<form class="stack">
    <div><label for="k-title" class="label">Naziv kursa</label>
      <input id="k-title" name="naslov" required minlength="3" maxlength="160" class="field" placeholder="npr. Python od nule kroz male igre" value="${esc(izm?.naslov ?? "")}"></div>
    <div><label for="k-opis" class="label">Opis (opciono)</label><textarea id="k-opis" name="opis" rows="3" maxlength="5000" class="field" placeholder="Šta će učenik znati na kraju, kako izgleda jedna lekcija…">${esc(izm?.opis ?? "")}</textarea></div>
    <div class="grid-2">
      <div><label for="k-cat" class="label">Oblast</label><select id="k-cat" name="oblast" class="field">${opts(potvrdjene.map((v) => [v.oblast.slug, v.oblast.naziv]), oblast)}</select></div>
      <div><label for="k-level" class="label">Nivo</label><select id="k-level" name="nivo" class="field">${opts(LEVELS.map((l) => [l.id, l.label]), izm?.nivo ?? "pocetni")}</select></div>
    </div>
    <fieldset><legend class="label">Teme kursa — po njima tražimo učenike za obaveštenje</legend><div class="chips mt-8" data-box="teme"></div></fieldset>
    <fieldset><legend class="label">Stil rada (opciono)</legend>
      <div class="chips mt-8">${STYLES.map((s) => chipBtn("stil", s.id, s.label, stilovi.includes(s.id))).join("")}</div></fieldset>
    <div><label for="k-vodic" class="label">Pisani vodič — „Kako se to radi“</label>
      <textarea id="k-vodic" name="vodic" rows="9" maxlength="20000" class="field vodic-unos" placeholder="# Pre nego što počneš
Instaliraj Python sa python.org.

# Koraci
1. Otvori terminal
2. Napiši print(&quot;Zdravo&quot;)
3. Pokreni fajl

- Savet: greške čitaj od poslednjeg reda">${esc(izm?.vodic ?? "")}</textarea>
      <p class="xs muted mt-4">Prazan red = novi pasus · „# “ = podnaslov · „1. “ ili „- “ = lista</p></div>
    ${izm ? "" : `<fieldset><legend class="label">Prilozi (.pdf i .pptx)</legend>
      <div class="mt-8">${dropZona("k-fajlovi")}</div>
      <ul class="fajlovi mt-8" data-box="prilozi"></ul></fieldset>`}
    <div class="grid-2">
      <div><label for="k-traj" class="label">Trajanje (opciono)</label><input id="k-traj" name="trajanje" maxlength="60" class="field" placeholder="npr. 6 lekcija · 4 nedelje" value="${esc(izm?.trajanje ?? "")}"></div>
      <div><label for="k-link" class="label">Link ka materijalu (vide samo upisani)</label><input id="k-link" name="link" maxlength="255" class="field" placeholder="https://…" value="${esc(izm?.link ?? "")}"></div>
    </div>
    <p class="muted small" data-box="broj" ${izm ? "hidden" : ""}></p>
    <button type="submit" class="btn btn-primary btn-block">${izm ? `${ic("save")}Sačuvaj izmene` : `${ic("send")}Objavi kurs`}</button>
  </form>`;
  const drawPrilozi = () => {
    m.body.querySelector('[data-box="prilozi"]').innerHTML = prilozi.map((f, i) => `<li class="fajl">
      <span class="fajl-ik fajl-${tipFajla(f.name)}">${fajlIkona(tipFajla(f.name))}</span>
      <span class="fajl-ime"><span class="small strong">${esc(f.name)}</span><span class="block xs muted">${tipFajla(f.name).toUpperCase()} · ${velicina(f.size)}</span></span>
      <button type="button" class="btn btn-ghost btn-sm" data-skini="${i}" aria-label="Ukloni ${esc(f.name)}">${ic("x")}</button></li>`).join("");
    lucide.createIcons();
  };
  if (!izm) vezajDropZonu(m.body, (novi) => {
    prilozi = [...prilozi, ...novi].slice(0, 5);
    drawPrilozi();
  });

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
    const sk = e.target.closest("button[data-skini]");
    if (sk) {
      prilozi.splice(Number(sk.dataset.skini), 1);
      return drawPrilozi();
    }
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
      const k = await api(izm ? `/kursevi/${izm.id}` : "/kursevi", {
        method: izm ? "PATCH" : "POST",
        body: { oblast, nivo: f.nivo, naslov: f.naslov.trim(), opis: f.opis.trim(), vodic: f.vodic.trim(), teme, stilovi, trajanje: f.trajanje.trim(), link: f.link.trim() || null },
      });
      if (izm) {
        flash("Izmene su sačuvane");
        return m.close();
      }
      const neuspeli = [];
      for (const p of prilozi) await posalji(k.id, p).catch((err) => neuspeli.push(`${p.name}: ${err.message}`));
      if (neuspeli.length) flash("Kurs je objavljen, ali neki prilozi nisu: " + neuspeli.join(" · "), true);
      else flash(k.obavesteno ? `Kurs je objavljen · obaveštenje je dobilo ${k.obavesteno} učenika` : "Kurs je objavljen");
      m.close();
    } catch (err) {
      flash(err.message, true);
      btn.disabled = false;
    }
  });
}

// pretraga menja samo listu, da polje ne izgubi fokus
app.addEventListener("input", (e) => {
  if (e.target.dataset.in !== "trazi") return;
  pretraga = e.target.value;
  const prikaz = kursevi.filter(pogadja).filter((k) => (filter === "za-tebe" ? k.za_tebe.length : filter === "moji" ? k.moj : true));
  app.querySelector("[data-lista]").innerHTML = prikaz.length
    ? `<ul class="cards cards-2">${prikaz.map((k) => `<li>${courseCard(k)}</li>`).join("")}</ul>`
    : `<div class="card empty"><p class="strong">Nema kurseva za „${esc(pretraga.trim())}“.</p><p class="muted small mt-4">Probaj drugu reč ili skini filter oblasti.</p></div>`;
  lucide.createIcons();
});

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
  if (d.a === "new") return me ? predjiURezim("mentor").then(() => openCourseForm()) : (location.href = "/nalog");
  if (d.otvori) return openKurs(Number(d.otvori));
  if (d.izmeni) return openCourseForm(kursevi.find((k) => k.id === Number(d.izmeni)));
  if (d.upis) return me ? act(() => api(`/kursevi/${d.upis}/upis`, { method: "POST" }), "Upisan si na kurs") : (location.href = "/nalog");
  if (d.ispis) return act(() => api(`/kursevi/${d.ispis}/upis`, { method: "DELETE" }), "Ispisan si sa kursa");
  if (d.report) return openReport(d.report, d.gde);
  if (d.ukloni && confirm("Ukloniti ovaj kurs?")) return act(() => api(`/kursevi/${d.ukloni}`, { method: "DELETE" }), "Kurs je uklonjen");
});

// posle prvog crtanja istakni kurs iz obaveštenja; i kad se klikne obaveštenje dok si već ovde
start(render, { snimak: true }).then(istakniIzAdrese);
window.addEventListener("hashchange", istakniIzAdrese);
