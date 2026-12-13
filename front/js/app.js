// Zajedničko za sve strane: veza sa serverom (API), prijava, mod, HTML pomoćnici i prozori.

// ---------- API ----------
// Lokalno (python3 -m http.server) koristi backend sa localhost:8000, na sajtu onaj na Render-u.
const API = ["localhost", "127.0.0.1"].includes(location.hostname) ? "http://localhost:8000" : "https://mentorhub-api-ymwb.onrender.com";
const TOKEN_KEY = "mentorstvo2-token";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function api(path, { method = "GET", body } = {}) {
  const fajl = body instanceof Blob; // prilog kursa ide kao sirov fajl, sve ostalo kao JSON
  const headers = { "Content-Type": fajl ? body.type || "application/octet-stream" : "application/json" };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = "Bearer " + token;
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body === undefined || fajl ? body : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "Server trenutno nije dostupan. Ako se tek budi, pokušaj ponovo za minut.");
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && token) {
    localStorage.removeItem(TOKEN_KEY); // istekla sesija
    me = null;
    obrisiSnimke();
  }
  if (!res.ok) {
    const d = data?.detail;
    throw new ApiError(res.status, typeof d === "string" ? d : Array.isArray(d) ? "Proveri unete podatke: " + d.map((x) => x.msg).join(", ") : "Greška na serveru");
  }
  return data;
}

// Prijavljeni korisnik (odgovor /auth/ja) ili null.
let me = null;

async function loadMe() {
  if (!localStorage.getItem(TOKEN_KEY)) return (me = null);
  try {
    me = await api("/auth/ja");
  } catch (e) {
    if (e.status !== 401) throw e;
    me = null;
    if (e.message.includes("blokiran")) setTimeout(() => flash(e.message, true), 300);
  }
  return me;
}

function setSession(data) {
  localStorage.setItem(TOKEN_KEY, data.token);
  me = data.korisnik;
}

async function logout() {
  await api("/auth/odjava", { method: "POST" }).catch(() => {});
  localStorage.removeItem(TOKEN_KEY);
  obrisiSnimke();
  location.href = "/";
}

// ---------- Mod Učenik / Mentor ----------
const MODE_KEY = "mentorstvo2-mod";
const mode = () => me?.mod ?? localStorage.getItem(MODE_KEY) ?? "ucenik";

async function setMode(m) {
  localStorage.setItem(MODE_KEY, m);
  if (me) me = await api("/auth/ja/mod", { method: "PUT", body: { mod: m } }).catch(() => ({ ...me, mod: m }));
  const page = location.pathname.split("/").pop().replace(/\.html$/, "");
  // Mod menja table, pa posetioca vodimo na jednu od njih; na početnoj ostaje gde jeste.
  if (!["", "index", "signali", "grupe", "kursevi", "anketa"].includes(page)) location.href = "/signali";
  else refresh();
}

