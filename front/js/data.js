// Stalni podaci (oblasti, nivoi, stilovi) i male pomoćne funkcije. Mentori, signali i radionice stižu sa servera.
// id-jevi oblasti, nivoa i stilova moraju da se slažu sa back/main.py (OBLASTI) i back/schemas.py (Nivo, Stil).

const CATEGORIES = [
  { id: "it", label: "IT", icon: "code-xml", subtags: ["React / Web Dev", "JavaScript", "TypeScript", "HTML i CSS", "Python", "Java", "C", "C++ i algoritmi", "C#", "PHP", "Kotlin i Android", "Swift i iOS", "Flutter", "Node.js", "Baze podataka", "Git i GitHub", "Linux", "Mreže", "Sajber bezbednost", "Mašinsko učenje", "Analiza podataka", "Excel", "Razvoj igara (Unity)", "Takmičarsko programiranje"] },
  { id: "dizajn", label: "Dizajn", icon: "pen-tool", subtags: ["UI/UX u Figmi", "Grafički dizajn", "Brendiranje", "Ilustracija", "Tipografija", "Photoshop", "Illustrator", "Motion dizajn", "3D modelovanje (Blender)", "Web dizajn", "Dizajn enterijera", "Modni dizajn"] },
  { id: "umetnost", label: "Umetnost", icon: "palette", subtags: ["Gitara", "Klavir", "Bubnjevi", "Violina", "Pevanje", "Teorija muzike", "Produkcija muzike", "Crtanje", "Slikanje", "Fotografija", "Montaža videa", "Gluma", "Ples", "Kreativno pisanje"] },
  { id: "nauka", label: "Nauka", icon: "atom", subtags: ["Priprema za prijemni iz matematike", "Matematika za školu", "Fizika", "Hemija", "Biologija", "Statistika", "Astronomija", "Ekologija", "Matematička takmičenja", "Medicina — priprema za prijemni"] },
  { id: "biznis", label: "Biznis", icon: "briefcase", subtags: ["Preduzetništvo", "Marketing", "Lične finansije", "Društvene mreže", "Prodaja", "Računovodstvo", "Ekonomija", "Investiranje", "Javni nastup", "Pisanje CV-ja i intervju", "Vođenje projekata"] },
  { id: "jezici", label: "Jezici", icon: "languages", subtags: ["Konverzacijski engleski", "Engleski — gramatika", "Engleski — IELTS/TOEFL", "Nemački A1–B1", "Nemački B2+", "Španski", "Francuski", "Italijanski", "Ruski", "Portugalski", "Kineski", "Japanski", "Korejski", "Turski", "Arapski", "Grčki", "Švedski", "Norveški", "Holandski", "Poljski", "Češki", "Mađarski", "Latinski", "Znakovni jezik", "Srpski — esej i pravopis", "Srpski — književnost"] },
  { id: "sport", label: "Sport", icon: "dumbbell", subtags: ["Kondicioni trening", "Teretana", "Trčanje", "Fudbal", "Košarka", "Odbojka", "Rukomet", "Tenis", "Stoni tenis", "Plivanje", "Borilačke veštine", "Joga", "Biciklizam", "Šah", "Ishrana sportista"] },
  { id: "zanati", label: "Zanati", icon: "wrench", subtags: ["Elektronika i Arduino", "Raspberry Pi", "Robotika", "Stolarija", "3D štampa", "Popravka telefona i računara", "Šivenje", "Kuvanje", "Pečenje i poslastičarstvo", "Keramika", "Popravka bicikla", "Baštovanstvo"] },
  { id: "drustvene", label: "Društvene nauke", icon: "landmark", subtags: ["Istorija", "Geografija", "Psihologija", "Filozofija", "Sociologija", "Politika i građansko", "Pravo", "Logika", "Debata", "Istorija umetnosti"] },
];

const LEVELS = [
  { id: "pocetni", label: "Početnik", icon: "sprout", hint: "Tek krećem ili imam osnove" },
  { id: "srednji", label: "Srednji", icon: "trending-up", hint: "Radim samostalno uz povremenu pomoć" },
  { id: "napredni", label: "Napredni", icon: "award", hint: "Spremam takmičenje, praksu ili projekat" },
];

const STYLES = [
  { id: "prakticni", label: "Praktični zadaci", icon: "hammer" },
  { id: "korak", label: "Korak-po-korak objašnjenja", icon: "list-ordered" },
  { id: "brz", label: "Brz tempo", icon: "zap" },
  { id: "struktura", label: "Struktura i rokovi", icon: "calendar-clock" },
  { id: "vizuelni", label: "Vizuelni primeri", icon: "image" },
  { id: "grupa", label: "Rad u maloj grupi", icon: "users" },
];

