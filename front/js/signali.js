// Signali: za učenika mentori i moja mentorstva, za mentora tabla signala i zahtevi.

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
        ${proslo ? `<button type="button" class="btn btn-primary btn-sm" data-t="odrzan" data-id="${m.id}" data-tid="${potvrdjen.id}">${ic("calendar-check")}Čas je održan</button>` : ""}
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
    ? `<button type="button" class="btn btn-outline btn-sm" data-poruke="${m.id}" data-ko="${esc(m.druga_strana?.ime ?? "")}">${ic("message-circle")}Poruke${m.broj_poruka ? ` <span class="count">${m.broj_poruka}</span>` : ""}</button>` : "";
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
      <div class="row-between mt-8">${porukeBtn}<button type="button" class="btn btn-ghost btn-sm" data-m="zavrsi" data-id="${m.id}">Završi mentorstvo</button></div>`;
  if (m.status === "zavrseno")
    body = `${oceni || `<p class="info-box">${ucenik && m.ocenjeno ? "Ocenio si ovog mentora. Hvala!" : "Mentorstvo je završeno."}</p>`}
      ${porukeBtn ? `<div class="mt-8">${porukeBtn}</div>` : ""}`;
  if (m.status === "odbijeno") body = `<p class="info-box muted">Odbijeno.</p>`;

  const ime = `${ucenik ? "Mentor" : "Učenik"} ${esc(m.druga_strana_code)}`;
  return `<article class="card item" id="m-${m.id}">
    <div class="who who-3">
      ${geoAvatar(m.druga_strana_code, "avatar-sm")}
      <div class="who-text"><h3>${ucenik ? `<a href="${mentorHref(m.druga_strana_code)}" class="who-link">${ime}</a>` : ime}</h3><p class="muted xs">${fmtDate(m.created_at)}</p></div>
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
function openPoruke(id, ko) {
  let tajmer;
  const m = openModal({ title: ko ? `Poruke — ${ko}` : "Poruke", description: "Vidite ih samo vas dvoje.", onClose: () => { clearInterval(tajmer); refresh(); } });
  m.body.innerHTML = `<div class="chat" aria-live="polite"><p class="muted small">Učitavanje…</p></div>
    <form class="chat-form mt-12">
      <label class="sr-only" for="chat-in">Poruka</label>
      <textarea id="chat-in" class="field" name="tekst" rows="2" maxlength="1000" required placeholder="Napiši poruku…"></textarea>
      <button type="submit" class="btn btn-primary" aria-label="Pošalji">${ic("send")}</button>
    </form>`;
  m.draw();
  const lista = m.body.querySelector(".chat");
  const form = m.body.querySelector("form");
  let poslednja = -1;
  async function ucitaj() {
    const por = await api(`/mentorstva/${id}/poruke`).catch(() => null);
    if (!por || (por.length && por[por.length - 1].id === poslednja)) return;
    poslednja = por.length ? por[por.length - 1].id : 0;
    lista.innerHTML = por.length
      ? por.map((p) => `<div class="msg ${p.moja ? "moja" : ""}"><p>${esc(p.tekst)}</p><time class="xxs">${fmtDate(p.created_at)}</time></div>`).join("")
      : `<p class="muted small">Još nema poruka. Napiši prvu — npr. šta želiš da prođete na času.</p>`;
    lista.scrollTop = lista.scrollHeight;
  }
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
      await api(`/mentorstva/${id}/poruke`, { method: "POST", body: { tekst } });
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
const imaZakazan = (m) => m.status === "zavrseno" || m.termini.some((t) => ["potvrdjen", "odrzan"].includes(t.status));

// ---------- Mod Učenik ----------
function mentorCard(k, mojaMentorstva, f) {
  const predaje = k.vestine.filter((v) => v.uloga === "predaje");
  const oblast = predaje.find((v) => v.oblast.slug === f.kat) ?? predaje[0];
  const veza = mojaMentorstva.find((m) => m.druga_strana_code === k.anon_code && ["ceka", "aktivno"].includes(m.status));
  const st = k.statistika;
  const action = veza
    ? `<p class="info-box">${veza.status === "aktivno" ? "Mentorstvo je aktivno — vidi gore." : "Zahtev poslat. Čeka se odgovor mentora…"}</p>`
    : `<div class="card-btns">
        <button type="button" class="btn btn-outline" data-skip="${esc(k.anon_code)}">${ic("x")}Preskoči</button>
        <button type="button" class="btn btn-primary" data-request="${esc(k.anon_code)}" data-oblast="${oblast.oblast.slug}">${ic("check")}Zatraži mentorstvo</button>
      </div>`;
  return `<article class="card item">
    <div class="who who-3">
      ${geoAvatar(k.anon_code)}
      <div class="who-text"><h3>${ic("lock", "muted")}<a href="${mentorHref(k.anon_code)}" class="who-link">Mentor ${esc(k.anon_code)}</a></h3><p class="muted xs">Ime se otkriva kad oboje prihvatite</p></div>
      ${reportBtn(k.anon_code, "kartica mentora")}
    </div>
    <div class="chips chips-tight mt-16">${predaje.map((v) => catBadge(v.oblast.slug)).join("")}${predaje.flatMap((v) => (v.teme ? v.teme.split(", ") : [])).map(tagSpan).join("")}</div>
    ${reasonLine(matchReasons(k, me))}
    <p class="muted xs mt-8">${predaje.map((v) => `${levelLabel(v.nivo)}`).join(" · ")}${k.profil ? ` · ${k.profil.stil.split(",").map(styleLabel).join(", ")}` : ""}</p>
    <div class="stats">
      <span class="stat" title="Poeni od rada mentora">${ic("trophy", "c-success")}${st.poeni} · ${st.nivo}</span>
      <span class="stat">${ratingText(st)}</span>
      ${predaje.filter((v) => v.verifikacija === "potvrdjena").map(verifiedBadge).join("")}
    </div>
    <div class="item-foot" aria-live="polite">${action}</div>
  </article>`;
}

async function studentDashboard() {
  const f = getFilters();
  const q = new URLSearchParams({ ...(f.kat && { oblast: f.kat }), ...(f.nivo && { nivo: f.nivo }), ...(f.stil && { stil: f.stil }) });
  const [mentori, mentorstva, signali] = await Promise.all([
    api("/mentori?" + q),
    me ? api("/mentorstva") : [],
    me ? api("/signali/moji") : [],
  ]);
  const moja = mentorstva.filter((m) => m.moja_uloga === "ucenik");
  const skip = skipped();
  const visible = mentori.filter((k) => !skip.includes(k.anon_code) && (!f.tag || k.vestine.some((v) => v.uloga === "predaje" && v.teme.includes(f.tag))));
  // Prvo oni sa najviše razloga za poklapanje; server ih je već složio po skoru i poenima.
  visible.sort((a, b) => matchReasons(b, me).length - matchReasons(a, me).length);
  const subtags = f.kat ? getCategory(f.kat)?.subtags ?? [] : CATEGORIES.flatMap((c) => c.subtags);
  const selects = [
    { key: "kat", label: "Kategorija", options: CATEGORIES.map((c) => [c.id, c.label]) },
    { key: "tag", label: "Pod-tag", options: subtags.map((t) => [t, t]) },
    { key: "nivo", label: "Nivo", options: LEVELS.map((l) => [l.id, l.label]) },
    { key: "stil", label: "Stil učenja", options: STYLES.map((s) => [s.id, s.label]) },
  ];
  const otvoreni = signali.filter((s) => s.status === "otvoren");

  return `<div class="stack-lg">
    <div class="page-head">
      <div>
        <p class="eye">Učenik</p>
        <h1 class="page-title mt-4">Signali</h1>
        <p class="muted small mt-4 measure">Opiši gde si zapeo. Signal stiže bez tvog imena mentorima koji su potvrdili tu oblast — ili sam izaberi mentora ispod.</p>
      </div>
      <button type="button" class="btn btn-primary" data-a="signal">${ic("plus")}Pošalji Signal</button>
    </div>

    ${!me ? loginNeeded("slanje signala i traženje mentora") : prviKoraci("ucenik", [
      { gotovo: !!me.profil, naslov: "Popuni anketu", opis: "Tri pitanja — pa vidiš zašto ti koji mentor odgovara.", akcija: `<a href="/anketa" class="btn btn-outline btn-sm">Anketa</a>` },
      { gotovo: signali.length > 0 || moja.length > 0, naslov: "Pošalji signal ili zatraži mentora", opis: "Opiši gde si zapeo ili izaberi mentora ispod.", akcija: `<button type="button" class="btn btn-outline btn-sm" data-a="signal">Signal</button>` },
      { gotovo: moja.some(imaZakazan), naslov: "Dogovori prvi čas", opis: "Kad mentor prihvati, predložiće termine — ti izabereš.", akcija: "" },
    ])}

    ${moja.length ? `<section aria-labelledby="moja-m" class="stack">
      <h2 id="moja-m" class="h-xl">Moja mentorstva</h2>
      <ul class="cards cards-3 cards-top">${moja.map((m) => `<li>${mentorstvoCard(m)}</li>`).join("")}</ul>
    </section>` : ""}

    ${me ? `<section aria-labelledby="moji-sig" class="card pad plain">
      <h2 id="moji-sig" class="small strong icon-text mb-8">${ic("radio")}Tvoji otvoreni signali</h2>
      ${otvoreni.length
        ? `<ul class="stack-sm">${otvoreni.map((s) => `<li class="chips small">${catBadge(s.oblast.slug)}${tagSpan(s.naslov)}<span class="muted">${esc(s.opis)}</span>
            <button type="button" class="btn btn-ghost btn-sm" data-cancel="${s.id}">${ic("x")}Otkaži</button></li>`).join("")}</ul>`
        : `<p class="muted small">Nemaš otvorenih signala. Kad mentor prihvati signal, pojaviće se gore u „Moja mentorstva“.</p>`}
    </section>` : ""}

    <h2 class="h-xl">Mentori za tebe</h2>

    <details class="card pad plain filters-box" ${innerWidth >= 768 ? "open" : ""}>
      <summary class="row-between">
        <span class="small strong icon-text">${ic("sliders-horizontal")}Filteri${Object.keys(f).length ? ` <span class="count">${Object.keys(f).length}</span>` : ""}</span>
        ${Object.keys(f).length ? `<button type="button" class="btn btn-ghost btn-sm" data-a="reset">Poništi filtere</button>` : ""}
      </summary>
      <div class="filters mt-12">
        ${selects.map((s) => `<div>
          <label for="f-${s.key}" class="label-sm">${s.label}</label>
          <select id="f-${s.key}" class="field" data-filter="${s.key}">
            <option value="">Sve</option>
            ${s.options.map(([v, l]) => `<option value="${v}" ${f[s.key] === v ? "selected" : ""}>${l}</option>`).join("")}
          </select>
        </div>`).join("")}
      </div>
    </details>

    <div class="row-between">
      <p class="muted small" role="status">Prikazano mentora: <span class="mono strong fg">${visible.length}</span></p>
      ${skip.length ? `<button type="button" class="btn btn-ghost btn-sm" data-a="restore">Vrati preskočene (${skip.length})</button>` : ""}
    </div>

    ${visible.length === 0
      ? `<div class="card empty"><p class="strong">${mentori.length ? "Nema mentora za ove filtere." : "Još nema mentora."}</p><p class="muted small mt-4">${mentori.length ? "Poništi neki filter ili pošalji signal da te mentori sami pronađu." : "Pošalji signal — stići će do svakog mentora te oblasti čim se prijavi. Znaš nešto dobro? Prebaci se na Mentor u vrhu stranice."}</p></div>`
      : `<ul class="cards cards-3">${visible.map((k) => `<li>${mentorCard(k, moja, f)}</li>`).join("")}</ul>`}
  </div>`;
}

// ---------- Mod Mentor ----------
async function mentorDashboard() {
  if (!me) return `<div class="stack-lg"><div><p class="eye">Mentor</p><h1 class="page-title mt-4">Signali učenika</h1></div>${loginNeeded("pregled signala")}</div>`;
  me = await api("/auth/ja");
  const [tabla, mentorstva, pravila, kursevi, radionice] = await Promise.all([
    api("/signali/tabla"), api("/mentorstva"), api("/poeni"), api("/kursevi").catch(() => []), api("/radionice").catch(() => []),
  ]);
  const moja = mentorstva.filter((m) => m.moja_uloga === "mentor" && m.status !== "odbijeno");
  const st = me.statistika;
  const predaje = me.vestine.filter((v) => v.uloga === "predaje");
  const potvrdjene = predaje.filter((v) => v.verifikacija === "potvrdjena");
  const next = [...pravila.nivoi].reverse().find((n) => n.min > st.poeni);
  const trenutni = pravila.nivoi.find((n) => n.min <= st.poeni) ?? { min: 0 };
  const procenat = next ? Math.round((100 * (st.poeni - trenutni.min)) / (next.min - trenutni.min)) : 100;
  const P = pravila.poeni;

  return `<div class="stack-lg">
    <div>
      <p class="eye">Mentor</p>
      <h1 class="page-title mt-4">Signali učenika</h1>
      <p class="muted small mt-4 measure">Signale šalju učenici, bez imena. Vidiš i prihvataš samo signale iz oblasti koje si potvrdio${potvrdjene.length ? `: <strong>${potvrdjene.map((v) => esc(v.oblast.naziv)).join(", ")}</strong>` : ""}.</p>
    </div>

    ${prviKoraci("mentor", [
      { gotovo: potvrdjene.length > 0, naslov: "Potvrdi oblast", opis: "Mini-test od 3 pitanja ili sertifikat — +50 poena.", akcija: `<button type="button" class="btn btn-outline btn-sm" data-a="verify">Potvrdi</button>` },
      { gotovo: moja.some((m) => m.status !== "ceka"), naslov: "Prihvati prvog učenika", opis: "Signali učenika su ispod.", akcija: `<a href="#signali-naslov" class="btn btn-outline btn-sm">Signali</a>` },
      { gotovo: kursevi.some((k) => k.moj) || radionice.some((r) => r.moja), naslov: "Objavi kurs ili zakaži radionicu", opis: "Učenici sa istim temama dobijaju obaveštenje.", akcija: `<a href="/kursevi" class="btn btn-outline btn-sm">Kursevi</a>` },
    ])}

    <section aria-labelledby="signali-naslov" class="stack">
      <h2 id="signali-naslov" class="h-xl">Otvoreni signali u tvojim oblastima</h2>
      ${!potvrdjene.length
        ? `<div class="card empty"><p class="strong">Prvo potvrdi oblast koju predaješ.</p><p class="muted small mt-4">Signali stižu samo iz oblasti koje si potvrdio mini-testom ili sertifikatom.</p><button type="button" class="btn btn-primary mt-16" data-a="verify">Potvrdi oblast</button></div>`
        : !tabla.length
          ? `<div class="card empty"><p class="strong">Trenutno nema otvorenih signala u tvojim oblastima.</p></div>`
          : `<ul class="cards cards-2">${tabla.map((s) => `<li><article class="card item">
              <div class="who who-3">
                ${geoAvatar(s.autor_code, "avatar-sm")}
                <div class="who-text"><h3>Učenik ${esc(s.autor_code)}</h3><p class="muted xs">${fmtDate(s.created_at)}</p></div>
                ${reportBtn(s.autor_code, "signal: " + s.naslov)}
              </div>
              <p class="small strong mt-12">${esc(s.naslov)}</p>
              ${s.opis ? `<p class="small mt-4">${esc(s.opis)}</p>` : ""}
              <div class="chips chips-tight mt-12">${catBadge(s.oblast.slug)}${tagSpan(levelLabel(s.nivo))}</div>
              <div class="item-foot row-actions"><button type="button" class="btn btn-primary" data-accept="${s.id}">${ic("check")}Prihvati signal</button>
                ${je_mod() ? `<button type="button" class="btn btn-ghost btn-sm" data-ukloni-sig="${s.id}">${ic("trash-2")}Ukloni (moderator)</button>` : ""}</div>
            </article></li>`).join("")}</ul>`}
    </section>

    <section aria-label="Status mentora" class="pro">
      <div class="pro-top">
        <div class="stack-sm">
          <p class="pro-pill">${ic("shield-check")}${st.nivo}</p>
          <p class="small" role="status">Potvrđene oblasti: <strong>${potvrdjene.length ? potvrdjene.map((v) => v.oblast.naziv).join(", ") : "još nijedna"}</strong></p>
          ${predaje.some((v) => v.verifikacija === "ceka") ? `<p class="xs">Na proveri: ${predaje.filter((v) => v.verifikacija === "ceka").map((v) => v.oblast.naziv).join(", ")}</p>` : ""}
        </div>
        <dl class="pro-stats">
          <div><dt>Poeni (od rada)</dt><dd>${ic("trophy", "c-success-light")}${st.poeni}</dd></div>
          <div><dt>Ocena učenika</dt><dd class="small-dd">${st.prosek === null ? `${ic("star", "c-star")}${st.broj_ocena ? `${st.broj_ocena} ocena — prosek od ${pravila.min_ocena}` : "još nema ocena"}` : `${ic("star", "c-star")}${st.prosek.toFixed(2)} (${st.broj_ocena})`}</dd></div>
        </dl>
      </div>
      <div class="pro-foot">
        <div class="nivo-traka">
          <p class="xs">${next ? `Do nivoa <strong>${next.naziv}</strong>: još ${next.min - st.poeni} poena` : "Najviši nivo — svaka čast!"}</p>
          <span class="bar bar-pro" role="progressbar" aria-label="Napredak do sledećeg nivoa" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${procenat}"><span style="width:${procenat}%"></span></span>
          ${next ? `<p class="xxs nivo-oznake"><span>${st.poeni}</span><span>${next.min}</span></p>` : ""}
        </div>
        <button type="button" class="btn btn-outline" data-a="verify">${ic("plus")}Potvrdi oblast</button>
      </div>
    </section>

    ${moja.length ? `<section aria-labelledby="moja-m" class="stack">
      <h2 id="moja-m" class="h-xl">Moji učenici</h2>
      <ul class="cards cards-3 cards-top">${moja.map((m) => `<li>${mentorstvoCard(m)}</li>`).join("")}</ul>
    </section>` : ""}


    <details class="card pad">
      <summary class="small strong icon-text">${ic("trophy")}Kako dobijaš poene i tvoja istorija</summary>
      <div class="mt-12">
      <p class="muted xs mb-8">Poeni dolaze od tvog rada. Ocene učenika su posebno — vidi se prosek zvezdica i ne menja poene.</p>
      <ul class="points-table">
        <li><span>Održan čas 1 na 1</span><strong>+${P.cas}</strong></li>
        <li><span>Svaki učenik na tvojoj održanoj radionici</span><strong>+${P.ucenik_na_radionici}</strong></li>
        <li><span>Potvrđena oblast (mini-test ili sertifikat)</span><strong>+${P.provera}</strong></li>
        <li><span>Signal prihvaćen za manje od 24 h</span><strong>+${P.brz_odgovor}</strong></li>
      </ul>
      ${st.istorija.length ? `<h3 class="kicker mt-16 mb-8">Tvoji poeni</h3><ul class="points-table">${st.istorija.map((e) => `<li><span>${esc(e.tekst)}</span><strong>+${e.poeni}</strong></li>`).join("")}</ul>` : ""}
      </div>
    </details>

  </div>`;
}

// ---------- Prozor: Pošalji signal ----------
const FALLBACK = [
  { category: "it", tag: "C++ i algoritmi" },
  { category: "nauka", tag: "Priprema za prijemni iz matematike" },
  { category: "dizajn", tag: "UI/UX u Figmi" },
];

function openSignal() {
  if (mode() !== "ucenik") return flash("Signal šalješ u režimu Učenik — prebaci se u vrhu stranice.", true);
  let text = "";
  let picked = null;
  let level = me.vestine.find((v) => v.uloga === "uci")?.nivo ?? "pocetni";
  const m = openModal({ title: "Pošalji signal", description: "Opiši oblast ili problem. Mentori vide signal bez tvog imena.", wide: true, onClose: refresh });

  m.body.innerHTML = `<form class="signal-form">
    <div class="stack">
      <div>
        <label for="sig-text" class="label">Šta ti treba?</label>
        <textarea id="sig-text" rows="4" class="field" maxlength="2000" placeholder="npr. Zaglavio sam sa rekurzijom u C++ pred takmičenje"></textarea>
      </div>
      <div><label for="sig-level" class="label">Tvoj nivo</label>
        <select id="sig-level" class="field">${LEVELS.map((l) => `<option value="${l.id}" ${l.id === level ? "selected" : ""}>${l.label}</option>`).join("")}</select></div>
    </div>
    <aside class="suggest">
      ${label("Predlozi tagova", "tags")}
      <div id="sug"></div>
    </aside>
    <div class="span-2">
      <button type="submit" class="btn btn-primary btn-block" id="sig-send">${ic("radio")}Pošalji signal</button>
    </div>
  </form>`;

  const sug = m.body.querySelector("#sug");
  const send = m.body.querySelector("#sig-send");

  // Crta samo predloge, da kucanje u polju ne izgubi fokus.
  function drawSuggestions() {
    const found = suggestTags(text);
    const list = found.length ? found : FALLBACK;
    sug.innerHTML = `
      <p class="muted xs mb-8">${found.length ? "Prepoznato iz ključnih reči u tvom opisu. Klikni na predlog da ga izabereš." : "Počni da kucaš — ili izaberi neki od čestih predloga."}</p>
      <div class="chips-col">${list.map((s, i) => `<button type="button" class="chip ${picked?.tag === s.tag ? "on" : ""}" aria-pressed="${picked?.tag === s.tag}" data-i="${i}">${ic("plus")}${getCategory(s.category).label} · ${s.tag}</button>`).join("")}</div>`;
    sug.dataset.list = JSON.stringify(list);
    send.disabled = !picked || !text.trim();
    m.draw();
  }

  m.body.querySelector("#sig-text").addEventListener("input", (e) => {
    text = e.target.value;
    drawSuggestions();
  });
  m.body.querySelector("#sig-level").addEventListener("change", (e) => (level = e.target.value));
  sug.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    picked = JSON.parse(sug.dataset.list)[Number(b.dataset.i)];
    drawSuggestions();
  });
  m.body.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!picked || !text.trim()) return;
    send.disabled = true;
    try {
      await api("/signali", { method: "POST", body: { oblast: picked.category, naslov: picked.tag, opis: text.trim(), nivo: level } });
      flash("Signal je poslat mentorima te oblasti");
      m.close();
    } catch (err) {
      flash(err.message, true);
      send.disabled = false;
    }
  });
  drawSuggestions();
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
      el.classList.add("istaknut");
      el.scrollIntoView?.({ block: "center", behavior: "smooth" });
      if (h[2]) openPoruke(Number(h[1]), "");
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
  if (d.poruke) return openPoruke(Number(d.poruke), d.ko);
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
  if (d.m) {
    const poruke = { prihvati: "Prihvaćeno", odbij: "Odbijeno", zavrsi: "Mentorstvo je završeno" };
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

start(render);