// Radnja jednog režima pokrenuta iz drugog (npr. mentor šalje signal) ne vraća grešku: režim se prebaci tiho,
// bez osvežavanja strane, pa radnja ide dalje. Isti nalog i uči i predaje; uloga zavisi od grupe.
async function predjiURezim(m) {
  if (mode() === m) return;
  localStorage.setItem(MODE_KEY, m);
  if (me) me = await api("/auth/ja/mod", { method: "PUT", body: { mod: m } }).catch(() => ({ ...me, mod: m }));
  renderNav();
}
// 1 član, 2–4 člana, 5+ članova (21 član, 22 člana, 11–14 članova)
const brojClanova = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "član" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "člana" : "članova"}`;
// Broj članova kao dugme: otvara spisak šifara (samo za članove radionice ili kursa)
const clanoviBtn = (id, tekst, ikona = true) => `<button type="button" class="clanovi-btn" data-clanovi="${id}" title="Pogledaj članove">${ikona ? ic("users") : ""}${tekst}</button>`;
async function openClanovi(id) {
  const m = openModal({ title: "Članovi", description: "Vide se šifre, a imena samo tvojih prijatelja. Klikni na šifru za profil." });
  m.body.innerHTML = `<p class="muted small">Učitavam…</p>`;
  try {
    const lista = await api(`/grupe/${id}/clanovi`);
    m.body.innerHTML = `<ul class="clanovi-lista">${lista.map((c) => `<li>
      ${geoAvatar(c.code, "avatar-sm")}
      ${c.ja ? `<span class="strong small">Ti <span class="mono muted">${esc(c.code)}</span></span>` : c.ime ? `<a href="${mentorHref(c.code)}" class="who-link strong small">${esc(c.ime)} <span class="mono muted">${esc(c.code)}</span></a> <span class="tag">Prijatelj</span>` : `<a href="${mentorHref(c.code)}" class="who-link strong small">${esc(c.code)}</a>`}
      ${c.uloga === "mentor" ? `<span class="tag">Mentor</span>` : ""}</li>`).join("")}</ul>`;
  } catch (e) {
    m.body.innerHTML = `<p class="small">${esc(e.message)}</p>`;
  }
  m.draw();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-clanovi]");
  if (b) { e.preventDefault(); e.stopPropagation(); openClanovi(b.dataset.clanovi); }
}, true);

const mozeDaVodi = () => !!me?.vestine?.some((v) => v.uloga === "predaje" && v.verifikacija === "potvrdjena");

// ---------- Osvežavanje strane ----------
let pageRender = async () => {};

async function refresh() {
  renderNav();
  const app = document.getElementById("app");
  let uspelo = false;
  try {
    await pageRender();
    uspelo = true;
  } catch (e) {
    if (app) app.innerHTML = `<div class="card empty"><p class="strong">${esc(e.message)}</p><button type="button" class="btn btn-outline mt-16" onclick="refresh()">Pokušaj ponovo</button></div>`;
  }
  if (app?.inert) { // sveži podaci su stigli: snimak iz prošle posete se menja pravim stanjem
    app.inert = false;
    app.removeAttribute("aria-busy");
  }
  renderNav();
  lucide.createIcons();
  if (uspelo && snimakStrane) sacuvajSnimak(app);
}

// ---------- Snimak strane: pri povratku na stranu odmah se vidi njeno poslednje stanje ----------
// Čuva se u sessionStorage (samo ovaj tab, briše se pri zatvaranju i odjavi), vezan za nalog i mod.
// Dok ne stignu sveži podaci strana je inert: vidi se, ali ništa ne može da se klikne na starom stanju.
let snimakStrane = false;
const SNIMAK = "mentorhub-snimak:";
const snimakKljuc = () => SNIMAK + location.pathname + location.search;
const snimakVlasnik = () => `${(localStorage.getItem(TOKEN_KEY) || "").slice(-16)}|${localStorage.getItem(MODE_KEY) || ""}`;

function sacuvajSnimak(app) {
  try {
    sessionStorage.setItem(snimakKljuc(), JSON.stringify({ ko: snimakVlasnik(), html: app.innerHTML }));
  } catch {} // pun sessionStorage: bez snimka, strana i dalje radi
}

function prikaziSnimak(app) {
  try {
    const s = JSON.parse(sessionStorage.getItem(snimakKljuc()) || "null");
    if (!s || s.ko !== snimakVlasnik() || !s.html) return false;
    app.innerHTML = s.html;
    app.inert = true;
    app.setAttribute("aria-busy", "true");
    return true;
  } catch {
    return false;
  }
}

function obrisiSnimke() {
  try {
    Object.keys(sessionStorage).filter((k) => k.startsWith(SNIMAK)).forEach((k) => sessionStorage.removeItem(k));
  } catch {}
}

// Svaka strana na kraju svog JS-a pozove start(svojaRenderFunkcija); { snimak: true } za strane koje samo prikazuju podatke.
async function start(render, { snimak = false } = {}) {
  pageRender = render;
  snimakStrane = snimak;
  document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  osveziGlagol(); // odmah iz zapamćenog moda, da naslov ne trepne
  const app = document.getElementById("app");
  if (!(snimak && app && prikaziSnimak(app))) showLoading();
  kolaciciUFuteru();
  if (!procitajKolacic("kolacici")) banerKolacica();
  await loadMe().catch(() => {});
  // strana i zvonce se učitavaju u isto vreme, ne jedno za drugim
  await Promise.all([loadObavestenja().then(() => { renderNav(); lucide.createIcons(); }), refresh()]);
  // zvonce se osvežava samo, da nova poruka stigne bez ponovnog učitavanja strane
  setInterval(async () => {
    if (!me || document.hidden) return;
    await loadObavestenja();
    renderZvono(document.querySelector("[data-nalog]"));
  }, 30000);
}

// Sive kostur-kartice dok stižu podaci; besplatni server na Render-u zna da spava, pa posle par sekundi to i kažemo.
function showLoading() {
  const app = document.getElementById("app");
  if (!app || app.children.length) return;
  app.innerHTML = `<div class="stack-lg" aria-busy="true">
    <div class="sk sk-title"></div>
    <p class="wake muted small" role="status" hidden>${ic("loader")}Server se budi posle pauze, ovo traje do pola minuta…</p>
    <ul class="cards cards-3">${'<li class="card item sk-card"><div class="sk sk-line"></div><div class="sk sk-line w60"></div><div class="sk sk-block"></div></li>'.repeat(3)}</ul>
  </div>`;
  lucide.createIcons();
  setTimeout(() => app.querySelector(".wake")?.removeAttribute("hidden"), 3000);
}

// Naslov na početnoj prati mod: učenik uči, mentor predaje.
function osveziGlagol() {
  document.querySelectorAll("[data-glagol]").forEach((el) => { el.textContent = mode() === "mentor" ? "Predaj" : "Uči"; });
}

function renderNav() {
  document.querySelectorAll("[data-mode]").forEach((b) => {
    const on = b.dataset.mode === mode();
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  });
  osveziGlagol();
  const link = document.querySelector("[data-nalog]");
  renderZvono(link);
  if (!link) return;
  link.innerHTML = me ? `<span class="nav-av" data-uloga="${me.uloga}">${esc(inicijali(me.ime))}</span>` : `${ic("circle-user-round")}<span>Prijava</span>`;
  link.classList.toggle("nav-av-link", !!me);
  link.setAttribute("aria-label", me ? `Meni naloga: ${me.ime}` : "Meni: prijava i izgled");
  link.title = me ? `${me.ime} · ${ULOGE[me.uloga]}` : "";
  renderUserMenu(link);
}

// ---------- Padajući meni naloga (klik na krug) ----------
const TEME = [["light", "sun", "Svetla"], ["dark", "moon", "Tamna"], ["", "monitor", "Sistem"]];
const sistemTema = () => (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
function postaviTemu(t) {
  if (t) localStorage.setItem("tema", t);
  else localStorage.removeItem("tema");
  document.documentElement.dataset.theme = t || sistemTema();
}
window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
  if (!localStorage.getItem("tema")) postaviTemu("");
});

function renderUserMenu(link) {
  let menu = document.getElementById("user-menu");
  if (!menu) {
    menu = document.createElement("div");
    menu.id = "user-menu";
    menu.className = "user-menu";
    menu.hidden = true;
    link.setAttribute("aria-haspopup", "true");
    link.setAttribute("aria-controls", "user-menu");
    link.closest(".nav-in").append(menu);
    const zatvori = (fokus) => {
      menu.hidden = true;
      link.setAttribute("aria-expanded", "false");
      if (fokus) link.focus();
    };
    link.addEventListener("click", (e) => {
      e.preventDefault();
      menu.hidden = !menu.hidden;
      link.setAttribute("aria-expanded", String(!menu.hidden));
      if (!menu.hidden) menu.querySelector("a, button")?.focus();
    });
    document.addEventListener("click", (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !link.contains(e.target)) zatvori(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !menu.hidden) zatvori(true);
    });
    menu.addEventListener("click", (e) => {
      const t = e.target.closest("[data-tema-set]");
      if (t) {
        postaviTemu(t.dataset.temaSet);
        renderUserMenu(link);
      }
      if (e.target.closest("[data-odjava]")) logout();
    });
  }
  const izbor = localStorage.getItem("tema") || "";
  const stavka = (href, ikona, tekst, cls = "") => `<a href="${href}" class="um-item ${cls}">${ic(ikona)}<span>${tekst}</span></a>`;
  menu.innerHTML = `
    ${me
      ? `<div class="um-head">
          <span class="nav-av um-av" data-uloga="${me.uloga}">${esc(inicijali(me.ime))}</span>
          <div class="um-who"><strong>${esc(me.ime)}</strong><span>${ulogaBadge(me.uloga)}<span class="um-code" title="Tvoja javna šifra — nju vide drugi">${esc(me.anon_code)}</span></span></div>
        </div>
        <nav class="um-list" aria-label="Nalog">
          ${stavka("/nalog", "user-round", "Moj nalog")}
          ${stavka("/anketa", "clipboard-list", "Moja anketa")}
          ${me.vestine?.some((v) => v.uloga === "predaje") ? stavka(mentorHref(me.anon_code), "award", "Moj profil, poeni i ocene") : ""}
          ${je_mod() ? stavka("/admin", "shield-check", "Admin panel") : ""}
        </nav>`
      : `<div class="um-head um-guest"><span class="um-av-guest">${ic("user-round")}</span><div class="um-who"><strong>Nisi prijavljen</strong><span class="xs muted">Prijavi se da tražiš ili budeš mentor.</span></div></div>
        <nav class="um-list" aria-label="Nalog">
          ${stavka("/nalog", "log-in", "Prijava")}
          ${stavka("/nalog?tab=registracija", "user-plus", "Napravi nalog")}
        </nav>`}
    <div class="um-theme">
      <p class="um-label">Izgled</p>
      <div class="um-seg" role="group" aria-label="Tema">
        ${TEME.map(([v, i, l]) => `<button type="button" data-tema-set="${v}" aria-pressed="${izbor === v}" class="${izbor === v ? "on" : ""}">${ic(i)}${l}</button>`).join("")}
      </div>
    </div>
    ${me ? `<button type="button" class="um-item um-out" data-odjava>${ic("log-out")}<span>Odjavi se</span></button>` : ""}`;
  lucide.createIcons();
}

// ---------- Obaveštenja (zvonce u meniju) ----------
// Za sada: novi kurs čije se teme poklapaju sa tvojom anketom. Stižu sa servera pri učitavanju strane.
let obav = { neprocitano: 0, stavke: [] };
async function loadObavestenja() {
  obav = me ? await api("/obavestenja").catch(() => obav) : { neprocitano: 0, stavke: [] };
}

function renderZvono(link) {
  let z = document.querySelector("[data-zvono]");
  if (!me) return z?.remove();
  if (!z && link) {
    z = document.createElement("button");
    z.type = "button";
    z.dataset.zvono = "";
    z.className = "zvono-btn";
    z.addEventListener("click", openObavestenja);
    link.before(z);
  }
  if (!z) return;
  const n = obav.neprocitano;
  z.innerHTML = `${ic("bell")}<span class="zvono-tekst">Obaveštenja</span>${n ? `<span class="zvono-broj">${n > 9 ? "9+" : n}</span>` : ""}`;
  z.setAttribute("aria-label", n ? `Obaveštenja, ${n} novih` : "Obaveštenja");
  z.title = z.getAttribute("aria-label");
  lucide.createIcons();
}

async function openObavestenja() {
  await loadObavestenja();
  const m = openModal({ title: "Obaveštenja", description: "Zahtevi, termini, poruke i novi kursevi za tvoju anketu." });
  const IKONA = { kurs: "book-open", mentorstvo: "handshake", termin: "calendar-clock", poruka: "message-circle", prijatelj: "user-plus", radionica: "users" };
  // poruka (prijatelj ili mentor) otvara baš taj razgovor na strani Poruke
  const href = (o) => (o.tip === "poruka" && o.prijateljstvo_id ? `/poruke#prijatelj-${o.prijateljstvo_id}`
    : o.tip === "poruka" && o.mentorstvo_id ? `/poruke#mentor-${o.mentorstvo_id}`
    : o.tip === "poruka" && o.grupa_id ? `/poruke#grupa-${o.grupa_id}`
    : o.tip === "prijatelj" ? "/poruke" : o.tip === "radionica" && o.grupa_id ? `/grupe#r-${o.grupa_id}` : o.kurs_id ? `/kursevi#kurs-${o.kurs_id}` : o.tip === "signal" ? "/signali" : o.mentorstvo_id ? `/signali#m-${o.mentorstvo_id}${o.tip === "poruka" ? "-poruke" : ""}` : "#");
  m.body.innerHTML = obav.stavke.length
    ? `<ul class="obav-lista">${obav.stavke.map((o) => `<li>
        <a href="${href(o)}" class="obav ${o.procitano ? "" : "novo"}">
          ${ic(IKONA[o.tip] ?? "bell")}<span><span class="small">${esc(o.tekst)}</span><span class="block muted xs mt-4">${fmtDate(o.created_at)}</span></span>
        </a></li>`).join("")}</ul>`
    : `<div class="stack-sm"><p class="small">Još nema obaveštenja.</p>
        <p class="muted small">Ovde stižu zahtevi za mentorstvo, predlozi termina, nove poruke i kursevi iz tema koje si izabrao u anketi.</p>
        <a href="/anketa" class="btn btn-outline">${ic("list-checks")}Dopuni anketu</a></div>`;
  m.draw();
  // sa iste strane (/kursevi) samo zatvori prozor i skroluj do kursa
  m.body.querySelectorAll("a.obav").forEach((a) => a.addEventListener("click", () => m.close()));
  if (obav.neprocitano) {
    await api("/obavestenja/procitana", { method: "POST" }).catch(() => {});
    obav.neprocitano = 0;
    obav.stavke.forEach((o) => (o.procitano = true));
    renderNav();
  }
}

