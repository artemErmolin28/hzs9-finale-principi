// Prijava, registracija i moj nalog.

const app = document.getElementById("app");
let tab = new URLSearchParams(location.search).get("tab") === "registracija" ? "registracija" : "prijava";
let kodZa = null; // email na koji je poslat kod za potvrdu
let zaborav = null; // zaboravljena lozinka: null | { korak: "email" } | { korak: "kod", email }

// Server čuva jedno polje "ime"; ovde su ime i prezime odvojeni (prezime = posle poslednjeg razmaka).
const imeDelovi = (pun) => {
  const i = pun.lastIndexOf(" ");
  return i < 0 ? [pun, ""] : [pun.slice(0, i), pun.slice(i + 1)];
};
const imePolja = (ime = "", prezime = "") => `<div class="grid-2">
  <div><label for="ime" class="label">Ime</label><input id="ime" name="ime" class="field" required minlength="2" maxlength="50" autocomplete="given-name" value="${esc(ime)}"></div>
  <div><label for="prezime" class="label">Prezime</label><input id="prezime" name="prezime" class="field" required minlength="2" maxlength="50" autocomplete="family-name" value="${esc(prezime)}"></div>
</div>`;
const godinePolje = (v = "") => `<div><label for="godine" class="label">Koliko imaš godina?</label><input id="godine" name="godine" type="number" inputmode="numeric" class="field" required min="10" max="99" value="${esc(v)}"></div>`;

// Grad i škola: polje + padajući meni sa predlozima iz mesta.js. Grad mora biti sa spiska, škola može i ručno.
const SKOLA_NAPOMENA = "Nema je na spisku? Upiši pun naziv.";
const predlogPolje = (name, label, max, value = "", napomena = "") => `<div class="predlog-wrap">
  <label for="${name}" class="label">${label}</label>
  <input id="${name}" name="${name}" class="field" maxlength="${max}" value="${esc(value)}" autocomplete="off"
    role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${name}-lista" data-predlog="${name}">
  <ul id="${name}-lista" class="predlozi" role="listbox" hidden></ul>
  ${napomena ? `<p class="muted xs mt-4">${napomena}</p>` : ""}
</div>`;

// Posle prijave: pošalji anketu popunjenu pre prijave (ako je ima) i idi na tablu.
async function afterLogin() {
  const pending = sessionStorage.getItem("mentorstvo2-anketa");
  if (pending) {
    const a = JSON.parse(pending);
    const uloga = a.vestine[0]?.uloga ?? "uci";
    // veštine druge uloge ostaju (anketa zamenjuje sve veštine)
    a.vestine.push(...me.vestine.filter((v) => v.uloga !== uloga).map((v) => ({ oblast: v.oblast.slug, uloga: v.uloga, nivo: v.nivo, teme: v.teme })));
    me = await api("/anketa", { method: "PUT", body: a });
    // anketa popunjena kao mentor: novi nalog odmah ulazi u Mod Mentor
    if (uloga === "predaje" && me.mod !== "mentor") me = await api("/auth/ja/mod", { method: "PUT", body: { mod: "mentor" } });
    sessionStorage.removeItem("mentorstvo2-anketa");
  }
  location.href = "/signali";
}

