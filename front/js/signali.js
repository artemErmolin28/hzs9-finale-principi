// Signali: učenik šalje signal i prati svoje, mentor vidi i prihvata signale iz potvrđenih oblasti.

const app = document.getElementById("app");
const FILTER_KEYS = ["kat", "tag", "nivo", "stil"];
const SKIP_KEY = "mentorstvo2-preskoceni";
const skipped = () => JSON.parse(localStorage.getItem(SKIP_KEY) || "[]");

// Filteri žive u adresi (npr. /signali?kat=it), pa link može da se podeli.
function getFilters() {
  const p = new URLSearchParams(location.search);
  const f = {};
  for (const k of FILTER_KEYS) if (p.get(k)) f[k] = p.get(k);
  return f;
}

function setFilter(key, value) {
  const f = getFilters();
  if (value) f[key] = value;
  else delete f[key];
  if (key === "kat") delete f.tag; // pod-tag pripada jednoj kategoriji
  history.replaceState(null, "", "?" + new URLSearchParams(f));
  refresh();
}

// ---------- Mentorstvo (ista kartica za obe strane) ----------
function contactBox(k) {
  return `<div class="ok-box small stack-sm">
    <p class="ok-title">${ic("lock-open")}${esc(k.ime)}${k.godine ? `, ${k.godine} god.` : ""}</p>
    <p>${[k.skola, k.grad].filter(Boolean).map(esc).join(" · ")}</p>
    <p>${ic("mail", "inline-ic")} <a href="mailto:${esc(k.email)}">${esc(k.email)}</a>${k.kontakt ? ` · ${esc(k.kontakt)}` : ""}</p>
  </div>`;
}

// Koraci mentorstva: Zahtev → Prihvaćeno → Čas → Ocena
function koraci(m) {
  const cas = m.status === "zavrseno" || m.termini.some((t) => t.status === "odrzan");
  const gotovo = [true, m.otkljucano, cas, m.ocenjeno];
  const sad = gotovo.indexOf(false);
  const nazivi = ["Zahtev", "Prihvaćeno", "Čas", "Ocena"];
  return `<ol class="koraci mt-12" aria-label="Koraci mentorstva">${nazivi.map((n, i) => `<li class="${gotovo[i] ? "gotov" : i === sad ? "sad" : ""}" ${i === sad ? 'aria-current="step"' : ""}>
    <span class="korak-tacka">${gotovo[i] ? ic("check") : i + 1}</span><span>${n}</span></li>`).join("")}</ol>`;
}

const nacinTekst = (t) => (t.nacin === "uzivo" ? `Uživo${t.mesto ? " · " + esc(t.mesto) : ""}` : `Online${t.mesto ? " · " + linkIfHttp(t.mesto) : ""}`);

// Deo kartice o terminu časa (samo dok je mentorstvo aktivno)
function terminiBox(m) {
  const ucenik = m.moja_uloga === "ucenik";
  const potvrdjen = m.termini.find((t) => t.status === "potvrdjen");
  const predlozeni = m.termini.filter((t) => t.status === "predlozen");
  const odrzanih = m.termini.filter((t) => t.status === "odrzan").length;
  if (potvrdjen) {
    const proslo = new Date(potvrdjen.vreme) <= new Date();
    return `<div class="termin-box">
      <p class="xs muted">${proslo ? "Čas je bio zakazan" : "Sledeći čas"}</p>
      <p class="strong icon-text">${ic("calendar-clock")}${fmtDate(potvrdjen.vreme)} <span class="muted xs">(${kadJe(potvrdjen.vreme)}) · ${potvrdjen.trajanje_min} min</span></p>
      <p class="small">${nacinTekst(potvrdjen)}</p>
      ${potvrdjen.napomena ? `<p class="xs muted">${esc(potvrdjen.napomena)}</p>` : ""}
      <div class="row-actions mt-8">
        ${proslo ? (m.moja_uloga === "ucenik"
          ? `<button type="button" class="btn btn-primary btn-sm" data-t="odrzan" data-id="${m.id}" data-tid="${potvrdjen.id}">${ic("calendar-check")}Čas je održan</button>`
          : `<span class="xs muted icon-text">${ic("hourglass")}Čeka da učenik potvrdi da je čas održan</span>`) : ""}
        ${gcalBtn({ naslov: `MentorHub — čas (${m.oblast.naziv})`, vreme: potvrdjen.vreme, minuta: potvrdjen.trajanje_min, opis: potvrdjen.napomena, mesto: potvrdjen.mesto })}
        <button type="button" class="btn btn-ghost btn-sm" data-t="otkazi" data-id="${m.id}" data-tid="${potvrdjen.id}">${ic("x")}Otkaži</button>
      </div>
    </div>`;
  }
  if (predlozeni.length)
    return ucenik
      ? `<form class="termin-box" data-izbor="${m.id}">
          <p class="small strong">Mentor je predložio termine — izaberi jedan:</p>
          ${predlozeni.map((t, i) => `<label class="opt mt-8"><input type="radio" name="t${m.id}" value="${t.id}" ${i === 0 ? "checked" : ""}>
            <span><span class="block small strong">${fmtDate(t.vreme)} · ${t.trajanje_min} min</span><span class="block xs muted">${nacinTekst(t)}${t.napomena ? " · " + esc(t.napomena) : ""}</span></span></label>`).join("")}
          <div class="row-actions mt-8">
            <button type="submit" class="btn btn-primary btn-sm">${ic("check")}Potvrdi termin</button>
            <button type="button" class="btn btn-ghost btn-sm" data-t="odbij" data-id="${m.id}">Nijedan mi ne odgovara</button>
          </div>
        </form>`
      : `<div class="termin-box"><p class="small">Predložio si ${predlozeni.length === 1 ? "1 termin" : predlozeni.length + " termina"}. Čeka se da učenik izabere.</p>
          <button type="button" class="btn btn-ghost btn-sm mt-8" data-t="predlozi" data-id="${m.id}">${ic("calendar-plus")}Predloži nove</button></div>`;
  return ucenik
    ? `<p class="info-box small">${odrzanih ? "Mentor će predložiti termin za sledeći čas." : "Mentor će predložiti termine za prvi čas — stiže ti obaveštenje."}</p>`
    : `<button type="button" class="btn btn-primary btn-block" data-t="predlozi" data-id="${m.id}">${ic("calendar-plus")}${odrzanih ? "Predloži sledeći čas" : "Predloži termine"}</button>`;
}