// ---------- Poruke: meni na desni klik (kao WhatsApp/Viber), izbor više poruka, brisanje ----------
// Koriste ga prozor u Signalima i strana Poruke. Tuđe poruke se brišu samo za mene; svoje i za sve.
// ctx = { izbor: { aktivan, ids: Set }, poruke: () => [...], putanja: () => "/…/poruke", crtaj(), ucitaj() }
function porukaHtml(p, izbor, klasa) {
  const on = izbor.ids.has(p.id);
  const uloga = izbor.aktivan ? ` role="checkbox" aria-checked="${on}"` : ` aria-haspopup="menu" title="Desni klik za opcije"`;
  return `<div class="${klasa} ${p.moja ? "moja" : ""} ${on ? "izabrana" : ""}" data-poruka="${p.id}" tabindex="0"${uloga}>
    ${izbor.aktivan ? `<span class="izbor-kv" aria-hidden="true">${on ? ic("check") : ""}</span>` : ""}${p.autor ? `<span class="poruka-autor">${esc(p.autor)}</span>` : ""}<p>${esc(p.tekst)}</p><time class="xxs">${fmtDate(p.created_at)}</time></div>`;
}

// Traka se vidi samo dok biraš poruke (kao gornja traka u WhatsApp-u).
function izborTraka(izbor, poruke) {
  if (!izbor.aktivan) return "";
  const izabrane = poruke.filter((p) => izbor.ids.has(p.id));
  const sveMoje = izabrane.length > 0 && izabrane.every((p) => p.moja);
  const jednaTudja = izabrane.length === 1 && !izabrane[0].moja;
  return `<button type="button" class="btn btn-ghost btn-icon" data-izbor="otkazi" aria-label="Otkaži izbor" title="Otkaži (Esc)">${ic("x")}</button>
    <span class="small strong" aria-live="polite">Izabrano: ${izabrane.length}</span>
    <span class="izbor-akcije">
      ${jednaTudja ? `<button type="button" class="btn btn-ghost btn-sm" data-izbor="prijavi">${ic("flag")}Prijavi</button>` : ""}
      <button type="button" class="btn btn-ghost btn-sm" data-izbor="za-mene" ${izabrane.length ? "" : "disabled"}>${ic("eye-off")}Obriši za mene</button>
      ${sveMoje ? `<button type="button" class="btn btn-ghost btn-sm c-danger" data-izbor="za-sve">${ic("trash-2")}Obriši za sve</button>` : ""}
    </span>`;
}

