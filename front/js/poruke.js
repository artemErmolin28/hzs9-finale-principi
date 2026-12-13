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

const FILTERI = [["sve", "Svi razgovori"], ["prijatelji", "Prijatelji"], ["mentori", "Mentorstva"], ["grupe", "Grupe"]];
const FILTER_TIP = { prijatelji: "prijatelj", mentori: "mentor", grupe: "grupa" };

const vidljivi = () => razgovori.filter((r) => filter === "sve" || r.tip === FILTER_TIP[filter]);
const VRSTA = { radionica: "Radionica", kurs: "Kurs" };
const ko = (r) => (r.tip === "prijatelj" ? "Prijatelj" : r.tip === "mentor" ? (r.ja_mentor ? "Učenik" : "Mentor") : VRSTA[r.vrsta] ?? "Grupa");
const telefon = () => matchMedia("(max-width: 839px)").matches;
// vreme u listi kao u aplikacijama za poruke: danas sat, ove nedelje dan, inače datum
function kadPoruka(iso) {
  const d = new Date(iso), sad = new Date();
  if (d.toDateString() === sad.toDateString()) return d.toLocaleTimeString("sr-Latn-RS", { hour: "2-digit", minute: "2-digit" });
  if (sad - d < 6 * 864e5) return d.toLocaleDateString("sr-Latn-RS", { weekday: "short" });
  return d.toLocaleDateString("sr-Latn-RS", { day: "numeric", month: "numeric" });
}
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
              <span class="razg-vreme ${r.neprocitano ? "novo" : ""}">${r.poslednja ? kadPoruka(r.vreme) : ""}</span></span>
            <span class="xs muted block">${r.tip === "grupa" ? `${ko(r)} · ${brojClanova(r.clanova)}` : esc(r.naslov)}</span>
            <span class="razg-dno"><span class="small razg-pregled">${r.poslednja ? esc(r.poslednja) : "Još nema poruka"}</span>
              ${r.neprocitano ? `<span class="razg-broj">${r.neprocitano}</span>` : ""}</span>
          </span></button></li>`).join("")}</ul>`
    : `<div class="stack-sm"><p class="small">${filter === "prijatelji" ? "Još nemaš prijatelja." : filter === "mentori" ? "Još nemaš otključano mentorstvo." : filter === "grupe" ? "Još nisi ni u jednoj grupi sa drugima." : "Još nema razgovora."}</p>
        <p class="muted xs">Prijatelja dodaješ po šifri, mentora dobijaš kad oboje prihvatite mentorstvo, a razgovor grupe kad se prijaviš na radionicu ili kurs.</p></div>`;
  return razg;
}

function zahteviHtml() {
  const primljeni = prijatelji.filter((p) => p.status === "ceka" && p.smer === "primljen");
  const poslati = prijatelji.filter((p) => p.status === "ceka" && p.smer === "poslat");
  if (!primljeni.length && !poslati.length) return "";
  return `<section class="stack-sm" aria-labelledby="zahtevi-nasl">
    <h3 id="zahtevi-nasl" class="kicker">Zahtevi za prijateljstvo</h3>
    ${primljeni.map((p) => `<div class="zahtev zahtev-novi">
      ${geoAvatar(p.code, "avatar-sm")}
      <span class="zahtev-tekst"><a href="${mentorHref(p.code)}" class="mono strong who-link">${esc(p.code)}</a><span class="xs muted block">želi da budete prijatelji</span></span>
      <span class="zahtev-dugmad">
        <button type="button" class="btn btn-primary btn-sm" data-prihvati="${p.id}" aria-label="Prihvati ${esc(p.code)}" title="Prihvati">${ic("check")}</button>
        <button type="button" class="btn btn-outline btn-sm" data-odbij="${p.id}" aria-label="Odbij ${esc(p.code)}" title="Odbij">${ic("x")}</button>
      </span></div>`).join("")}
    ${poslati.map((p) => `<div class="zahtev">
      ${geoAvatar(p.code, "avatar-sm")}
      <span class="zahtev-tekst"><span class="mono small">${esc(p.code)}</span><span class="xs muted block">čeka odgovor</span></span>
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
    <p class="muted small">Prijatelji su vršnjaci za beleške i zajedničko učenje. U mentorstvima pišeš mentoru ili svom učeniku.</p>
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
  app.querySelector(".poruke-grid").classList.add("ima-razgovor"); // telefon: razgovor se otvori preko celog ekrana
  if (telefon()) {
    document.body.classList.add("chat-otvoren");
    const h = `#${tip}-${id}`;
    if (location.hash !== h) history.pushState({ chat: true }, "", h);
  }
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
      <aside class="card pad stack razg-kolona" aria-label="Razgovori">
        <form class="dodaj-prijatelja" data-dodaj>
          <label for="pr-kod" class="label">Dodaj prijatelja po šifri</label>
          <div class="dodaj-red">
            <input id="pr-kod" class="field mono" maxlength="12" placeholder="npr. M-7F3K" autocomplete="off" autocapitalize="characters" required>
            <button type="submit" class="btn btn-primary" aria-label="Pošalji zahtev">${ic("user-plus")}<span class="hide-sm">Dodaj</span></button>
          </div>
          <p class="xs muted moja-sifra">Tvoja šifra: <span class="mono strong">${esc(me.anon_code)}</span>
            <button type="button" class="kopiraj-btn" data-kopiraj="${esc(me.anon_code)}">${ic("copy")}Kopiraj</button></p>
        </form>
        <div data-zahtevi>${zahteviHtml()}</div>
        <div class="razg-filteri" role="tablist" aria-label="Filter razgovora">
          ${FILTERI.map(([id, label]) => `<button type="button" class="chip ${filter === id ? "on" : ""}" aria-pressed="${filter === id}" data-filter="${id}">${label}</button>`).join("")}
        </div>
        <div data-lista>${listaHtml()}</div>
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
  if (h && h[1] === "mentor" && !razgovori.some((r) => r.tip === "mentor" && r.id === Number(h[2]))) {
    location.replace(`/signali#m-${h[2]}-poruke`);   // završeno mentorstvo: razgovor je na kartici u Signalima
    return true;
  }
  if (!h || !razgovori.some((r) => r.tip === h[1] && r.id === Number(h[2]))) return false;
  if (!(aktivan && aktivan.tip === h[1] && aktivan.id === Number(h[2]))) otvori(h[1], Number(h[2]));
  return true;
}
// „nazad“ u browseru (ili na telefonu) zatvara otvoren razgovor
window.addEventListener("hashchange", () => { if (!otvoriIzAdrese() && aktivan) zatvori(); });

function zatvori() {
  aktivan = null;
  clearInterval(tajmer);
  zatvoriMeniPoruke();
  document.body.classList.remove("chat-otvoren");
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  app.querySelector(".poruke-grid")?.classList.remove("ima-razgovor");
  const desno = app.querySelector("[data-desno]");
  if (desno) desno.innerHTML = praznoDesno();
  drawList();
  lucide.createIcons();
}

// ---------- događaji ----------
app.addEventListener("click", async (e) => {
  const b = e.target.closest("button, a");
  if (!b) return;
  const d = b.dataset;
  if (d.filter) {
    filter = d.filter;
    return refresh();
  }
  if (d.otvoriTip) return otvori(d.otvoriTip, Number(d.otvoriId));
  if (d.nazad !== undefined) return history.state?.chat ? history.back() : zatvori(); // telefon: nazad na listu
  if (d.kopiraj) {
    navigator.clipboard?.writeText(d.kopiraj).then(() => flash("Šifra je kopirana"), () => flash("Šifra: " + d.kopiraj));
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