function loginForm() {
  return `<div class="card pad auth">
    <div class="tabs" role="tablist">
      <button type="button" role="tab" class="tab ${tab === "prijava" ? "on" : ""}" aria-selected="${tab === "prijava"}" data-tab="prijava">${ic("log-in")}Prijava</button>
      <button type="button" role="tab" class="tab ${tab === "registracija" ? "on" : ""}" aria-selected="${tab === "registracija"}" data-tab="registracija">${ic("user-plus")}Registracija</button>
    </div>
    <form class="stack mt-16" data-form="${tab}">
      ${tab === "registracija" ? imePolja() + godinePolje() : ""}
      <div><label for="email" class="label">Email</label><input id="email" name="email" type="email" class="field" required maxlength="100" autocomplete="email"></div>
      <div><label for="password" class="label">Lozinka</label><input id="password" name="password" type="password" class="field" required ${tab === "registracija" ? 'minlength="8"' : ""} maxlength="200" autocomplete="${tab === "registracija" ? "new-password" : "current-password"}">
        ${tab === "registracija" ? `<p class="muted xs mt-4">Najmanje 8 znakova.</p>` : `<button type="button" class="link-btn xs mt-4" data-a="zaboravio">Zaboravio si lozinku?</button>`}</div>
      ${tab === "registracija" ? `<div class="grid-2">
        ${predlogPolje("grad", "Grad (opciono)", 80)}
        ${predlogPolje("skola", "Škola / fakultet (opciono)", 160, "", SKOLA_NAPOMENA)}
      </div>
      <div><label for="kontakt" class="label">Kontakt za mentorstvo (opciono)</label><input id="kontakt" name="kontakt" class="field" maxlength="160" placeholder="telefon, Discord, Instagram…">
        <p class="muted xs mt-4">Ime, godine, škola, grad i kontakt vidi samo druga strana, i to tek kad oboje prihvatite mentorstvo.</p></div>` : ""}
      <button type="submit" class="btn btn-primary btn-block">${tab === "registracija" ? "Napravi nalog" : "Prijavi se"}</button>
    </form>
  </div>`;
}

function profile() {
  const v = me.vestine;
  return `<div class="stack-lg">
    <div class="card pad stack">
      <div class="who">
        ${geoAvatar(me.anon_code)}
        <div class="who-text"><h2 class="h-lg icon-text">${esc(me.ime)} ${ulogaBadge(me.uloga)}</h2><p class="muted xs">Tvoja javna šifra: <strong class="mono">${esc(me.anon_code)}</strong> — drugi vide samo nju dok ne prihvatite mentorstvo.</p></div>
      </div>
      <form class="stack" data-form="profil">
        ${imePolja(...imeDelovi(me.ime))}
        <div class="grid-2">
          <div><label class="label">Email</label><input class="field" value="${esc(me.email)}" disabled></div>
          ${godinePolje(me.godine ?? "")}
          ${predlogPolje("grad", "Grad", 80, me.grad ?? "")}
          ${predlogPolje("skola", "Škola / fakultet", 160, me.skola ?? "", SKOLA_NAPOMENA)}
        </div>
        <div><label for="kontakt" class="label">Kontakt za mentorstvo</label><input id="kontakt" name="kontakt" class="field" maxlength="160" value="${esc(me.kontakt)}" placeholder="telefon, Discord, Instagram…"></div>
        <button type="submit" class="btn btn-primary">Sačuvaj</button>
      </form>
    </div>
    <div class="card pad">
      <h2 class="small strong mb-8">Moje oblasti</h2>
      ${v.length ? `<div class="chips">${v.map((x) => `${catBadge(x.oblast.slug)}<span class="tag">${{ zna: "znam", uci: "učim", predaje: "predajem" }[x.uloga] ?? x.uloga} · ${levelLabel(x.nivo)}${x.uloga === "predaje" ? ` · ${{ potvrdjena: "dokaz odobren", ceka: "dokaz na proveri", odbijena: "dokaz odbijen", nema: "bez dokaza" }[x.verifikacija]}` : ""}</span>`).join("")}</div>` : `<p class="muted small">Još nemaš oblasti.</p>`}
      <div class="row-actions mt-16">
        <a href="/anketa" class="btn btn-outline">${ic("list-checks")}${me.profil ? "Ponovo popuni anketu" : "Popuni anketu"}</a>
        ${v.some((x) => x.uloga === "predaje") ? `<button type="button" class="btn btn-primary" data-a="dokaz">${ic("badge-check")}Dodaj dokaz znanja</button>` : ""}
      </div>
      ${v.some((x) => x.uloga === "predaje" && x.verifikacija !== "potvrdjena") ? `<p class="xs muted mt-8">GitHub, portfolio ili sertifikat (opciono): admin ga pregleda, a ti dobijaš bedž „Proveren“, poene i možeš da imaš više od 2 učenika.</p>` : ""}
    </div>
    ${poeniKartica()}
    <div class="row-actions">
      <button type="button" class="btn btn-outline" data-a="logout">${ic("log-out")}Odjavi se</button>
      <button type="button" class="btn btn-ghost" data-a="delete">${ic("trash-2")}Obriši nalog</button>
    </div>
  </div>`;
}