async function obrisiPoruke(putanja, ids, zaSve) {
  const sta = ids.length === 1 ? "Obrisati poruku" : `Obrisati ${ids.length} poruka`;
  if (!ids.length || !confirm(`${sta} ${zaSve ? "za sve? Nestaje i kod drugog." : "samo za tebe? Drugi je i dalje vidi."}`)) return false;
  try {
    await api(`${putanja}/obrisi`, { method: "POST", body: { ids, za_sve: zaSve } });
    flash(zaSve ? "Obrisano za sve" : "Obrisano za tebe");
    return true;
  } catch (err) {
    flash(err.message, true);
    return false;
  }
}

function zavrsiIzbor(ctx) {
  ctx.izbor.aktivan = false;
  ctx.izbor.ids.clear();
}

// Zatvara otvoreni meni i skida njegove osluškivače (novo otvaranje uvek prvo počisti staro).
let zatvoriMeniPoruke = () => {};

function otvoriMeniPoruke(p, x, y, ctx, izvor) {
  zatvoriMeniPoruke();
  const stavke = [
    ["kopiraj", "copy", "Kopiraj tekst"],
    ["izaberi", "check-square", "Izaberi"],
    ["za-mene", "eye-off", "Obriši za mene"],
    p.moja && ["za-sve", "trash-2", "Obriši za sve"],
    !p.moja && ["prijavi", "flag", "Prijavi poruku"],
  ].filter(Boolean);
  const meni = document.createElement("div");
  meni.className = "poruka-meni";
  meni.setAttribute("role", "menu");
  meni.innerHTML = stavke.map(([a, ikon, tekst]) => `<button type="button" role="menuitem" data-akcija="${a}" class="${a === "za-sve" ? "c-danger" : ""}">${ic(ikon)}${tekst}</button>`).join("");
  document.body.append(meni);
  lucide.createIcons();
  // meni ostaje na ekranu i kad je klik blizu ivice
  meni.style.left = `${Math.max(8, Math.min(x, innerWidth - meni.offsetWidth - 8))}px`;
  meni.style.top = `${Math.max(8, Math.min(y, innerHeight - meni.offsetHeight - 8))}px`;
  const dugmad = [...meni.querySelectorAll("button")];
  dugmad[0].focus();
  const zatvori = () => {
    meni.remove();
    zatvoriMeniPoruke = () => {};
    document.removeEventListener("pointerdown", van, true);
    removeEventListener("scroll", zatvori, true);
    removeEventListener("resize", zatvori);
  };
  const van = (e) => { if (!meni.contains(e.target)) zatvori(); };
  zatvoriMeniPoruke = zatvori;
  document.addEventListener("pointerdown", van, true);
  addEventListener("scroll", zatvori, true);
  addEventListener("resize", zatvori);
  meni.addEventListener("keydown", (e) => {
    const i = dugmad.indexOf(document.activeElement);
    if (e.key === "Escape") { zatvori(); izvor?.focus(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      dugmad[(i + (e.key === "ArrowDown" ? 1 : -1) + dugmad.length) % dugmad.length].focus();
    }
  });
  meni.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-akcija]")?.dataset.akcija;
    if (!a) return;
    zatvori();
    if (a === "kopiraj") return navigator.clipboard?.writeText(p.tekst).then(() => flash("Tekst je kopiran"), () => flash("Kopiranje nije uspelo", true));
    if (a === "izaberi") {
      ctx.izbor.aktivan = true;
      ctx.izbor.ids.clear();
      ctx.izbor.ids.add(p.id);
      return ctx.crtaj();
    }
    if (a === "prijavi") return openReportPoruka(`${ctx.putanja()}/${p.id}/prijavi`);
    if (await obrisiPoruke(ctx.putanja(), [p.id], a === "za-sve")) await ctx.ucitaj();
  });
}

