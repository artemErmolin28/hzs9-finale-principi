// Admin panel: pregled, korisnici (ban, uloge), prijave, sertifikati, dnevnik. Vide ga moderatori i admini.

const app = document.getElementById("app");
const TABS = [
  ["pregled", "Pregled", "layout-dashboard"],
  ["korisnici", "Korisnici", "users"],
  ["prijave", "Prijave", "flag"],
  ["sertifikati", "Dokazi znanja", "file-check-2"],
  ["dnevnik", "Dnevnik", "scroll-text"],
];
let tab = TABS.some(([t]) => t === location.hash.slice(1)) ? location.hash.slice(1) : "pregled";
let pretraga = "";
let samoBanovani = false;

const kratkoVreme = (iso) => new Date(iso).toLocaleString("sr-Latn-RS", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const banDo = (k) => (new Date(k.banovan_do).getFullYear() >= 9999 ? "trajno" : "do " + new Date(k.banovan_do).toLocaleDateString("sr-Latn-RS"));
const AKCIJE = { ban: "Ban", skinut_ban: "Skinut ban", uloga: "Promena uloge", obrisan_nalog: "Obrisan nalog", odbacena_prijava: "Odbačena prijava", sertifikat: "Dokaz znanja", uklonjen_signal: "Uklonjen signal", otkazana_radionica: "Otkazana radionica", uklonjen_kurs: "Uklonjen kurs", uklonjen_iz_arhive: "Uklonjeno iz arhive" };

// Šta trenutni moderator sme da radi ovom korisniku (isto pravilo kao na serveru).
const smeDa = (k) => k.id !== me.id && k.uloga !== "admin" && (k.uloga !== "moderator" || me.uloga === "admin");

function korisnikRed(k) {
  const akcije = !smeDa(k)
    ? `<span class="muted xs">—</span>`
    : `<div class="row-actions">
        ${k.banovan
          ? `<button type="button" class="btn btn-outline btn-sm" data-unban="${k.id}">${ic("lock-open")}Skini ban</button>`
          : `<button type="button" class="btn btn-outline btn-sm" data-ban="${k.id}" data-ime="${esc(k.ime)}">${ic("ban")}Ban</button>`}
        ${me.uloga === "admin"
          ? `<select class="field field-sm" data-set-uloga="${k.id}" aria-label="Uloga za ${esc(k.ime)}">
              ${["korisnik", "moderator"].map((u) => `<option value="${u}" ${k.uloga === u ? "selected" : ""}>${ULOGE[u]}</option>`).join("")}
            </select>
            <button type="button" class="btn btn-ghost btn-icon" data-obrisi="${k.id}" data-ime="${esc(k.ime)}" aria-label="Obriši nalog ${esc(k.ime)}" title="Obriši nalog">${ic("trash-2")}</button>`
          : ""}
      </div>`;
  return `<tr>
    <td><strong>${esc(k.ime)}</strong>${k.godine ? `<span class="muted xs">, ${k.godine} god.</span>` : ""}<br><span class="muted xs">${esc(k.email)}</span></td>
    <td class="mono xs">${esc(k.anon_code)}</td>
    <td>${ulogaBadge(k.uloga)}${k.banovan ? `<br><span class="ban-tag mt-4" title="${esc(k.ban_razlog)}">${ic("ban")}Banovan ${banDo(k)}</span>` : ""}</td>
    <td class="xs">${k.poeni} poena${k.broj_prijava ? `<br><span class="muted">${k.broj_prijava} prijava</span>` : ""}</td>
    <td class="xs muted">${new Date(k.created_at).toLocaleDateString("sr-Latn-RS")}</td>
    <td>${akcije}</td>
  </tr>`;
}

async function pregled() {
  const s = await api("/admin/statistika");
  const polja = [
    ["Korisnika", s.korisnika], ["Mentora", s.mentora], ["Aktivnih mentorstava", s.aktivnih_mentorstava], ["Otvorenih signala", s.otvorenih_signala],
    ["Radionica", s.radionica], ["Ocena", s.ocena], ["Otvorenih prijava", s.otvorenih_prijava], ["Dokaza na proveri", s.sertifikata_na_proveri], ["Banovanih", s.banovanih],
  ];
  const hitno = [
    ["prijave", "Otvorene prijave", s.otvorenih_prijava, "flag"],
    ["sertifikati", "Dokazi na proveri", s.sertifikata_na_proveri, "file-check-2"],
  ];
  return `<div class="admin-todo">${hitno.map(([t, l, v, i]) => `<button type="button" class="admin-todo-item ${v ? "hot" : ""}" data-tab="${t}">
      ${ic(i)}<span><strong>${v}</strong>${l}</span>${v ? ic("arrow-right") : `<span class="xs muted">sve rešeno</span>`}
    </button>`).join("")}</div>
    <dl class="admin-stats mt-16">${polja.filter(([l]) => !["Otvorenih prijava", "Dokaza na proveri"].includes(l)).map(([l, v]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
}

async function korisnici() {
  const q = new URLSearchParams({ q: pretraga, ...(samoBanovani && { samo_banovani: "true" }) });
  const lista = await api("/admin/korisnici?" + q);
  return `<form class="row-actions mb-12" data-form="trazi">
      <input type="search" class="field" name="q" placeholder="Ime, email ili šifra" value="${esc(pretraga)}" aria-label="Pretraga korisnika">
      <label class="small icon-text"><input type="checkbox" name="ban" ${samoBanovani ? "checked" : ""}> Samo banovani</label>
      <button type="submit" class="btn btn-outline btn-sm">${ic("search")}Traži</button>
    </form>
    ${lista.length
      ? `<div class="table-wrap"><table class="admin-table">
          <thead><tr><th>Korisnik</th><th>Šifra</th><th>Status</th><th>Aktivnost</th><th>Od</th><th>Akcije</th></tr></thead>
          <tbody>${lista.map(korisnikRed).join("")}</tbody>
        </table></div>`
      : `<p class="muted small">Nema korisnika.</p>`}`;
}

async function prijave() {
  const lista = await api("/admin/prijave");
  if (!lista.length) return `<p class="muted small">Nema otvorenih prijava.</p>`;
  return `<ul class="stack">${lista.map((p) => `<li class="card pad stack-sm">
      <div class="row-between"><strong>${esc(p.korisnik.ime)} <span class="mono xs muted">${esc(p.korisnik.anon_code)}</span></strong><span class="muted xs">${kratkoVreme(p.created_at)}</span></div>
      <p class="small">${esc(p.razlog)}</p>
      ${p.dokaz ? `<blockquote class="dokaz small"><span class="muted xs block">Prijavljena poruka</span>${esc(p.dokaz)}</blockquote>` : ""}
      <p class="muted xs">${p.gde ? `Gde: ${esc(p.gde)} · ` : ""}Prijavio: ${esc(p.prijavio_code ?? "obrisan nalog")} · Ukupno prijava: ${p.korisnik.broj_prijava}</p>
      <div class="row-actions">
        <button type="button" class="btn btn-outline btn-sm" data-odbaci="${p.id}">${ic("x")}Odbaci</button>
        ${smeDa(p.korisnik) && !p.korisnik.banovan ? `<button type="button" class="btn btn-primary btn-sm" data-ban="${p.korisnik.id}" data-ime="${esc(p.korisnik.ime)}" data-razlog="${esc(p.razlog)}">${ic("ban")}Banuj</button>` : ""}
      </div>
    </li>`).join("")}</ul>`;
}

async function sertifikati() {
  const lista = await api("/admin/verifikacije");
  if (!lista.length) return `<div class="card empty">${ic("circle-check", "icon-lg c-success")}
    <p class="strong mt-8">Sve je pregledano</p>
    <p class="muted small mt-4 measure center-x">Kad mentor pošalje GitHub, portfolio ili sertifikat kao dokaz znanja, pojaviće se ovde. Otvoriš link, upišeš poene i odobriš ili odbiješ.</p></div>`;
  const VRSTE = { github: "GitHub", portfolio: "Portfolio", sertifikat: "Sertifikat", link: "Link" };
  return `<ul class="stack-sm">${lista.map((v) => `<li class="card pad row-between">
      <span class="small">${catBadge(v.oblast.slug)} <span class="tag">${VRSTE[v.vrsta] ?? "Link"}</span> <strong>${esc(v.ime)}</strong> <span class="mono xs muted">${esc(v.anon_code)}</span><br>
        ${/^https?:\/\//.test(v.dokaz) ? `<a href="${esc(v.dokaz)}" target="_blank" rel="noopener noreferrer">${esc(v.dokaz)}</a>` : esc(v.dokaz)}</span>
      <span class="row-actions">
        <label class="xs muted icon-text">Poeni <input type="number" class="field field-sm poeni-polje" min="0" max="500" step="5" value="50" data-poeni="${v.id}" aria-label="Poeni za odobren dokaz"></label>
        <button type="button" class="btn btn-outline btn-sm" data-sert="${v.id}" data-ok="0">Odbij</button>
        <button type="button" class="btn btn-primary btn-sm" data-sert="${v.id}" data-ok="1">Odobri</button>
      </span>
    </li>`).join("")}</ul>`;
}

async function dnevnik() {
  const lista = await api("/admin/dnevnik");
  if (!lista.length) return `<p class="muted small">Dnevnik je prazan.</p>`;
  return `<div>${lista.map((a) => `<div class="log-row">
      <span class="muted xs">${kratkoVreme(a.created_at)}</span>
      <span class="small"><strong>${esc(AKCIJE[a.akcija] ?? a.akcija)}</strong>${a.korisnik ? ` — ${esc(a.korisnik)}` : ""}${a.opis ? `: ${esc(a.opis)}` : ""}<br><span class="muted xs">uradio/la ${esc(a.moderator)}</span></span>
    </div>`).join("")}</div>`;
}

async function render() {
  if (!me) {
    app.innerHTML = loginNeeded("admin panel");
    return;
  }
  if (!je_mod()) {
    app.innerHTML = `<div class="card empty"><p class="strong">Admin panel je samo za moderatore i admine.</p><p class="muted small mt-4">Tvoj status: ${ulogaBadge(me.uloga)}</p></div>`;
    return;
  }
  const sadrzaj = await { pregled, korisnici, prijave, sertifikati, dnevnik }[tab]();
  app.innerHTML = `<div class="stack-lg">
    <div class="page-head">
      <div><p class="eye">Upravljanje</p><h1 class="page-title mt-4 icon-text">Admin panel ${ulogaBadge(me.uloga)}</h1></div>
    </div>
    <div class="tabs" role="tablist">${TABS.map(([t, l, i]) => `<button type="button" role="tab" class="tab ${tab === t ? "on" : ""}" aria-selected="${tab === t}" data-tab="${t}">${ic(i)}${l}</button>`).join("")}</div>
    <section role="tabpanel">${sadrzaj}</section>
  </div>`;
}

function openBan(id, ime, razlog = "") {
  const m = openModal({ title: `Ban: ${ime}`, description: "Korisnik se odmah odjavljuje. Njegovi mentori, signali i radionice se ne vide dok traje ban." });
  m.body.innerHTML = `<form class="stack">
    <div><label for="ban-dana" class="label">Trajanje</label>
      <select id="ban-dana" class="field">
        ${[["1", "1 dan"], ["3", "3 dana"], ["7", "7 dana"], ["30", "30 dana"], ["365", "godinu dana"], ["", "Trajno"]].map(([v, l]) => `<option value="${v}" ${v === "7" ? "selected" : ""}>${l}</option>`).join("")}
      </select></div>
    <div><label for="ban-razlog" class="label">Razlog (vidi ga korisnik pri prijavi)</label>
      <textarea id="ban-razlog" rows="3" class="field" required minlength="3" maxlength="300">${esc(razlog)}</textarea></div>
    <div class="modal-actions">
      <button type="button" class="btn btn-outline" data-a="close">Odustani</button>
      <button type="submit" class="btn btn-primary">${ic("ban")}Banuj</button>
    </div>
  </form>`;
  m.draw();
  m.body.querySelector('[data-a="close"]').onclick = () => m.close();
  m.body.querySelector("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const dana = m.body.querySelector("#ban-dana").value;
    try {
      await api(`/admin/korisnici/${id}/ban`, { method: "POST", body: { dana: dana ? Number(dana) : null, razlog: m.body.querySelector("#ban-razlog").value.trim() } });
      flash(`${ime} je banovan/a`);
      m.close();
      refresh();
    } catch (err) {
      flash(err.message, true);
    }
  });
}

app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.tab) {
    tab = d.tab;
    history.replaceState(null, "", "#" + tab);
    return refresh();
  }
  if (d.ban) return openBan(d.ban, d.ime, d.razlog);
  if (d.unban) return act(() => api(`/admin/korisnici/${d.unban}/ban`, { method: "DELETE" }), "Ban je skinut");
  if (d.odbaci) return act(() => api(`/admin/prijave/${d.odbaci}/odbaci`, { method: "POST" }), "Prijava je odbačena");
  if (d.sert) {
    const poeni = Math.max(0, Math.min(500, Math.round(Number(app.querySelector(`[data-poeni="${d.sert}"]`)?.value) || 0)));
    return act(() => api(`/admin/verifikacije/${d.sert}`, { method: "POST", body: { potvrdi: d.ok === "1", poeni } }),
      d.ok === "1" ? `Dokaz je odobren (+${poeni} poena)` : "Dokaz je odbijen");
  }
  if (d.obrisi && confirm(`Trajno obrisati nalog ${d.ime}? Brišu se i njegovi signali, mentorstva i ocene.`))
    return act(() => api(`/admin/korisnici/${d.obrisi}`, { method: "DELETE" }), "Nalog je obrisan");
});

app.addEventListener("change", (e) => {
  const u = e.target.dataset.setUloga;
  if (u) act(() => api(`/admin/korisnici/${u}/uloga`, { method: "PUT", body: { uloga: e.target.value } }), "Uloga je promenjena");
});

app.addEventListener("submit", (e) => {
  if (e.target.dataset.form !== "trazi") return;
  e.preventDefault();
  pretraga = e.target.q.value.trim();
  samoBanovani = e.target.ban.checked;
  refresh();
});

start(render);
