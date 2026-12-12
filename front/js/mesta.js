// Predlozi za polja Grad i Škola / fakultet (nalog). Upis je i dalje slobodan, ovo su samo predlozi.

const GRADOVI = [
  "Ada", "Aleksandrovac", "Aleksinac", "Alibunar", "Apatin", "Aranđelovac", "Arilje",
  "Babušnica", "Bajina Bašta", "Batočina", "Bač", "Bačka Palanka", "Bačka Topola", "Bački Petrovac",
  "Bela Crkva", "Bela Palanka", "Beočin", "Bečej", "Beograd", "Blace", "Bogatić", "Bojnik", "Boljevac",
  "Bor", "Bosilegrad", "Brus", "Bujanovac",
  "Crna Trava",
  "Čačak", "Čajetina", "Ćićevac", "Čoka", "Ćuprija",
  "Despotovac", "Dimitrovgrad", "Doljevac",
  "Gadžin Han", "Golubac", "Gornji Milanovac",
  "Inđija", "Irig", "Ivanjica",
  "Jagodina",
  "Kanjiža", "Kikinda", "Kladovo", "Knić", "Knjaževac", "Koceljeva", "Kosjerić", "Kovačica", "Kovin",
  "Kragujevac", "Kraljevo", "Krupanj", "Kruševac", "Kučevo", "Kula", "Kuršumlija",
  "Lajkovac", "Lapovo", "Lebane", "Leskovac", "Ljig", "Ljubovija", "Loznica", "Lučani",
  "Majdanpek", "Mali Iđoš", "Mali Zvornik", "Malo Crniće", "Medveđa", "Merošina", "Mionica",
  "Negotin", "Niš", "Nova Crnja", "Nova Varoš", "Novi Bečej", "Novi Kneževac", "Novi Pazar", "Novi Sad",
  "Odžaci", "Opovo", "Osečina",
  "Pančevo", "Paraćin", "Pećinci", "Petrovac na Mlavi", "Pirot", "Plandište", "Požarevac", "Požega",
  "Preševo", "Priboj", "Prijepolje", "Prokuplje",
  "Rača", "Raška", "Ražanj", "Rekovac", "Ruma",
  "Šabac", "Sečanj", "Senta", "Šid", "Sjenica", "Smederevo", "Smederevska Palanka", "Sokobanja",
  "Sombor", "Srbobran", "Sremska Mitrovica", "Sremski Karlovci", "Stara Pazova", "Subotica", "Surdulica", "Svilajnac", "Svrljig",
  "Temerin", "Titel", "Topola", "Trgovište", "Trstenik", "Tutin",
  "Ub", "Užice",
  "Valjevo", "Varvarin", "Velika Plana", "Veliko Gradište", "Vladičin Han", "Vladimirci", "Vlasotince",
  "Vranje", "Vrbas", "Vrnjačka Banja", "Vršac",
  "Žabalj", "Žabari", "Žagubica", "Žitište", "Žitorađa", "Zaječar", "Zrenjanin",
];

