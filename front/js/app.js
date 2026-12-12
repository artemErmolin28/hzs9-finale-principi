// Zajedničko za sve strane: stanje aplikacije, mali HTML pomoćnici, navigacija i prozori (modali).

// ---------- Stanje ----------
// shortcut: stanje živi u sessionStorage (samo ovaj tab, briše se zatvaranjem); kad stigne back/ prebaciti na API.
const KEY = "mentorstvo2";
const FRESH = () => ({
  mode: "ucenik",
  profile: null,
  skipped: [],
  requests: {},
  signals: SIGNALS,
  acceptedSignals: [],
  workshops: WORKSHOPS,
  joined: [],
  ratedWorkshops: [],
  mentorBadges: [],
  verificationSeen: false,
  verificationPending: false,
  nextId: 1000,
});

let state;
try {
  state = { ...FRESH(), ...JSON.parse(sessionStorage.getItem(KEY) || "{}") };
} catch {
  state = FRESH();
}
// Zahtev koji je čekao odgovor dok si menjao stranu smatra se prihvaćenim.
for (const id in state.requests) if (state.requests[id] === "pending") state.requests[id] = "accepted";

function save() {
  sessionStorage.setItem(KEY, JSON.stringify(state));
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

const demoNote = (text, cls = "") => `<p class="demo-note ${cls}">${ic("info")}<span>${text}</span></p>`;

const aiLabel = (text) => `<span class="ai-label">${ic("sparkles")}${text}</span>`;

function catBadge(id) {
  const c = getCategory(id);
  return c ? `<span class="cat-badge">${ic(c.icon, "c-" + c.id)}${c.label}</span>` : "";
}

const verifiedBadge = (kind) => `<span class="verified">${ic("badge-check")}${kind}</span>`;

const matchPill = (v) => `<span class="match">${ic("sparkles")}${v}% Demo Match</span>`;

const tagSpan = (t) => `<span class="tag">${esc(t)}</span>`;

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
// Pravi <dialog>, a render(body) svaki put iznova crta njegov sadržaj.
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

// ---------- Ocena sesije ----------
function openRating({ title, subtitle, mentorId, workshopId }) {
  let stars = 0;
  let praise = [];
  let sent = false;
  const m = openModal({ title: "Oceni sesiju", description: `${title} — ${subtitle}`, onClose: refresh });

  function draw() {
    if (sent) {
      m.body.innerHTML = `
        <div class="stack">
          <div class="ok-box">
            <p class="ok-title">${ic("check")}Ocena zabeležena u demo prikazu</p>
            <p>Dao/la si ${stars} od 5${praise.length ? ` i pohvale: ${praise.join(", ")}` : ""}.</p>
          </div>
          <button type="button" class="btn btn-primary btn-block" data-a="close">Zatvori</button>
        </div>`;
    } else {
      m.body.innerHTML = `
        <div class="stack">
          <div>
            <p class="q-label">Koliko ti je sesija pomogla?</p>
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
          <div class="ok-box pts">${ic("award", "pts-icon")}<p><span class="pts-num">+100 pts</span> mentoru za završenu sesiju</p></div>
          ${demoNote("Demo prikaz — ocene i bodovi se ne šalju niti trajno dodeljuju")}
          <div class="modal-actions">
            <button type="button" class="btn btn-outline" data-a="close">Odustani</button>
            <button type="button" class="btn btn-primary" data-a="send" ${stars === 0 ? "disabled" : ""}>Pošalji ocenu (Demo)</button>
          </div>
        </div>`;
    }
    m.draw();
  }

  m.body.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.star) stars = Number(t.dataset.star);
    if (t.dataset.praise) praise = praise.includes(t.dataset.praise) ? praise.filter((x) => x !== t.dataset.praise) : [...praise, t.dataset.praise];
    if (t.dataset.a === "close") return m.close();
    if (t.dataset.a === "send") {
      if (mentorId !== undefined) state.requests[mentorId] = "rated";
      if (workshopId !== undefined) state.ratedWorkshops.push(workshopId);
      save();
      sent = true;
    }
    draw();
  });
  draw();
}

// ---------- Verifikacija znanja (mentor) ----------
const QUIZ_SECONDS = 60;