// Vezuje meni, izbor i dugi pritisak (telefon) za listu poruka i traku izbora.
function vezajPoruke(box, traka, ctx) {
  const poruka = (el) => ctx.poruke().find((p) => p.id === Number(el.dataset.poruka));
  const prebaci = (el) => {
    const id = Number(el.dataset.poruka);
    ctx.izbor.ids.has(id) ? ctx.izbor.ids.delete(id) : ctx.izbor.ids.add(id);
    if (!ctx.izbor.ids.size) zavrsiIzbor(ctx); // poslednja odznačena → nazad u običan prikaz
    ctx.crtaj();
  };
  const meni = (el, x, y) => {
    const p = poruka(el);
    if (!p) return;
    if (ctx.izbor.aktivan) return prebaci(el); // dok biraš, desni klik samo dodaje ili skida poruku
    otvoriMeniPoruke(p, x, y, ctx, el);
  };
  box.addEventListener("contextmenu", (e) => {
    const el = e.target.closest("[data-poruka]");
    if (!el) return;
    e.preventDefault();
    // sa tastature (Shift+F10, taster Meni) nema koordinata miša → meni ide uz poruku
    const r = el.getBoundingClientRect();
    meni(el, e.clientX || r.left + 12, e.clientY || r.bottom);
  });
  box.addEventListener("click", (e) => {
    const el = e.target.closest("[data-poruka]");
    if (el && ctx.izbor.aktivan) prebaci(el);
  });
  box.addEventListener("keydown", (e) => {
    const el = e.target.closest?.("[data-poruka]");
    if (e.key === "Escape" && ctx.izbor.aktivan) {
      zavrsiIzbor(ctx);
      return ctx.crtaj();
    }
    if (el && ctx.izbor.aktivan && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      prebaci(el);
    }
  });
  // dugi pritisak na telefonu (iOS ne šalje contextmenu)
  let tajmer = null, start = null;
  box.addEventListener("pointerdown", (e) => {
    const el = e.target.closest("[data-poruka]");
    if (!el || e.pointerType !== "touch") return;
    start = [e.clientX, e.clientY];
    tajmer = setTimeout(() => { tajmer = null; meni(el, start[0], start[1]); }, 500);
  });
  const prekini = (e) => {
    if (tajmer && (e.type !== "pointermove" || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10)) {
      clearTimeout(tajmer);
      tajmer = null;
    }
  };
  ["pointerup", "pointercancel", "pointermove"].forEach((t) => box.addEventListener(t, prekini));
  traka.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-izbor]")?.dataset.izbor;
    if (!a) return;
    const ids = ctx.poruke().filter((p) => ctx.izbor.ids.has(p.id)).map((p) => p.id);
    if (a === "otkazi") {
      zavrsiIzbor(ctx);
      return ctx.crtaj();
    }
    if (a === "prijavi") return ids.length === 1 && openReportPoruka(`${ctx.putanja()}/${ids[0]}/prijavi`);
    if (await obrisiPoruke(ctx.putanja(), ids, a === "za-sve")) {
      zavrsiIzbor(ctx);
      await ctx.ucitaj();
    }
  });
  traka.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && ctx.izbor.aktivan) {
      zavrsiIzbor(ctx);
      ctx.crtaj();
    }
  });
}

// ---------- Uloge i prijave ----------
const ULOGE = { korisnik: "Korisnik", moderator: "Moderator", admin: "Admin" };
const je_mod = () => ["moderator", "admin"].includes(me?.uloga);
const ulogaBadge = (u) => `<span class="uloga uloga-${u}">${ic(u === "admin" ? "shield-check" : u === "moderator" ? "shield" : "user")}${ULOGE[u] ?? u}</span>`;

// Dugme "Prijavi" na tuđim karticama (šalje se javna šifra, ne ime).
const reportBtn = (code, gde) =>
  me && code && code !== me.anon_code
    ? `<button type="button" class="btn btn-ghost btn-icon" data-report="${esc(code)}" data-gde="${esc(gde)}" aria-label="Prijavi korisnika ${esc(code)}" title="Prijavi korisnika">${ic("flag")}</button>`
    : "";

function openReport(code, gde) {
  const m = openModal({ title: "Prijavi korisnika", description: `${code} — moderatori će pogledati prijavu. Tvoje ime ne vidi prijavljeni.` });
  m.body.innerHTML = `<form class="stack">
    <div><label for="rep-razlog" class="label">Šta se desilo?</label>
      <textarea id="rep-razlog" rows="4" class="field" required minlength="3" maxlength="500" placeholder="npr. neprimerene poruke, lažni podaci, spam…"></textarea></div>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" data-a="close">Odustani</button>
      <button type="submit" class="btn btn-primary">${ic("flag")}Pošalji prijavu</button>
    </div>
  </form>`;
  m.draw();
  m.body.querySelector('[data-a="close"]').onclick = () => m.close();
  m.body.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/prijave", { method: "POST", body: { anon_code: code, gde: (gde || "").slice(0, 80), razlog: m.body.querySelector("#rep-razlog").value.trim() } });
      flash("Prijava je poslata moderatorima");
      m.close();
    } catch (err) {
      flash(err.message, true);
    }
  });
}

// Prijava jedne tuđe poruke: tekst poruke server čuva kao dokaz za moderatore.
function openReportPoruka(putanja) {
  const m = openModal({ title: "Prijavi poruku", description: "Moderatori vide tekst poruke i tvoj razlog. Pošiljalac ne vidi ko je prijavio." });
  m.body.innerHTML = `<form class="stack">
    <div><label for="rep-por" class="label">Šta nije u redu?</label>
      <textarea id="rep-por" rows="3" class="field" required minlength="3" maxlength="500" placeholder="npr. uvreda, pretnja, spam, traži lične podatke…"></textarea></div>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" data-a="close">Odustani</button>
      <button type="submit" class="btn btn-primary">${ic("flag")}Pošalji prijavu</button>
    </div>
  </form>`;
  m.draw();
  m.body.querySelector('[data-a="close"]').onclick = () => m.close();
  m.body.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api(putanja, { method: "POST", body: { razlog: m.body.querySelector("#rep-por").value.trim() } });
      flash("Prijava je poslata moderatorima");
      m.close();
    } catch (err) {
      flash(err.message, true);
    }
  });
}

// "Mila Petrović" → "MP", "Mila" → "M"
function inicijali(ime) {
  const d = String(ime ?? "").trim().split(/\s+/).filter(Boolean);
  return d.length >= 2 ? (d[0][0] + d[d.length - 1][0]).toUpperCase() : (d[0]?.[0] ?? "?").toUpperCase();
}

// Kratka poruka u dnu ekrana (uspeh ili greška).
function flash(msg, bad = false) {
  document.querySelector(".flash")?.remove();
  const el = document.createElement("p");
  el.className = "flash" + (bad ? " flash-bad" : "");
  el.setAttribute("role", bad ? "alert" : "status");
  el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 4000);
}

// Za dugmad: izvrši akciju na serveru, prikaži grešku ako je ima, pa osveži stranu.
async function act(fn, okMsg) {
  try {
    await fn();
    if (okMsg) flash(okMsg);
  } catch (e) {
    flash(e.message, true);
  }
  await refresh();
}

const loginNeeded = (what) => `<div class="card notice">
  <p class="small">Za ${what} treba ti nalog. Registracija traje pola minuta.</p>
  <a href="/nalog" class="btn btn-primary">${ic("log-in")}Prijava / registracija</a>
</div>`;

