// Prijava, registracija i moj nalog.

const app = document.getElementById("app");
let tab = new URLSearchParams(location.search).get("tab") === "registracija" ? "registracija" : "prijava";
let kodZa = null; // email na koji je poslat kod za potvrdu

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

// Posle prijave: pošalji anketu popunjenu pre prijave (ako je ima) i idi na tablu.
async function afterLogin() {
  const pending = sessionStorage.getItem("mentorstvo2-anketa");
  if (pending) {
    const a = JSON.parse(pending);
    // veštine koje već predaješ ostaju (anketa zamenjuje sve veštine)
    a.vestine.push(...me.vestine.filter((v) => v.uloga === "predaje").map((v) => ({ oblast: v.oblast.slug, uloga: "predaje", nivo: v.nivo, teme: v.teme })));
    me = await api("/anketa", { method: "PUT", body: a });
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
        ${tab === "registracija" ? `<p class="muted xs mt-4">Najmanje 8 znakova.</p>` : ""}</div>
      ${tab === "registracija" ? `<div class="grid-2">
        <div><label for="grad" class="label">Grad (opciono)</label><input id="grad" name="grad" class="field" maxlength="80"></div>
        <div><label for="skola" class="label">Škola / fakultet (opciono)</label><input id="skola" name="skola" class="field" maxlength="160"></div>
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
          <div><label for="grad" class="label">Grad</label><input id="grad" name="grad" class="field" maxlength="80" value="${esc(me.grad)}"></div>
          <div><label for="skola" class="label">Škola / fakultet</label><input id="skola" name="skola" class="field" maxlength="160" value="${esc(me.skola)}"></div>
        </div>
        <div><label for="kontakt" class="label">Kontakt za mentorstvo</label><input id="kontakt" name="kontakt" class="field" maxlength="160" value="${esc(me.kontakt)}" placeholder="telefon, Discord, Instagram…"></div>
        <button type="submit" class="btn btn-primary">Sačuvaj</button>
      </form>
    </div>
    <div class="card pad">
      <h2 class="small strong mb-8">Moje oblasti</h2>
      ${v.length ? `<div class="chips">${v.map((x) => `${catBadge(x.oblast.slug)}<span class="tag">${{ zna: "znam", uci: "učim", predaje: "predajem" }[x.uloga] ?? x.uloga} · ${levelLabel(x.nivo)}${x.uloga === "predaje" ? ` · ${{ potvrdjena: "potvrđeno", ceka: "na proveri", odbijena: "odbijeno", nema: "nije potvrđeno" }[x.verifikacija]}` : ""}</span>`).join("")}</div>` : `<p class="muted small">Još nemaš oblasti.</p>`}
      <a href="/anketa" class="btn btn-outline mt-16">${ic("list-checks")}${me.profil ? "Ponovo popuni anketu" : "Popuni anketu"}</a>
    </div>
    <div class="row-actions">
      <button type="button" class="btn btn-outline" data-a="logout">${ic("log-out")}Odjavi se</button>
      <button type="button" class="btn btn-ghost" data-a="delete">${ic("trash-2")}Obriši nalog</button>
    </div>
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

async function render() {
  const naslov = me ? "Moj nalog" : kodZa ? "Potvrdi email" : tab === "registracija" ? "Napravi nalog" : "Prijavi se";
  app.innerHTML = `<p class="eye">Nalog</p><h1 class="page-title mt-4 mb-12">${naslov}</h1>${me ? profile() : kodZa ? codeForm() : loginForm()}`;
  app.querySelector("#kod")?.focus();
}

app.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.tab) {
    tab = b.dataset.tab;
    return refresh();
  }
  if (b.dataset.a === "logout") return logout();
  if (b.dataset.a === "nazad") {
    kodZa = null;
    return refresh();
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