// Poeni i ocene mentora (isto što i tamna kartica na Signali u modu Mentor), sa istorijom poena.
function poeniKartica() {
  const st = me.statistika;
  if (!st) return "";
  const predaje = me.vestine.some((x) => x.uloga === "predaje");
  return `<div class="card pad stack-sm">
      <h2 class="small strong">Poeni i ocene (kao mentor)</h2>
      <dl class="nalog-poeni">
        <div><dt class="xs muted">Nivo</dt><dd class="strong">${esc(st.nivo)}</dd></div>
        <div><dt class="xs muted">Poeni</dt><dd class="strong icon-text">${ic("trophy", "c-success")}${st.poeni}</dd></div>
        <div><dt class="xs muted">Ocena učenika</dt><dd class="strong icon-text">${ic("star", "c-star")}${st.prosek === null ? (st.broj_ocena ? `${st.broj_ocena} ocena · prosek se vidi od 3` : "još nema ocena") : `${st.prosek.toFixed(2)} (${st.broj_ocena})`}</dd></div>
      </dl>
      ${st.istorija.length
        ? `<ul class="points-table">${st.istorija.map((e) => `<li><span>${esc(e.tekst)}</span><strong>+${e.poeni}</strong></li>`).join("")}</ul>`
        : `<p class="muted small">Poene dobijaš od ocena učenika, održanih časova i radionica, brzog odgovora na signal i odobrenog dokaza znanja.</p>`}
      ${predaje ? `<a href="${mentorHref(me.anon_code)}" class="btn btn-outline">${ic("award")}Moj javni profil</a>` : ""}
    </div>`;
}

function codeForm() {
  return `<div class="card pad auth">
    <form class="stack" data-form="kod">
      <p class="small">Poslali smo kod od 6 cifara na <strong>${esc(kodZa)}</strong>. Važi 10 minuta. Ako ga ne vidiš, pogledaj i Spam.</p>
      <div><label for="kod" class="label">Kod iz emaila</label>
        <input id="kod" name="kod" class="field mono" required inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" placeholder="123456"></div>
      <button type="submit" class="btn btn-primary btn-block">Potvrdi</button>
      <div class="row-between">
        <button type="button" class="btn btn-ghost btn-sm" data-a="nazad">${ic("arrow-left")}Nazad</button>
        <button type="button" class="btn btn-ghost btn-sm" data-a="ponovo">${ic("rotate-ccw")}Pošalji kod ponovo</button>
      </div>
    </form>
  </div>`;
}