const SKOLE = [
  // Beograd
  "Prva beogradska gimnazija", "Druga beogradska gimnazija", "Treća beogradska gimnazija",
  "Četvrta beogradska gimnazija", "Peta beogradska gimnazija", "Šesta beogradska gimnazija",
  "Sedma beogradska gimnazija", "Osma beogradska gimnazija", "Deveta gimnazija „Mihailo Petrović Alas“",
  "Deseta gimnazija „Mihajlo Pupin“", "Jedanaesta beogradska gimnazija", "Dvanaesta beogradska gimnazija",
  "Trinaesta beogradska gimnazija", "Četrnaesta beogradska gimnazija", "Petnaesta beogradska gimnazija",
  "Matematička gimnazija", "Filološka gimnazija", "Zemunska gimnazija", "Sportska gimnazija",
  "Elektrotehnička škola „Nikola Tesla“", "Elektrotehnička škola „Rade Končar“", "ETŠ „Zemun“",
  "Mašinska tehnička škola „14. oktobar“", "Medicinska škola „Beograd“", "Ekonomska škola „Nada Dimić“",
  "Arhitektonska tehnička škola", "Muzička škola „Mokranjac“", "Škola za dizajn",
  // Vojvodina
  "Gimnazija „Jovan Jovanović Zmaj“", "Gimnazija „Isidora Sekulić“", "Gimnazija „Svetozar Marković“",
  "Gimnazija „Laza Kostić“", "Karlovačka gimnazija", "Gimnazija „Veljko Petrović“ Sombor",
  "Gimnazija „Svetozar Marković“ Subotica", "Gimnazija „Uroš Predić“ Pančevo", "Zrenjaninska gimnazija",
  "Gimnazija „Dušan Vasiljev“ Kikinda", "Gimnazija „Borislav Petrov Braca“ Vršac", "Mitrovačka gimnazija",
  "Gimnazija „Stevan Puzić“ Ruma",
  "Elektrotehnička škola „Mihajlo Pupin“ Novi Sad", "Medicinska škola „7. april“ Novi Sad",
  // Centralna i južna Srbija
  "Prva kragujevačka gimnazija", "Druga kragujevačka gimnazija", "Gimnazija „Svetozar Marković“ Niš",
  "Gimnazija „Bora Stanković“ Niš", "Prva niška gimnazija „Stevan Sremac“",
  "Gimnazija Čačak", "Gimnazija Kraljevo", "Gimnazija Kruševac", "Užička gimnazija", "Valjevska gimnazija",
  "Šabačka gimnazija", "Gimnazija „Vuk Karadžić“ Loznica", "Gimnazija Leskovac", "Gimnazija „Bora Stanković“ Vranje",
  "Pirotska gimnazija", "Zaječarska gimnazija", "Požarevačka gimnazija", "Smederevska gimnazija",
  "Gimnazija „Svetozar Marković“ Jagodina", "Gimnazija Paraćin", "Gimnazija Novi Pazar", "Gimnazija Ivanjica",
  "Gimnazija „Takovski ustanak“ Gornji Milanovac", "Gimnazija „Miloš Savković“ Aranđelovac", "Gimnazija Prokuplje",
  // Univerzitet u Beogradu
  "Elektrotehnički fakultet (ETF), Beograd", "Matematički fakultet, Beograd", "Fakultet organizacionih nauka (FON)",
  "Mašinski fakultet, Beograd", "Građevinski fakultet, Beograd", "Arhitektonski fakultet, Beograd",
  "Tehnološko-metalurški fakultet, Beograd", "Rudarsko-geološki fakultet, Beograd", "Saobraćajni fakultet, Beograd",
  "Fizički fakultet, Beograd", "Hemijski fakultet, Beograd", "Biološki fakultet, Beograd", "Geografski fakultet, Beograd",
  "Medicinski fakultet, Beograd", "Stomatološki fakultet, Beograd", "Farmaceutski fakultet, Beograd",
  "Fakultet veterinarske medicine, Beograd", "Poljoprivredni fakultet, Beograd", "Šumarski fakultet, Beograd",
  "Ekonomski fakultet, Beograd", "Pravni fakultet, Beograd", "Filozofski fakultet, Beograd", "Filološki fakultet, Beograd",
  "Fakultet političkih nauka, Beograd", "Fakultet bezbednosti, Beograd", "Fakultet za specijalnu edukaciju i rehabilitaciju",
  "Fakultet sporta i fizičkog vaspitanja, Beograd", "Učiteljski fakultet, Beograd", "Pravoslavni bogoslovski fakultet",
  "Fakultet likovnih umetnosti", "Fakultet primenjenih umetnosti", "Fakultet muzičke umetnosti", "Fakultet dramskih umetnosti",
  // Ostali univerziteti
  "Fakultet tehničkih nauka (FTN), Novi Sad", "Prirodno-matematički fakultet, Novi Sad", "Filozofski fakultet, Novi Sad",
  "Pravni fakultet, Novi Sad", "Medicinski fakultet, Novi Sad", "Poljoprivredni fakultet, Novi Sad",
  "Ekonomski fakultet, Subotica", "Akademija umetnosti, Novi Sad", "Tehnološki fakultet, Novi Sad",
  "Elektronski fakultet, Niš", "Mašinski fakultet, Niš", "Građevinsko-arhitektonski fakultet, Niš",
  "Prirodno-matematički fakultet, Niš", "Medicinski fakultet, Niš", "Ekonomski fakultet, Niš", "Pravni fakultet, Niš",
  "Filozofski fakultet, Niš", "Fakultet inženjerskih nauka, Kragujevac", "Prirodno-matematički fakultet, Kragujevac",
  "Ekonomski fakultet, Kragujevac", "Fakultet medicinskih nauka, Kragujevac", "Fakultet tehničkih nauka, Čačak",
  "Državni univerzitet u Novom Pazaru", "Univerzitet Singidunum", "Univerzitet Metropolitan", "Računarski fakultet (RAF)",
  "Univerzitet Union", "Megatrend univerzitet",
];

// Malim slovima i bez kvačica: "cacak" nalazi "Čačak", "be" nalazi "Beograd".
const bezKvacica = (s) => s.toLowerCase().replace(/đ/g, "dj").normalize("NFD").replace(/[̀-ͯ]/g, "");

// Gradovi: počinju upisanim slovima. Škole: prvo one koje počinju tako, pa one kojima tako počinje neka reč.
// Ko kuca sa kvačicama ("ž") dobija samo tačna slova, ko kuca bez njih ("z") dobija oba.
function predlozi(lista, upis, saRecima) {
  const u = upis.trim().toLowerCase();
  if (!u) return [];
  const kljuc = u === bezKvacica(u) ? bezKvacica : (x) => x.toLowerCase();
  const abc = (a, b) => a.localeCompare(b, "sr");
  const pocetak = lista.filter((x) => kljuc(x).startsWith(u)).sort(abc);
  const reci = saRecima ? lista.filter((x) => !pocetak.includes(x) && kljuc(x).split(/[\s„“(),-]+/).some((r) => r.startsWith(u))).sort(abc) : [];
  return [...pocetak, ...reci].slice(0, 8);
}

// Tačan naziv sa spiska za upis bez obzira na slova i kvačice ("cacak" → "Čačak"), ili null ako ga nema.
const saSpiska = (lista, upis) => lista.find((x) => bezKvacica(x) === bezKvacica(upis.trim())) ?? null;