// ---------- HTML pomoćnici ----------
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const ic = (name, cls = "") => `<i data-lucide="${name}" class="${cls}" aria-hidden="true"></i>`;

const note = (text, cls = "") => `<p class="note ${cls}">${ic("info")}<span>${text}</span></p>`;

const label = (text, icon = "info") => `<span class="ai-label">${ic(icon)}${text}</span>`;

function catBadge(id) {
  const c = getCategory(id);
  return c ? `<span class="cat-badge">${ic(c.icon, "c-" + c.id)}${c.label}</span>` : "";
}

const verifiedBadge = (v) =>
  v.nacin === "mini-test"
    ? `<span class="verified">${ic("badge-check")}Položena provera znanja</span>`
    : `<span class="verified">${ic("file-check-2")}Proveren sertifikat</span>`;

const reasonLine = (reasons) => (reasons.length ? `<p class="why mt-12">${ic("circle-check")}<span><strong>Poklapa se:</strong> ${reasons.map(esc).join(" · ")}</span></p>` : "");

const tagSpan = (t) => `<span class="tag">${esc(t)}</span>`;

const stars = (avg) => `${ic("star", "c-star")}${avg.toFixed(1)}`;

// Prosek ocena (zvezdice) — odvojeno od poena.
const ratingText = (st) => (st.prosek === null ? `<span class="muted xs">${st.broj_ocena ? `${st.broj_ocena} ocena — prosek od 3` : "još nema ocena"}</span>` : `${stars(st.prosek)} <span class="muted xs">(${st.broj_ocena})</span>`);