function mentorstvoCard(m) {
  const ucenik = m.moja_uloga === "ucenik";
  const ja = ucenik ? m.ucenik_prihvatio : m.mentor_prihvatio;
  const imaCas = m.termini.some((t) => t.status === "odrzan");
  const oceni = ucenik && !m.ocenjeno && (m.status === "zavrseno" || imaCas)
    ? `<button type="button" class="btn btn-primary btn-block" data-m="oceni" data-id="${m.id}">${ic("star")}Oceni mentora</button>` : "";
  const porukeBtn = m.otkljucano
    ? `<button type="button" class="btn btn-outline btn-sm" data-poruke="${m.id}" data-ko="${esc(m.druga_strana?.ime ?? "")}" ${m.status === "zavrseno" ? "data-zavrseno" : ""}>${ic("message-circle")}Poruke${m.broj_poruka ? ` <span class="count">${m.broj_poruka}</span>` : ""}</button>` : "";
  let body = "";
  if (m.status === "ceka")
    body = ja
      ? `<p class="info-box">Čeka se odgovor druge strane.</p>`
      : `<p class="small">${ucenik ? "Mentor je prihvatio tvoj signal." : "Učenik traži mentorstvo."} Kad prihvatiš, oboje vidite kontakt.</p>
         <div class="card-btns mt-8">
           <button type="button" class="btn btn-outline" data-m="odbij" data-id="${m.id}">${ic("x")}Odbij</button>
           <button type="button" class="btn btn-primary" data-m="prihvati" data-id="${m.id}">${ic("check")}Prihvati</button>
         </div>`;
  if (m.status === "aktivno")
    body = `${contactBox(m.druga_strana)}
      <div class="mt-8">${terminiBox(m)}</div>
      ${oceni ? `<div class="mt-8">${oceni}</div>` : ""}
      <div class="row-between mt-8">${porukeBtn}${m.moja_uloga === "mentor" ? `<button type="button" class="btn btn-ghost btn-sm" data-m="zavrsi" data-id="${m.id}" data-uloga="mentor" data-signal="${m.signal_id ? 1 : ""}">Završi mentorstvo</button>` : ""}</div>`;
  if (m.status === "zavrseno")
    body = `${oceni || `<p class="info-box">${ucenik && m.ocenjeno ? "Ocenio si ovog mentora. Hvala!" : "Mentorstvo je završeno."}</p>`}
      ${porukeBtn ? `<div class="mt-8">${porukeBtn}</div>` : ""}`;
  if (m.status === "odbijeno") body = `<p class="info-box muted">Odbijeno.</p>`;

  const ime = `${ucenik ? "Mentor" : "Učenik"} ${esc(m.druga_strana_code)}`;
  return `<article class="card item" id="m-${m.id}">
    <div class="who who-3">
      ${geoAvatar(m.druga_strana_code, "avatar-sm")}
      <div class="who-text"><h3><a href="${mentorHref(m.druga_strana_code)}" class="who-link">${ime}</a></h3><p class="muted xs">${fmtDate(m.created_at)}</p></div>
      ${reportBtn(m.druga_strana_code, "mentorstvo")}
    </div>
    <div class="chips mt-12">${catBadge(m.oblast.slug)}<span class="tag">${{ ceka: "na čekanju", aktivno: "aktivno", zavrseno: "završeno", odbijeno: "odbijeno" }[m.status]}</span></div>
    ${m.status === "odbijeno" ? "" : koraci(m)}
    <div class="item-foot" aria-live="polite">${body}</div>
  </article>`;
}

// ---------- Prozor: mentor predlaže 1–3 termina ----------
function openTerminForm(id) {
  const m = openModal({ title: "Predloži termine", description: "Do tri termina; učenik bira jedan. Vreme je po tvom satu.", onClose: refresh });
  const sutra = new Date(Date.now() + 864e5);
  sutra.setHours(18, 0, 0, 0);
  const lokalno = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const red = (i, d) => `<fieldset class="termin-red" data-red>
    <legend class="label-sm">Termin ${i}</legend>
    <div class="grid-2">
      <div><label class="label-sm" for="tv${i}">Datum i vreme</label><input id="tv${i}" type="datetime-local" class="field" name="vreme" required value="${lokalno(d)}" min="${lokalno(new Date())}"></div>
      <div><label class="label-sm" for="tt${i}">Trajanje</label><select id="tt${i}" class="field" name="trajanje">${[30, 45, 60, 90, 120].map((x) => `<option value="${x}" ${x === 60 ? "selected" : ""}>${x} min</option>`).join("")}</select></div>
      <div><label class="label-sm" for="tn${i}">Način</label><select id="tn${i}" class="field" name="nacin"><option value="online">Online</option><option value="uzivo">Uživo</option></select></div>
      <div><label class="label-sm" for="tm${i}">Link ili mesto</label><input id="tm${i}" class="field" name="mesto" maxlength="255" placeholder="meet.google.com/… ili biblioteka"></div>
    </div>
  </fieldset>`;
  let n = 1;
  m.body.innerHTML = `<form class="stack">
    <div class="stack" data-redovi>${red(1, sutra)}</div>
    <button type="button" class="btn btn-ghost btn-sm" data-dodaj>${ic("plus")}Dodaj još jedan termin</button>
    <div><label class="label-sm" for="t-nap">Napomena (opciono)</label><input id="t-nap" class="field" name="napomena" maxlength="500" placeholder="npr. ponesi zadatke koji ti nisu jasni"></div>
    <div class="modal-actions"><button type="submit" class="btn btn-primary">${ic("send")}Pošalji predlog</button></div>
  </form>`;
  m.draw();
  const form = m.body.querySelector("form");
  form.querySelector("[data-dodaj]").onclick = (e) => {
    n++;
    form.querySelector("[data-redovi]").insertAdjacentHTML("beforeend", red(n, new Date(+sutra + (n - 1) * 864e5)));
    if (n === 3) e.currentTarget.remove();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const napomena = form.elements.napomena.value.trim();
    const termini = [...form.querySelectorAll("[data-red]")].map((r) => ({
      vreme: new Date(r.querySelector("[name=vreme]").value).toISOString(),
      trajanje_min: Number(r.querySelector("[name=trajanje]").value),
      nacin: r.querySelector("[name=nacin]").value,
      mesto: r.querySelector("[name=mesto]").value.trim(),
      napomena,
    }));
    try {
      await api(`/mentorstva/${id}/termini`, { method: "POST", body: { termini } });
      flash("Termini su poslati učeniku");
      m.close();
    } catch (err) {
      flash(err.message, true);
    }
  };
}

function openOdbijTermine(id) {
  const m = openModal({ title: "Nijedan termin ne odgovara", description: "Napiši mentoru kad ti odgovara — poruka ide u vaš razgovor.", onClose: refresh });
  m.body.innerHTML = `<form class="stack">
    <textarea class="field" name="poruka" rows="3" maxlength="1000" placeholder="npr. Radnim danima mogu posle 17h, vikendom ceo dan." aria-label="Poruka mentoru"></textarea>
    <div class="modal-actions"><button type="submit" class="btn btn-primary">Pošalji</button></div>
  </form>`;
  m.draw();
  const form = m.body.querySelector("form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api(`/mentorstva/${id}/termini/odbij`, { method: "POST", body: { poruka: form.elements.poruka.value } });
      flash("Mentor će predložiti nove termine");
      m.close();
    } catch (err) {
      flash(err.message, true);
    }
  };
}