// Zaboravljena lozinka: email → kod iz emaila + nova lozinka → prijavljen (stare prijave na drugim uređajima se gase).
function zaboravForm() {
  if (zaborav.korak === "email")
    return `<div class="card pad auth"><form class="stack" data-form="zaboravio">
      <p class="small">Upiši email naloga. Poslaćemo ti kod od 6 cifara za novu lozinku.</p>
      <div><label for="email" class="label">Email</label><input id="email" name="email" type="email" class="field" required maxlength="100" autocomplete="email"></div>
      <button type="submit" class="btn btn-primary btn-block">${ic("mail")}Pošalji kod</button>
      <button type="button" class="btn btn-ghost btn-sm" data-a="nazad">${ic("arrow-left")}Nazad na prijavu</button>
    </form></div>`;
  return `<div class="card pad auth"><form class="stack" data-form="nova">
    <p class="small">Ako nalog sa adresom <strong>${esc(zaborav.email)}</strong> postoji, poslali smo kod. Važi 10 minuta; ako ga ne vidiš, pogledaj i Spam.</p>
    <div><label for="kod" class="label">Kod iz emaila</label>
      <input id="kod" name="kod" class="field mono" required inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" placeholder="123456"></div>
    <div><label for="password" class="label">Nova lozinka</label><input id="password" name="password" type="password" class="field" required minlength="8" maxlength="200" autocomplete="new-password">
      <p class="muted xs mt-4">Najmanje 8 znakova. Posle čuvanja odjavljuješ se sa drugih uređaja.</p></div>
    <button type="submit" class="btn btn-primary btn-block">${ic("key-round")}Sačuvaj novu lozinku</button>
    <div class="row-between">
      <button type="button" class="btn btn-ghost btn-sm" data-a="nazad">${ic("arrow-left")}Nazad</button>
      <button type="button" class="btn btn-ghost btn-sm" data-a="zaborav-ponovo">${ic("rotate-ccw")}Pošalji kod ponovo</button>
    </div>
  </form></div>`;
}

async function render() {
  const naslov = me ? "Moj nalog" : zaborav ? "Nova lozinka" : kodZa ? "Potvrdi email" : tab === "registracija" ? "Napravi nalog" : "Prijavi se";
  app.innerHTML = `<p class="eye">Nalog</p><h1 class="page-title mt-4 mb-12">${naslov}</h1>${me ? profile() : zaborav ? zaboravForm() : kodZa ? codeForm() : loginForm()}`;
  (app.querySelector("#kod") ?? (zaborav ? app.querySelector("#email") : null))?.focus();
}

app.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.tab) {
    tab = b.dataset.tab;
    return refresh();
  }
  if (b.dataset.a === "logout") return logout();
  if (b.dataset.a === "dokaz") return openVerification();
  if (b.dataset.a === "nazad") {
    kodZa = null;
    zaborav = null;
    return refresh();
  }
  if (b.dataset.a === "zaboravio") {
    zaborav = { korak: "email" };
    return refresh();
  }
  if (b.dataset.a === "zaborav-ponovo") {
    try {
      await api("/auth/zaboravljena-lozinka", { method: "POST", body: { email: zaborav.email } });
      flash("Novi kod je poslat");
    } catch (err) {
      flash(err.message, true);
    }
    return;
  }
  if (b.dataset.a === "ponovo") {
    try {
      await api("/auth/kod-ponovo", { method: "POST", body: { email: kodZa } });
      flash("Novi kod je poslat");
    } catch (err) {
      flash(err.message, true);
    }
    return;
  }
  if (b.dataset.a === "delete" && confirm("Sigurno brišeš nalog? Brišu se i tvoji signali, mentorstva i ocene.")) {
    await act(() => api("/auth/ja", { method: "DELETE" }));
    localStorage.removeItem(TOKEN_KEY);
    location.href = "/";
  }
});

