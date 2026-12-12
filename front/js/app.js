// Zajedničko za sve strane: stanje aplikacije, poeni mentora, mali HTML pomoćnici, navigacija i prozori.

// ---------- Stanje ----------
// shortcut: stanje živi u localStorage (samo ovaj browser); kad stigne back/ prebaciti na API.
const KEY = "mentorstvo2-v2";
const FRESH = () => ({
  mode: "ucenik",
  profile: null,
  skipped: [],
  requests: {}, // mentorId → pending | accepted | done | rated
  ratings: [], // ocene koje si ti dao: { mentorId, workshopId?, stars, praise, comment, date }
  signals: SIGNALS,
  signalStatus: {}, // signalId → accepted | done (tvoje odluke kao mentora)
  workshops: WORKSHOPS,
  joined: [], // radionice na koje si se prijavio
  attended: [], // radionice na kojima si bio
  doneWorkshops: [], // tvoje radionice (kao mentor) označene kao održane
  mentorBadges: [], // { category, kind: "provera" }
  certificates: [], // { category, name, date } — čekaju proveru
  verificationSeen: false,
  verificationPending: false,
  nextId: 1000,
});

let state;
try {
  state = { ...FRESH(), ...JSON.parse(localStorage.getItem(KEY) || "{}") };
} catch {
  state = FRESH();
}
// Zahtev koji je čekao odgovor dok si menjao stranu smatra se prihvaćenim.
for (const id in state.requests) if (state.requests[id] === "pending") state.requests[id] = "accepted";

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

// ---------- Poeni i ocene ----------
const ratingPoints = (r) => POENI.ocena[r.stars] + r.praise.length * POENI.pohvala;

// Mentor iz liste: početni poeni/ocene + sve što si ti dodao (časovi, radionice, ocene).
function mentorStats(m) {
  const mine = state.ratings.filter((r) => r.mentorId === m.id);
  const sessions = ["done", "rated"].includes(state.requests[m.id]) ? 1 : 0;
  const workshopVisits = state.workshops.filter((w) => w.mentorId === m.id && state.attended.includes(w.id)).length;
  const points = m.score + sessions * POENI.sesija + workshopVisits * POENI.radionicaPoUceniku + mine.reduce((s, r) => s + ratingPoints(r), 0);
  const count = m.ratingCount + mine.length;
  const avg = count ? (m.rating * m.ratingCount + mine.reduce((s, r) => s + r.stars, 0)) / count : 0;
  return { points, count, avg, level: nivo(points) };
}

// Ti kao mentor: poeni samo iz onoga što si stvarno uradio u aplikaciji.
function myMentorEvents() {
  const ev = [];
  for (const b of state.mentorBadges) ev.push({ text: `Položena provera znanja — ${getCategory(b.category).label}`, pts: POENI.proveraZnanja });
  for (const s of state.signals) if (state.signalStatus[s.id] === "done") ev.push({ text: `Održan čas — ${s.code}`, pts: POENI.sesija });
  for (const w of state.workshops)
    if (w.own && state.doneWorkshops.includes(w.id)) ev.push({ text: `Održana radionica — ${w.title} (${w.taken} učenika)`, pts: w.taken * POENI.radionicaPoUceniku });
  return ev;
}

// ---------- Osvežavanje strane ----------
let pageRender = () => {};

function refresh() {
  pageRender();
  renderNav();
  lucide.createIcons();
}

// Svaka strana na kraju svog JS-a pozove start(svojaRenderFunkcija).
function start(render) {
  pageRender = render;
  document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  refresh();
  if (state.verificationPending) openVerification();
}

// ---------- Mod Učenik / Mentor ----------
function setMode(mode) {
  state.mode = mode;
  if (mode === "mentor" && !state.verificationSeen) {
    state.verificationSeen = true;
    state.verificationPending = true;
  }
  save();
  const page = location.pathname.split("/").pop();
  // Mod menja table, pa posetioca vodimo na jednu od njih.
  if (page !== "istrazi.html" && page !== "grupe.html") {
    location.href = "istrazi.html";
    return;
  }
  refresh();
  if (state.verificationPending) openVerification();
}

function renderNav() {
  document.querySelectorAll("[data-mode]").forEach((b) => {
    const on = b.dataset.mode === state.mode;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  });
}

// ---------- HTML pomoćnici ----------
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const ic = (name, cls = "") => `<i data-lucide="${name}" class="${cls}" aria-hidden="true"></i>`;