// ---------- Prozor: poruke u mentorstvu ----------
function openPoruke(id, ko, zavrseno = false) {
  let tajmer;
  const putanja = `/mentorstva/${id}/poruke`;
  const izbor = { aktivan: false, ids: new Set() };
  let poruke = [];
  let poslednja = -1;
  const m = openModal({ title: ko ? `Poruke — ${ko}` : "Poruke", description: "Vidite ih samo vas dvoje. Desni klik na poruku (na telefonu dugi pritisak) za opcije.", onClose: () => { clearInterval(tajmer); zatvoriMeniPoruke(); refresh(); } });
  m.body.innerHTML = `<div class="izbor-traka mb-8" data-traka></div>
    <div class="chat" aria-live="polite"><p class="muted small">Učitavanje…</p></div>
    ${zavrseno ? `<p class="info-box mt-12 small">Mentorstvo je završeno — poruke možeš samo da čitaš.</p>` : ""}
    <form class="chat-form mt-12" ${zavrseno ? "hidden" : ""}>
      <label class="sr-only" for="chat-in">Poruka</label>
      <textarea id="chat-in" class="field" name="tekst" rows="2" maxlength="1000" required placeholder="Napiši poruku…"></textarea>
      <button type="submit" class="btn btn-primary" aria-label="Pošalji">${ic("send")}</button>
    </form>`;
  m.draw();
  const lista = m.body.querySelector(".chat");
  const traka = m.body.querySelector("[data-traka]");
  const form = m.body.querySelector("form");
  function crtaj(naDno) {
    lista.innerHTML = poruke.length
      ? poruke.map((p) => porukaHtml(p, izbor, "msg")).join("")
      : `<p class="muted small">${zavrseno ? "U ovom mentorstvu nije bilo poruka." : "Još nema poruka. Napiši prvu — npr. šta želiš da prođete na času."}</p>`;
    traka.innerHTML = izborTraka(izbor, poruke);
    lucide.createIcons();
    if (naDno) lista.scrollTop = lista.scrollHeight;
  }
  async function ucitaj(sila = false) {
    const por = await api(putanja).catch(() => null);
    if (!por) return;
    const zadnja = por.length ? por[por.length - 1].id : 0;
    if (!sila && zadnja === poslednja && por.length === poruke.length) return;
    const nove = zadnja !== poslednja;
    poslednja = zadnja;
    poruke = por;
    crtaj(nove);
  }
  vezajPoruke(lista, traka, { izbor, poruke: () => poruke, putanja: () => putanja, crtaj: () => crtaj(false), ucitaj: () => ucitaj(true) });
  ucitaj();
  tajmer = setInterval(ucitaj, 5000); // shortcut: osvežavanje na 5 s umesto websocketa; dovoljno za mali broj korisnika
  form.elements.tekst.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const tekst = form.elements.tekst.value.trim();
    if (!tekst) return;
    try {
      await api(putanja, { method: "POST", body: { tekst } });
      form.elements.tekst.value = "";
      await ucitaj();
    } catch (err) {
      flash(err.message, true);
    }
  };
  form.elements.tekst.focus();
}

// ---------- Prvi koraci (nestaju kad je sve urađeno ili kad ih korisnik skloni) ----------
function prviKoraci(kljuc, stavke) {
  if (!me || localStorage.getItem("mentorhub-koraci-" + kljuc) || stavke.every((x) => x.gotovo)) return "";
  const n = stavke.filter((x) => x.gotovo).length;
  return `<section class="card pad prvi-koraci" aria-labelledby="pk-${kljuc}">
    <div class="row-between">
      <h2 id="pk-${kljuc}" class="small strong icon-text">${ic("list-checks")}Prvi koraci <span class="muted xs">${n} od ${stavke.length}</span></h2>
      <button type="button" class="btn btn-ghost btn-sm" data-sakrij-korake="${kljuc}">Sakrij</button>
    </div>
    <ol class="pk-lista mt-8">${stavke.map((x) => `<li class="${x.gotovo ? "gotov" : ""}">
      <span class="korak-tacka">${x.gotovo ? ic("check") : ""}</span>
      <span class="pk-tekst"><span class="small ${x.gotovo ? "muted" : "strong"}">${x.naslov}</span>${x.gotovo ? "" : `<span class="block xs muted">${x.opis}</span>`}</span>
      ${x.gotovo ? "" : x.akcija}</li>`).join("")}</ol>
  </section>`;
}
// Mentorstvo koje čeka MOJU potvrdu (druga strana je već prihvatila): ističe se na vrhu strane, jer je to
// jedini korak koji se lako propusti — bez njega se kontakt ne otključava.
const cekaMene = (m) => m.status === "ceka" && !(m.moja_uloga === "ucenik" ? m.ucenik_prihvatio : m.mentor_prihvatio);

function potvrdaBaner(m, signali = []) {
  const ucenik = m.moja_uloga === "ucenik";
  const s = signali.find((x) => x.id === m.signal_id);
  const sta = ucenik
    ? `<strong>Mentor ${esc(m.druga_strana_code)}</strong> je prihvatio ${s ? `tvoj signal „${esc(s.opis?.trim() || s.naslov)}“` : "tvoj zahtev"}`
    : `<strong>Učenik ${esc(m.druga_strana_code)}</strong> traži mentorstvo — ${esc(m.oblast.naziv)}`;
  return `<li class="potvrda" id="potvrda-${m.id}">
    ${geoAvatar(m.druga_strana_code, "avatar-sm")}
    <div class="potvrda-txt">
      <p class="xs strong c-accent">Čeka tvoju potvrdu</p>
      <p class="small">${sta}${m.skor ? ` <span class="muted xs">· poklapanje ${Math.round(m.skor * 100)}%</span>` : ""}</p>
      <p class="xs muted mt-4">${ucenik ? "Ti biraš: kad prihvatiš, oboje vidite ime i kontakt i dogovarate prvi čas. Do tada mentor ne zna ko si." : "Kad prihvatiš, oboje vidite ime i kontakt. Do tada učenik ne zna ko si."}
        ${ucenik ? `<a href="${mentorHref(m.druga_strana_code)}">Pogledaj profil mentora</a>` : ""}</p>
    </div>
    <div class="potvrda-akcije">
      <button type="button" class="btn btn-ghost" data-m="odbij" data-id="${m.id}">${ic("x")}Odbij</button>
      <button type="button" class="btn btn-primary" data-m="prihvati" data-id="${m.id}">${ic("check")}${ucenik ? "Prihvati mentora" : "Prihvati učenika"}</button>
    </div>
  </li>`;
}
const potvrdeHtml = (lista, signali) => (lista.length
  ? `<section id="potvrde" aria-label="Čeka tvoju potvrdu"><ul class="potvrde">${lista.map((m) => potvrdaBaner(m, signali)).join("")}</ul></section>` : "");

const imaZakazan = (m) => m.status === "zavrseno" || m.termini.some((t) => ["potvrdjen", "odrzan"].includes(t.status));