function addMentorBadge(category, kind) {
  if (!state.mentorBadges.some((b) => b.category === category && b.kind === kind)) state.mentorBadges.push({ category, kind });
  save();
}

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
  let awarded = null;
  let timer = null;

  const m = openModal({
    title: "Verifikacija znanja",
    description: "Pre nego što se signali učenika otključaju, mentor potvrđuje oblast koju predaje.",
    onClose: () => {
      clearInterval(timer);
      refresh();
    },
  });

  const catLabel = () => getCategory(category).label;
  const resetQuiz = () => {
    clearInterval(timer);
    phase = "intro";
    answers = [];
    seconds = QUIZ_SECONDS;
  };
  const finish = () => {
    clearInterval(timer);
    phase = "done";
    if (scoreQuiz(QUIZ[category], answers).passed) {
      addMentorBadge(category, "AI Verifikovan");
      awarded = "AI Verifikovan";
    }
    draw();
  };

  function testTab() {
    const qs = QUIZ[category];
    if (phase === "intro")
      return `<div class="stack-sm">
        ${aiLabel("Demonstracioni mini-test")}
        <p class="muted small">3 praktična pitanja iz oblasti ${catLabel()}, ${QUIZ_SECONDS} sekundi. Za demo bedž su potrebna najmanje 2 tačna odgovora.</p>
        <button type="button" class="btn btn-primary" data-a="startquiz">Započni test</button>
      </div>`;
    if (phase === "running")
      return `<form class="stack" data-form="quiz">
        <p class="timer" aria-label="Preostalo vreme ${seconds} sekundi">${ic("clock")}<span id="sec">${seconds}</span>s</p>
        ${qs.map((q, qi) => `<fieldset class="stack-sm"><legend class="q-label">${qi + 1}. ${q.q}</legend>
          ${q.options.map((opt, oi) => `<label class="opt ${answers[qi] === oi ? "on" : ""}"><input type="radio" name="q${qi}" value="${oi}" ${answers[qi] === oi ? "checked" : ""}>${opt}</label>`).join("")}
        </fieldset>`).join("")}
        <button type="submit" class="btn btn-primary btn-block">Završi test</button>
      </form>`;
    const r = scoreQuiz(qs, answers);
    return `<div class="stack-sm" role="status">
      <p class="mono small">Simulirani rezultat: <strong>${r.correct}/${r.total}</strong> tačnih</p>
      ${r.passed
        ? `<div class="ok-box"><p class="q-label">Dodeljen demo bedž za oblast ${catLabel()}:</p>${verifiedBadge("AI Verifikovan")}</div>`
        : `<p class="info-box muted">Za demo bedž su potrebna najmanje 2 tačna odgovora. Probaj ponovo.</p>`}
      <div class="row-actions">
        <button type="button" class="btn btn-outline" data-a="resetquiz">${ic("rotate-ccw")}Ponovi test</button>
        <button type="button" class="btn btn-primary" data-a="close">Idi na mentorsku tablu</button>
      </div>
    </div>`;
  }

  function certTab() {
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
      ${demoNote("Dokumenti i linkovi se ne otpremaju niti zaista proveravaju — čita se samo naziv fajla")}
      ${awarded === "Sertifikovan"
        ? `<div class="ok-box" role="status"><p class="q-label">Dodeljen demo bedž za oblast ${catLabel()}:</p>${verifiedBadge("Sertifikovan")}</div>`
        : `<button type="button" class="btn btn-primary btn-block" data-a="cert" ${!fileName && !link.trim() ? "disabled" : ""}>${ic("badge-check")}Simuliraj proveru i dodeli demo bedž</button>`}
    </div>`;
  }

  function draw() {
    m.body.innerHTML = `
      <div class="stack">
        ${demoNote("Simulacija — nalog se ne kreira i ne dodeljuju se stvarna ovlašćenja")}
        <div>
          <label for="ver-cat" class="label">Kategorija koju verifikuješ</label>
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
    if (t.dataset.tab) tab = t.dataset.tab;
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
      addMentorBadge(category, "Sertifikovan");
      awarded = "Sertifikovan";
    }
    if (t.dataset.tab || a) draw();
  });

  m.body.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.in === "cat") {
      category = t.value;
      resetQuiz();
      awarded = null;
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