const fmtDate = (iso) => new Date(iso).toLocaleString("sr-Latn-RS", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// "za 2 dana", "sutra", "danas", "pre 3 dana" — po kalendarskim danima
function kadJe(iso) {
  const dan = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const n = Math.round((dan(new Date(iso)) - dan(new Date())) / 864e5);
  return n === 0 ? "danas" : n === 1 ? "sutra" : n === -1 ? "juče" : n > 0 ? `za ${n} dana` : `pre ${-n} dana`;
}

// Link koji otvara Google Calendar sa već popunjenim događajem.
function gcalLink({ naslov, vreme, minuta, opis = "", mesto = "" }) {
  const f = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const od = new Date(vreme);
  const p = new URLSearchParams({ action: "TEMPLATE", text: naslov, dates: `${f(od)}/${f(new Date(+od + minuta * 6e4))}`, details: opis, location: mesto });
  return "https://calendar.google.com/calendar/render?" + p;
}
const gcalBtn = (o) => `<a class="btn btn-ghost btn-sm" href="${esc(gcalLink(o))}" target="_blank" rel="noopener noreferrer">${ic("calendar-plus")}Dodaj u kalendar</a>`;

// Javni profil mentora (bez imena) — /mentor?code=M-XXXX
const mentorHref = (code) => `/mentor?code=${encodeURIComponent(code)}`;
const linkIfHttp = (t) => (/^https?:\/\//.test(t) ? `<a href="${esc(t)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t));

// Apstraktni avatar iz šifre: gradijent i dva mekana oblika — nikad prava slika ni inicijali.
let geoBroj = 0; // svaki avatar dobija svoj id prelaza: isti avatar u skrivenoj listi bi inače "pojeo" boju onom koji se vidi
function geoAvatar(code, cls = "") {
  const seed = [...String(code)].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7) >>> 0;
  const h1 = seed % 360;
  const h2 = (h1 + 40 + (seed >> 9) % 80) % 360;
  const x = 10 + (seed >> 3) % 28;
  const y = 10 + (seed >> 6) % 28;
  const id = "g" + seed.toString(36) + "-" + ++geoBroj;
  return `<svg viewBox="0 0 48 48" aria-hidden="true" class="avatar ${cls}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="oklch(0.62 0.12 ${h1})"/><stop offset="1" stop-color="oklch(0.42 0.1 ${h2})"/></linearGradient></defs>
    <rect width="48" height="48" fill="url(#${id})"/>
    <circle cx="${x}" cy="${y}" r="${12 + (seed % 7)}" fill="white" opacity="0.22"/>
    <circle cx="${48 - y}" cy="${48 - x / 2}" r="${8 + ((seed >> 4) % 6)}" fill="white" opacity="0.14"/>
  </svg>`;
}

// ---------- Modal (prozor) ----------
function openModal({ title, description, wide = false, onClose }) {
  const d = document.createElement("dialog");
  d.className = "modal" + (wide ? " modal-wide" : "");
  d.innerHTML = `
    <div class="modal-head">
      <div><h2>${esc(title)}</h2><p class="desc">${esc(description)}</p></div>
      <button type="button" class="modal-x" aria-label="Zatvori">${ic("x")}</button>
    </div>
    <div class="modal-body"></div>`;
  document.body.append(d);
  const body = d.querySelector(".modal-body");
  d.querySelector(".modal-x").onclick = () => d.close();
  d.addEventListener("click", (e) => e.target === d && d.close()); // klik van prozora
  d.addEventListener("close", () => {
    d.remove();
    onClose?.();
  });
  d.showModal();
  return { d, body, close: () => d.close(), draw: () => lucide.createIcons() };
}

// ---------- Ocena mentora ----------
// Ocena je samo ocena: zvezdice, pohvale i komentar. Ne menja poene mentora.
// send(ocena) šalje je serveru (ruta zavisi od toga da li je čas ili radionica).
function openRating({ title, subtitle, send }) {
  let starsN = 0;
  let praise = [];
  let comment = "";
  let sent = false;
  let busy = false;
  const m = openModal({ title: "Oceni mentora", description: `${title} — ${subtitle}`, onClose: refresh });

  function draw() {
    m.body.innerHTML = sent
      ? `<div class="stack">
          <div class="ok-box"><p class="ok-title">${ic("check")}Ocena je poslata</p><p>${"★".repeat(starsN)}${"☆".repeat(5 - starsN)}${praise.length ? ` · ${esc(praise.join(", "))}` : ""}</p></div>
          <button type="button" class="btn btn-primary btn-block" data-a="close">Zatvori</button>
        </div>`
      : `<div class="stack">
          <div>
            <p class="q-label">Koliko ti je mentor pomogao?</p>
            <div class="stars" role="group" aria-label="Ocena od 1 do 5">
              ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn ${n <= starsN ? "lit" : ""}" data-star="${n}" aria-label="Ocena ${n} od 5" aria-pressed="${starsN === n}">${ic("star")}</button>`).join("")}
            </div>
          </div>
          <div>
            <p class="q-label">Pohvale (opciono)</p>
            <div class="chips">${PRAISE_CHIPS.map((p) => `<button type="button" class="chip ${praise.includes(p) ? "on" : ""}" data-praise="${p}" aria-pressed="${praise.includes(p)}">${p}</button>`).join("")}</div>
          </div>
          <div>
            <label for="r-comment" class="label">Komentar (opciono)</label>
            <textarea id="r-comment" rows="3" class="field" maxlength="500" placeholder="Šta ti je najviše pomoglo?">${esc(comment)}</textarea>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" data-a="close">Odustani</button>
            <button type="button" class="btn btn-primary" data-a="send" ${starsN === 0 || busy ? "disabled" : ""}>Pošalji ocenu</button>
          </div>
        </div>`;
    m.draw();
  }

  m.body.addEventListener("input", (e) => {
    if (e.target.id === "r-comment") comment = e.target.value;
  });
  m.body.addEventListener("click", async (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.star) starsN = Number(t.dataset.star);
    if (t.dataset.praise) praise = praise.includes(t.dataset.praise) ? praise.filter((x) => x !== t.dataset.praise) : [...praise, t.dataset.praise];
    if (t.dataset.a === "close") return m.close();
    if (t.dataset.a === "send") {
      busy = true;
      draw();
      try {
        await send({ zvezdice: starsN, pohvale: praise, komentar: comment.trim() });
        sent = true;
      } catch (err) {
        flash(err.message, true);
      }
      busy = false;
    }
    draw();
  });
  draw();
}

// ---------- Provera znanja (mentor) ----------
// Pitanja dolaze sa servera bez tačnih odgovora; server proverava i dodeljuje oblast.
const QUIZ_SECONDS = 60;

function openVerification() {
  let category = CATEGORIES[0].id;
  let tab = "test";
  let phase = "intro"; // intro | running | done
  let questions = [];
  let answers = [];
  let result = null;
  let seconds = QUIZ_SECONDS;
  let link = "";
  let timer = null;

  const m = openModal({
    title: "Provera znanja",
    description: "Mentor prihvata signale i vodi radionice samo u oblastima koje je potvrdio.",
    onClose: () => {
      clearInterval(timer);
      refresh();
    },
  });

  const catLabel = () => getCategory(category).label;
  const myVestina = () => me?.vestine.find((v) => v.uloga === "predaje" && v.oblast.slug === category);
  const reset = () => {
    clearInterval(timer);
    phase = "intro";
    answers = [];
    result = null;
    seconds = QUIZ_SECONDS;
  };

  async function finish() {
    clearInterval(timer);
    if (phase !== "running") return;
    phase = "done";
    try {
      result = await api(`/provera/${category}`, { method: "POST", body: { odgovori: questions.map((_, i) => answers[i] ?? -1) } });
      me = result.korisnik;
    } catch (e) {
      flash(e.message, true);
      phase = "intro";
    }
    draw();
  }

  function testTab() {
    const v = myVestina();
    if (phase !== "done" && v?.verifikacija === "potvrdjena") return `<div class="ok-box"><p class="q-label">Oblast ${catLabel()} je potvrđena:</p>${verifiedBadge(v)}</div>`;
    if (phase === "intro")
      return `<div class="stack-sm">
        <p class="muted small">3 pitanja iz oblasti ${catLabel()}, ${QUIZ_SECONDS} sekundi. Potrebna su najmanje 2 tačna odgovora. Posle neuspeha sledeći pokušaj je za minut.</p>
        <button type="button" class="btn btn-primary" data-a="startquiz">Započni proveru</button>
      </div>`;
    if (phase === "running")
      return `<form class="stack" data-form="quiz">
        <p class="timer" aria-label="Preostalo vreme">${ic("clock")}<span id="sec">${seconds}</span>s</p>
        ${questions.map((q, qi) => `<fieldset class="stack-sm"><legend class="q-label">${qi + 1}. ${esc(q.q)}</legend>
          ${q.options.map((opt, oi) => `<label class="opt ${answers[qi] === oi ? "on" : ""}"><input type="radio" name="q${qi}" value="${oi}" ${answers[qi] === oi ? "checked" : ""}>${esc(opt)}</label>`).join("")}
        </fieldset>`).join("")}
        <button type="submit" class="btn btn-primary btn-block">Završi proveru</button>
      </form>`;
    return `<div class="stack-sm" role="status">
      <p class="mono small">Rezultat: <strong>${result.tacno}/${result.ukupno}</strong> tačnih</p>
      ${result.polozeno
        ? `<div class="ok-box"><p class="q-label">Oblast ${catLabel()} je potvrđena:</p>${verifiedBadge({ nacin: "mini-test" })}</div>`
        : `<p class="info-box muted">Potrebna su najmanje 2 tačna odgovora. Novi pokušaj za minut.</p>`}
      <div class="row-actions">
        ${result.polozeno ? "" : `<button type="button" class="btn btn-outline" data-a="reset">${ic("rotate-ccw")}Nazad</button>`}
        <button type="button" class="btn btn-primary" data-a="close">Idi na signale učenika</button>
      </div>
    </div>`;
  }

  function certTab() {
    const v = myVestina();
    if (v?.verifikacija === "potvrdjena") return `<div class="ok-box"><p class="q-label">Oblast ${catLabel()} je potvrđena:</p>${verifiedBadge(v)}</div>`;
    return `<div class="stack">
      ${v?.verifikacija === "ceka" ? `<p class="info-box small icon-text">${ic("clock")}Dokaz je poslat i čeka proveru.</p>` : ""}
      ${v?.verifikacija === "odbijena" ? `<p class="info-box small icon-text">${ic("x")}Prethodni dokaz je odbijen. Pošalji novi.</p>` : ""}
      <div>
        <label for="ver-link" class="label">Link ka sertifikatu ili radovima (Google Drive, GitHub, Figma, Behance)</label>
        <input id="ver-link" type="url" class="field" maxlength="500" placeholder="https://…" value="${esc(link)}" data-in="link">
      </div>
      ${note("Dokaz pregleda administrator. Mini-test je najbrži način da potvrdiš oblast.")}
      <button type="button" class="btn btn-primary btn-block" data-a="cert" ${link.trim() ? "" : "disabled"}>${ic("send")}Pošalji na proveru</button>
    </div>`;
  }

  function draw() {
    m.body.innerHTML = `
      <div class="stack">
        <div>
          <label for="ver-cat" class="label">Oblast koju predaješ</label>
          <select id="ver-cat" class="field" data-in="cat" ${phase === "running" ? "disabled" : ""}>
            ${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === category ? "selected" : ""}>${c.label}</option>`).join("")}
          </select>
        </div>
        <div class="tabs" role="tablist">
          <button type="button" role="tab" class="tab ${tab === "test" ? "on" : ""}" aria-selected="${tab === "test"}" data-tab="test">${ic("brain-circuit")}Mini-test</button>
          <button type="button" role="tab" class="tab ${tab === "cert" ? "on" : ""}" aria-selected="${tab === "cert"}" data-tab="cert">${ic("file-check-2")}Sertifikat ili link</button>
        </div>
        <div role="tabpanel">${tab === "test" ? testTab() : certTab()}</div>
      </div>`;
    m.draw();
  }

  m.body.addEventListener("click", async (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.tab && phase !== "running") tab = t.dataset.tab;
    const a = t.dataset.a;
    if (a === "close") return m.close();
    if (a === "reset") reset();
    if (a === "startquiz") {
      try {
        questions = await api(`/provera/${category}`);
      } catch (err) {
        return flash(err.message, true);
      }
      phase = "running";
      timer = setInterval(() => {
        seconds = Math.max(0, seconds - 1);
        const el = m.body.querySelector("#sec");
        if (el) el.textContent = seconds;
        if (seconds === 0) finish();
      }, 1000);
    }
    if (a === "cert") {
      try {
        me = await api("/anketa/verifikacija", { method: "POST", body: { oblast: category, dokaz: link.trim() } });
        link = "";
        flash("Dokaz je poslat na proveru");
      } catch (err) {
        flash(err.message, true);
      }
    }
    if (t.dataset.tab || a) draw();
  });

  m.body.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.in === "cat") {
      category = t.value;
      reset();
      draw();
    }
    if (t.name?.startsWith("q")) {
      answers[Number(t.name.slice(1))] = Number(t.value);
      t.closest("fieldset").querySelectorAll(".opt").forEach((l) => l.classList.toggle("on", l.contains(t)));
    }
  });

  m.body.addEventListener("input", (e) => {
    if (e.target.dataset.in === "link") {
      link = e.target.value;
      const btn = m.body.querySelector('[data-a="cert"]');
      if (btn) btn.disabled = !link.trim();
    }
  });

  m.body.addEventListener("submit", (e) => {
    e.preventDefault();
    finish();
  });

  draw();
}