// ---------- Mod Učenik ----------
// Jedan signal kao red u listi: Učenik | Zna (veštine iz ankete) | Signal sa oznakama | akcija. Ime se ne prikazuje.
function signalRow(s, { ja = false, akcija = "" } = {}) {
  const tekst = s.opis?.trim() || s.naslov;
  const status = s.grupa_id && ja
    ? s.status === "preuzet"
      ? `<a class="sig-status" href="/grupe#r-${s.grupa_id}">${ic("circle-check")}Prijavljen si na radionicu za ovaj signal</a>`
      : `<a class="sig-status sig-poziv" href="/grupe#r-${s.grupa_id}">${ic("users")}Mentor te je pozvao u grupnu radionicu — pogledaj</a>`
    : s.grupa_id ? `<span class="sig-status sig-poziv">${ic("users")}Pozvan u radionicu</span>`
    : s.status === "preuzet" && ja ? `<a class="sig-status" href="#potvrde">${ic("circle-check")}Mentor je prihvatio — potvrdi ga na vrhu strane</a>`
    : s.status === "preuzet" ? `<span class="sig-status">${ic("circle-check")}Mentor je prihvatio</span>` : "";
  return `<li class="sig-row">
    <div class="sig-who">
      ${geoAvatar(s.autor_code, "avatar-sm")}
      <div><p class="strong small">${ja ? "Ti" : `<a href="${mentorHref(s.autor_code)}" class="who-link">Učenik <span class="muted">${esc(s.autor_code)}</span></a>`}</p><p class="muted xs">${fmtDate(s.created_at)}</p></div>
    </div>
    <div class="sig-skills">
      <p class="sig-lbl">Zna</p>
      ${s.autor_vestine?.length ? `<p class="sig-tags">${s.autor_vestine.map((v) => s.iste_teme?.includes(v.toLowerCase()) ? `<span class="isto" title="I ti predaješ ovu temu">${ic("check")}${esc(v)}</span>` : `<span>${esc(v)}</span>`).join("")}</p>` : `<p class="muted xs">još nije naveo veštine</p>`}
      ${s.iste_teme?.length ? `<p class="xs strong c-success mt-4">Iste teme kao tvoje</p>` : ""}
    </div>
    <div class="sig-body">
      <p class="sig-lbl">Signal</p>
      <p class="sig-text">${esc(tekst)}</p>
      <p class="sig-meta">${catBadge(s.oblast.slug)}${s.teme?.length ? s.teme.map((x) => `<span class="sig-oznaka">#${esc(x)}</span>`).join("") : s.opis?.trim() && s.naslov !== tekst ? `<span>${esc(s.naslov)}</span>` : ""}<span>${levelLabel(s.nivo)}</span></p>
      ${status}
    </div>
    <div class="sig-act">${akcija}</div>
  </li>`;
}

const sigHead = `<li class="sig-row sig-head" aria-hidden="true"><span>Učenik</span><span>Zna</span><span>Signal</span><span></span></li>`;

// Aktivna i ona na čekanju gore; završena (i odbijena) skupljena dole, sa dugmetom Poruke na kartici.
function mentorstvaSekcija(moja, naslov) {
  if (!moja.length) return "";
  const gotova = moja.filter((m) => m.status === "zavrseno" || m.status === "odbijeno");
  const tekuca = moja.filter((m) => !gotova.includes(m));
  const lista = (ms) => `<ul class="cards cards-3 cards-top">${ms.map((m) => `<li>${mentorstvoCard(m)}</li>`).join("")}</ul>`;
  return `<section aria-labelledby="moja-m" class="stack">
      <h2 id="moja-m" class="h-xl">${naslov}</h2>
      ${tekuca.length ? lista(tekuca) : `<p class="muted small">Trenutno nemaš aktivno mentorstvo.</p>`}
      ${gotova.length ? `<details class="card pad"><summary class="small strong icon-text">${ic("history")}Završena mentorstva (${gotova.length})</summary>
        <div class="mt-12">${lista(gotova)}</div></details>` : ""}
    </section>`;
}

async function studentDashboard() {
  const [mentorstva, signali] = await Promise.all([me ? api("/mentorstva") : [], me ? api("/signali/moji") : []]);
  const moja = mentorstva.filter((m) => m.moja_uloga === "ucenik");
  const potvrde = moja.filter(cekaMene);
  const aktivni = signali.filter((s) => s.status === "otvoren" || s.status === "preuzet");

  return `<div class="stack-lg">
    <div class="page-head">
      <div>
        <p class="eye">Učenik</p>
        <h1 class="page-title mt-4">Signali</h1>
        <p class="muted small mt-4 measure">Izaberi oznake i napiši šta želiš da naučiš. Signal vide mentori koji su potvrdili tu oblast i znaju te teme — bez tvog imena. Ime se otkriva tek kad oboje prihvatite.</p>
      </div>
      <div class="card-btns">${arhivaDugme()}<button type="button" class="btn btn-primary" data-a="signal">${ic("plus")}Pošalji signal</button></div>
    </div>

    ${potvrdeHtml(potvrde, signali)}

    ${!me ? loginNeeded("slanje signala") : prviKoraci("ucenik", [
      { gotovo: !!me.profil, naslov: "Popuni anketu", opis: "Tri pitanja o tome šta već znaš — mentor to vidi uz signal.", akcija: `<a href="/anketa" class="btn btn-outline btn-sm">Anketa</a>` },
      { gotovo: signali.length > 0 || moja.length > 0, naslov: "Pošalji signal", opis: "Izaberi oznake i napiši šta želiš da naučiš.", akcija: `<button type="button" class="btn btn-outline btn-sm" data-a="signal">Signal</button>` },
      { gotovo: moja.some(imaZakazan), naslov: "Dogovori prvi čas", opis: "Kad mentor prihvati, predložiće termine — ti izabereš.", akcija: "" },
    ])}

    ${mentorstvaSekcija(moja, "Moja mentorstva")}

    ${me ? `<section aria-labelledby="moji-sig" class="stack">
      <h2 id="moji-sig" class="h-xl">Tvoji signali</h2>
      ${aktivni.length
        ? `<ul class="sig-list">${sigHead}${aktivni.map((s) => signalRow(s, { ja: true, akcija: s.status === "otvoren" ? `<button type="button" class="btn btn-ghost btn-sm" data-cancel="${s.id}">${ic("x")}Otkaži</button>` : "" })).join("")}</ul>`
        : `<div class="sig-empty">${ic("radio")}<div><p class="strong">Još nisi poslao signal.</p><p class="muted small mt-4">Npr. „Znam HTML i JavaScript, želim da naučim backend u Pythonu“. Mentori iz te oblasti dobiju ga odmah.</p>
            <button type="button" class="btn btn-primary mt-12" data-a="signal">${ic("plus")}Pošalji prvi signal</button></div></div>`}
    </section>` : ""}
  </div>`;
}

// Više učenika sa istom oznakom u istoj oblasti → jedna radionica umesto više časova 1 na 1.
// Po jedan signal od svakog učenika; signali već pozvani u radionicu se ne računaju.
function slicniSignali(tabla) {
  const grupe = new Map();
  for (const s of tabla) {
    if (s.grupa_id) continue;
    for (const t of s.teme ?? []) {
      const k = s.oblast.slug + "|" + t.toLowerCase();
      if (!grupe.has(k)) grupe.set(k, { oblast: s.oblast, tema: t, signali: new Map() });
      const g = grupe.get(k);
      if (!g.signali.has(s.autor_code)) g.signali.set(s.autor_code, s);
    }
  }
  return [...grupe.values()].map((g) => ({ ...g, signali: [...g.signali.values()] }))
    .filter((g) => g.signali.length >= 2).sort((a, b) => b.signali.length - a.signali.length).slice(0, 3);
}

function grupisiRed(g) {
  const nivoi = g.signali.map((s) => s.nivo);
  const nivo = [...new Set(nivoi)].sort((a, b) => nivoi.filter((x) => x === b).length - nivoi.filter((x) => x === a).length)[0];
  const n = g.signali.length;
  const dva = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);   // 2–4, 22–24…: „traže“, „časa“
  const adresa = `/grupe?od_signala=${g.signali.map((s) => s.id).join(",")}&oblast=${g.oblast.slug}&tema=${encodeURIComponent(g.tema)}&nivo=${nivo}`;
  return `<li class="grupisi-red">
    <span class="grupisi-av">${g.signali.slice(0, 4).map((s) => geoAvatar(s.autor_code, "avatar-sm")).join("")}</span>
    <div class="grupisi-txt">
      <p class="small"><strong>${n} učenika</strong> ${dva ? "traže" : "traži"} <span class="sig-oznaka">#${esc(g.tema)}</span> · ${esc(g.oblast.naziv)}</p>
      <p class="xs muted mt-4">Umesto ${n} ${dva ? "časa" : "časova"} 1 na 1 — jedna radionica. Svi dobijaju poziv.</p>
    </div>
    <a class="btn btn-primary" href="${adresa}">${ic("users")}Napravi radionicu</a>
  </li>`;
}

async function mentorDashboard() {
  if (!me) return `<div class="stack-lg"><div><p class="eye">Mentor</p><h1 class="page-title mt-4">Signali učenika</h1></div>${loginNeeded("pregled signala")}</div>`;
  // nalog (poeni, potvrđene oblasti) se osvežava u istom talasu sa ostalim podacima, ne pre njih
  const [ja, tabla, mentorstva, pravila, kursevi, radionice] = await Promise.all([
    api("/auth/ja"), api("/signali/tabla"), api("/mentorstva"), api("/poeni"), api("/kursevi").catch(() => []), api("/radionice").catch(() => []),
  ]);
  me = ja;
  const moja = mentorstva.filter((m) => m.moja_uloga === "mentor" && m.status !== "odbijeno");
  const aktivnih = moja.filter((m) => ["ceka", "aktivno"].includes(m.status) && m.mentor_prihvatio).length;
  const potvrde = moja.filter(cekaMene);
  const st = me.statistika;
  const predaje = me.vestine.filter((v) => v.uloga === "predaje");
  const potvrdjene = predaje.filter((v) => v.verifikacija === "potvrdjena");
  const next = [...pravila.nivoi].reverse().find((n) => n.min > st.poeni);
  const trenutni = pravila.nivoi.find((n) => n.min <= st.poeni) ?? { min: 0 };
  const procenat = next ? Math.round((100 * (st.poeni - trenutni.min)) / (next.min - trenutni.min)) : 100;
  const P = pravila.poeni;

  return `<div class="stack-lg">
    <div class="page-head">
      <div>
        <p class="eye">Mentor</p>
        <h1 class="page-title mt-4">Signali učenika</h1>
        <p class="muted small mt-4 measure">Signale šalju učenici, bez imena. Vidiš signale iz oblasti koje predaješ${predaje.length ? `: <strong>${predaje.map((v) => esc(v.oblast.naziv)).join(", ")}</strong>` : ""}.</p>
      </div>
      <div class="card-btns">${arhivaDugme()}<button type="button" class="btn btn-outline" data-a="signal" title="I mentor može nešto da uči — signal te prebacuje u režim Učenik">${ic("radio")}I ja želim da učim</button></div>
    </div>

    ${potvrdeHtml(potvrde)}

    ${prviKoraci("mentor", [
      { gotovo: potvrdjene.length > 0, naslov: "Dodaj dokaz znanja (opciono)", opis: "GitHub, portfolio ili sertifikat: bedž „Proveren“, poeni i bez ograničenja od 2 učenika.", akcija: `<button type="button" class="btn btn-outline btn-sm" data-a="verify">Dodaj</button>` },
      { gotovo: moja.some((m) => m.status !== "ceka"), naslov: "Prihvati prvog učenika", opis: "Signali učenika su ispod.", akcija: `<a href="#signali-naslov" class="btn btn-outline btn-sm">Signali</a>` },
      { gotovo: kursevi.some((k) => k.moj) || radionice.some((r) => r.moja), naslov: "Objavi kurs ili zakaži radionicu", opis: "Učenici sa istim temama dobijaju obaveštenje.", akcija: `<a href="/kursevi" class="btn btn-outline btn-sm">Kursevi</a>` },
    ])}

    <section aria-labelledby="signali-naslov" class="stack">
      <h2 id="signali-naslov" class="h-xl">Otvoreni signali u tvojim oblastima</h2>
      ${st.nov && aktivnih >= st.limit ? `<p class="info-box small icon-text">${ic("sprout")}Kao nov mentor imaš najviše ${st.limit} učenika istovremeno, a sada ih imaš ${aktivnih}. Završi jedno mentorstvo, skupi 3 ocene (prosek 4+) ili <button type="button" class="link-btn" data-a="verify">dodaj dokaz znanja</button>.</p>` : ""}
      ${!predaje.length
        ? `<div class="card empty"><p class="strong">Izaberi u anketi šta predaješ.</p><p class="muted small mt-4">Signali stižu iz oblasti koje predaješ.</p><a href="/anketa" class="btn btn-primary mt-16">Popuni anketu</a></div>`
        : !tabla.length
          ? `<div class="card empty"><p class="strong">Trenutno nema otvorenih signala u tvojim oblastima.</p></div>`
          : `${slicniSignali(tabla).length ? `<ul class="grupisi" aria-label="Više učenika traži isto">${slicniSignali(tabla).map(grupisiRed).join("")}</ul>` : ""}
            <ul class="sig-list">${sigHead}${tabla.map((s) => signalRow(s, { akcija: `<button type="button" class="btn btn-primary" data-accept="${s.id}">${ic("check")}Prihvati signal</button>
              ${reportBtn(s.autor_code, "signal: " + s.naslov)}
              ${je_mod() ? `<button type="button" class="btn btn-ghost btn-sm" data-ukloni-sig="${s.id}">${ic("trash-2")}Ukloni</button>` : ""}` })).join("")}</ul>`}
    </section>

    <section aria-label="Status mentora" class="pro">
      <div class="pro-top">
        <div class="stack-sm">
          <p class="pro-pill">${ic("shield-check")}${st.nivo}</p>
          <p class="small" role="status">Proverene oblasti: <strong>${potvrdjene.length ? potvrdjene.map((v) => v.oblast.naziv).join(", ") : "još nijedna"}</strong></p>
          ${st.dokazan_ocenama ? `<p>${ocenamaBadge(st)}</p>` : st.nov ? `<p class="xs">Nov mentor: najviše ${st.limit} učenika istovremeno (sada ${aktivnih}). Ograničenje nestaje uz dokaz znanja ili 3 ocene sa prosekom 4+.</p>` : ""}
          ${predaje.some((v) => v.verifikacija === "ceka") ? `<p class="xs">Na proveri: ${predaje.filter((v) => v.verifikacija === "ceka").map((v) => v.oblast.naziv).join(", ")}</p>` : ""}
        </div>
        <dl class="pro-stats">
          <div><dt>Poeni (od rada)</dt><dd>${ic("trophy", "c-success-light")}${st.poeni}</dd></div>
          <div><dt>Ocena učenika</dt><dd class="small-dd">${st.prosek === null ? `${ic("star", "c-star")}${st.broj_ocena ? `${st.broj_ocena} ocena · prosek se vidi od ${pravila.min_ocena}` : "još nema ocena"}` : `${ic("star", "c-star")}${st.prosek.toFixed(2)} (${st.broj_ocena})`}</dd></div>
        </dl>
      </div>
      <div class="pro-foot">
        <div class="nivo-traka">
          <p class="xs">${next ? `Do nivoa <strong>${next.naziv}</strong>: još ${next.min - st.poeni} poena` : "Najviši nivo — svaka čast!"}</p>
          <span class="bar bar-pro" role="progressbar" aria-label="Napredak do sledećeg nivoa" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${procenat}"><span style="width:${procenat}%"></span></span>
          ${next ? `<p class="xxs nivo-oznake"><span>${st.poeni}</span><span>${next.min}</span></p>` : ""}
        </div>
        <button type="button" class="btn btn-outline" data-a="verify">${ic("plus")}Dodaj dokaz znanja</button>
      </div>
    </section>

    ${mentorstvaSekcija(moja, "Moji učenici")}


    <details class="card pad">
      <summary class="small strong icon-text">${ic("trophy")}Kako dobijaš poene i tvoja istorija</summary>
      <div class="mt-12">
      <p class="muted xs mb-8">Poeni dolaze od rada i od ocena učenika. Svaki učenik se broji jednom, poslednjom ocenom, pa ocene ne mogu da se nabiju.</p>
      <ul class="points-table">
        <li><span>Ocena 5 ★ / 4 ★ / 3 ★</span><strong>+${pravila.poeni_ocena[5]} / +${pravila.poeni_ocena[4]} / +${pravila.poeni_ocena[3]}</strong></li>
        <li><span>Održan čas 1 na 1 (potvrđuje učenik)</span><strong>+${P.cas}</strong></li>
        <li><span>Svaki učenik koji oceni tvoju održanu radionicu</span><strong>+${P.ucenik_na_radionici}</strong></li>
        <li><span>Odobren dokaz znanja (GitHub, portfolio, sertifikat)</span><strong>obično +${P.provera}</strong></li>
        <li><span>Signal prihvaćen za manje od 24 h</span><strong>+${P.brz_odgovor}</strong></li>
      </ul>
      ${st.istorija.length ? `<h3 class="kicker mt-16 mb-8">Tvoji poeni</h3><ul class="points-table">${st.istorija.map((e) => `<li><span>${esc(e.tekst)}</span><strong>+${e.poeni}</strong></li>`).join("")}</ul>` : ""}
      </div>
    </details>

  </div>`;
}

// ---------- Prozor: Pošalji signal ----------
// Učenik bira oblast i oznake (uže teme) — po njima signal stiže mentoru koji to zna — i piše šta mu treba.
async function openSignal() {
  await predjiURezim("ucenik");   // i mentor može nešto da uči: signal ga prebaci u Učenik
  let oblast = "";
  let oznake = [];
  let text = "";
  let level = me.vestine.find((v) => v.uloga === "zna")?.nivo ?? "pocetni";
  const m = openModal({ title: "Pošalji signal", description: "Izaberi oznake i napiši šta želiš da naučiš. Mentori vide signal bez tvog imena.", wide: true, onClose: refresh });
  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  m.body.innerHTML = `<form class="stack">
    <fieldset><legend class="label">1. Oblast</legend>
      <div class="chips mt-8" data-box="oblasti"></div></fieldset>
    <fieldset data-box="oznake-wrap" hidden><legend class="label">2. Oznake — po njima te nalazi pravi mentor</legend>
      <div class="chips mt-8" data-box="oznake"></div></fieldset>
    <div><label for="sig-text" class="label">3. Šta želiš da naučiš?</label>
      <textarea id="sig-text" rows="3" class="field" maxlength="2000" placeholder="npr. Znam HTML i JavaScript, želim da naučim backend u Pythonu"></textarea>
      <p class="muted xs mt-4" data-box="predlog"></p>
      <div data-box="slicni" aria-live="polite"></div></div>
    <div class="grid-2">
      <div><label for="sig-level" class="label">Tvoj nivo u toj oblasti</label>
        <select id="sig-level" class="field">${LEVELS.map((l) => `<option value="${l.id}" ${l.id === level ? "selected" : ""}>${l.label}</option>`).join("")}</select></div>
    </div>
    <div class="sig-preview" data-box="preview"></div>
    <button type="submit" class="btn btn-primary btn-block" id="sig-send">${ic("radio")}Pošalji signal</button>
  </form>`;
  const box = (k) => m.body.querySelector(`[data-box="${k}"]`);
  const send = m.body.querySelector("#sig-send");
  // Arhiva: dok učenik piše, tražimo već rešen sličan signal (posle 400 ms bez kucanja)
  let slicni = [], odbaceni = new Set(), kljuc = "", zadnjaOblast = "", tajmer = null, redni = 0;
  const vidljivi = () => slicni.filter((x) => !odbaceni.has(x.signal.id));
  function proveriArhivu() {
    const k = JSON.stringify([oblast, oznake, text.trim()]);
    if (k === kljuc) return;
    kljuc = k;
    if (oblast !== zadnjaOblast) { // predlog iz druge oblasti odmah nestaje, ne čeka novi odgovor
      zadnjaOblast = oblast;
      slicni = [];
      crtajSlicne();
    }
    clearTimeout(tajmer);
    const ja = ++redni; // svaka izmena odmah poništava odgovore na ranije poslate zahteve
    tajmer = setTimeout(async () => {
      const r = oblast && text.trim() ? await api("/arhiva/slicni", { method: "POST", body: { oblast, teme: oznake, tekst: text.trim() } }).catch(() => []) : [];
      if (ja !== redni) return;
      slicni = r;
      crtajSlicne();
    }, 400);
  }
  const skrati = (t, n) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

  // crta se samo kad stigne novi odgovor, ne na svaki taster
  function crtajSlicne() {
    const [s, ...ostali] = vidljivi();
    box("slicni").innerHTML = s ? `<div class="arh-nadjen mt-12">
      <p class="arh-nadjen-naslov">${ic("sparkles")}<span>Na ovakav ili veoma sličan signal je već odgovoreno u Arhivi!</span><span class="arh-procenat">${s.slicnost}% sličnost</span></p>
      ${s.poklapanja?.length ? `<p class="arh-poklapa mt-8"><span class="muted">Poklapa se:</span>${s.poklapanja.map((p) => `<span class="arh-rec">${esc(p)}</span>`).join("")}</p>` : ""}
      <p class="small mt-8"><span class="muted">Pitanje:</span> ${esc(skrati(s.signal.problem, 160))}</p>
      <p class="small mt-4"><strong>Rešenje mentora:</strong> ${esc(skrati(s.signal.resenje, 180))}</p>
      <div class="card-btns mt-12">
        <button type="button" class="btn btn-primary btn-sm" data-arh-vidi="${s.signal.id}">${ic("archive")}Pogledaj rešenje u Arhivi</button>
        <button type="button" class="btn btn-ghost btn-sm" data-arh-ipak>Ipak pošalji novi signal</button>
      </div>
      ${ostali.length ? `<p class="muted xs mt-12">Još slično u Arhivi:</p>
        <ul class="arh-ostali">${ostali.map((o) => `<li><button type="button" class="arh-ostali-btn" data-arh-vidi="${o.signal.id}">${ic("archive")}<span>${esc(skrati(o.signal.problem, 90))}</span><span class="muted xs">${o.slicnost}%</span></button></li>`).join("")}</ul>` : ""}
    </div>` : "";
    m.draw();
  }

  function draw() {
    proveriArhivu();
    box("oblasti").innerHTML = CATEGORIES.map((c) => `<button type="button" class="chip ${oblast === c.id ? "on" : ""}" aria-pressed="${oblast === c.id}" data-oblast="${c.id}">${ic(c.icon)}${c.label}</button>`).join("");
    box("oznake-wrap").hidden = !oblast;
    box("oznake").innerHTML = oblast ? getCategory(oblast).subtags.map((t) => `<button type="button" class="chip ${oznake.includes(t) ? "on" : ""}" aria-pressed="${oznake.includes(t)}" data-oznaka="${esc(t)}">#${esc(t)}</button>`).join("") : "";
    // predlog iz teksta: ako prepoznamo temu, ponudimo je jednim klikom
    const pred = oznake.length ? null : suggestTags(text)[0];
    box("predlog").innerHTML = pred ? `Predlog: <button type="button" class="btn btn-ghost btn-sm" data-predlog="${pred.category}|${esc(pred.tag)}">${ic("plus")}${getCategory(pred.category).label} · #${esc(pred.tag)}</button>` : "";
    box("preview").innerHTML = oblast
      ? `<p class="muted xs">Signal vide mentori koji su potvrdili oblast <strong>${getCategory(oblast).label}</strong>${oznake.length ? ` i znaju ${oznake.map((x) => "#" + esc(x)).join(", ")} (ili nisu suzili teme)` : ""}.</p>`
      : `<p class="muted xs">Prvo izaberi oblast.</p>`;
    send.disabled = !oblast || (!oznake.length && !text.trim());
    m.draw();
  }

  m.body.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.type === "submit") return;
    if (b.dataset.arhVidi) return openArhivaUpis(slicni.find((x) => x.signal.id === Number(b.dataset.arhVidi)).signal);
    if (b.dataset.arhIpak !== undefined) {
      vidljivi().forEach((x) => odbaceni.add(x.signal.id)); // nijedan od ponuđenih mu ne treba
      crtajSlicne();
      if (!send.disabled) m.body.querySelector("form").requestSubmit();
      return;
    }
    if (b.dataset.oblast) {
      if (oblast !== b.dataset.oblast) oznake = [];
      oblast = b.dataset.oblast;
    }
    if (b.dataset.oznaka) oznake = toggle(oznake, b.dataset.oznaka);
    if (b.dataset.predlog) {
      const [c, tag] = b.dataset.predlog.split("|");
      if (oblast !== c) oznake = [];
      oblast = c;
      if (!oznake.includes(tag)) oznake = [...oznake, tag];
    }
    draw();
  });
  m.body.querySelector("#sig-text").addEventListener("input", (e) => {
    text = e.target.value;
    draw();
  });
  m.body.querySelector("#sig-level").addEventListener("change", (e) => (level = e.target.value));
  m.body.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (send.disabled) return;
    send.disabled = true;
    try {
      await api("/signali", { method: "POST", body: { oblast, teme: oznake, opis: text.trim(), nivo: level } });
      flash("Signal je poslat mentorima koji znaju te teme");
      m.close();
    } catch (err) {
      flash(err.message, true);
      send.disabled = false;
    }
  });
  draw();
}