const getCategory = (id) => CATEGORIES.find((c) => c.id === id);
const levelLabel = (id) => LEVELS.find((l) => l.id === id)?.label ?? id;
const styleLabel = (id) => STYLES.find((s) => s.id === id)?.label ?? id;

const GOAL_EXAMPLES = [
  "Spremam projekat za srednjoškolsko takmičenje",
  "Želim da savladam osnove UI dizajna za praksu",
  "Pripremam prijemni za fakultet",
  "Hoću da progovorim engleski bez treme",
];

const PRAISE_CHIPS = ["Jasno objašnjava", "Praktičan pristup", "Odlična energija", "Bez osude"];

// Zašto se mentor poklapa sa tobom: konkretni razlozi umesto procenta.
// mentor i ja su u obliku koji vraća API (vestine, profil.stil = "prakticni,korak").
function matchReasons(mentor, ja) {
  if (!ja?.profil) return [];
  const out = [];
  const uci = ja.vestine.filter((v) => v.uloga === "uci");
  const predaje = mentor.vestine.filter((v) => v.uloga === "predaje");
  const zajednicka = predaje.find((p) => uci.some((u) => u.oblast.slug === p.oblast.slug));
  if (zajednicka) out.push("Tvoja oblast");
  if (zajednicka && uci.some((u) => u.oblast.slug === zajednicka.oblast.slug && LEVELS.findIndex((l) => l.id === u.nivo) <= LEVELS.findIndex((l) => l.id === zajednicka.nivo)))
    out.push("Radi sa tvojim nivoom");
  const moji = ja.profil.stil.split(",");
  const shared = (mentor.profil?.stil ?? "").split(",").filter((s) => moji.includes(s));
  if (shared.length) out.push(shared.map(styleLabel).join(" + "));
  return out;
}

const KEYWORDS = [
  { words: ["c++", "rekurzi", "algorit", "takmičenj"], category: "it", tag: "C++ i algoritmi" },
  { words: ["react", "sajt", "web", "html"], category: "it", tag: "React / Web Dev" },
  { words: ["javascript"], category: "it", tag: "JavaScript" },
  { words: ["java "], category: "it", tag: "Java" },
  { words: ["python", "pajton"], category: "it", tag: "Python" },
  { words: ["sql", "baz"], category: "it", tag: "Baze podataka" },
  { words: ["figm", "ui", "ux", "prototip", "dizajn"], category: "dizajn", tag: "UI/UX u Figmi" },
  { words: ["logo", "plakat", "brend"], category: "dizajn", tag: "Grafički dizajn" },
  { words: ["gitar", "akord"], category: "umetnost", tag: "Gitara" },
  { words: ["crta", "skic"], category: "umetnost", tag: "Crtanje" },
  { words: ["matemati", "prijemni", "trigonom", "jednačin"], category: "nauka", tag: "Priprema za prijemni iz matematike" },
  { words: ["fizik", "hitac", "sila"], category: "nauka", tag: "Fizika" },
  { words: ["hemij"], category: "nauka", tag: "Hemija" },
  { words: ["biologij", "ćelij", "genetik"], category: "nauka", tag: "Biologija" },
  { words: ["kontrolni", "razlomk", "pismeni iz mat"], category: "nauka", tag: "Matematika za školu" },
  { words: ["biznis", "startap", "preduzet"], category: "biznis", tag: "Preduzetništvo" },
  { words: ["marketing", "instagram"], category: "biznis", tag: "Marketing" },
  { words: ["englesk", "english", "intervju"], category: "jezici", tag: "Konverzacijski engleski" },
  { words: ["nemačk", "nemack"], category: "jezici", tag: "Nemački A1–B1" },
  { words: ["esej", "pravopis"], category: "jezici", tag: "Srpski — esej i pravopis" },
  { words: ["španski", "spanski"], category: "jezici", tag: "Španski" },
  { words: ["francusk"], category: "jezici", tag: "Francuski" },
  { words: ["istorij"], category: "drustvene", tag: "Istorija" },
  { words: ["geografij"], category: "drustvene", tag: "Geografija" },
  { words: ["psihologij"], category: "drustvene", tag: "Psihologija" },
  { words: ["filozofij"], category: "drustvene", tag: "Filozofija" },
  { words: ["šah", "sah"], category: "sport", tag: "Šah" },
  { words: ["trening", "kondicij"], category: "sport", tag: "Kondicioni trening" },
  { words: ["arduino", "elektronik", "senzor"], category: "zanati", tag: "Elektronika i Arduino" },
  { words: ["3d", "štamp"], category: "zanati", tag: "3D štampa" },
];

// Lokalna pretraga ključnih reči umesto pravog AI tagovanja signala.
function suggestTags(text) {
  const t = text.toLowerCase();
  return KEYWORDS.filter((k) => k.words.some((w) => t.includes(w)))
    .map(({ category, tag }) => ({ category, tag }))
    .slice(0, 4);
}
