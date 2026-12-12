// Pokretna magla (Vanta.js "Fog") iza hero dela početne — samo na svetloj temi.
// Biblioteke se učitavaju tek posle prikaza strane; bez WebGL-a ili uz "smanji pokrete" ostaje obična pozadina.

const MAGLA_SKRIPTE = [
  ["https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js", "sha384-9EQoUIJYrv09/oYhSxnw1VpLcfPw3BM9dE7+D/3wGUPeLLa7F9Z6OAoD+i/M6FK9"],
  ["https://cdn.jsdelivr.net/npm/vanta@0.5.24/dist/vanta.fog.min.js", "sha384-6pWFXNNSqb0oVNIZRz63YH5+lolGdFdCh23nHfD7SI3PIW69QAVOvVl/0pkWLG62"],
];

let magla = null; // aktivni Vanta efekat
let maglaUcitana = null; // Promise: skripte se učitavaju samo jednom

const svetla = () => document.documentElement.dataset.theme !== "dark";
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
  if (magla || !el || !svetla() || bezPokreta() || !imaWebGL()) return;
  try {
    maglaUcitana ??= MAGLA_SKRIPTE.reduce((p, s) => p.then(() => ucitajSkriptu(s)), Promise.resolve());
    await maglaUcitana;
  } catch {
    maglaUcitana = null; // CDN nedostupan: ostaje obična pozadina
    return;
  }
  if (magla || !svetla()) return; // tema se promenila dok su se skripte učitavale
  magla = window.VANTA.FOG({
    el,
    mouseControls: true,
    touchControls: true,
    gyroControls: false,
    minHeight: 200,
    minWidth: 200,
    // boje za svetlu pozadinu: naša topla bela i tirkizni akcenat
    baseColor: 0xf9f5ed,
    highlightColor: 0x8acfd6,
    midtoneColor: 0xd7eeec,
    lowlightColor: 0xb4e4df,
    blurFactor: 0.6,
    speed: 1.2,
    zoom: 1.5,
  });
  el.classList.add("radi");
}

function ugasiMaglu() {
  magla?.destroy();
  magla = null;
  document.getElementById("magla")?.classList.remove("radi");
}

const uskladiMaglu = () => (svetla() && !bezPokreta() ? upaliMaglu() : ugasiMaglu());

// tema se menja iz menija (data-theme na <html>) ili prati sistem
new MutationObserver(uskladiMaglu).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
window.matchMedia?.("(prefers-reduced-motion: reduce)").addEventListener?.("change", uskladiMaglu);

if (document.readyState === "complete") setTimeout(uskladiMaglu, 300);
else addEventListener("load", () => setTimeout(uskladiMaglu, 300));