// ---------- Arhiva signala: rešeni signali pod šiframa (baza znanja) ----------
const arhivaDugme = () => (me ? `<button type="button" class="btn btn-outline" data-a="arhiva">${ic("archive")}Arhiva signala</button>` : "");

function arhivaKartica(a, { ukloni = true } = {}) {
  const ko = (uloga, code) => (code ? `${uloga} ${esc(code)}` : `${uloga} · anonimno`);
  const mentor = a.mentor_code ? `<a href="${mentorHref(a.mentor_code)}" class="who-link">${ko("Mentor", a.mentor_code)}</a>` : ko("Mentor", null);
  return `<article class="card arh-kartica">
    <div class="row-between">
      <p class="sig-meta">${catBadge(a.oblast.slug)}${a.teme.map((t) => `<span class="sig-oznaka">#${esc(t)}</span>`).join("")}</p>
      ${a.primer ? `<span class="tag" title="Primer iz demo baze, nije pravo mentorstvo">Primer</span>` : `<time class="muted xs">${fmtDate(a.created_at)}</time>`}
    </div>
    <p class="arh-ko mt-8"><span>${ic("eye-off")}${ko("Učenik", a.ucenik_code)}</span><span>${ic("shield")}${mentor}</span></p>
    <h3 class="arh-lbl mt-12">Pitanje učenika</h3>
    <p class="arh-tekst">${esc(a.problem)}</p>
    <div class="arh-resenje mt-12">
      <h3 class="arh-lbl">${ic("circle-check")}Rešenje mentora</h3>
      <p class="arh-tekst mt-4">${esc(a.resenje)}</p>
    </div>
    ${ukloni && a.moze_ukloniti ? `<button type="button" class="btn btn-ghost btn-sm mt-8" data-ukloni-arh="${a.id}">${ic("trash-2")}Ukloni iz arhive</button>` : ""}
  </article>`;
}

function openArhiva() {
  let tajmer = null, redni = 0;
  const m = openModal({ title: "Arhiva signala", description: "Rešeni signali pod šiframa: šta je učenika mučilo i kako je mentor pomogao. Bez imena.", wide: true, onClose: refresh });
  m.body.innerHTML = `<div class="arh-filteri">
      <label for="arh-q" class="sr-only">Pretraga arhive</label>
      <input id="arh-q" type="search" class="field" maxlength="200" placeholder="Pretraži, npr. rekurzija, Figma, barre akord">
      <label for="arh-o" class="sr-only">Oblast</label>
      <select id="arh-o" class="field"><option value="">Sve oblasti</option>${CATEGORIES.map((c) => `<option value="${c.id}">${c.label}</option>`).join("")}</select>
    </div>
    <div class="stack mt-12" data-lista aria-live="polite"><p class="muted small">Učitavanje…</p></div>`;
  const q = m.body.querySelector("#arh-q"), o = m.body.querySelector("#arh-o");
  async function ucitaj() {
    const ja = ++redni;
    const r = await api(`/arhiva?q=${encodeURIComponent(q.value.trim())}&oblast=${encodeURIComponent(o.value)}`).catch((e) => (flash(e.message, true), null));
    if (!r || ja !== redni) return;
    m.body.querySelector("[data-lista]").innerHTML = r.stavke.length ? r.stavke.map((a) => arhivaKartica(a)).join("")
      : `<p class="muted small">Nema rešenih signala za ovu pretragu. Probaj drugu reč ili sve oblasti.</p>`;
    m.draw();
  }
  q.addEventListener("input", () => { clearTimeout(tajmer); tajmer = setTimeout(ucitaj, 250); });
  o.addEventListener("change", ucitaj);
  m.body.addEventListener("click", async (e) => {
    const id = e.target.closest("[data-ukloni-arh]")?.dataset.ukloniArh;
    if (!id || !confirm("Ukloniti ovaj upis iz Arhive signala? Neće se moći vratiti.")) return;
    try {
      await api(`/arhiva/${id}`, { method: "DELETE" });
      flash("Uklonjeno iz arhive");
      ucitaj();
    } catch (err) {
      flash(err.message, true);
    }
  });
  ucitaj();
  q.focus();
}

function openArhivaUpis(a) {
  const m = openModal({ title: "Rešenje iz Arhive signala", description: "Ako ti ovo ne reši problem, zatvori prozor i pošalji svoj signal.", wide: true });
  m.body.innerHTML = arhivaKartica(a, { ukloni: false });
  m.draw();
}

// Mentor završava mentorstvo i (po želji) upisuje rešenje u Arhivu signala.
function openZavrsi(id, imaSignal) {
  const m = openModal({ title: "Završi mentorstvo", description: "Upiši kako si pomogao: sledeći učenik sa istim problemom naći će rešenje u Arhivi signala, bez čekanja." });
  m.body.innerHTML = `<form class="stack">
    <label class="small icon-text"><input type="checkbox" name="u_arhivu" checked> Upiši u Arhivu signala (samo šifre, bez imena)</label>
    <div class="stack" data-polja>
      <div><label for="z-problem" class="label">Problem učenika</label>
        <textarea id="z-problem" name="problem" rows="2" class="field" maxlength="2000" ${imaSignal ? `placeholder="Prazno = tekst signala koji je učenik poslao"` : `required placeholder="npr. Ne razume rekurziju i bazni slučaj"`}></textarea></div>
      <div><label for="z-resenje" class="label">Kako si pomogao (rešenje i koraci)</label>
        <textarea id="z-resenje" name="resenje" rows="5" class="field" minlength="20" maxlength="3000" required placeholder="npr. 1) … 2) … 3) …"></textarea>
        <p class="muted xs mt-4">Ne piši imena, školu ni kontakt. Ti i učenik možete kasnije da uklonite upis iz arhive.</p></div>
    </div>
    <button type="submit" class="btn btn-primary btn-block">${ic("circle-check")}Završi mentorstvo</button>
  </form>`;
  const f = m.body.querySelector("form");
  f.u_arhivu.addEventListener("change", () => {
    f.querySelector("[data-polja]").hidden = !f.u_arhivu.checked;
    f.problem.disabled = f.resenje.disabled = !f.u_arhivu.checked; // isključena polja ne traže unos
  });
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const dugme = f.querySelector("[type=submit]");
    dugme.disabled = true;
    const body = f.u_arhivu.checked ? { problem: f.problem.value.trim(), resenje: f.resenje.value.trim() } : undefined;
    try {
      await api(`/mentorstva/${id}/zavrsi`, { method: "POST", body });
      flash(body ? "Mentorstvo je završeno, rešenje je u Arhivi signala" : "Mentorstvo je završeno");
      m.close();
      refresh();
    } catch (err) {
      flash(err.message, true);
      dugme.disabled = false;
    }
  });
  m.draw();
}

// ---------- Crtanje i klikovi ----------
async function render() {
  // iz obaveštenja: /signali#m-12 (ili #m-12-poruke) → prava uloga, istakni karticu, otvori razgovor
  const h = location.hash.match(/^#m-(\d+)(-poruke)?$/);
  if (h && me) {
    const cilj = (await api("/mentorstva").catch(() => [])).find((x) => x.id === Number(h[1]));
    const uloga = cilj?.moja_uloga === "mentor" ? "mentor" : "ucenik";
    if (cilj && uloga !== mode()) {
      localStorage.setItem(MODE_KEY, uloga);
      me = await api("/auth/ja/mod", { method: "PUT", body: { mod: uloga } }).catch(() => me);
    }
  }
  app.innerHTML = mode() === "mentor" ? await mentorDashboard() : await studentDashboard();
  if (h) {
    history.replaceState(null, "", location.pathname + location.search);
    const el = document.getElementById("m-" + h[1]);
    if (el) {
      el.closest("details")?.setAttribute("open", "");   // završeno mentorstvo je u skupljenom delu
      el.classList.add("istaknut");
      el.scrollIntoView?.({ block: "center", behavior: "smooth" });
      if (h[2]) openPoruke(Number(h[1]), "", "zavrseno" in (el.querySelector("[data-poruke]")?.dataset ?? {}));
    }
  }
}
window.addEventListener("hashchange", () => /^#m-\d+/.test(location.hash) && refresh());

app.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.a === "signal") return me ? openSignal() : (location.href = "/nalog");
  if (d.a === "verify") return openVerification();
  if (d.a === "reset") {
    history.replaceState(null, "", location.pathname);
    return refresh();
  }
  if (d.a === "restore") {
    localStorage.removeItem(SKIP_KEY);
    return refresh();
  }
  if (d.skip) {
    localStorage.setItem(SKIP_KEY, JSON.stringify([...skipped(), d.skip]));
    return refresh();
  }
  if (d.request) {
    if (!me) return (location.href = "/nalog");
    return act(() => api("/mentorstva", { method: "POST", body: { mentor_code: d.request, oblast: d.oblast } }), "Zahtev je poslat mentoru");
  }
  if (d.sakrijKorake) {
    localStorage.setItem("mentorhub-koraci-" + d.sakrijKorake, "1");
    return refresh();
  }
  if (d.poruke) return openPoruke(Number(d.poruke), d.ko, "zavrseno" in d);
  if (d.t === "predlozi") return openTerminForm(d.id);
  if (d.t === "odbij") return openOdbijTermine(d.id);
  if (d.t === "odrzan") return act(() => api(`/mentorstva/${d.id}/termini/${d.tid}/odrzan`, { method: "POST" }), "Čas je označen kao održan");
  if (d.t === "otkazi") {
    if (!confirm("Otkazati ovaj termin? Druga strana dobija obaveštenje.")) return;
    return act(() => api(`/mentorstva/${d.id}/termini/${d.tid}/otkazi`, { method: "POST" }), "Termin je otkazan");
  }
  if (d.m === "oceni") {
    const id = Number(d.id);
    return openRating({ title: "Mentorstvo", subtitle: "čas 1 na 1", send: (o) => api(`/mentorstva/${id}/ocena`, { method: "POST", body: o }) });
  }
  if (d.m === "zavrsi" && d.uloga === "mentor") return openZavrsi(Number(d.id), !!d.signal);
  if (d.a === "arhiva") return openArhiva();
  if (d.m) {
    const poruke = { prihvati: "Prihvaćeno — kontakt je otključan, dogovorite prvi čas", odbij: "Odbijeno", zavrsi: "Mentorstvo je završeno" };
    return act(() => api(`/mentorstva/${d.id}/${d.m}`, { method: "POST" }), poruke[d.m]);
  }
  if (d.cancel) return act(() => api(`/signali/${d.cancel}/otkazi`, { method: "POST" }), "Signal je otkazan");
  if (d.accept) return act(() => api(`/signali/${d.accept}/prihvati`, { method: "POST" }), "Prihvaćeno — čeka se potvrda učenika");
  if (d.report) return openReport(d.report, d.gde);
  if (d.ukloniSig && confirm("Ukloniti ovaj signal? Upisuje se u dnevnik moderacije."))
    return act(() => api(`/admin/signali/${d.ukloniSig}`, { method: "DELETE" }), "Signal je uklonjen");
});

// učenik bira jedan od predloženih termina
app.addEventListener("submit", (e) => {
  const f = e.target.closest("[data-izbor]");
  if (!f) return;
  e.preventDefault();
  const tid = f.querySelector("input[type=radio]:checked")?.value;
  if (tid) act(() => api(`/mentorstva/${f.dataset.izbor}/termini/${tid}/potvrdi`, { method: "POST" }), "Termin je potvrđen — mentor je obavešten");
});

app.addEventListener("change", (e) => {
  if (e.target.dataset.filter) setFilter(e.target.dataset.filter, e.target.value);
});

start(render, { snimak: true });
