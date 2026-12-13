// Poruke: komunikacioni centar. Leva kolona: prijatelji, zahtevi, otključani mentori i grupe (radionice, kursevi). Desno: razgovor.
// Svi se vide samo po šifri. Razgovor sa mentorom je isti kao u Signali (mentorstvo); u grupi piše svaki član.

const app = document.getElementById("app");
let filter = "sve"; // sve | prijatelji | mentori | grupe
let aktivan = null; // { tip: "prijatelj" | "mentor" | "grupa", id, code, naslov }
let razgovori = [];
let prijatelji = [];
let tajmer = null;
let poruke = []; // poruke otvorenog razgovora
const izbor = { aktivan: false, ids: new Set() };

const FILTERI = [["sve", "Svi razgovori"], ["prijatelji", "Prijatelji"], ["mentori", "Moji mentori"], ["grupe", "Grupe"]];
const FILTER_TIP = { prijatelji: "prijatelj", mentori: "mentor", grupe: "grupa" };

const vidljivi = () => razgovori.filter((r) => filter === "sve" || r.tip === FILTER_TIP[filter]);
const VRSTA = { radionica: "Radionica", kurs: "Kurs" };
const ko = (r) => (r.tip === "prijatelj" ? "Prijatelj" : r.tip === "mentor" ? "Mentor" : VRSTA[r.vrsta] ?? "Grupa");
const avatar = (r) => (r.tip === "grupa" ? `<span class="avatar avatar-sm grupa-av" aria-hidden="true">${ic("users")}</span>` : geoAvatar(r.code, "avatar-sm"));

// ---------- leva kolona ----------
function listaHtml() {
  const stavke = vidljivi();
  const razg = stavke.length
    ? `<ul class="razg-lista">${stavke.map((r) => `<li><button type="button" class="razg ${aktivan && aktivan.tip === r.tip && aktivan.id === r.id ? "on" : ""}"
          data-otvori-tip="${r.tip}" data-otvori-id="${r.id}">
          <span class="razg-av">${avatar(r)}</span>
          <span class="razg-tekst">
            <span class="razg-top"><span class="strong small">${r.tip === "grupa" ? esc(r.naslov) : `${r.ime ? esc(r.ime) : ko(r)} <span class="mono xs muted">${esc(r.code)}</span>`}</span>
              ${r.neprocitano ? `<span class="razg-broj">${r.neprocitano}</span>` : ""}</span>
            <span class="xs muted block">${r.tip === "grupa" ? `${ko(r)} · ${brojClanova(r.clanova)}` : esc(r.naslov)}</span>
            <span class="small block razg-pregled">${r.poslednja ? esc(r.poslednja) : "Još nema poruka"}</span>
          </span></button></li>`).join("")}</ul>`
    : `<div class="stack-sm"><p class="small">${filter === "prijatelji" ? "Još nemaš prijatelja." : filter === "mentori" ? "Još nemaš otključanog mentora." : filter === "grupe" ? "Još nisi ni u jednoj grupi sa drugima." : "Još nema razgovora."}</p>
        <p class="muted xs">Prijatelja dodaješ po šifri, mentora dobijaš kad oboje prihvatite mentorstvo, a razgovor grupe kad se prijaviš na radionicu ili kurs.</p></div>`;
  return razg;
}

function zahteviHtml() {
  const primljeni = prijatelji.filter((p) => p.status === "ceka" && p.smer === "primljen");
  const poslati = prijatelji.filter((p) => p.status === "ceka" && p.smer === "poslat");
  if (!primljeni.length && !poslati.length) return "";
  return `<section class="stack-sm mt-16" aria-labelledby="zahtevi-nasl">
    <h3 id="zahtevi-nasl" class="kicker">Zahtevi za prijateljstvo</h3>
    ${primljeni.map((p) => `<div class="zahtev">
      <span class="small"><span class="mono strong">${esc(p.code)}</span> želi da bude prijatelj</span>
      <span class="row-actions">
        <button type="button" class="btn btn-primary btn-sm" data-prihvati="${p.id}">${ic("user-check")}Prihvati</button>
        <button type="button" class="btn btn-ghost btn-sm" data-odbij="${p.id}">${ic("user-x")}Odbij</button>
      </span></div>`).join("")}
    ${poslati.map((p) => `<div class="zahtev">
      <span class="small muted">Čeka odgovor: <span class="mono">${esc(p.code)}</span></span>
      <button type="button" class="btn btn-ghost btn-sm" data-odbij="${p.id}">Otkaži</button></div>`).join("")}
  </section>`;
}

