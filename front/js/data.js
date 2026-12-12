// Demo podaci i logika uparivanja. Sve je izmišljeno, ništa se ne šalje na server.

const CATEGORIES = [
  { id: "it", label: "IT", icon: "code-xml", subtags: ["React / Web Dev", "Python", "C++ i algoritmi", "Baze podataka"] },
  { id: "dizajn", label: "Dizajn", icon: "pen-tool", subtags: ["UI/UX u Figmi", "Grafički dizajn", "Brendiranje"] },
  { id: "umetnost", label: "Umetnost", icon: "palette", subtags: ["Gitara", "Crtanje", "Fotografija"] },
  { id: "nauka", label: "Nauka", icon: "atom", subtags: ["Priprema za prijemni iz matematike", "Fizika", "Hemija"] },
  { id: "biznis", label: "Biznis", icon: "briefcase", subtags: ["Preduzetništvo", "Marketing", "Lične finansije"] },
  { id: "jezici", label: "Jezici", icon: "languages", subtags: ["Konverzacijski engleski", "Nemački A1–B1", "Srpski — esej i pravopis"] },
  { id: "sport", label: "Sport", icon: "dumbbell", subtags: ["Kondicioni trening", "Košarka", "Šah"] },
  { id: "zanati", label: "Zanati", icon: "wrench", subtags: ["Elektronika i Arduino", "Stolarija", "3D štampa"] },
];