// ---------- Kolačići (cookies) ----------
// Sajt koristi samo neophodne kolačiće i localStorage — nema reklama ni praćenja.
// Da je korisnik video obaveštenje pamti se u kolačiću "kolacici" godinu dana.
function postaviKolacic(ime, vrednost, dana = 365) {
  const bezbedno = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${ime}=${encodeURIComponent(vrednost)}; max-age=${dana * 86400}; path=/; SameSite=Lax${bezbedno}`;
}
function procitajKolacic(ime) {
  const par = document.cookie.split("; ").find((c) => c.startsWith(ime + "="));
  return par ? decodeURIComponent(par.slice(ime.length + 1)) : null;
}

function banerKolacica(detalji = false) {
  document.getElementById("kolacici")?.remove();
  const el = document.createElement("section");
  el.id = "kolacici";
  el.setAttribute("aria-label", "Obaveštenje o kolačićima");
  el.innerHTML = `
    <div class="kol-head">
      <span class="kol-ic">${ic("cookie")}</span>
      <div>
        <h2>Kolačići</h2>
        <p>Koristimo samo ono što je neophodno da sajt radi: da ostaneš prijavljen i da zapamtimo tvoja podešavanja. Nema reklama ni praćenja.</p>
      </div>
    </div>
    <ul class="kol-detalji" ${detalji ? "" : "hidden"}>
      <li><b>kolacici</b><span>kolačić, 1 godina — pamti da si video ovo obaveštenje</span></li>
      <li><b>prijava</b><span>localStorage — tvoja sesija; briše se kad se odjaviš</span></li>
      <li><b>tema i uloga</b><span>localStorage — svetla/tamna tema i Učenik/Mentor</span></li>
      <li><b>preskočeni mentori</b><span>localStorage — da ti ih ne prikazujemo ponovo</span></li>
      <li><b>anketa</b><span>sessionStorage — nedovršena anketa dok se ne prijaviš; briše se kad zatvoriš karticu</span></li>
      <li><b>fontovi, ikonice i animacija</b><span>učitavaju se sa Google Fonts, unpkg, cdnjs i jsDelivr (magla na početnoj); oni ne postavljaju kolačiće</span></li>
    </ul>
    <div class="kol-btns">
      <button type="button" class="btn btn-ghost" data-k="detalji" aria-expanded="${detalji}">${detalji ? "Sakrij detalje" : "Detalji"}</button>
      <button type="button" class="btn btn-primary" data-k="ok">Razumem</button>
    </div>`;
  el.addEventListener("click", (e) => {
    const k = e.target.closest("[data-k]")?.dataset.k;
    if (k === "detalji") {
      const lista = el.querySelector(".kol-detalji");
      lista.hidden = !lista.hidden;
      e.target.textContent = lista.hidden ? "Detalji" : "Sakrij detalje";
      e.target.setAttribute("aria-expanded", String(!lista.hidden));
    } else if (k === "ok") {
      postaviKolacic("kolacici", "prihvaceno");
      el.classList.remove("vidljivo");
      setTimeout(() => el.remove(), 250);
    }
  });
  document.body.append(el);
  lucide.createIcons();
  setTimeout(() => el.classList.add("vidljivo"), 20);
}

// Link "Kolačići" u podnožju svake strane — ponovo otvara obaveštenje sa detaljima.
function kolaciciUFuteru() {
  const mesto = document.querySelector(".footer-in p");
  if (!mesto || document.querySelector(".kol-link")) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "kol-link";
  b.textContent = "Kolačići";
  b.addEventListener("click", () => banerKolacica(true));
  mesto.append(" · ", b);
}