function drawList() {
  const el = app.querySelector("[data-lista]");
  if (!el) return;
  el.innerHTML = listaHtml();
  const z = app.querySelector("[data-zahtevi]");
  if (z) z.innerHTML = zahteviHtml();
  lucide.createIcons();
}

// ---------- desna kolona ----------
function praznoDesno() {
  return `<div class="chat-prazan">
    ${ic("message-square", "icon-lg c-primary")}
    <p class="strong mt-8">Izaberi razgovor</p>
    <p class="muted small">Prijatelji su vršnjaci za beleške i zajedničko učenje. Mentor je osoba sa kojom si već radio.</p>
  </div>`;
}

async function otvori(tip, id) {
  const r = razgovori.find((x) => x.tip === tip && x.id === id);
  if (!r) return;
  aktivan = { tip, id, code: r.code, ime: r.ime, naslov: r.naslov, vrsta: r.vrsta, clanova: r.clanova };
  poruke = [];
  izbor.aktivan = false;
  izbor.ids.clear();
  // prijatelju pod imenom pišu njegove oblasti, mentoru oblast mentorstva
  const oblasti = tip === "prijatelj" ? prijatelji.find((p) => p.id === id)?.oblasti ?? [] : tip === "grupa" ? null : [aktivan.naslov];
  const grupaHref = r.vrsta === "kurs" ? `/kursevi#kurs-${id}` : `/grupe#r-${id}`;
  app.querySelector("[data-desno]").innerHTML = `<div class="razg-chat">
    <header class="chat-head">
      <button type="button" class="btn btn-ghost btn-icon chat-nazad" data-nazad aria-label="Nazad na razgovore">${ic("arrow-left")}</button>
      <div class="chat-ko">
        ${avatar(r)}
        <div>
          <p class="strong">${tip === "grupa" ? esc(r.naslov) : `${aktivan.ime ? esc(aktivan.ime) : ko(r)} <span class="mono muted small">${esc(aktivan.code)}</span>`}</p>
          <p class="xs muted">${!oblasti ? `${ko(r)} · ${clanoviBtn(id, brojClanova(r.clanova))} · vide se samo šifre` : oblasti.length ? oblasti.map(esc).join(" · ") : "Još nije popunio anketu"}</p>
        </div>
      </div>
      <div class="row-actions">
        ${tip === "prijatelj"
          ? `<button type="button" class="btn btn-ghost btn-sm" data-prekini="${id}" aria-label="Prekini prijateljstvo" title="Prekini prijateljstvo">${ic("user-x")}<span class="hide-sm">Prekini prijateljstvo</span></button>`
          : tip === "grupa"
          ? `<a href="${grupaHref}" class="btn btn-ghost btn-sm" aria-label="Otvori ${ko(r).toLowerCase()}" title="${ko(r)}">${ic(r.vrsta === "kurs" ? "book-open" : "calendar-days")}<span class="hide-sm">${ko(r)}</span></a>`
          : `<a href="/signali#m-${id}" class="btn btn-ghost btn-sm" aria-label="Otvori mentorstvo" title="Mentorstvo">${ic("handshake")}<span class="hide-sm">Mentorstvo</span></a>`}
      </div>
    </header>
    <div class="izbor-traka" data-traka></div>
    <div class="chat-poruke" data-poruke aria-live="polite"></div>
    <form class="chat-unos" data-posalji>
      <label for="poruka-tekst" class="sr-only">Poruka</label>
      <input id="poruka-tekst" class="field" maxlength="1000" autocomplete="off" placeholder="Napiši poruku…">
      <button type="submit" class="btn btn-primary" aria-label="Pošalji">${ic("send")}</button>
    </form>
  </div>`;
  app.querySelector(".poruke-grid").classList.add("ima-razgovor"); // telefon: lista se sklanja, vidi se razgovor
  lucide.createIcons();
  vezajPoruke(app.querySelector("[data-poruke]"), app.querySelector("[data-traka]"),
    { izbor, poruke: () => poruke, putanja, crtaj: () => crtajPoruke(false), ucitaj: () => ucitajPoruke(true) });
  await ucitajPoruke();
  await osveziRazgovore();
  drawList();
  clearInterval(tajmer);
  tajmer = setInterval(osveziAktivan, 5000); // isto kao u mentorstvu: osvežava se na 5 s
}

