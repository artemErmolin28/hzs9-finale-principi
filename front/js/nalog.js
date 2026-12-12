// Prijava, registracija i moj nalog.

const app = document.getElementById("app");
let tab = new URLSearchParams(location.search).get("tab") === "registracija" ? "registracija" : "prijava";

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
  location.href = "istrazi.html";
}

function loginForm() {
  return `<div class="card pad auth">
    <div class="tabs" role="tablist">
      <button type="button" role="tab" class="tab ${tab === "prijava" ? "on" : ""}" aria-selected="${tab === "prijava"}" data-tab="prijava">${ic("log-in")}Prijava</button>
      <button type="button" role="tab" class="tab ${tab === "registracija" ? "on" : ""}" aria-selected="${tab === "registracija"}" data-tab="registracija">${ic("user-plus")}Registracija</button>
    </div>
    <form class="stack mt-16" data-form="${tab}">
      ${tab === "registracija" ? `<div><label for="ime" class="label">Ime i prezime</label><input id="ime" name="ime" class="field" required minlength="2" maxlength="100" autocomplete="name"></div>` : ""}
      <div><label for="email" class="label">Email</label><input id="email" name="email" type="email" class="field" required maxlength="100" autocomplete="email"></div>
      <div><label for="password" class="label">Lozinka</label><input id="password" name="password" type="password" class="field" required ${tab === "registracija" ? 'minlength="8"' : ""} maxlength="200" autocomplete="${tab === "registracija" ? "new-password" : "current-password"}">
        ${tab === "registracija" ? `<p class="muted xs mt-4">Najmanje 8 znakova.</p>` : ""}</div>
      ${tab === "registracija" ? `<div class="grid-2">
        <div><label for="grad" class="label">Grad (opciono)</label><input id="grad" name="grad" class="field" maxlength="80"></div>
        <div><label for="skola" class="label">Škola / fakultet (opciono)</label><input id="skola" name="skola" class="field" maxlength="160"></div>
      </div>
      <div><label for="kontakt" class="label">Kontakt za mentorstvo (opciono)</label><input id="kontakt" name="kontakt" class="field" maxlength="160" placeholder="telefon, Discord, Instagram…">
        <p class="muted xs mt-4">Ime, škola, grad i kontakt vidi samo druga strana, i to tek kad oboje prihvatite mentorstvo.</p></div>` : ""}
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
        <div class="who-text"><h2 class="h-lg">${esc(me.ime)}</h2><p class="muted xs">Tvoja javna šifra: <strong class="mono">${esc(me.anon_code)}</strong> — drugi vide samo nju dok ne prihvatite mentorstvo.</p></div>
      </div>
      <form class="stack" data-form="profil">
        <div class="grid-2">
          <div><label for="ime" class="label">Ime i prezime</label><input id="ime" name="ime" class="field" required minlength="2" maxlength="100" value="${esc(me.ime)}"></div>
          <div><label class="label">Email</label><input class="field" value="${esc(me.email)}" disabled></div>
          <div><label for="grad" class="label">Grad</label><input id="grad" name="grad" class="field" maxlength="80" value="${esc(me.grad)}"></div>
          <div><label for="skola" class="label">Škola / fakultet</label><input id="skola" name="skola" class="field" maxlength="160" value="${esc(me.skola)}"></div>
        </div>
        <div><label for="kontakt" class="label">Kontakt za mentorstvo</label><input id="kontakt" name="kontakt" class="field" maxlength="160" value="${esc(me.kontakt)}" placeholder="telefon, Discord, Instagram…"></div>
        <button type="submit" class="btn btn-primary">Sačuvaj</button>
      </form>
    </div>
    <div class="card pad">
      <h2 class="small strong mb-8">Moje oblasti</h2>
      ${v.length ? `<div class="chips">${v.map((x) => `${catBadge(x.oblast.slug)}<span class="tag">${x.uloga === "uci" ? "učim" : "predajem"} · ${levelLabel(x.nivo)}${x.uloga === "predaje" ? ` · ${{ potvrdjena: "potvrđeno", ceka: "na proveri", odbijena: "odbijeno", nema: "nije potvrđeno" }[x.verifikacija]}` : ""}</span>`).join("")}</div>` : `<p class="muted small">Još nemaš oblasti.</p>`}
      <a href="anketa.html" class="btn btn-outline mt-16">${ic("list-checks")}${me.profil ? "Ponovo popuni anketu" : "Popuni anketu"}</a>
    </div>
    <div class="row-actions">
      <button type="button" class="btn btn-outline" data-a="logout">${ic("log-out")}Odjavi se</button>
      <button type="button" class="btn btn-ghost" data-a="delete">${ic("trash-2")}Obriši nalog</button>
    </div>
  </div>`;
}

async function render() {
  app.innerHTML = `<p class="eye">Nalog</p><h1 class="page-title mt-4 mb-12">${me ? "Moj nalog" : tab === "registracija" ? "Napravi nalog" : "Prijavi se"}</h1>${me ? profile() : loginForm()}`;
}

app.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.tab) {
    tab = b.dataset.tab;
    return refresh();
  }
  if (b.dataset.a === "logout") return logout();
  if (b.dataset.a === "delete" && confirm("Sigurno brišeš nalog? Brišu se i tvoji signali, mentorstva i ocene.")) {
    await act(() => api("/auth/ja", { method: "DELETE" }));
    localStorage.removeItem(TOKEN_KEY);
    location.href = "index.html";
  }
});

app.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const data = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, k === "password" ? v : v.trim() || null]));
  const btn = form.querySelector('[type="submit"]');
  btn.disabled = true;
  try {
    if (form.dataset.form === "profil") {
      me = await api("/auth/ja", { method: "PATCH", body: data });
      flash("Sačuvano");
    } else {
      setSession(await api(form.dataset.form === "registracija" ? "/auth/registracija" : "/auth/prijava", { method: "POST", body: data }));
      return afterLogin();
    }
  } catch (err) {
    flash(err.message, true);
  }
  btn.disabled = false;
  refresh();
});

start(render);