const note = (text, cls = "") => `<p class="note ${cls}">${ic("info")}<span>${text}</span></p>`;

const label = (text, icon = "sparkles") => `<span class="ai-label">${ic(icon)}${text}</span>`;

function catBadge(id) {
  const c = getCategory(id);
  return c ? `<span class="cat-badge">${ic(c.icon, "c-" + c.id)}${c.label}</span>` : "";
}

const verifiedBadge = (kind) => `<span class="verified">${ic(kind === "sertifikat" ? "file-check-2" : "badge-check")}${BADGE_LABEL[kind]}</span>`;

const reasonChips = (reasons) => reasons.map((r) => `<span class="match">${ic("check")}${r}</span>`).join("");

const tagSpan = (t) => `<span class="tag">${esc(t)}</span>`;

const starsText = (n) => "★".repeat(n) + "☆".repeat(5 - n);

// Apstraktni geometrijski avatar iz broja — nikad prava slika.
function geoAvatar(seed, cls = "") {
  const v = seed % 4;
  const shapes = [
    `<circle cx="18" cy="24" r="12" class="f-denim"/><rect x="24" y="12" width="16" height="24" class="f-bg" opacity="0.9"/>`,
    `<polygon points="0,48 24,8 48,48" class="f-denim"/><circle cx="34" cy="14" r="7" class="f-bg"/>`,
    `<rect x="8" y="8" width="20" height="20" class="f-bg" opacity="0.9"/><rect x="20" y="20" width="20" height="20" class="f-denim"/>`,
    `<path d="M0 48 A48 48 0 0 1 48 0 L48 48 Z" class="f-denim"/><circle cx="15" cy="15" r="6" class="f-bg"/>`,
  ][v];
  return `<svg viewBox="0 0 48 48" aria-hidden="true" class="avatar ${cls}"><rect width="48" height="48" class="${seed % 2 === 0 ? "f-primary" : "f-steel"}"/>${shapes}</svg>`;
}

// ---------- Modal (prozor) ----------
function openModal({ title, description, wide = false, onClose }) {
  const d = document.createElement("dialog");
  d.className = "modal" + (wide ? " modal-wide" : "");
  d.innerHTML = `
    <div class="modal-head">
      <div><h2>${esc(title)}</h2><p class="desc">${esc(description)}</p></div>
      <button type="button" class="modal-x" aria-label="Zatvori">${ic("x")}</button>
    </div>
    <div class="modal-body"></div>`;
  document.body.append(d);
  const body = d.querySelector(".modal-body");
  d.querySelector(".modal-x").onclick = () => d.close();
  d.addEventListener("click", (e) => e.target === d && d.close()); // klik van prozora
  d.addEventListener("close", () => {
    d.remove();
    onClose?.();
  });
  d.showModal();
  return { d, body, close: () => d.close(), draw: () => lucide.createIcons() };
}