const putanja = () => ({ prijatelj: "/prijatelji", mentor: "/mentorstva", grupa: "/grupe" }[aktivan.tip] + `/${aktivan.id}/poruke`);

function crtajPoruke(naDno) {
  const box = app.querySelector("[data-poruke]");
  const traka = app.querySelector("[data-traka]");
  if (!box) return;
  box.innerHTML = poruke.length
    ? poruke.map((p) => porukaHtml(p, izbor, "poruka")).join("")
    : `<div class="chat-prazan-msg">${ic("messages-square", "icon-lg")}<p class="small strong mt-8">Još nema poruka</p><p class="xs muted">Napiši prvu poruku ispod.</p></div>`;
  if (traka) traka.innerHTML = izborTraka(izbor, poruke);
  lucide.createIcons();
  if (naDno) box.scrollTop = box.scrollHeight;
}

// Crta ponovo samo kad stigne nešto novo (ili posle brisanja), da osvežavanje ne pomera skrol i ne gasi izbor.
async function ucitajPoruke(sila = false) {
  const box = app.querySelector("[data-poruke]");
  if (!box || !aktivan) return;
  const blizu = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  const por = await api(putanja()).catch(() => null);
  if (!por) return;
  const nove = por.length !== poruke.length || por.at(-1)?.id !== poruke.at(-1)?.id;
  poruke = por;
  if (nove || sila || !box.children.length) crtajPoruke(blizu || por.at(-1)?.moja);
}

async function osveziAktivan() {
  if (!aktivan || !document.body.contains(app)) return clearInterval(tajmer);
  await ucitajPoruke();
  await osveziRazgovore();
  drawList();
}

// Lista razgovora i bedž u meniju (isti podaci, jedan zahtev).
async function osveziRazgovore() {
  const rz = await api("/razgovori").catch(() => null);
  if (!rz) return;
  razgovori = rz.stavke;
  await loadObavestenja(); // otvoren razgovor je upravo označen kao pročitan i u zvoncetu
  renderZvono(document.querySelector("[data-nalog]"));
}

// ---------- crtanje strane ----------
async function render() {
  if (!me) {
    app.innerHTML = `<div class="card pad stack"><p class="strong">Poruke su za prijavljene učenike i mentore.</p>
      <a href="/nalog" class="btn btn-primary">Prijavi se</a></div>`;
    return;
  }
  const [rz, pr] = await Promise.all([api("/razgovori"), api("/prijatelji")]);
  razgovori = rz.stavke;
  prijatelji = pr;
  app.innerHTML = `<p class="eye">Poruke</p>
    <h1 class="page-title mt-4 mb-12">Komunikacioni centar</h1>
    <div class="poruke-grid ${aktivan ? "ima-razgovor" : ""}">
      <aside class="card pad stack" aria-label="Razgovori">
        <form class="dodaj-prijatelja" data-dodaj>
          <label for="pr-kod" class="label">Dodaj prijatelja po šifri</label>
          <div class="row-actions">
            <input id="pr-kod" class="field mono" maxlength="12" placeholder="npr. M-7F3K" autocomplete="off" required>
            <button type="submit" class="btn btn-primary">${ic("user-plus")}Dodaj</button>
          </div>
        </form>
        <div class="chips" role="tablist" aria-label="Filter razgovora">
          ${FILTERI.map(([id, label]) => `<button type="button" class="chip ${filter === id ? "on" : ""}" aria-pressed="${filter === id}" data-filter="${id}">${label}</button>`).join("")}
        </div>
        <div data-lista>${listaHtml()}</div>
        <div data-zahtevi>${zahteviHtml()}</div>
      </aside>
      <section class="card chat-kolona" data-desno>${aktivan ? "" : praznoDesno()}</section>
    </div>`;
  lucide.createIcons();
  if (aktivan) await otvori(aktivan.tip, aktivan.id);
  else otvoriIzAdrese();
}