app.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const data = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, k === "password" ? v : v.trim() || null]));
  if (data.godine) data.godine = Number(data.godine);
  // grad samo sa spiska; škola se poravna na naziv sa spiska ako postoji, inače ostaje kako je upisana
  if (data.grad) {
    data.grad = saSpiska(GRADOVI, data.grad);
    if (!data.grad) {
      const polje = form.querySelector("#grad");
      polje.setCustomValidity("Izaberi grad sa spiska (počni da kucaš, npr. „Be“).");
      return polje.reportValidity();
    }
  }
  if (data.skola) data.skola = saSpiska(SKOLE, data.skola) ?? data.skola;
  if (data.prezime) {
    data.ime = `${data.ime} ${data.prezime}`;
    delete data.prezime;
  }
  const btn = form.querySelector('[type="submit"]');
  btn.disabled = true;
  try {
    const f = form.dataset.form;
    if (f === "profil") {
      me = await api("/auth/ja", { method: "PATCH", body: data });
      flash("Sačuvano");
      return refresh();
    }
    if (f === "zaboravio") {
      const r = await api("/auth/zaboravljena-lozinka", { method: "POST", body: { email: data.email } });
      zaborav = { korak: "kod", email: r.email };
      return refresh();
    }
    if (f === "nova") {
      const res = await api("/auth/nova-lozinka", { method: "POST", body: { email: zaborav.email, kod: data.kod, password: data.password } });
      setSession(res);
      zaborav = null;
      flash("Nova lozinka je sačuvana");
      return afterLogin();
    }
    const path = { registracija: "/auth/registracija", prijava: "/auth/prijava", kod: "/auth/potvrdi" }[f];
    const res = await api(path, { method: "POST", body: f === "kod" ? { email: kodZa, kod: data.kod } : data });
    if (res.token) {
      setSession(res);
      return afterLogin();
    }
    kodZa = res.email; // nalog još nije potvrđen: kod je poslat na email
    return refresh();
  } catch (err) {
    flash(err.message, true); // polja ostaju popunjena
  }
  btn.disabled = false;
});

start(render);

// ---------- Padajući meni za grad i školu ----------
function zatvoriPredloge(input) {
  const ul = document.getElementById(input.getAttribute("aria-controls"));
  ul.hidden = true;
  ul.innerHTML = "";
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
}

function pokaziPredloge(input) {
  const ul = document.getElementById(input.getAttribute("aria-controls"));
  const skola = input.dataset.predlog === "skola";
  const lista = predlozi(skola ? SKOLE : GRADOVI, input.value, skola);
  if (!lista.length) return zatvoriPredloge(input);
  ul.innerHTML = lista.map((x, i) => `<li id="${ul.id}-${i}" role="option" aria-selected="false">${esc(x)}</li>`).join("");
  ul.hidden = false;
  input.setAttribute("aria-expanded", "true");
  input.removeAttribute("aria-activedescendant");
}

function izaberiPredlog(input, li) {
  input.value = li.textContent;
  input.setCustomValidity("");
  zatvoriPredloge(input);
}

app.addEventListener("input", (e) => {
  if (!e.target.dataset.predlog) return;
  e.target.setCustomValidity("");
  pokaziPredloge(e.target);
});

app.addEventListener("keydown", (e) => {
  const input = e.target;
  if (!input.dataset?.predlog) return;
  const ul = document.getElementById(input.getAttribute("aria-controls"));
  const opcije = [...ul.children];
  if (e.key === "Escape" && !ul.hidden) {
    e.preventDefault();
    return zatvoriPredloge(input);
  }
  if (!opcije.length) return;
  const i = opcije.findIndex((li) => li.getAttribute("aria-selected") === "true");
  if (e.key === "Enter" && i >= 0) {
    e.preventDefault(); // Enter bira predlog umesto da pošalje formu
    return izaberiPredlog(input, opcije[i]);
  }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const n = (i + (e.key === "ArrowDown" ? 1 : -1) + opcije.length + (i < 0 && e.key === "ArrowUp" ? 1 : 0)) % opcije.length;
  opcije.forEach((li, j) => li.setAttribute("aria-selected", String(j === n)));
  input.setAttribute("aria-activedescendant", opcije[n].id);
  opcije[n].scrollIntoView({ block: "nearest" });
});

// pointerdown + preventDefault: klik na predlog ne skida fokus sa polja pre izbora
app.addEventListener("pointerdown", (e) => {
  const li = e.target.closest(".predlozi li");
  if (!li) return;
  e.preventDefault();
  izaberiPredlog(li.closest(".predlog-wrap").querySelector("input"), li);
});

app.addEventListener("focusout", (e) => {
  if (e.target.dataset?.predlog) zatvoriPredloge(e.target);
});