// ---------- Ocena mentora ----------
// Otvara se samo posle održanog časa ili radionice, i samo jednom po času.
function openRating({ title, subtitle, mentorId, workshopId }) {
  let stars = 0;
  let praise = [];
  let comment = "";
  let sent = null;
  const m = openModal({ title: "Oceni mentora", description: `${title} — ${subtitle}`, onClose: refresh });

  function draw() {
    if (sent) {
      m.body.innerHTML = `
        <div class="stack">
          <div class="ok-box">
            <p class="ok-title">${ic("check")}Ocena je sačuvana</p>
            <p>${starsText(sent.stars)}${sent.praise.length ? ` · ${sent.praise.join(", ")}` : ""}</p>
            <p class="mt-4">Mentor je dobio <strong>${ratingPoints(sent) >= 0 ? "+" : ""}${ratingPoints(sent)} poena</strong> za ovu ocenu.</p>
          </div>
          <button type="button" class="btn btn-primary btn-block" data-a="close">Zatvori</button>
        </div>`;
    } else {
      const preview = stars ? ratingPoints({ stars, praise }) : null;
      m.body.innerHTML = `
        <div class="stack">
          <div>
            <p class="q-label">Koliko ti je mentor pomogao?</p>
            <div class="stars" role="group" aria-label="Ocena od 1 do 5">
              ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn ${n <= stars ? "lit" : ""}" data-star="${n}" aria-label="Ocena ${n} od 5" aria-pressed="${stars === n}">${ic("star")}</button>`).join("")}
            </div>
          </div>
          <div>
            <p class="q-label">Pohvale (opciono)</p>
            <div class="chips">
              ${PRAISE_CHIPS.map((p) => `<button type="button" class="chip ${praise.includes(p) ? "on" : ""}" data-praise="${p}" aria-pressed="${praise.includes(p)}">${p}</button>`).join("")}
            </div>
          </div>
          <div>
            <label for="r-comment" class="label">Komentar (opciono)</label>
            <textarea id="r-comment" rows="3" class="field" maxlength="500" placeholder="Šta ti je najviše pomoglo?">${esc(comment)}</textarea>
          </div>
          ${preview === null ? "" : `<div class="ok-box pts">${ic("award", "pts-icon")}<p><span class="pts-num">${preview >= 0 ? "+" : ""}${preview} poena</span> mentoru za ovu ocenu</p></div>`}
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" data-a="close">Odustani</button>
            <button type="button" class="btn btn-primary" data-a="send" ${stars === 0 ? "disabled" : ""}>Pošalji ocenu</button>
          </div>
        </div>`;
    }
    m.draw();
  }

  m.body.addEventListener("input", (e) => {
    if (e.target.id === "r-comment") comment = e.target.value;
  });
  m.body.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.star) stars = Number(t.dataset.star);
    if (t.dataset.praise) praise = praise.includes(t.dataset.praise) ? praise.filter((x) => x !== t.dataset.praise) : [...praise, t.dataset.praise];
    if (t.dataset.a === "close") return m.close();
    if (t.dataset.a === "send") {
      sent = { mentorId, workshopId, stars, praise, comment: comment.trim(), date: new Date().toISOString() };
      state.ratings.push(sent);
      if (workshopId === undefined) state.requests[mentorId] = "rated";
      save();
    }
    draw();
  });
  draw();
}

// ---------- Provera znanja (mentor) ----------
const QUIZ_SECONDS = 60;

function openVerification() {
  state.verificationPending = false;
  save();
  let category = "it";
  let tab = "test";
  let phase = "intro"; // intro | running | done
  let answers = [];
  let seconds = QUIZ_SECONDS;
  let fileName = "";
  let link = "";
  let timer = null;

  const m = openModal({
    title: "Provera znanja",
    description: "Mentor može da prihvata signale samo iz oblasti u kojoj je položio proveru.",
    onClose: () => {
      clearInterval(timer);
      refresh();
    },
  });

  const catLabel = () => getCategory(category).label;
  const hasBadge = () => state.mentorBadges.some((b) => b.category === category);
  const resetQuiz = () => {
    clearInterval(timer);
    phase = "intro";
    answers = [];
    seconds = QUIZ_SECONDS;
  };
  const finish = () => {
    clearInterval(timer);
    phase = "done";
    if (scoreQuiz(QUIZ[category], answers).passed && !hasBadge()) {
      state.mentorBadges.push({ category, kind: "provera", date: new Date().toISOString() });
      save();
    }
    draw();
  };

  function testTab() {
    const qs = QUIZ[category];
    if (phase === "intro")
      return hasBadge()
        ? `<div class="ok-box"><p class="q-label">Oblast ${catLabel()} je već potvrđena:</p>${verifiedBadge("provera")}</div>`
        : `<div class="stack-sm">
          <p class="muted small">${qs.length} pitanja iz oblasti ${catLabel()}, ${QUIZ_SECONDS} sekundi. Potrebno je najmanje ${QUIZ_PASS_MARK} tačna odgovora. Za položenu proveru dobijaš +${POENI.proveraZnanja} poena.</p>
          <button type="button" class="btn btn-primary" data-a="startquiz">Započni proveru</button>
        </div>`;
    if (phase === "running")
      return `<form class="stack" data-form="quiz">
        <p class="timer" aria-label="Preostalo vreme ${seconds} sekundi">${ic("clock")}<span id="sec">${seconds}</span>s</p>
        ${qs.map((q, qi) => `<fieldset class="stack-sm"><legend class="q-label">${qi + 1}. ${q.q}</legend>
          ${q.options.map((opt, oi) => `<label class="opt ${answers[qi] === oi ? "on" : ""}"><input type="radio" name="q${qi}" value="${oi}" ${answers[qi] === oi ? "checked" : ""}>${opt}</label>`).join("")}
        </fieldset>`).join("")}
        <button type="submit" class="btn btn-primary btn-block">Završi proveru</button>
      </form>`;
    const r = scoreQuiz(qs, answers);
    return `<div class="stack-sm" role="status">
      <p class="mono small">Rezultat: <strong>${r.correct}/${r.total}</strong> tačnih</p>
      ${r.passed
        ? `<div class="ok-box"><p class="q-label">Oblast ${catLabel()} je potvrđena (+${POENI.proveraZnanja} poena):</p>${verifiedBadge("provera")}</div>`
        : `<p class="info-box muted">Potrebno je najmanje ${QUIZ_PASS_MARK} tačna odgovora. Probaj ponovo.</p>`}
      <div class="row-actions">
        ${r.passed ? "" : `<button type="button" class="btn btn-outline" data-a="resetquiz">${ic("rotate-ccw")}Ponovi proveru</button>`}
        <button type="button" class="btn btn-primary" data-a="close">Idi na mentorsku tablu</button>
      </div>
    </div>`;
  }

  function certTab() {
    const pending = state.certificates.filter((c) => c.category === category);
    return `<div class="stack">
      <label class="upload">
        ${ic("cloud-upload")}
        <span>${fileName ? `Izabrano: ${esc(fileName)}` : "Izaberi sertifikat ili diplomu (PDF, slika)"}</span>
        <input type="file" class="sr-only" accept=".pdf,image/*" data-in="file">
      </label>
      <div>
        <label for="ver-link" class="label">ili link ka radovima (GitHub / Figma / Behance)</label>
        <input id="ver-link" type="url" class="field" placeholder="https://github.com/tvoj-nalog" value="${esc(link)}" data-in="link">
      </div>
      ${pending.map((c) => `<p class="info-box small icon-text">${ic("clock")}${esc(c.name)} — čeka proveru</p>`).join("")}
      ${note("Sertifikat pregleda administrator. Do tada se bedž ne dodeljuje, a mini-test je najbrži način da potvrdiš oblast.")}
      <button type="button" class="btn btn-primary btn-block" data-a="cert" ${!fileName && !link.trim() ? "disabled" : ""}>${ic("send")}Pošalji na proveru</button>
    </div>`;
  }

  function draw() {
    m.body.innerHTML = `
      <div class="stack">
        <div>
          <label for="ver-cat" class="label">Oblast koju predaješ</label>
          <select id="ver-cat" class="field" data-in="cat" ${phase === "running" ? "disabled" : ""}>
            ${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === category ? "selected" : ""}>${c.label}</option>`).join("")}
          </select>
        </div>
        <div class="tabs" role="tablist">
          <button type="button" role="tab" class="tab ${tab === "test" ? "on" : ""}" aria-selected="${tab === "test"}" data-tab="test">${ic("brain-circuit")}Mini-test</button>
          <button type="button" role="tab" class="tab ${tab === "cert" ? "on" : ""}" aria-selected="${tab === "cert"}" data-tab="cert">${ic("file-check-2")}Sertifikat ili link</button>
        </div>
        <div role="tabpanel">${tab === "test" ? testTab() : certTab()}</div>
      </div>`;
    m.draw();
  }

  m.body.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.tab && phase !== "running") tab = t.dataset.tab;
    const a = t.dataset.a;
    if (a === "close") return m.close();
    if (a === "resetquiz") resetQuiz();
    if (a === "startquiz") {
      phase = "running";
      timer = setInterval(() => {
        seconds = Math.max(0, seconds - 1);
        const el = m.body.querySelector("#sec");
        if (el) el.textContent = seconds;
        if (seconds === 0) finish();
      }, 1000);
    }
    if (a === "cert") {
      state.certificates.push({ category, name: fileName || link.trim(), date: new Date().toISOString() });
      save();
      fileName = "";
      link = "";
    }
    if (t.dataset.tab || a) draw();
  });

  m.body.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.in === "cat") {
      category = t.value;
      resetQuiz();
      draw();
    }
    if (t.dataset.in === "file") {
      fileName = t.files[0]?.name ?? "";
      draw();
    }
    if (t.name?.startsWith("q")) {
      answers[Number(t.name.slice(1))] = Number(t.value);
      t.closest("fieldset").querySelectorAll(".opt").forEach((l) => l.classList.toggle("on", l.contains(t)));
    }
  });

  m.body.addEventListener("input", (e) => {
    if (e.target.dataset.in === "link") {
      link = e.target.value;
      const btn = m.body.querySelector('[data-a="cert"]');
      if (btn) btn.disabled = !fileName && !link.trim();
    }
  });

  m.body.addEventListener("submit", (e) => {
    e.preventDefault();
    finish();
  });

  draw();
}