// Iz zvonca: /poruke#prijatelj-5, /poruke#mentor-12 ili /poruke#grupa-7 otvara taj razgovor.
function otvoriIzAdrese() {
  const h = location.hash.match(/^#(prijatelj|mentor|grupa)-(\d+)$/);
  if (h && razgovori.some((r) => r.tip === h[1] && r.id === Number(h[2]))) otvori(h[1], Number(h[2]));
}
window.addEventListener("hashchange", otvoriIzAdrese);

// ---------- događaji ----------
app.addEventListener("click", async (e) => {
  const b = e.target.closest("button, a");
  if (!b) return;
  const d = b.dataset;
  if (d.filter) {
    filter = d.filter;
    return refresh();
  }
  if (d.otvoriTip) {
    await otvori(d.otvoriTip, Number(d.otvoriId));
    if (matchMedia("(max-width: 839px)").matches) app.querySelector(".chat-kolona")?.scrollIntoView({ block: "start" });
    return;
  }
  if (d.nazad !== undefined) { // telefon: nazad na listu razgovora
    aktivan = null;
    clearInterval(tajmer);
    zatvoriMeniPoruke();
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    app.querySelector(".poruke-grid").classList.remove("ima-razgovor");
    app.querySelector("[data-desno]").innerHTML = praznoDesno();
    drawList();
    lucide.createIcons();
    return;
  }
  if (d.prihvati) return act(async () => { await api(`/prijatelji/${d.prihvati}/prihvati`, { method: "POST" }); await render(); }, "Sad ste prijatelji");
  if (d.odbij) return act(async () => { await api(`/prijatelji/${d.odbij}`, { method: "DELETE" }); await render(); }, "Zahtev je uklonjen");
  if (d.prekini && confirm("Prekinuti prijateljstvo? Razgovor se briše za oba.")) {
    return act(async () => {
      await api(`/prijatelji/${d.prekini}`, { method: "DELETE" });
      aktivan = null;
      clearInterval(tajmer);
      await render();
    }, "Prijateljstvo je prekinuto");
  }
});

app.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.matches("[data-dodaj]")) {
    const kod = form.querySelector("#pr-kod").value.trim().toUpperCase();
    try {
      await api("/prijatelji", { method: "POST", body: { code: kod } });
      flash("Zahtev je poslat");
      form.reset();
      await render();
    } catch (err) {
      flash(err.message, true);
    }
    return;
  }
  if (form.matches("[data-posalji]")) {
    const input = form.querySelector("input");
    const tekst = input.value.trim();
    if (!tekst || !aktivan) return;
    const btn = form.querySelector("button");
    btn.disabled = true;
    try {
      const body = { tekst };
      await api(putanja(), { method: "POST", body });
      input.value = "";
      await ucitajPoruke();
      await osveziRazgovore();   // pregled poslednje poruke u listi odmah, ne tek posle 5 s
      drawList();
    } catch (err) {
      flash(err.message, true);
    }
    btn.disabled = false;
    input.focus();
  }
});

// Strana se crta iz start(); ponovno crtanje (filter, zahtevi) koristi refresh().
start(render);
