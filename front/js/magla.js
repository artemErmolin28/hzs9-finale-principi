// Pokretna magla (Vanta.js "Fog") iza hero dela početne, sa bojama za svetlu i tamnu temu.
// Biblioteke se učitavaju tek posle prikaza strane; bez WebGL-a ili uz "smanji pokrete" ostaje obična pozadina.

const MAGLA_SKRIPTE = [
  ["https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js", "sha384-9EQoUIJYrv09/oYhSxnw1VpLcfPw3BM9dE7+D/3wGUPeLLa7F9Z6OAoD+i/M6FK9"],
  ["https://cdn.jsdelivr.net/npm/vanta@0.5.24/dist/vanta.fog.min.js", "sha384-6pWFXNNSqb0oVNIZRz63YH5+lolGdFdCh23nHfD7SI3PIW69QAVOvVl/0pkWLG62"],
];

let magla = null; // aktivni Vanta efekat
let maglaTema = null; // tema za koju je magla napravljena

// osnova = pozadina teme, da se magla pretapa u stranu; tirkizna kao akcenat sajta
const MAGLA_BOJE = {
  // svetla: osnova blago tirkizna umesto bele (ivicu na dnu rešava maska u CSS-u); najtamniji ton ostaje svetao da se naslov čita
  light: { baseColor: 0xe2f2f0, highlightColor: 0x8acfd6, midtoneColor: 0xbfe4e1, lowlightColor: 0xaadcda },
  // tamna: tirkizna #2e8a96 iz predloga; bela osnova bi sakrila svetao tekst, a neonska 0x00ffd7 je stišana
  dark: { baseColor: 0x0b1015, highlightColor: 0x2e8a96, midtoneColor: 0x123238, lowlightColor: 0x0f5c57 },
};
let maglaUcitana = null; // Promise: skripte se učitavaju samo jednom

const tema = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
const bezPokreta = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function imaWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl") || c.getContext("experimental-webgl"));
  } catch {
    return false;
  }
}

function ucitajSkriptu([src, integrity]) {
  return new Promise((ok, greska) => {
    const s = document.createElement("script");
    Object.assign(s, { src, integrity, crossOrigin: "anonymous", async: false });
    s.onload = ok;
    s.onerror = greska;
    document.head.append(s);
  });
}

async function upaliMaglu() {
  const el = document.getElementById("magla");
  if ((magla && maglaTema === tema()) || !el || bezPokreta() || !imaWebGL()) return;
  try {
    maglaUcitana ??= MAGLA_SKRIPTE.reduce((p, s) => p.then(() => ucitajSkriptu(s)), Promise.resolve());
    await maglaUcitana;
  } catch {
    maglaUcitana = null; // CDN nedostupan: ostaje obična pozadina
    return;
  }
  if (magla && maglaTema === tema()) return; // drugi poziv je već napravio maglu dok su se skripte učitavale
  ugasiMaglu(); // promena teme: stara magla se gasi, nova dobija boje nove teme
  maglaTema = tema();
  magla = window.VANTA.FOG({
    el,
    mouseControls: true,
    touchControls: true,
    gyroControls: false,
    minHeight: 200,
    minWidth: 200,
    ...MAGLA_BOJE[maglaTema],
    blurFactor: 0.6,
    speed: 3.5,
    zoom: 1.5,
  });
}

function ugasiMaglu() {
  magla?.destroy();
  magla = null;
  maglaTema = null;
}

const uskladiMaglu = () => (bezPokreta() ? ugasiMaglu() : upaliMaglu());

// tema se menja iz menija (data-theme na <html>) ili prati sistem
new MutationObserver(uskladiMaglu).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
window.matchMedia?.("(prefers-reduced-motion: reduce)").addEventListener?.("change", uskladiMaglu);

// odmah: skripta je na kraju strane, a three.js se već skida zahvaljujući <link rel="preload"> u <head>
uskladiMaglu();