const LEVELS = [
  { id: "pocetnik", label: "Početnik", icon: "sprout", hint: "Tek krećem ili imam osnove" },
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

const MENTORS = [
  { id: 204, category: "it", subtags: ["React / Web Dev", "C++ i algoritmi"], levels: ["pocetnik", "srednji"], styles: ["prakticni", "korak"], baseMatch: 92, why: "Objašnjava kroz male praktične zadatke i ne preskače korake — isto kako ti najlakše učiš.", score: 840, rating: 4.9, badges: ["AI Verifikovan", "Sertifikovan"], realName: "Nikola K.", realMeta: "student ETF-a, Beograd" },
  { id: 117, category: "it", subtags: ["Python", "Baze podataka"], levels: ["pocetnik"], styles: ["vizuelni", "korak"], baseMatch: 86, why: "Crta dijagrame za svaki pojam i radi sporijim, sigurnim tempom.", score: 610, rating: 4.7, badges: ["AI Verifikovan"], realName: "Jovana M.", realMeta: "studentkinja PMF-a, Novi Sad" },
  { id: 332, category: "dizajn", subtags: ["UI/UX u Figmi", "Brendiranje"], levels: ["pocetnik", "srednji"], styles: ["vizuelni", "prakticni"], baseMatch: 90, why: "Radi na stvarnim ekranima i daje konkretne ispravke umesto opšte teorije.", score: 920, rating: 4.9, badges: ["Sertifikovan"], realName: "Teodora S.", realMeta: "studentkinja FPU, Beograd" },
  { id: 451, category: "nauka", subtags: ["Priprema za prijemni iz matematike", "Fizika"], levels: ["srednji", "napredni"], styles: ["struktura", "brz"], baseMatch: 88, why: "Pravi nedeljni plan sa rokovima i brzo prolazi kroz tipove zadataka sa prijemnog.", score: 1105, rating: 4.8, badges: ["AI Verifikovan", "Sertifikovan"], realName: "Stefan R.", realMeta: "student Matematičkog fakulteta, Beograd" },
  { id: 268, category: "nauka", subtags: ["Hemija", "Fizika"], levels: ["pocetnik", "srednji"], styles: ["korak", "grupa"], baseMatch: 81, why: "Strpljivo razlaže gradivo i rado radi sa dvoje-troje učenika odjednom.", score: 540, rating: 4.6, badges: ["AI Verifikovan"], realName: "Milica D.", realMeta: "učenica 4. razreda, Gimnazija „Svetozar Marković“, Niš" },
  { id: 509, category: "jezici", subtags: ["Konverzacijski engleski"], levels: ["pocetnik", "srednji", "napredni"], styles: ["brz", "grupa"], baseMatch: 84, why: "Vodi opušten razgovor bez ispravljanja svake greške — dobro za tremu pri govoru.", score: 760, rating: 4.8, badges: ["Sertifikovan"], realName: "Ana P.", realMeta: "studentkinja Filološkog fakulteta, Beograd" },
  { id: 143, category: "umetnost", subtags: ["Gitara"], levels: ["pocetnik"], styles: ["prakticni", "vizuelni"], baseMatch: 79, why: "Od prvog časa sviraš celu pesmu, a teorija dolazi usput.", score: 430, rating: 4.7, badges: ["AI Verifikovan"], realName: "Luka V.", realMeta: "učenik Muzičke škole „Isidor Bajić“, Novi Sad" },
  { id: 376, category: "biznis", subtags: ["Preduzetništvo", "Marketing"], levels: ["srednji"], styles: ["struktura", "prakticni"], baseMatch: 83, why: "Vodi te od ideje do prvog plana sa jasnim nedeljnim zadacima.", score: 690, rating: 4.5, badges: ["Sertifikovan"], realName: "Marko J.", realMeta: "student Ekonomskog fakulteta, Kragujevac" },
  { id: 622, category: "zanati", subtags: ["Elektronika i Arduino", "3D štampa"], levels: ["pocetnik", "srednji"], styles: ["prakticni", "korak"], baseMatch: 87, why: "Sve se radi na pravoj pločici, korak po korak, bez preskakanja osnova.", score: 580, rating: 4.8, badges: ["AI Verifikovan"], realName: "Dušan T.", realMeta: "učenik ETŠ „Nikola Tesla“, Beograd" },
  { id: 718, category: "sport", subtags: ["Šah", "Kondicioni trening"], levels: ["pocetnik", "srednji"], styles: ["struktura", "korak"], baseMatch: 76, why: "Radi po planu od četiri nedelje i posle svake partije daje kratku analizu.", score: 390, rating: 4.6, badges: ["AI Verifikovan"], realName: "Vuk Đ.", realMeta: "student DIF-a, Novi Sad" },
];

const SIGNALS = [
  { id: 1, code: "Učenik #311", meta: "3. razred gimnazije, Novi Sad", text: "Pravim UI/UX prototip aplikacije za školski projekat i ne znam kako da složim ekrane u Figmi.", category: "dizajn", tag: "UI/UX u Figmi", level: "pocetnik", style: "vizuelni", match: 94, own: false },
  { id: 2, code: "Učenik #127", meta: "2. razred gimnazije, Kragujevac", text: "Fizika — kosi hitac i zakoni održanja. Kontrolni je za deset dana.", category: "nauka", tag: "Fizika", level: "srednji", style: "korak", match: 89, own: false },
  { id: 3, code: "Učenik #482", meta: "4. razred, Matematička gimnazija, Beograd", text: "Zaglavio sam sa rekurzijom u C++ pred okružno takmičenje iz programiranja.", category: "it", tag: "C++ i algoritmi", level: "napredni", style: "brz", match: 91, own: false },
  { id: 4, code: "Student #056", meta: "1. godina FON-a, Beograd", text: "Treba mi vežba razgovora na engleskom pre intervjua za letnju praksu.", category: "jezici", tag: "Konverzacijski engleski", level: "srednji", style: "prakticni", match: 82, own: false },
  { id: 5, code: "Učenik #230", meta: "1. razred, Tehnička škola, Čačak", text: "Hoću da napravim prvi Arduino projekat — meteorološku stanicu za školski sajam.", category: "zanati", tag: "Elektronika i Arduino", level: "pocetnik", style: "prakticni", match: 85, own: false },
];

const WORKSHOPS = [
  { id: 1, title: "Prvi React projekat: lična stranica za portfolio", category: "it", composition: "5 učenika srednjih škola • Početni nivo • Praktični zadaci", taken: 4, capacity: 6, mentor: "Mentor #204 · Pro Mentor", date: "Uto, 15. dec · 18:00", own: false },
  { id: 2, title: "Prijemni iz matematike: trigonometrija bez panike", category: "nauka", composition: "6 maturanata • Srednji nivo • Struktura i rokovi", taken: 5, capacity: 6, mentor: "Mentor #451 · Pro Mentor", date: "Čet, 17. dec · 19:30", own: false },
  { id: 3, title: "Figma za početnike: od skice do klikabilnog prototipa", category: "dizajn", composition: "4 učenika i studenta • Početni nivo • Vizuelni primeri", taken: 3, capacity: 5, mentor: "Mentor #332 · Pro Mentor", date: "Sub, 19. dec · 11:00", own: false },
  { id: 4, title: "Engleski u razgovoru: predstavi svoj projekat", category: "jezici", composition: "5 studenata prve godine • Srednji nivo • Rad u maloj grupi", taken: 2, capacity: 6, mentor: "Mentor #509", date: "Ned, 20. dec · 17:00", own: false },
  { id: 5, title: "Arduino radionica: senzor temperature korak po korak", category: "zanati", composition: "4 učenika tehničkih škola • Početni nivo • Korak-po-korak objašnjenja", taken: 4, capacity: 4, mentor: "Mentor #622", date: "Uto, 22. dec · 18:30", own: false },
];

const QUIZ = {
  it: [
    { q: "Šta u React-u čuva podatke koji se menjaju tokom rada komponente?", options: ["State (stanje)", "CSS klasa", "HTML atribut alt"], correct: 0 },
    { q: "Koja je vremenska složenost binarne pretrage u sortiranom nizu?", options: ["O(n)", "O(log n)", "O(n²)"], correct: 1 },
    { q: "Rekurzivna funkcija bez baznog slučaja najčešće dovodi do:", options: ["bržeg izvršavanja", "prekoračenja steka", "greške u sintaksi"], correct: 1 },
  ],
  dizajn: [
    { q: "Čemu služi Auto Layout u Figmi?", options: ["Automatskom rasporedu i razmacima elemenata", "Izvozu fontova", "Obradi fotografija"], correct: 0 },
    { q: "Šta najviše poboljšava čitljivost teksta na dugmetu?", options: ["Što više boja", "Dovoljan kontrast teksta i pozadine", "Manji font"], correct: 1 },
    { q: "Wireframe je:", options: ["finalna animacija", "gruba skica strukture ekrana", "vrsta fonta"], correct: 1 },
  ],
  umetnost: [
    { q: "Koliko žica ima standardna klasična gitara?", options: ["4", "6", "8"], correct: 1 },
    { q: "Koje su tri osnovne boje u slikarstvu?", options: ["Crvena, žuta, plava", "Zelena, ljubičasta, narandžasta", "Crna, bela, siva"], correct: 0 },
    { q: "Pravilo trećina u fotografiji odnosi se na:", options: ["kompoziciju kadra", "veličinu fajla", "vrstu objektiva"], correct: 0 },
  ],
  nauka: [
    { q: "Izvod funkcije f(x) = x² je:", options: ["2x", "x", "x³/3"], correct: 0 },
    { q: "Jedinica za silu u SI sistemu je:", options: ["džul", "njutn", "vat"], correct: 1 },
    { q: "Hemijski simbol natrijuma je:", options: ["N", "Na", "Nt"], correct: 1 },
  ],
  biznis: [
    { q: "Prihod minus rashodi daje:", options: ["dobit", "promet", "kapital"], correct: 0 },
    { q: "Ciljna grupa je:", options: ["svi ljudi na internetu", "grupa ljudi kojoj je proizvod namenjen", "spisak konkurenata"], correct: 1 },
    { q: "MVP u preduzetništvu označava:", options: ["najskuplju verziju proizvoda", "minimalno održiv proizvod", "marketinški plan"], correct: 1 },
  ],
  jezici: [
    { q: "Koja rečenica je u vremenu Present Perfect?", options: ["I have finished my homework.", "I finish my homework.", "I will finish my homework."], correct: 0 },
    { q: "Nemačka reč „danke“ znači:", options: ["molim", "hvala", "izvini"], correct: 1 },
    { q: "Kako se pravilno piše?", options: ["ne znam", "neznam", "ne-znam"], correct: 0 },
  ],
  sport: [
    { q: "Koliko igrača jednog tima je istovremeno na terenu u košarci?", options: ["5", "6", "7"], correct: 0 },
    { q: "Zagrevanje pre treninga služi da:", options: ["zameni trening", "smanji rizik od povrede", "poveća umor"], correct: 1 },
    { q: "Koja figura se u šahu kreće samo dijagonalno?", options: ["Top", "Lovac", "Skakač"], correct: 1 },
  ],
  zanati: [
    { q: "Otpornik u strujnom kolu služi da:", options: ["ograniči jačinu struje", "pojača napon", "skladišti podatke"], correct: 0 },
    { q: "Na Arduino ploči funkcija loop():", options: ["izvršava se jednom", "ponavlja se neprekidno", "briše program"], correct: 1 },
    { q: "Najčešći materijal za početnike u 3D štampi je:", options: ["PLA", "čelik", "staklo"], correct: 0 },
  ],
};

const PRAISE_CHIPS = ["Jasno objašnjava", "Praktičan pristup", "Odlična energija", "Bez osude"];

// ---------- Logika ----------

function filterMentors(mentors, f) {
  return mentors.filter(
    (m) =>
      (!f.kat || m.category === f.kat) &&
      (!f.tag || m.subtags.includes(f.tag)) &&
      (!f.nivo || m.levels.includes(f.nivo)) &&
      (!f.stil || m.styles.includes(f.stil)),
  );
}

// Demo procenat: osnovna vrednost mentora + bonus za ono što deli sa profilom iz ankete.
function matchPercent(mentor, profile) {
  if (!profile) return mentor.baseMatch;
  let value = mentor.baseMatch;
  if (profile.categories.includes(mentor.category)) value += 3;
  value += mentor.styles.filter((s) => profile.styles.includes(s)).length * 2;
  if (mentor.levels.includes(profile.level)) value += 1;
  return Math.min(99, value);
}

const QUIZ_PASS_MARK = 2;

function scoreQuiz(questions, answers) {
  const correct = questions.filter((q, i) => answers[i] === q.correct).length;
  return { correct, total: questions.length, passed: correct >= QUIZ_PASS_MARK };
}

const KEYWORDS = [
  { words: ["c++", "rekurzi", "algorit", "takmičenj"], category: "it", tag: "C++ i algoritmi" },
  { words: ["react", "sajt", "web", "html", "javascript"], category: "it", tag: "React / Web Dev" },
  { words: ["python", "pajton"], category: "it", tag: "Python" },
  { words: ["sql", "baz"], category: "it", tag: "Baze podataka" },
  { words: ["figm", "ui", "ux", "prototip", "dizajn"], category: "dizajn", tag: "UI/UX u Figmi" },
  { words: ["logo", "plakat", "brend"], category: "dizajn", tag: "Grafički dizajn" },
  { words: ["gitar", "akord"], category: "umetnost", tag: "Gitara" },
  { words: ["crta", "skic"], category: "umetnost", tag: "Crtanje" },
  { words: ["matemati", "prijemni", "trigonom", "jednačin"], category: "nauka", tag: "Priprema za prijemni iz matematike" },
  { words: ["fizik", "hitac", "sila"], category: "nauka", tag: "Fizika" },
  { words: ["hemij"], category: "nauka", tag: "Hemija" },
  { words: ["biznis", "startap", "preduzet"], category: "biznis", tag: "Preduzetništvo" },
  { words: ["marketing", "instagram"], category: "biznis", tag: "Marketing" },
  { words: ["englesk", "english", "intervju"], category: "jezici", tag: "Konverzacijski engleski" },
  { words: ["nemačk", "nemack"], category: "jezici", tag: "Nemački A1–B1" },
  { words: ["esej", "pravopis"], category: "jezici", tag: "Srpski — esej i pravopis" },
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
