// Poruke: komunikacioni centar. Leva kolona: prijatelji, zahtevi i otključani mentori. Desno: razgovor.
// Dok zahtev za prijateljstvo čeka, vidi se samo šifra; kad se prihvati — pravo ime. Razgovor sa mentorom je isti kao u Signali (mentorstvo).

const app = document.getElementById("app");
let filter = "sve"; // sve | prijatelji | mentori
let aktivan = null; // { tip: "prijatelj" | "mentor", id, code, naslov }
let razgovori = [];
let prijatelji = [];
let tajmer = null;
let porukeKljuc = ""; // šta je trenutno nacrtano u čatu, da se ne crta isto svakih 5 s

// Ime (kad je poznato) + šifra sitno; inače "Prijatelj"/"Mentor" + šifra.
const imeHtml = (r) => r.ime
  ? `${esc(r.ime)} <span class="mono xs muted">${esc(r.code)}</span>`
  : `${r.tip === "prijatelj" ? "Prijatelj" : "Mentor"} <span class="mono xs muted">${esc(r.code)}</span>`;

const FILTERI = [["sve", "Svi razgovori"], ["prijatelji", "Prijatelji"], ["mentori", "Moji mentori"]];

const vidljivi = () => razgovori.filter((r) => (filter === "sve" ? true : filter === "prijatelji" ? r.tip === "prijatelj" : r.tip === "mentor"));

// ---------- leva kolona ----------
function listaHtml() {
  const stavke = vidljivi();
  const razg = stavke.length
    ? `<ul class="razg-lista">${stavke.map((r) => `<li><button type="button" class="razg ${aktivan && aktivan.tip === r.tip && aktivan.id === r.id ? "on" : ""}"
          data-otvori-tip="${r.tip}" data-otvori-id="${r.id}">
          <span class="razg-av">${geoAvatar(r.code, "avatar-sm")}</span>
          <span class="razg-tekst">
            <span class="razg-top"><span class="strong small">${imeHtml(r)}</span>
              ${r.neprocitano ? `<span class="razg-broj">${r.neprocitano}</span>` : ""}</span>
            <span class="xs muted block">${r.tip === "prijatelj" ? "Prijatelj" : `Mentorstvo · ${esc(r.naslov)}`}</span>
            <span class="small block razg-pregled">${r.poslednja ? esc(r.poslednja) : "Još nema poruka"}</span>
          </span></button></li>`).join("")}</ul>`
    : `<div class="stack-sm"><p class="small">${filter === "prijatelji" ? "Još nemaš prijatelja." : filter === "mentori" ? "Još nemaš otključanog mentora." : "Još nema razgovora."}</p>
        <p class="muted xs">Prijatelja dodaješ po šifri, a mentora dobijaš kad oboje prihvatite mentorstvo.</p></div>`;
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
  aktivan = { tip, id, code: r.code, ime: r.ime, naslov: r.naslov };
  porukeKljuc = "";
  app.querySelector("[data-desno]").innerHTML = `<div class="chat-okvir">
    <header class="chat-head">
      <div>
        <p class="strong">${imeHtml(aktivan)}</p>
        <p class="xs muted">${aktivan.tip === "prijatelj" ? "Prijatelj" : `Mentorstvo · ${esc(aktivan.naslov)}`}</p>
      </div>
      <div class="row-actions">
        ${tip === "prijatelj"
          ? `<button type="button" class="btn btn-ghost btn-sm" data-prekini="${id}">${ic("user-x")}Prekini prijateljstvo</button>`
          : `<a href="/signali#m-${id}" class="btn btn-ghost btn-sm">${ic("handshake")}Mentorstvo</a>`}
      </div>
    </header>
    <div class="chat-telo">
      <div class="chat-poruke" data-poruke aria-live="polite"></div>
      <button type="button" class="chat-dole" data-dole hidden>${ic("arrow-down")}Nove poruke</button>
    </div>
    <form class="chat-unos" data-posalji>
      <label for="poruka-tekst" class="sr-only">Poruka</label>
      <input id="poruka-tekst" class="field" maxlength="1000" autocomplete="off" placeholder="Napiši poruku…">
      <button type="submit" class="btn btn-primary" aria-label="Pošalji">${ic("send")}</button>
    </form>
  </div>`;
  lucide.createIcons();
  const box = app.querySelector("[data-poruke]");
  box.addEventListener("scroll", () => { if (naDnu(box)) app.querySelector("[data-dole]").hidden = true; });
  await ucitajPoruke(true);
  // na telefonu je čat ispod liste — dovedi ga u vidno polje
  if (matchMedia("(max-width: 839px)").matches) app.querySelector("[data-desno]").scrollIntoView({ behavior: "smooth", block: "start" });
  await osveziRazgovore();
  drawList();
  clearInterval(tajmer);
  tajmer = setInterval(osveziAktivan, 5000); // isto kao u mentorstvu: osvežava se na 5 s
}

const putanja = () => (aktivan.tip === "prijatelj" ? `/prijatelji/${aktivan.id}/poruke` : `/mentorstva/${aktivan.id}/poruke`);

const naDnu = (box) => box.scrollHeight - box.scrollTop - box.clientHeight < 80;

// dole = true: posle otvaranja i slanja uvek na poslednju poruku.
// Inače (osvežavanje na 5 s): pomeri se samo ako si već bio na dnu; ako čitaš starije, pokaži „Nove poruke“.
async function ucitajPoruke(dole = false) {
  const box = app.querySelector("[data-poruke]");
  if (!box || !aktivan) return;
  const por = await api(putanja()).catch(() => null);
  if (!por || !document.body.contains(box)) return;
  const kljuc = por.map((p) => p.id).join(",");
  if (kljuc === porukeKljuc) {
    if (dole) box.scrollTop = box.scrollHeight;
    return;
  }
  const bilo = porukeKljuc;
  const blizu = naDnu(box);
  porukeKljuc = kljuc;
  box.innerHTML = por.length
    ? por.map((p) => `<div class="poruka ${p.moja ? "moja" : ""}"><p>${esc(p.tekst)}</p><span class="xs muted">${fmtDate(p.created_at)}</span></div>`).join("")
    : `<p class="muted small chat-prazan-msg">Još nema poruka. Počni razgovor.</p>`;
  if (dole || blizu || !bilo) box.scrollTop = box.scrollHeight;
  else app.querySelector("[data-dole]").hidden = false;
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
  porukeNeprocitano = rz.neprocitano;
  renderNav();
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
    <div class="poruke-grid">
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
  if ("dole" in d) {
    const box = app.querySelector("[data-poruke]");
    box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
    b.hidden = true;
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
      await api(aktivan.tip === "prijatelj" ? `/prijatelji/${aktivan.id}/poruke` : `/mentorstva/${aktivan.id}/poruke`, { method: "POST", body });
      input.value = "";
      await ucitajPoruke(true);
    } catch (err) {
      flash(err.message, true);
    }
    btn.disabled = false;
    input.focus({ preventScroll: true });   // bez skoka cele stranice
  }
});

// Strana se crta iz start(); ponovno crtanje (filter, zahtevi) koristi refresh().
start(render);
