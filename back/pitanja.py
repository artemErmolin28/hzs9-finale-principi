"""Pitanja za proveru znanja mentora. Tačni odgovori su samo na serveru, browser ih ne vidi."""

PITANJA = {
    "it": [
        {"q": "Šta u React-u čuva podatke koji se menjaju tokom rada komponente?", "options": ["State (stanje)", "CSS klasa", "HTML atribut alt"], "correct": 0},
        {"q": "Koja je vremenska složenost binarne pretrage u sortiranom nizu?", "options": ["O(n)", "O(log n)", "O(n²)"], "correct": 1},
        {"q": "Rekurzivna funkcija bez baznog slučaja najčešće dovodi do:", "options": ["bržeg izvršavanja", "prekoračenja steka", "greške u sintaksi"], "correct": 1},
    ],
    "dizajn": [
        {"q": "Čemu služi Auto Layout u Figmi?", "options": ["Automatskom rasporedu i razmacima elemenata", "Izvozu fontova", "Obradi fotografija"], "correct": 0},
        {"q": "Šta najviše poboljšava čitljivost teksta na dugmetu?", "options": ["Što više boja", "Dovoljan kontrast teksta i pozadine", "Manji font"], "correct": 1},
        {"q": "Wireframe je:", "options": ["finalna animacija", "gruba skica strukture ekrana", "vrsta fonta"], "correct": 1},
    ],
    "umetnost": [
        {"q": "Koliko žica ima standardna klasična gitara?", "options": ["4", "6", "8"], "correct": 1},
        {"q": "Koje su tri osnovne boje u slikarstvu?", "options": ["Crvena, žuta, plava", "Zelena, ljubičasta, narandžasta", "Crna, bela, siva"], "correct": 0},
        {"q": "Pravilo trećina u fotografiji odnosi se na:", "options": ["kompoziciju kadra", "veličinu fajla", "vrstu objektiva"], "correct": 0},
    ],
    "nauka": [
        {"q": "Izvod funkcije f(x) = x² je:", "options": ["2x", "x", "x³/3"], "correct": 0},
        {"q": "Jedinica za silu u SI sistemu je:", "options": ["džul", "njutn", "vat"], "correct": 1},
        {"q": "Hemijski simbol natrijuma je:", "options": ["N", "Na", "Nt"], "correct": 1},
    ],
    "biznis": [
        {"q": "Prihod minus rashodi daje:", "options": ["dobit", "promet", "kapital"], "correct": 0},
        {"q": "Ciljna grupa je:", "options": ["svi ljudi na internetu", "grupa ljudi kojoj je proizvod namenjen", "spisak konkurenata"], "correct": 1},
        {"q": "MVP u preduzetništvu označava:", "options": ["najskuplju verziju proizvoda", "minimalno održiv proizvod", "marketinški plan"], "correct": 1},
    ],
    "jezici": [
        {"q": "Koja rečenica je u vremenu Present Perfect?", "options": ["I have finished my homework.", "I finish my homework.", "I will finish my homework."], "correct": 0},
        {"q": "Nemačka reč „danke“ znači:", "options": ["molim", "hvala", "izvini"], "correct": 1},
        {"q": "Kako se pravilno piše?", "options": ["ne znam", "neznam", "ne-znam"], "correct": 0},
    ],
    "sport": [
        {"q": "Koliko igrača jednog tima je istovremeno na terenu u košarci?", "options": ["5", "6", "7"], "correct": 0},
        {"q": "Zagrevanje pre treninga služi da:", "options": ["zameni trening", "smanji rizik od povrede", "poveća umor"], "correct": 1},
        {"q": "Koja figura se u šahu kreće samo dijagonalno?", "options": ["Top", "Lovac", "Skakač"], "correct": 1},
    ],
    "zanati": [
        {"q": "Otpornik u strujnom kolu služi da:", "options": ["ograniči jačinu struje", "pojača napon", "skladišti podatke"], "correct": 0},
        {"q": "Na Arduino ploči funkcija loop():", "options": ["izvršava se jednom", "ponavlja se neprekidno", "briše program"], "correct": 1},
        {"q": "Najčešći materijal za početnike u 3D štampi je:", "options": ["PLA", "čelik", "staklo"], "correct": 0},
    ],
    "drustvene": [
        {"q": "Prvi svetski rat je počeo godine:", "options": ["1914.", "1918.", "1939."], "correct": 0},
        {"q": "Koja reka najdužim tokom teče kroz Srbiju?", "options": ["Dunav", "Velika Morava", "Drina"], "correct": 0},   # Dunav ~588 km kroz Srbiju
        {"q": "Psihologija proučava:", "options": ["stene i minerale", "ponašanje i doživljavanje čoveka", "nebeska tela"], "correct": 1},
    ],
}

PROLAZ = 2   # najmanje tačnih odgovora za položenu proveru
