// Grupe: lista radionica; učenik se prijavljuje i ocenjuje, mentor zakazuje svoje.

const app = document.getElementById("app");

const mentorName = (w) => (w.own ? "Ti" : `Mentor #${w.mentorId}`);

function workshopCard(w) {
  const joined = state.joined.includes(w.id);
  const attended = state.attended.includes(w.id);
  const rated = state.ratings.some((r) => r.workshopId === w.id);
  const full = w.taken >= w.capacity;
  let actions;
  if (w.own)
    actions = state.doneWorkshops.includes(w.id)
      ? `<p class="ok-box ok-strong icon-text">${ic("check")}Održana · +${w.taken * POENI.radionicaPoUceniku} poena</p>`
      : `<p class="muted small">Prijavljenih učenika: ${w.taken}</p>
         <button type="button" class="btn btn-primary btn-block" data-wdone="${w.id}">${ic("calendar-check")}Radionica je održana</button>`;
  else if (rated) actions = `<p class="info-box">Radionicu si ocenio. Hvala!</p>`;
  else if (attended) actions = `<button type="button" class="btn btn-primary btn-block" data-rate="${w.id}">${ic("star")}Oceni mentora radionice</button>`;
  else if (joined)
    actions = `<p class="ok-box ok-strong icon-text">${ic("check")}Mesto ti je rezervisano</p>
      <div class="card-btns">
        <button type="button" class="btn btn-outline" data-leave="${w.id}">Odjavi se</button>
        <button type="button" class="btn btn-primary" data-attend="${w.id}">${ic("calendar-check")}Bio/la sam</button>
      </div>`;
  else actions = `<button type="button" class="btn btn-primary btn-block" data-join="${w.id}" ${full ? "disabled" : ""}>${full ? "Popunjeno" : "Pridruži se grupi"}</button>`;

  const mentor = MENTORS.find((m) => m.id === w.mentorId);
  return `<article class="card item ${w.own ? "own" : ""}">
    <div class="row-between">
      ${catBadge(w.category)}
      <span class="stat">${ic("users", "muted")}${w.taken}/${w.capacity} mesta</span>
    </div>
    <h2 class="h-lg mt-12">${esc(w.title)}</h2>
    <p class="muted small mt-4">${esc(w.composition)}</p>
    <dl class="meta">
      <div class="icon-text">${ic("presentation", "muted")}<dt class="sr-only">Mentor</dt><dd>${mentorName(w)}${mentor ? ` · ${mentorStats(mentor).level}` : ""}</dd></div>
      <div class="icon-text">${ic("calendar", "muted")}<dt class="sr-only">Termin</dt><dd class="mono xs">${esc(w.date)}</dd></div>
    </dl>
    <div class="item-foot stack-sm" aria-live="polite">${actions}</div>
  </article>`;
}

function render() {
  app.innerHTML = `<div class="stack-lg">
    <div class="page-head">
      <div>
        ${label("Grupe po nivou i stilu učenja", "users")}
        <h1 class="page-title mt-8">Grupne radionice</h1>
        <p class="muted small mt-4 measure">Četiri do šest učenika sličnog nivoa i stila učenja, jedan mentor, jedan termin.</p>
      </div>
      ${state.mode === "mentor" ? `<button type="button" class="btn btn-primary" data-a="new">${ic("plus")}Zakaži grupnu radionicu</button>` : ""}
    </div>
    <ul class="cards cards-2">${state.workshops.map((w) => `<li>${workshopCard(w)}</li>`).join("")}</ul>
  </div>`;
}

function openWorkshopForm() {
  const m = openModal({ title: "Zakaži grupnu radionicu", description: "Radionica se dodaje na vrh liste.", onClose: refresh });
  const opts = (list, sel) => list.map(([v, l]) => `<option value="${v}" ${v === sel ? "selected" : ""}>${l}</option>`).join("");
  m.body.innerHTML = `<form class="stack">
    <div><label for="w-title" class="label">Naziv radionice</label>
      <input id="w-title" required maxlength="120" class="field" placeholder="npr. Uvod u Python kroz male igre"></div>
    <div class="grid-2">
      <div><label for="w-cat" class="label">Kategorija</label><select id="w-cat" class="field">${opts(CATEGORIES.map((c) => [c.id, c.label]), "it")}</select></div>
      <div><label for="w-cap" class="label">Broj mesta</label><select id="w-cap" class="field">${opts([["4", "4"], ["5", "5"], ["6", "6"]], "6")}</select></div>
      <div><label for="w-level" class="label">Nivo grupe</label><select id="w-level" class="field">${opts(LEVELS.map((l) => [l.id, l.label]), "pocetnik")}</select></div>
      <div><label for="w-style" class="label">Stil rada</label><select id="w-style" class="field">${opts(STYLES.map((s) => [s.id, s.label]), "prakticni")}</select></div>
    </div>
    <div><label for="w-when" class="label">Termin</label><input id="w-when" type="datetime-local" required class="field"></div>
    <button type="submit" class="btn btn-primary btn-block">Dodaj radionicu</button>
  </form>`;
  m.draw();

  m.body.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = (id) => m.body.querySelector("#" + id).value;
    const title = v("w-title").trim();
    if (!title) return;
    const capacity = Number(v("w-cap"));
    const date = new Date(v("w-when"));
    const formatted = Number.isNaN(date.getTime())
      ? "Termin po dogovoru"
      : date.toLocaleString("sr-Latn-RS", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    state.nextId += 1;
    state.workshops.unshift({
      id: state.nextId,
      title,
      category: v("w-cat"),
      composition: `Do ${capacity} učenika • ${levelLabel(v("w-level"))} nivo • ${styleLabel(v("w-style"))}`,
      taken: 0,
      capacity,
      date: formatted,
      own: true,
    });
    save();
    m.close();
  });
}

app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.a === "new") return openWorkshopForm();
  if (d.rate) {
    const w = state.workshops.find((x) => x.id === Number(d.rate));
    return openRating({ title: w.title, subtitle: `grupna radionica · Mentor #${w.mentorId}`, mentorId: w.mentorId, workshopId: w.id });
  }
  const id = Number(d.join || d.leave || d.attend || d.wdone);
  const w = state.workshops.find((x) => x.id === id);
  if (!w) return;
  if (d.join && !state.joined.includes(id) && w.taken < w.capacity) {
    w.taken += 1;
    state.joined.push(id);
  }
  if (d.leave && state.joined.includes(id)) {
    w.taken -= 1;
    state.joined = state.joined.filter((x) => x !== id);
  }
  if (d.attend && state.joined.includes(id) && !state.attended.includes(id)) state.attended.push(id);
  if (d.wdone && w.own && !state.doneWorkshops.includes(id)) state.doneWorkshops.push(id);
  save();
  refresh();
});

start(render);
