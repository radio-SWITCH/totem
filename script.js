/* ==========================================================================
   script.js — Totem informacyjny ZSI Kielce
   Cała logika strony głównej (index.html). Zwykły skrypt (bez modułów): sekcje są niezależne
   i wykonują się od góry do dołu. Moduły z własnym stanem siedzą w IIFE.
   
   Konwencje (jak w całym repo — patrz README.md):
     • nazwy techniczne po angielsku; komentarze i teksty dla użytkownika po polsku
     • funkcje i zmienne: camelCase; stałe: UPPER_SNAKE_CASE; funkcje: czasownik + rzecz
     • id elementów: camelCase z przedrostkiem panelu (spaceImage, quizOptions)
     • klucze API, adresy, lokalizacja i interwały odświeżania — tylko w CONFIG poniżej
     • każda sekcja zaczyna się banerem; w banerze podajemy źródło danych
   
   Spis sekcji:
      1. KONFIGURACJA
      2. FUNKCJE POMOCNICZE
      3. ZEGAR I DATA
      4. PLAN DNIA I PIERŚCIEŃ POSTĘPU
      5. ODLICZANIE DO KOŃCA ROKU SZKOLNEGO
      6. WYDARZENIA SZKOLNE
      7. ODLICZANIE DO NAJBLIŻSZEGO DNIA WOLNEGO
      8. POGODA
      9. CIEKAWOSTKA DNIA
     10. QUIZ Z BANKU PYTAŃ
     11. IMIENINY
     12. NIETYPOWE ŚWIĘTA
     13. AKTUALNOŚCI ZE STRONY SZKOŁY
     14. RADIOWĘZEŁ: EQUALIZER
     15. RADIOWĘZEŁ: KOLEJKA UTWORÓW
     16. GALERIA: LIGHTBOX
     17. PASEK PRZEWIJANY (TICKER)
     18. POWIETRZE I SŁOŃCE
     19. KURSY WALUT
     20. TEGO DNIA W HISTORII
     21. PROGNOZA NA 3 DNI
     22. MIĘDZYNARODOWA STACJA KOSMICZNA (ISS)
     23. GITHUB: NOWE REPOZYTORIA TYGODNIA
     24. DOBRE WIADOMOŚCI
     25. KOSMICZNY KALENDARZ
     26. NAUKA: PRACE NAUKOWE
     27. QUIZ SZTUKI
     28. BIBLIOTEKA: KSIĄŻKA DNIA
     29. BOSOTEKA: WEHIKUŁ CZASU
     30. TRYB TOTEMU 9:16
     31. TRYB NOCNY
     32. PLAKAT
     33. PODPIĘCIE ZDARZEŃ HTML
     34. GRINCH
   ========================================================================== */

/* ==========================================================================
   KONFIGURACJA
   Jedyne miejsce, w którym zmieniamy klucze, adresy, lokalizację i częstotliwość odświeżania.
   ========================================================================== */
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const CONFIG = {
    // Lokalizacja (pogoda, powietrze, prognoza, ISS)
    location: { name: 'Kielce', lat: 50.87, lon: 20.63 },

    // Serwisy WordPress, z których pobieramy aktualności
    schoolSiteUrl: 'https://www.zsi.kielce.pl',
    goodNewsSiteUrl: 'https://dobrewiadomosci.net.pl',

    // Adres kolejki radiowęzła: plik queue.json na gałęzi „queue-data”, który zapisuje workflow
    // .github/workflows/queue.yml (patrz README.md). Puste = kolejka wyłączona.
    queueUrl: 'https://raw.githubusercontent.com/radio-SWITCH/totem/queue-data/queue.json',

    // Klucze API. Uwaga: klucz w kodzie front-endu widzi każdy, kto otworzy stronę —
    // używaj wyłącznie kluczy darmowych i, jeśli się da, z ograniczeniem do domeny.
    weatherApiKey: '4d6b61b528c9490f87610039252407',
    coreApiKey: 'XManEdWR4m9iA2fzg0kY8DTJevCbxH6B',
    europeanaApiKey: 'api2demo',   // 'api2demo' to publiczny klucz testowy (niski limit); własny: pro.europeana.eu/page/get-api

    // Tryb nocny: dzień roboczy trwa tylko między tymi godzinami (poza nimi i w weekendy jest noc)
    dayFrom: '07:00',
    dayTo: '17:25',

    // Jak często odświeżać dane (ms)
    refreshMs: {
        clock: 1 * SECOND,
        lessonTimer: 1 * SECOND,
        queue: 30 * SECOND,
        iss: 20 * SECOND,
        space: 40 * SECOND,
        europeana: 45 * SECOND,
        weather: 10 * MINUTE,
        dailyFact: 30 * MINUTE,
        nameday: 30 * MINUTE,
        holidays: 30 * MINUTE,
        news: 30 * MINUTE,
        goodNews: 15 * MINUTE,
        ticker: 5 * MINUTE,
        air: 30 * MINUTE,
        posters: 5 * MINUTE,
        countdown: 1 * HOUR,
        dayOff: 30 * MINUTE,
        fx: 1 * HOUR,
        forecast: 1 * HOUR,
        github: 2 * HOUR,
        history: 6 * HOUR,
        science: 6 * HOUR,
    },
};


// script.js — Totem ZSI Kielce, wersja 5.0

/* ==========================================================================
   FUNKCJE POMOCNICZE
   Narzędzia używane przez wiele sekcji: escape HTML, czas, fetch z limitem czasu.
   ========================================================================== */
function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = String(str);
    return d.innerHTML;
}
function decodeEntities(html) {
    const d = document.createElement('div');
    d.innerHTML = String(html);
    return d.textContent;
}
function handleLogoError() {
    const img = document.getElementById('schoolLogo');
    if (img && img.parentElement) {
        img.parentElement.innerHTML = '<span class="logo-fallback">ZSI</span>';
    }
}
function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = Math.floor(seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
}
function parseTimeToDate(timeStr) {
    const [hour, minute] = timeStr.split(":").map(Number);
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0);
}

// fetch z limitem czasu (przerwanie po timeoutMs) — wspólny dla wszystkich zewnętrznych API
async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try { return await fetch(url, { ...options, signal: controller.signal }); } finally { clearTimeout(timer); }
}

// Dane do dolnego paska (ticker) — uzupełniane przez poszczególne loadery
const tickerData = { wx: '', forecast: '', air: '', fx: '', births: '', deaths: '' };

const WEEKDAYS = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
const MONTHS_GENITIVE = [
    "stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca",
    "lipca", "sierpnia", "września", "października", "listopada", "grudnia"
];

/* ==========================================================================
   ZEGAR I DATA
   ========================================================================== */
function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
    return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 864e5 + 1) / 7);
}
function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    document.getElementById('heroClock').textContent = `${hh}:${mm}:${ss}`;
    document.getElementById('heroDate').textContent =
        `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS_GENITIVE[now.getMonth()]} ${now.getFullYear()}`;
}
updateClock();
setInterval(updateClock, CONFIG.refreshMs.clock);

/* ==========================================================================
   PLAN DNIA I PIERŚCIEŃ POSTĘPU
   ========================================================================== */
const LESSON_SCHEDULE = [
    { type: "lekcja", start: "08:00", end: "08:45" },
    { type: "przerwa", start: "08:45", end: "08:50" },
    { type: "lekcja", start: "08:50", end: "09:35" },
    { type: "przerwa", start: "09:35", end: "09:40" },
    { type: "lekcja", start: "09:40", end: "10:25" },
    { type: "przerwa", start: "10:25", end: "10:30" },
    { type: "lekcja", start: "10:30", end: "11:15" },
    { type: "przerwa", start: "11:15", end: "11:30" },
    { type: "lekcja", start: "11:30", end: "12:15" },
    { type: "przerwa", start: "12:15", end: "12:20" },
    { type: "lekcja", start: "12:20", end: "13:05" },
    { type: "przerwa", start: "13:05", end: "13:10" },
    { type: "lekcja", start: "13:10", end: "13:55" },
    { type: "przerwa", start: "13:55", end: "14:00" },
    { type: "lekcja", start: "14:00", end: "14:45" },
    { type: "przerwa", start: "14:45", end: "14:55" },
    { type: "lekcja", start: "14:55", end: "15:40" },
    { type: "przerwa", start: "15:40", end: "15:45" },
    { type: "lekcja", start: "15:45", end: "16:30" },
    { type: "przerwa", start: "16:30", end: "16:35" },
    { type: "lekcja", start: "16:35", end: "17:20" },
    { type: "przerwa", start: "17:20", end: "17:25" },
    { type: "lekcja", start: "17:25", end: "18:10" },
];

let ringCircumference = 0;
function initRing() {
    const ring = document.getElementById('ringProgress');
    const r = Number(ring.getAttribute('r'));
    ringCircumference = 2 * Math.PI * r;
    ring.style.strokeDasharray = String(ringCircumference);
    ring.style.strokeDashoffset = String(ringCircumference);
}
function setRing(fraction) {
    const ring = document.getElementById('ringProgress');
    const clamped = Math.max(0, Math.min(1, fraction));
    ring.style.strokeDashoffset = String(ringCircumference * (1 - clamped));
}

function updateLessonTimer() {
    const now = new Date();
    let current = null;
    for (const period of LESSON_SCHEDULE) {
        const start = parseTimeToDate(period.start);
        const end = parseTimeToDate(period.end);
        if (now >= start && now < end) {
            current = { type: period.type, start, end };
            break;
        }
    }

    const statusEl = document.getElementById("lessonStatus");
    const timerEl = document.getElementById("lessonTimer");
    const emojiEl = document.getElementById("ringEmoji");

    if (!current) {
        const firstStart = parseTimeToDate(LESSON_SCHEDULE[0].start);
        const lastEnd = parseTimeToDate(LESSON_SCHEDULE[LESSON_SCHEDULE.length - 1].end);

        if (now < firstStart) {
            statusEl.textContent = "Jeszcze przed lekcjami";
            timerEl.textContent = formatTime((firstStart - now) / 1000);
            emojiEl.textContent = "⏳";
            setRing(0);
        } else if (now >= lastEnd) {
            statusEl.textContent = "Koniec zajęć na dziś!";
            timerEl.textContent = "—";
            emojiEl.textContent = "🤩";
            setRing(1);
        } else {
            statusEl.textContent = "Między zajęciami";
            timerEl.textContent = "--:--";
            emojiEl.textContent = "💤";
            setRing(0);
        }
        return;
    }

    statusEl.textContent = current.type === "lekcja" ? "Trwa lekcja" : "Trwa przerwa";
    emojiEl.textContent = current.type === "lekcja" ? "📚" : "☕";
    const total = (current.end - current.start) / 1000;
    const secondsLeft = (current.end - now) / 1000;
    timerEl.textContent = formatTime(secondsLeft);
    setRing(1 - (secondsLeft / total));
}
initRing();
updateLessonTimer();
setInterval(updateLessonTimer, CONFIG.refreshMs.lessonTimer);

/* ==========================================================================
   ODLICZANIE DO KOŃCA ROKU SZKOLNEGO
   ========================================================================== */
function updateCountdown() {
    const now = new Date();
    const schoolYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
    const endDate = new Date(schoolYear + 1, 5, 25);   // zakończenie roku szkolnego: 25 czerwca
    const diff = endDate - now;
    const el = document.getElementById('countdownValue');
    if (diff <= 0) {
        el.textContent = "Zakończony!";
        return;
    }
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    el.textContent = formatDays(days);
}
function formatDays(n) { return n === 1 ? "1 dzień" : n + " dni"; }
updateCountdown();
setInterval(updateCountdown, CONFIG.refreshMs.countdown);

/* ==========================================================================
   WYDARZENIA SZKOLNE
   ========================================================================== */
const SCHOOL_EVENTS = [
    { date: "01.09", title: "Rozpoczęcie roku szkolnego", off: false },

    { date: "14.10", title: "Dzień Edukacji Narodowej" },
    { date: "15.10", title: "Dzień wolny od zajęć dydaktycznych" },

    { date: "01.11", title: "Wszystkich Świętych" },
    { date: "02.11", title: "Dzień wolny od zajęć dydaktycznych" },
    { date: "11.11", title: "Narodowe Święto Niepodległości" },

    { date: "23.12 – 06.01", title: "Zimowa przerwa świąteczna" },

    { date: "01.02 – 14.02", title: "Ferie zimowe" },

    { date: "25.03 – 30.03", title: "Wiosenna przerwa świąteczna" },

    { date: "01.05 – 10.05", title: "Majówka / dni wolne od zajęć dydaktycznych" },

    { date: "25.06", title: "Zakończenie roku szkolnego", off: false }
];

function displayEvents() {
    const ul = document.getElementById('eventsList');
    ul.innerHTML = "";
    SCHOOL_EVENTS.forEach(ev => {
        const li = document.createElement('li');
        const tag = document.createElement('span');
        tag.className = 'ev-date';
        tag.textContent = ev.date;
        li.appendChild(tag);
        li.appendChild(document.createTextNode(ev.title));
        ul.appendChild(li);
    });
}
displayEvents();

/* ==========================================================================
   ODLICZANIE DO NAJBLIŻSZEGO DNIA WOLNEGO
   ========================================================================== */
// Bierzemy wydarzenia z listy powyżej (poza rozpoczęciem i zakończeniem roku — mają off:false).
// Weekendy nie są liczone: chodzi o dni wolne szkoły.
function parseEventRange(ev, schoolYear) {
    const m = ev.date.match(/(\d{1,2})\.(\d{1,2})(?:\s*[–-]\s*(\d{1,2})\.(\d{1,2}))?/);
    if (!m) return null;
    const yearOf = mo => (mo >= 8 ? schoolYear : schoolYear + 1); // wrz–gru: rok startu, sty–lip: kolejny
    const sd = +m[1], sm = +m[2];
    const start = new Date(yearOf(sm), sm - 1, sd);
    let end = start;
    if (m[3]) {
        const ed = +m[3], em = +m[4];
        end = new Date(yearOf(em), em - 1, ed);
    }
    return { ev, start, end };
}
function nextDayOff(now) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const schoolYear = today.getMonth() >= 7 ? today.getFullYear() : today.getFullYear() - 1;
    const list = SCHOOL_EVENTS
        .filter(e => e.off !== false)
        .map(e => parseEventRange(e, schoolYear))
        .filter(Boolean)
        .filter(r => r.end >= today)
        .sort((a, b) => a.start - b.start);
    return list.length ? { ...list[0], today } : null;
}
function updateDayOff() {
    const val = document.getElementById('dayOffValue');
    const name = document.getElementById('dayOffName');
    if (!val) return;
    const r = nextDayOff(new Date());
    if (!r) { val.textContent = 'Wakacje! 🌴'; name.textContent = ''; return; }
    if (r.start <= r.today) {
        val.textContent = 'Dziś wolne! 🎉';
        name.textContent = r.ev.title;
        return;
    }
    const days = Math.round((r.start - r.today) / 864e5);
    val.textContent = days === 1 ? 'Jutro!' : formatDays(days);
    name.textContent = `${r.ev.title} (${r.ev.date.split(/[–-]/)[0].trim()})`;
}
updateDayOff();
setInterval(updateDayOff, CONFIG.refreshMs.dayOff);

function getNextEventLabel() {
    const now = new Date();
    const parsed = SCHOOL_EVENTS.map(ev => {
        const firstPart = ev.date.split(/–|-/)[0].trim();
        const bits = firstPart.split('.').map(Number);
        const d = bits[0], m = bits[1];
        if (!d || !m) return null;
        let dt = new Date(now.getFullYear(), m - 1, d);
        if (dt < now) dt = new Date(now.getFullYear() + 1, m - 1, d);
        return { ev, dt };
    }).filter(Boolean).sort((a, b) => a.dt - b.dt);
    if (!parsed.length) return '';
    return `${parsed[0].ev.title} (${parsed[0].ev.date})`;
}

/* ==========================================================================
   POGODA
   Źródło: WeatherAPI.com (klucz w CONFIG).
   ========================================================================== */

async function fetchWeather() {
    try {
        const resp = await fetch(`https://api.weatherapi.com/v1/current.json?key=${CONFIG.weatherApiKey}&q=${CONFIG.location.name}&lang=pl`);
        const data = await resp.json();
        document.getElementById('weatherTemperature').textContent = data.current.temp_c.toFixed(1);
        document.getElementById('weatherDescription').textContent = data.current.condition.text;
        document.getElementById('weatherIcon').src = "https:" + data.current.condition.icon;
        document.getElementById('weatherIcon').alt = data.current.condition.text;
        const w = data.current, f = n => String(Math.round(n * 10) / 10).replace('.', ',');
        tickerData.wx = `Kielce teraz: ${f(w.temp_c)}°C, ${w.condition.text.toLowerCase()}, wiatr ${Math.round(w.wind_kph)} km/h`;
        if (typeof buildTicker === 'function') buildTicker();
    } catch (e) {
        console.error("Błąd pogody:", e);
        document.getElementById('weatherDescription').textContent = "brak danych";
    }
}
fetchWeather();
setInterval(fetchWeather, CONFIG.refreshMs.weather);

/* ==========================================================================
   CIEKAWOSTKA DNIA
   ========================================================================== */
const DAILY_FACTS = [
    "Pierwszy komputer (ENIAC) ważył ponad 27 ton.",
    "Kod binarny składa się tylko z dwóch cyfr: 0 i 1.",
    "Linux został stworzony przez Linusa Torvaldsa jako projekt hobbystyczny.",
    "Pierwsza strona WWW powstała w 1991 roku.",
    "Nazwa języka Python pochodzi od grupy komediowej Monty Python.",
    "Bill Gates napisał swój pierwszy program w wieku 13 lat.",
    "HTML nie jest językiem programowania – to język znaczników.",
    "Google pierwotnie nazywało się BackRub.",
    "Pierwszy e-mail został wysłany w 1971 roku.",
    "Na świecie istnieje więcej adresów IP niż ludzi.",
    "W 2000 roku błąd Y2K był przedmiotem masowych obaw (niesłusznie).",
    "Algorytm pochodzi od nazwiska perskiego matematyka Al-Chwarizmi.",
    "Pierwszy dysk twardy (IBM, 1956) miał 5 MB pojemności i ważył około tony.",
    "Tranzystor to najmniejszy element współczesnych procesorów.",
    "W 1983 roku powstał pierwszy telefon komórkowy (ważył 1 kg).",
    "Język Java początkowo miał nazywać się Oak.",
    "Pierwsza gra komputerowa to „Tennis for Two” z 1958 roku.",
    "W 1947 roku zespół Grace Hopper znalazł ćmę w przekaźniku komputera Harvard Mark II i opisał to jako „bug”.",
    "W 1975 roku powstał pierwszy komputer domowy – Altair 8800.",
    "Kapitalizacja liter ma znaczenie w systemach Linux/Unix.",
    "Pamięć RAM traci dane po odłączeniu zasilania – jest ulotna.",
    "System plików NTFS wprowadzono w systemie Windows NT.",
    "Słowo 'robot' pochodzi z czeskiego 'robota' – oznacza 'praca'.",
    "Pierwszy wirus, Creeper (początek lat 70.), przemieszczał się po ARPANET-cie — a program Reaper go usuwał.",
    "Facebook początkowo był tylko dla studentów Harvardu.",
    "ASCII to standard kodowania znaków z lat 60.",
    "Pierwsze laptopy kosztowały ponad 3000 dolarów.",
    "Pierwszy iPhone pojawił się w 2007 roku.",
    "Bluetooth zawdzięcza nazwę wikińskiemu królowi Haraldowi Bluetooth.",
    "Pojedynczy bit to najmniejsza jednostka informacji.",
    "System Linux można uruchomić na... tosterze (dosłownie!).",
    "Na początku istnienia internetu tylko 4 komputery były połączone.",
    "Firefox nie ma nic wspólnego z lisem – logo przedstawia pandę czerwoną.",
    "W języku C++ ++ oznacza zwiększenie zmiennej o 1.",
    "SSD są szybsze, ale droższe od tradycyjnych dysków HDD.",
    "Google Chrome dominuje w rynku przeglądarek od 2012 roku.",
    "Pojedynczy e-mail emituje około 4 g CO₂.",
    "Język JavaScript został stworzony w 10 dni.",
    "Kod QR powstał w Japonii w 1994 roku.",
    "Hakerzy White Hat pomagają chronić systemy – nie atakować je.",
    "Pierwszy komputer Apple został zbudowany w garażu.",
    "W 1 GB mieści się około 1 miliarda bajtów.",
    "DNS to „książka telefoniczna internetu”.",
    "IPv6 ma 2¹²⁸ adresów — to około 340 sekstylionów, więc wystarczy dla każdego urządzenia.",
    "System operacyjny Windows 1.0 został wydany w 1985 roku.",
    "Marsjański helikopter Ingenuity działał pod kontrolą Linuksa.",
    "Emoji to tak naprawdę znaki Unicode.",
    "Na początku Google przechowywało dane w obudowach z klocków LEGO.",
    "Pierwszy programista w historii to kobieta – Ada Lovelace.",
    "Nazwa CAPTCHA oznacza 'Completely Automated Public Turing test to tell Computers and Humans Apart'.",
    "Gry komputerowe są starsze niż internet.",
    "Komputery kwantowe wykorzystują zjawisko superpozycji.",
    "Pierwszy smartfon powstał w 1992 roku i nazywał się IBM Simon.",
    "Deep Blue – komputer szachowy IBM – pokonał mistrza świata Garry’ego Kasparowa w 1997 roku.",
    "Najpopularniejszy system operacyjny na świecie to Android.",
    "Język PHP pierwotnie oznaczał 'Personal Home Page'.",
    "Git został stworzony przez Linusa Torvaldsa (twórcę Linuxa).",
    "Pierwszy dysk SSD powstał w latach 70.",
    "Złośliwe oprogramowanie może się ukrywać nawet w dokumentach PDF.",
    "Pierwsza gra 3D to prawdopodobnie '3D Monster Maze' z 1981 roku.",
    "Pierwsza domena internetowa to symbolics.com.",
    "Domena .tv należy do wyspiarskiego kraju Tuvalu.",
    "Smartwatche były pokazane w kreskówkach zanim istniały naprawdę.",
    "Twórca języka Java, James Gosling, pracował wcześniej przy systemach rakietowych.",
    "Niektóre bankomaty nadal działają na Windows XP.",
    "W Brazylii hakerzy zainfekowali setki bankomatów w 2013 roku.",
    "Raspberry Pi to komputer wielkości karty kredytowej.",
    "Python zyskuje popularność głównie przez łatwość nauki.",
    "Pierwsze przeglądarki internetowe nie obsługiwały obrazków.",
    "Pierwszy ekran dotykowy wynaleziono w latach 60.",
    "HTML5 wprowadził natywne odtwarzanie wideo bez Flash.",
    "Język Assembly to niemal bezpośredni zapis rozkazów procesora.",
    "Stack Overflow powstał w 2008 roku.",
    "Robotyka łączy informatykę, elektronikę i mechanikę.",
    "Przeglądarka Opera była kiedyś płatna.",
    "Język Scratch pomaga dzieciom uczyć się programowania wizualnie.",
    "Na świecie co sekundę powstaje tysiące stron internetowych.",
    "Netflix używa własnej infrastruktury o nazwie Open Connect.",
    "Drony to także komputery — tylko z napędem i czujnikami.",
    "Aplikacje mobilne są pisane głównie w Kotlinie i Swift.",
    "Szyfrowanie end-to-end oznacza, że nawet serwer nie zna treści wiadomości.",
    "Sztuczna inteligencja może już pisać własny kod.",
    "Blockchain to nie tylko kryptowaluty – ma zastosowanie w logistyce i medycynie.",
    "Słowo 'haker' początkowo oznaczało osobę rozwiązującą problemy techniczne.",
    "YouTube początkowo miał być... serwisem randkowym z wideo.",
    "Skróty klawiszowe znacznie przyspieszają pracę z komputerem.",
    "W informatyce obowiązuje zasada KISS: Keep It Simple, Stupid.",
    "Linux ma setki różnych dystrybucji, jak Ubuntu czy Fedora.",
    "Dark Web to część internetu niewidoczna dla standardowych wyszukiwarek.",
    "Komputery mogą pracować w temperaturach od -40 do +85°C (klasa przemysłowa).",
    "MacOS bazuje na systemie Unix.",
    "Najwięcej ataków DDoS pochodzi z sieci zainfekowanych kamer i routerów.",
    "Programiści często używają tzw. kaczek do debugowania (Duck Debugging).",
    "Algorytm Google PageRank opiera się na teorii grafów.",
    "Klawisz F5 w przeglądarce służy do odświeżania strony.",
    "C++ to rozszerzenie języka C o programowanie obiektowe.",
    "Konsola (terminal) pozwala zarządzać systemem bez myszy.",
    "Wiele stron wykorzystuje pliki cookies do śledzenia użytkowników.",
    "Tor to przeglądarka umożliwiająca anonimowe surfowanie.",
    "SSH to bezpieczny sposób łączenia się z serwerem przez terminal.",
    "Na GitHubie znajdują się miliony projektów open source.",
    "Programiści często pracują z systemami kontroli wersji – jak Git.",
    "W sieciach komputerowych istnieją różne protokoły warstwowe (np. TCP/IP).",
    "Chmura (cloud) to po prostu cudzy komputer w Internecie.",
    "Hiperłącza umożliwiają przechodzenie między stronami internetowymi.",
    "Język Go został stworzony przez Google jako szybka alternatywa dla C++.",
    "Licencje open source pozwalają dowolnie modyfikować kod.",
    "Każde kliknięcie w Internecie może być rejestrowane przez serwery.",
    "Dane mogą być przechowywane w DNA (tak – w biologicznym kodzie).",
    "Hakerzy wykorzystują często tzw. socjotechnikę – manipulację ludźmi.",
    "Pojęcie 'Big Data' oznacza przetwarzanie ogromnych zbiorów danych.",
    "Adres IP może być dynamiczny (zmienny) lub statyczny (stały).",
    "Kiedyś gry komputerowe mieściły się na jednej dyskietce.",
    "System plików FAT32 ma ograniczenie pliku do 4 GB.",
    "Programiści mogą pracować zdalnie z dowolnego miejsca na świecie.",
    "Każdy plik ma swój unikalny hash (np. SHA-256).",
    "Backup danych powinien być wykonywany regularnie.",
    "Niektóre kraje mają państwowe firewalle (np. Chiny).",
    "Testy jednostkowe sprawdzają poprawność małych fragmentów kodu.",
    "Gry MMO obsługują jednocześnie miliony graczy.",
    "Komputery nie rozumieją obrazów — przetwarzają je jako piksele i liczby.",
    "Bluetooth zużywa mniej energii niż Wi-Fi.",
    "System BIOS inicjalizuje sprzęt przed uruchomieniem systemu operacyjnego.",
    "CLI (Command Line Interface) to interfejs tekstowy.",
    "Zaszyfrowany plik nie może być odczytany bez klucza.",
    "Rozdzielczość ekranu określa liczbę pikseli wyświetlanych na ekranie.",
    "GitHub Copilot to AI, która pomaga pisać kod.",
    "W niektórych krajach AI już pisze teksty do gazet.",
    "Algorytmy sortowania to podstawa w informatyce (np. quicksort, mergesort).",
    "Nawet przeglądarka internetowa to zaawansowany program napisany w C++ i JS.",
    "Istnieją komputery stworzone tylko do kopania kryptowalut (ASIC).",
    "Niektóre boty potrafią grać lepiej w gry niż ludzie.",
    "Arduino to platforma do tworzenia prostych urządzeń elektronicznych z kodem.",
    "Niektóre ataki można wykonać bez dotykania klawiatury — tylko przez sieć.",
    "Marian Rejewski i jego współpracownicy złamali szyfr Enigmy w latach 30. XX wieku.",
    "Pierwsze połączenie Polski z Internetem powstało w 1991 roku (Warszawa–Kopenhaga).",
    "Domena .pl istnieje od 1990 roku.",
    "Ada Lovelace opisała algorytm dla maszyny analitycznej już w 1843 roku.",
    "W 1950 roku Alan Turing zaproponował test, czy maszyna potrafi myśleć.",
    "Niemal cały międzykontynentalny ruch internetowy płynie kablami podmorskimi, nie przez satelity.",
    "Ethernet wymyślono w 1973 roku w laboratorium Xerox PARC.",
    "Protokół TCP/IP wdrożono w sieci ARPANET 1 stycznia 1983 roku.",
    "Pierwszy spam e-mailowy wysłano w 1978 roku.",
    "„Wi-Fi” nie jest skrótem od „Wireless Fidelity” — to nazwa marketingowa.",
    "Pierwsza mysz komputerowa (Douglas Engelbart, 1964) miała drewnianą obudowę.",
    "Standard Unicode zawiera ponad 150 tysięcy znaków — od polskich ogonków po emoji.",
    "Pierwsza wiadomość w ARPANET (1969) miała brzmieć „LOGIN”, ale system padł po literach „LO”.",
    "Komputer pokładowy Apollo 11 miał około 4 KB pamięci RAM.",
    "Prawo Moore’a: liczba tranzystorów w układzie podwaja się mniej więcej co 2 lata.",
    "HTTP/3 działa na protokole QUIC, czyli na UDP zamiast TCP.",
    "Obraz 4K to ponad 8 milionów pikseli.",
    "„password” i „123456” od lat są w czołówce najczęściej używanych haseł.",
    "Uwierzytelnianie dwuskładnikowe (2FA) blokuje większość zautomatyzowanych ataków na konta.",
    "Sieć Tor wyrosła z badań laboratorium Marynarki Wojennej USA nad routingiem cebulowym.",
    "Pierwszy serwer WWW działał na komputerze NeXT Tima Bernersa-Lee w CERN.",
    "„Wiki” w nazwie Wikipedia pochodzi od hawajskiego słowa oznaczającego „szybko”.",
    "Program „Hello, World!” spopularyzowała książka Kernighana i Ritchiego o języku C (1978).",
    "1 KiB to 1024 bajty, a 1 kB w układzie SI to 1000 bajtów — stąd „brakujące” miejsce na dysku.",
    "Każdy piksel w RGB to trzy wartości 0–255, czyli ok. 16,7 mln możliwych kolorów.",
    "Pierwsza kamera internetowa monitorowała ekspres do kawy na Uniwersytecie w Cambridge (1991).",
    "Kolory w kodzie CSS zapisujemy szesnastkowo, np. #4C82FF to niebieski użyty w tej stronie.",
    "Kryptografia klucza publicznego pozwala bezpiecznie rozmawiać z kimś, z kim nigdy wcześniej nie wymieniliśmy sekretu."
];

function showDailyFact() {
    const today = new Date();
    const yearStart = new Date(today.getFullYear(), 0, 0);
    const diff = today - yearStart;
    const oneDay = 1000 * 60 * 60 * 24;
    const yearDay = Math.floor(diff / oneDay);
    const factIndex = yearDay % DAILY_FACTS.length;
    window.todayFactIndex = factIndex;
    document.getElementById("factBox").textContent = DAILY_FACTS[factIndex];
}
showDailyFact();
setInterval(showDailyFact, CONFIG.refreshMs.dailyFact);

/* ==========================================================================
   QUIZ Z BANKU PYTAŃ
   ========================================================================== */
// [pytanie, POPRAWNA, zła, zła, zła, wyjaśnienie] — kolejność odpowiedzi jest losowana
const QUIZ_BANK = [
    ["Który port jest domyślnie używany przez protokół HTTPS?", "443", "80", "21", "8080", "HTTPS działa na porcie 443, a HTTP na 80."],
    ["W której warstwie modelu OSI pracuje przełącznik (switch) L2?", "Łącza danych", "Fizycznej", "Sieciowej", "Transportowej", "Switch przełącza ramki na podstawie adresów MAC – to warstwa 2."],
    ["Jaka jest maska podsieci dla prefiksu /24?", "255.255.255.0", "255.255.0.0", "255.255.255.128", "255.0.0.0", "/24 to 24 jedynki: trzy pełne oktety."],
    ["Który protokół automatycznie przydziela hostom adresy IP?", "DHCP", "DNS", "ARP", "SNMP", "DHCP przydziela adres, maskę, bramę i DNS."],
    ["Które polecenie w Windows wyświetla pełną konfigurację IP?", "ipconfig /all", "ifconfig -a", "netstat -r", "tracert", "ipconfig /all pokazuje też adres MAC i serwery DNS."],
    ["Co oznacza uprawnienie chmod 754?", "rwxr-xr--", "rwxrwxr--", "rwxr-xr-x", "rw-r-xr--", "7 = rwx (właściciel), 5 = r-x (grupa), 4 = r-- (inni)."],
    ["Który poziom RAID zapewnia lustrzane odbicie dysków (mirroring)?", "RAID 1", "RAID 0", "RAID 5", "JBOD", "RAID 1 zapisuje te same dane na dwóch dyskach."],
    ["Jaka jest maksymalna długość segmentu skrętki w Ethernet (np. 1000BASE-T)?", "100 m", "50 m", "185 m", "500 m", "Limit to 100 m (90 m okablowania stałego + kable krosowe)."],
    ["Który protokół służy do bezpiecznego zdalnego dostępu do terminala?", "SSH", "Telnet", "FTP", "TFTP", "SSH szyfruje połączenie, Telnet przesyła dane jawnym tekstem."],
    ["Do czego służy polecenie sfc /scannow w Windows?", "Sprawdza i naprawia pliki systemowe", "Skanuje sieć w poszukiwaniu hostów", "Defragmentuje dysk", "Tworzy kopię zapasową systemu", "System File Checker weryfikuje integralność chronionych plików systemu."],
    ["Które polecenie w Linuksie wyświetla zawartość katalogu?", "ls", "cd", "pwd", "mkdir", "ls (list) wypisuje pliki i katalogi."],
    ["Jaki rekord DNS wskazuje adres IPv4 dla nazwy domenowej?", "A", "MX", "CNAME", "PTR", "Rekord A – adres IPv4, AAAA – IPv6, MX – poczta."],
    ["Do czego służy technologia PoE?", "Do zasilania urządzeń przez kabel Ethernet", "Do szyfrowania ruchu w sieci", "Do podziału sieci na VLAN-y", "Do zwiększenia zasięgu Wi-Fi", "Power over Ethernet zasila np. kamery IP i access pointy po skrętce."],
    ["Do czego służy VLAN?", "Do logicznego podziału sieci na segmenty", "Do zwiększenia prędkości łącza", "Do tłumaczenia adresów (NAT)", "Do automatycznego przydziału IP", "VLAN rozdziela domeny rozgłoszeniowe na jednym przełączniku."],
    ["Jaki znacznik HTML tworzy akapit?", "<p>", "<a>", "<div>", "<span>", "<p> to znacznik akapitu tekstu."],
    ["Która właściwość CSS zmienia kolor tekstu?", "color", "background-color", "font-style", "text-decoration", "background-color zmienia tło, color – tekst."],
    ["Która klauzula SQL filtruje wyniki PO grupowaniu (GROUP BY)?", "HAVING", "WHERE", "ORDER BY", "LIMIT", "WHERE działa przed grupowaniem, HAVING po nim."],
    ["Czym jest klucz obcy (FOREIGN KEY)?", "Kolumną odwołującą się do klucza głównego innej tabeli", "Kolumną z unikalnym identyfikatorem rekordu", "Indeksem przyspieszającym wyszukiwanie", "Hasłem do bazy danych", "Klucz obcy tworzy relację między tabelami."],
    ["Której metody HTTP używa się do pobrania zasobu bez jego modyfikacji?", "GET", "POST", "PUT", "DELETE", "GET jest bezpieczną metodą odczytu."],
    ["Co oznacza deklaracja const w JavaScript?", "Zmiennej nie można ponownie przypisać", "Zmienna jest globalna", "Zmienna może mieć tylko liczbę", "Zmienna istnieje tylko w funkcji", "const blokuje ponowne przypisanie (zawartość obiektu można nadal zmieniać)."],
    ["Jak najskuteczniej chronić aplikację przed SQL Injection?", "Zapytania parametryzowane (prepared statements)", "Ukrycie formularza w CSS", "Zmiana metody z GET na POST", "Ograniczenie długości pola tekstowego", "Parametry są przekazywane oddzielnie od kodu SQL."],
    ["Które polecenie SQL usuwa wybrane rekordy z tabeli?", "DELETE FROM tabela WHERE ...", "DROP TABLE tabela", "REMOVE ROW ...", "TRUNCATE COLUMN ...", "DELETE usuwa rekordy, DROP usuwa całą tabelę."],
    ["Co oznacza kod odpowiedzi HTTP 404?", "Nie znaleziono zasobu", "Żądanie zakończone sukcesem", "Błąd serwera", "Brak uprawnień", "404 Not Found. Sukces to 200, błąd serwera 500."],
    ["Do czego służą media queries w CSS?", "Do dopasowania wyglądu do rozmiaru i orientacji ekranu", "Do odtwarzania plików wideo", "Do pobierania danych z serwera", "Do animowania elementów", "Dzięki nim strona jest responsywna (RWD)."],
    ["Co jest celem normalizacji bazy danych?", "Ograniczenie redundancji i anomalii danych", "Szyfrowanie danych", "Zwiększenie rozmiaru bazy", "Utworzenie kopii zapasowej", "Normalizacja (1NF, 2NF, 3NF) porządkuje strukturę tabel."],

    // ---- INF.02: sieci, sprzęt, systemy ----
    ["Który adres IP należy do zakresu prywatnego (RFC 1918)?", "192.168.10.5", "172.32.0.1", "11.0.0.1", "169.254.1.1", "Zakresy prywatne: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16. Adresy 169.254.x.x to APIPA."],
    ["Ile bitów ma adres IPv6?", "128", "32", "64", "256", "IPv6 ma 128 bitów, a IPv4 – 32 bity."],
    ["Który protokół zamienia adres IP na adres MAC w sieci lokalnej?", "ARP", "DNS", "DHCP", "ICMP", "ARP (Address Resolution Protocol) mapuje adresy IP na MAC."],
    ["Które urządzenie łączy różne sieci IP i wybiera trasę pakietów?", "Router", "Przełącznik L2", "Koncentrator (hub)", "Wzmacniak (repeater)", "Router pracuje w warstwie 3 modelu OSI."],
    ["Jaki kolor ma pin 1 w standardzie okablowania T568B?", "Biało-pomarańczowy", "Biało-zielony", "Niebieski", "Brązowy", "W T568B pin 1 to biało-pomarańczowy, w T568A – biało-zielony."],
    ["Do czego służy polecenie ping?", "Sprawdza łączność z hostem (ICMP echo)", "Wyświetla tablicę routingu", "Skanuje otwarte porty", "Zmienia adres IP karty sieciowej", "Ping wysyła pakiety ICMP echo request i mierzy czas odpowiedzi."],
    ["Które polecenie w Windows pokazuje trasę pakietów do celu?", "tracert", "nslookup", "netstat", "arp -a", "tracert wypisuje kolejne routery na drodze. W Linuksie: traceroute."],
    ["Który system plików Windows obsługuje uprawnienia i szyfrowanie EFS?", "NTFS", "FAT32", "exFAT", "ext4", "NTFS obsługuje ACL, szyfrowanie EFS, kompresję i księgowanie."],
    ["Która macierz RAID daje striping bez żadnej redundancji?", "RAID 0", "RAID 1", "RAID 5", "RAID 6", "RAID 0 przyspiesza dostęp, ale awaria jednego dysku niszczy całą macierz."],
    ["Jaka jest minimalna liczba dysków w macierzy RAID 5?", "3", "2", "4", "5", "RAID 5 potrzebuje trzech dysków: dane i rozproszona parzystość."],
    ["Do czego służy Secure Boot w UEFI?", "Do uruchamiania tylko zaufanego, podpisanego oprogramowania rozruchowego", "Do szyfrowania całego dysku", "Do przyspieszania startu systemu", "Do tworzenia kopii zapasowej BIOS-u", "Secure Boot chroni przed bootkitami i niepodpisanymi bootloaderami."],
    ["Który moduł pamięci RAM jest typowy dla laptopów?", "SO-DIMM", "DIMM", "PCIe x1", "SATA", "SO-DIMM to krótsze moduły stosowane w laptopach i mini PC."],
    ["Przez jaką magistralę pracują dyski SSD NVMe?", "PCI Express", "SATA II", "IDE (PATA)", "VGA", "NVMe działa przez PCIe (najczęściej złącze M.2), dlatego jest szybszy od SATA."],
    ["Na którym porcie domyślnie działa SSH?", "22", "23", "25", "3389", "SSH – 22, Telnet – 23, SMTP – 25, RDP – 3389."],
    ["Który port jest domyślnie używany przez Pulpit zdalny (RDP)?", "3389", "22", "445", "5900", "RDP działa na porcie 3389 (TCP)."],
    ["Który port jest domyślny dla usługi DNS?", "53", "67", "110", "143", "DNS – 53, DHCP – 67/68, POP3 – 110, IMAP – 143."],
    ["Które polecenie w Linuksie zmienia właściciela pliku?", "chown", "chmod", "passwd", "usermod", "chown zmienia właściciela, a chmod – uprawnienia."],
    ["W jakim pliku Linux przechowuje hashe haseł użytkowników?", "/etc/shadow", "/etc/passwd", "/etc/group", "/etc/hosts", "/etc/shadow jest dostępny tylko dla roota, /etc/passwd – dla wszystkich."],
    ["Do czego służy Active Directory?", "Do centralnego zarządzania użytkownikami, komputerami i zasadami w domenie", "Do tworzenia kopii zapasowych", "Do przydzielania adresów IP", "Do filtrowania ruchu w sieci", "AD DS przechowuje konta, grupy i obiekty domeny Windows."],
    ["Czym są zasady grupy (GPO) w domenie Windows?", "Ustawieniami konfiguracji stosowanymi centralnie do komputerów i użytkowników", "Grupą użytkowników o tych samych uprawnieniach", "Harmonogramem kopii zapasowych", "Listą zablokowanych stron internetowych", "GPO pozwala np. wymusić tapetę, zablokować USB czy ustawić politykę haseł."],
    ["Która kopia zapasowa zapisuje tylko zmiany od ostatniej kopii (dowolnego typu)?", "Przyrostowa", "Różnicowa", "Pełna", "Lustrzana", "Przyrostowa – od ostatniej kopii, różnicowa – od ostatniej pełnej."],
    ["Który standard Wi-Fi jest oznaczany jako Wi-Fi 5?", "802.11ac", "802.11n", "802.11g", "802.11b", "Wi-Fi 5 to 802.11ac, Wi-Fi 6 to 802.11ax."],
    ["Jaki światłowód nadaje się do połączeń na duże odległości (kilometry)?", "Jednomodowy", "Wielomodowy", "Skrętka UTP", "Kabel koncentryczny", "Włókno jednomodowe ma cienki rdzeń i małe tłumienie."],
    ["Do czego służy NAT na routerze brzegowym?", "Do translacji adresów prywatnych na publiczne", "Do szyfrowania tunelu VPN", "Do przydzielania adresów DHCP", "Do blokowania reklam", "NAT pozwala wielu hostom z sieci prywatnej korzystać z jednego adresu publicznego."],
    ["Ile użytecznych adresów hostów ma sieć /30?", "2", "4", "6", "30", "/30 to 4 adresy, minus adres sieci i rozgłoszeniowy = 2 hosty."],
    ["Ile użytecznych adresów hostów ma sieć /24?", "254", "256", "255", "253", "256 adresów minus adres sieci i broadcast = 254."],

    // ---- INF.03: strony, aplikacje, bazy danych ----
    ["Który znacznik HTML5 oznacza blok nawigacji?", "<nav>", "<aside>", "<footer>", "<article>", "<nav> to semantyczny znacznik dla głównych odnośników nawigacyjnych."],
    ["Który atrybut dodaje tekst alternatywny do obrazka?", "alt", "title", "src", "href", "Atrybut alt pomaga czytnikom ekranu i wyświetla się, gdy obrazek się nie wczyta."],
    ["Co robi deklaracja display: flex w CSS?", "Włącza układ elastyczny (flexbox) dla elementów potomnych", "Ukrywa element", "Ustawia element na stałej pozycji", "Zmienia kolor tła", "Flexbox ułatwia rozmieszczanie elementów w wierszu lub kolumnie."],
    ["Który selektor CSS wybiera elementy z klasą „menu”?", ".menu", "#menu", "menu", "*menu", "Kropka oznacza klasę, hasz – identyfikator (id)."],
    ["Który operator w JavaScript porównuje wartość ORAZ typ?", "===", "==", "=", "!=", "=== to porównanie ścisłe: 5 === \"5\" daje false."],
    ["Jak wypisać komunikat w konsoli przeglądarki w JavaScript?", "console.log()", "System.out.println()", "printf()", "echo", "console.log() wypisuje dane w konsoli deweloperskiej."],
    ["Jak dodać element na koniec tablicy w JavaScript?", "push()", "pop()", "shift()", "unshift()", "push dodaje na koniec, unshift – na początek, pop usuwa ostatni."],
    ["Która jednostka CSS jest względna do rozmiaru czcionki?", "em", "px", "cm", "pt", "1em to rozmiar czcionki elementu; px, cm i pt są jednostkami bezwzględnymi."],
    ["Który język działa po stronie serwera?", "PHP", "CSS", "HTML", "SVG", "PHP jest wykonywany na serwerze, a przeglądarka dostaje gotowy HTML."],
    ["Które polecenie SQL dodaje nowy rekord do tabeli?", "INSERT INTO", "UPDATE", "SELECT", "ALTER TABLE", "INSERT INTO tabela (...) VALUES (...) dodaje wiersz."],
    ["Co robi JOIN w zapytaniu SQL?", "Łączy wiersze z dwóch tabel na podstawie powiązanych kolumn", "Usuwa duplikaty z wyników", "Sortuje wyniki zapytania", "Tworzy kopię tabeli", "JOIN pozwala pobierać dane z kilku powiązanych tabel naraz."],
    ["Które złączenie zwraca wszystkie wiersze z lewej tabeli, także bez dopasowania?", "LEFT JOIN", "INNER JOIN", "RIGHT JOIN", "CROSS JOIN", "Dla braku dopasowania kolumny z prawej tabeli mają wartość NULL."],
    ["Która funkcja agregująca SQL zwraca liczbę wierszy?", "COUNT()", "SUM()", "AVG()", "MAX()", "COUNT(*) zlicza wiersze, SUM sumuje, AVG liczy średnią."],
    ["Która postać normalna wymaga, by wartości w kolumnach były atomowe?", "1NF", "2NF", "3NF", "BCNF", "Pierwsza postać normalna: brak list i powtarzających się grup w komórkach."],
    ["Która metoda HTTP zwykle tworzy nowy zasób na serwerze?", "POST", "GET", "HEAD", "OPTIONS", "POST wysyła dane do utworzenia zasobu, GET tylko je pobiera."],
    ["Co oznacza kod odpowiedzi HTTP 301?", "Stałe przekierowanie", "Zasób został utworzony", "Brak zawartości", "Zakaz dostępu", "301 Moved Permanently; 201 to Created, 204 – No Content, 403 – Forbidden."],
    ["Czym jest atak XSS?", "Wstrzyknięciem złośliwego skryptu do strony wyświetlanej innym użytkownikom", "Atakiem na bazę danych przez zapytania SQL", "Przepełnieniem bufora w pamięci", "Podsłuchem sieci Wi-Fi", "Obrona: escapowanie danych wyjściowych, np. htmlspecialchars() w PHP."],
    ["Do czego służy funkcja password_hash() w PHP?", "Do bezpiecznego haszowania haseł", "Do szyfrowania połączenia HTTPS", "Do generowania losowych liczb", "Do sprawdzania długości hasła", "Hasło przechowujemy jako hash, a sprawdzamy je przez password_verify()."],
    ["Co robi polecenie git commit?", "Zapisuje zmiany w lokalnym repozytorium", "Wysyła zmiany na serwer zdalny", "Pobiera zmiany ze zdalnego repozytorium", "Tworzy nową gałąź", "Na serwer wysyła dopiero git push."],
    ["Który format danych jest najczęściej używany w API REST?", "JSON", "MP3", "TTF", "ISO", "JSON jest lekki i czytelny, a obsługuje go każdy język."],
];
// Runda quizu: QUIZ_LENGTH pytań, potem podsumowanie i automatyczny reset (totem działa bez dotyku).
const QUIZ_LENGTH = 5;
const QUIZ_REVEAL_MS = 25 * 1000;   // po tylu sekundach bez odpowiedzi pokazujemy poprawną
const QUIZ_NEXT_MS = 40 * 1000;     // po tylu sekundach przechodzimy dalej
const QUIZ_AFTER_ANSWER_MS = 20 * 1000;
const QUIZ_RESULT_MS = 15 * 1000;   // tyle widać wynik rundy, potem nowa runda
let quizState = { order: [], pos: 0, ok: 0, answered: 0, finished: false, cur: null, tReveal: null, tNext: null };

function clearQuizTimers() { clearTimeout(quizState.tReveal); clearTimeout(quizState.tNext); }
function setQuizMeta(extra) {
    const el = document.getElementById('quizMeta');
    if (el) el.textContent = extra;
}
function startQuizRound() {
    const idx = QUIZ_BANK.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {          // tasowanie Fisher–Yates
        const j = Math.floor(Math.random() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    quizState.order = idx.slice(0, QUIZ_LENGTH);
    quizState.pos = 0; quizState.ok = 0; quizState.answered = 0; quizState.finished = false;
    showQuizQuestion();
}
function getQuizScoreLine() {
    return `Pytanie ${quizState.pos + 1}/${QUIZ_LENGTH} · wynik ${quizState.ok}/${quizState.answered} · baza: ${QUIZ_BANK.length} pytań`;
}
function showQuizQuestion() {
    clearQuizTimers();
    const [q, good, ...rest] = QUIZ_BANK[quizState.order[quizState.pos]];
    const expl = rest.pop();
    const opts = [good, ...rest].map(t => ({ t, ok: t === good })).sort(() => Math.random() - 0.5);
    quizState.cur = { opts, expl, done: false };
    document.getElementById('quizQuestion').textContent = q;
    const box = document.getElementById('quizOptions');
    const ex = document.getElementById('quizExplanation');
    box.innerHTML = ''; ex.textContent = ''; ex.className = 'quiz-explanation';
    opts.forEach((o, n) => {
        const b = document.createElement('button');
        b.className = 'quiz-option';
        b.textContent = 'ABCD'[n] + '.  ' + o.t;
        b.onclick = () => {
            if (quizState.cur.done) return;
            quizState.cur.done = true;
            clearTimeout(quizState.tReveal); clearTimeout(quizState.tNext);
            box.querySelectorAll('button').forEach((x, k) => {
                x.disabled = true;
                if (opts[k].ok) x.classList.add('is-good');
            });
            quizState.answered++;
            if (o.ok) { quizState.ok++; b.classList.add('is-good'); ex.className = 'quiz-explanation is-good'; ex.textContent = '✅ Dobrze! ' + expl; }
            else { b.classList.add('is-bad'); ex.className = 'quiz-explanation is-bad'; ex.textContent = '❌ Poprawna odpowiedź jest zaznaczona na zielono. ' + expl; }
            setQuizMeta(getQuizScoreLine());
            quizState.tNext = setTimeout(advanceQuiz, QUIZ_AFTER_ANSWER_MS);
        };
        box.appendChild(b);
    });
    document.getElementById('quizNext').textContent = quizState.pos === QUIZ_LENGTH - 1 ? '🏁 Zobacz wynik' : '➡️ Następne pytanie';
    setQuizMeta(getQuizScoreLine());
    // bez dotyku: po chwili ujawniamy poprawną odpowiedź, potem idziemy dalej
    quizState.tReveal = setTimeout(revealQuizAnswer, QUIZ_REVEAL_MS);
    quizState.tNext = setTimeout(advanceQuiz, QUIZ_NEXT_MS);
}
function revealQuizAnswer() {
    if (!quizState.cur || quizState.cur.done) return;
    quizState.cur.done = true;
    document.querySelectorAll('#quizOptions button').forEach((x, k) => {
        x.disabled = true;
        if (quizState.cur.opts[k].ok) x.classList.add('is-good');
    });
    const ex = document.getElementById('quizExplanation');
    ex.className = 'quiz-explanation';
    ex.textContent = '💡 ' + quizState.cur.expl;
}
function showQuizResult() {
    clearQuizTimers();
    quizState.finished = true; quizState.cur = null;
    const q = document.getElementById('quizQuestion');
    const ex = document.getElementById('quizExplanation');
    document.getElementById('quizOptions').innerHTML = '';
    ex.className = 'quiz-explanation';
    if (quizState.answered === 0) {
        q.textContent = `🏁 To już wszystkie ${QUIZ_LENGTH} pytań tej rundy.`;
    } else {
        const verdict = quizState.ok >= 4 ? '🎉 Świetnie!' : quizState.ok >= 2 ? '👍 Nieźle!' : '📚 Następnym razem pójdzie lepiej!';
        q.textContent = `🏁 Koniec rundy — wynik: ${quizState.ok}/${QUIZ_LENGTH}. ${verdict}`;
    }
    ex.textContent = 'Za chwilę nowa runda…';
    document.getElementById('quizNext').textContent = '🔁 Nowa runda';
    setQuizMeta(`Runda: ${QUIZ_LENGTH} pytań · baza: ${QUIZ_BANK.length} pytań`);
    quizState.tNext = setTimeout(startQuizRound, QUIZ_RESULT_MS);
}
function advanceQuiz() {
    clearQuizTimers();
    if (quizState.finished) return startQuizRound();
    if (quizState.pos + 1 < QUIZ_LENGTH) { quizState.pos++; showQuizQuestion(); }
    else showQuizResult();
}
startQuizRound();

/* ==========================================================================
   IMIENINY
   ========================================================================== */
const NAMEDAYS = {

    "01-01": ["Mieczysław", "Mieszko"],
    "01-02": ["Abel", "Achacy", "Aspazja", "Grzegorz", "Makary"],
    "01-03": ["Danuta", "Genowefa", "Piotr"],
    "01-04": ["Aniela", "Dobromir", "Tytus"],
    "01-05": ["Edward", "Emilian", "Szymon"],
    "01-06": ["Andrzej", "Baltazar", "Kacper", "Melchior"],
    "01-07": ["Julian", "Lucjan", "Walenty"],
    "01-08": ["Artur", "Mścisław", "Seweryn"],
    "01-09": ["Alicja", "Feliks", "Julian"],
    "01-10": ["Dobrosław", "Jan", "Paweł"],
    "01-11": ["Feliks", "Honorata", "Matylda"],
    "01-12": ["Antoni", "Arkadiusz", "Benedykt"],
    "01-13": ["Bogumił", "Weronika"],
    "01-14": ["Feliks", "Marta", "Nina"],
    "01-15": ["Arnold", "Dąbrówka", "Paweł"],
    "01-16": ["Marceli", "Waleria"],
    "01-17": ["Antoni", "Jan", "Rościsław"],
    "01-18": ["Bogumiła", "Małgorzata", "Piotr"],
    "01-19": ["Henryk", "Mariusz", "Marta"],
    "01-20": ["Fabian", "Sebastian"],
    "01-21": ["Agnieszka", "Jarosław"],
    "01-22": ["Anastazy", "Wincenty"],
    "01-23": ["Ildefons", "Rajmund"],
    "01-24": ["Felicja", "Franciszek", "Rafał"],
    "01-25": ["Miłosz", "Paweł", "Tatiana"],
    "01-26": ["Lutosław", "Paulina", "Tymoteusz"],
    "01-27": ["Aniela", "Julian", "Przybysław"],
    "01-28": ["Agnieszka", "Karol", "Walerian"],
    "01-29": ["Franciszek", "Konstancja", "Zdzisław"],
    "01-30": ["Feliks", "Maciej", "Martyna"],
    "01-31": ["Jan", "Ksawery", "Marcelina"],
    "02-01": ["Brygida", "Seweryn", "Ignacy"],
    "02-02": ["Joanna", "Korneliusz", "Miłosława", "Maria"],
    "02-03": ["Błażej", "Oskar", "Telimena", "Stefan"],
    "02-04": ["Andrzej", "Gilbert", "Weronika"],
    "02-05": ["Agata", "Adelajda", "Jakub"],
    "02-06": ["Dorota", "Bogdan", "Paweł"],
    "02-07": ["Ryszard", "Teodor", "Partenia"],
    "02-08": ["Hieronim", "Piotr", "Sebastian"],
    "02-09": ["Eryka", "Apolonia", "Cyryl"],
    "02-10": ["Elwira", "Scholastyka", "Wilhelm"],
    "02-11": ["Olgierd", "Dezyderia", "Lucjan"],
    "02-12": ["Eulalia", "Modest", "Damian"],
    "02-13": ["Grzegorz", "Katarzyna", "Gilbert"],
    "02-14": ["Walenty", "Cyryl", "Metody"],
    "02-15": ["Jowita", "Faustyn", "Georgia"],
    "02-16": ["Danuta", "Julianna", "Daniel"],
    "02-17": ["Donat", "Zbigniew", "Łukasz"],
    "02-18": ["Szymon", "Konstancja", "Flawian"],
    "02-19": ["Arnold", "Konrad", "Marceli"],
    "02-20": ["Leon", "Ludmiła", "Eustachy"],
    "02-21": ["Eleonora", "Feliks", "Teodor"],
    "02-22": ["Marta", "Małgorzata", "Piotr"],
    "02-23": ["Romana", "Damian", "Izabela"],
    "02-24": ["Maciej", "Bogusz", "Sergiusz"],
    "02-25": ["Wiktor", "Cezary", "Zygfryd"],
    "02-26": ["Aleksander", "Mirosław", "Dionizy"],
    "02-27": ["Gabriel", "Anastazja", "Roman"],
    "02-28": ["Makary", "Roman", "Ludomir"],
    "02-29": ["Antonia", "August", "Dobrosiodł", "Oswald", "Roman"],
    "03-01": ["Antoni", "Dawid", "Edward"],
    "03-02": ["Alina", "Euzebiusz", "Joanna"],
    "03-03": ["Klemens", "Mirosław", "Radosław"],
    "03-04": ["Kazimierz", "Lucja", "Wincenty"],
    "03-05": ["Adrianna", "Florian", "Grzegorz"],
    "03-06": ["Paulina", "Wiktor", "Ryszard"],
    "03-07": ["Feliks", "Mieczysław", "Tomasz"],
    "03-08": ["Beata", "Jan", "Sławomir"],
    "03-09": ["Bogdan", "Cyprian", "Lidia"],
    "03-10": ["Aleksandra", "Franciszek", "Ludwika"],
    "03-11": ["Konstanty", "Zbigniew", "Mieczysława"],
    "03-12": ["Gabrysia", "Gwidon", "Łucja"],
    "03-13": ["Ewa", "Mikołaj", "Symeon"],
    "03-14": ["Matylda", "Stela", "Serafin"],
    "03-15": ["Krzysztof", "Klaudia", "Łukasz"],
    "03-16": ["Albert", "Julia", "Stefan"],
    "03-17": ["Patryk", "Marzena", "Zofia"],
    "03-18": ["Edward", "Kacper", "Agnieszka"],
    "03-19": ["Józef", "Marta", "Wacław"],
    "03-20": ["Andrzej", "Leon", "Róża"],
    "03-21": ["Benedykta", "Liborius", "Katarzyna"],
    "03-22": ["Łukasz", "Szymon", "Tekla"],
    "03-23": ["Emilia", "Gabriel", "Olga"],
    "03-24": ["Marek", "Roma", "Zbigniew"],
    "03-25": ["Cezary", "Maria", "Melania"],
    "03-26": ["Alina", "Mariusz", "Zdzisław"],
    "03-27": ["Eustachy", "Zenon", "Andrzej"],
    "03-28": ["Daria", "Karol", "Wiktoria"],
    "03-29": ["Hania", "Rufin", "Władysław"],
    "03-30": ["Joanna", "Ludwik", "Zofia"],
    "03-31": ["Balbina", "Mieczysław", "Wiktor"],
    "04-01": ["Irena", "Witold", "Teresa"],
    "04-02": ["Franciszek", "Marian", "Paweł"],
    "04-03": ["Richard", "Wincenty", "Julia"],
    "04-04": ["Aleksandra", "Gabriel", "Izabela"],
    "04-05": ["Adolf", "Emanuel", "Krystyna"],
    "04-06": ["Grzegorz", "Janina", "Wiktor"],
    "04-07": ["Herman", "Rufin", "Józefa"],
    "04-08": ["Julianna", "Józef", "Zygmunt"],
    "04-09": ["Mirosław", "Władysław", "Maria"],
    "04-10": ["Andrzej", "Marek", "Małgorzata"],
    "04-11": ["Feliks", "Leokadia", "Stanisław"],
    "04-12": ["Emma", "Julia", "Przemysław"],
    "04-13": ["Kasper", "Maria", "Ryszard"],
    "04-14": ["Helena", "Wojciech", "Justyna"],
    "04-15": ["Anita", "Marceli", "Wacław"],
    "04-16": ["Cecylia", "Jacek", "Szymon"],
    "04-17": ["Anna", "Marian", "Rudolf"],
    "04-18": ["Bogumił", "Czesław", "Ludwika"],
    "04-19": ["Emma", "Leon", "Zofia"],
    "04-20": ["Agnieszka", "Piotr", "Teodor"],
    "04-21": ["Feliks", "Konstancja", "Wiktor"],
    "04-22": ["Aleksander", "Natalia", "Sławomir"],
    "04-23": ["Jerzy", "Wojciech", "Zuzanna"],
    "04-24": ["Bolesław", "Ewa", "Norbert"],
    "04-25": ["Marek", "Maria", "Paweł"],
    "04-26": ["Alina", "Florian", "Władysław"],
    "04-27": ["Aleksandra", "Irena", "Kazimierz"],
    "04-28": ["Bogusław", "Maria", "Radosław"],
    "04-29": ["Katarzyna", "Piotr", "Robert"],
    "04-30": ["Joanna", "Ludwik", "Piotr"],
    "05-01": ["Józef", "Filip", "Walenty"],
    "05-02": ["Antonina", "Jan", "Michał"],
    "05-03": ["Jakub", "Krzysztof", "Sandra"],
    "05-04": ["Irena", "Monika", "Florian"],
    "05-05": ["Andrzej", "Marian", "Joanna"],
    "05-06": ["Eugenia", "Natasza", "Władysław"],
    "05-07": ["Ewa", "Michał", "Sławomir"],
    "05-08": ["Barbara", "Stanisław", "Maria"],
    "05-09": ["Dominik", "Mirosław", "Zuzanna"],
    "05-10": ["Aleksandra", "Cezary", "Teresa"],
    "05-11": ["Barbara", "Marian", "Mirosław"],
    "05-12": ["Ewa", "Leszek", "Stanisława"],
    "05-13": ["Andrzej", "Krystyna", "Radosław"],
    "05-14": ["Bonifacy", "Maciej", "Mieczysława"],
    "05-15": ["Irena", "Zbigniew", "Marek"],
    "05-16": ["Julian", "Stefan", "Tadeusz"],
    "05-17": ["Monika", "Paschalis", "Wacław"],
    "05-18": ["Anita", "Jan", "Julian"],
    "05-19": ["Celestyn", "Wiktoria", "Zenon"],
    "05-20": ["Bernard", "Maria", "Zofia"],
    "05-21": ["Ewa", "Helena", "Roman"],
    "05-22": ["Emil", "Jadwiga", "Zygmunt"],
    "05-23": ["Andrzej", "Irena", "Mieczysław"],
    "05-24": ["Donata", "Julia", "Wojciech"],
    "05-25": ["Magdalena", "Mirosław", "Sławomir"],
    "05-26": ["Elżbieta", "Kasper", "Maciej"],
    "05-27": ["Ewa", "Grzegorz", "Stefan"],
    "05-28": ["Augustyn", "Klemens", "Krystyna"],
    "05-29": ["Paulina", "Piotr", "Teodor"],
    "05-30": ["Ferdinand", "Katarzyna", "Wojciech"],
    "05-31": ["Klemens", "Marta", "Mikołaj"],
    "06-01": ["Jakub", "Barnaba", "Emilia"],
    "06-02": ["Marceli", "Tadeusz", "Marta"],
    "06-03": ["Aleksander", "Karolina", "Klemens"],
    "06-04": ["Franciszek", "Elżbieta", "Wiktor"],
    "06-05": ["Bogusław", "Anastazja", "Ewa"],
    "06-06": ["Norbert", "Czesław", "Marianna"],
    "06-07": ["Robert", "Jan", "Izabela"],
    "06-08": ["Jarosław", "Medard", "Ewa"],
    "06-09": ["Feliks", "Irena", "Ludwik"],
    "06-10": ["Andrzej", "Małgorzata", "Michał"],
    "06-11": ["Barnaba", "Leon", "Róża"],
    "06-12": ["Onufry", "Leon", "Franciszka"],
    "06-13": ["Antoni", "Grzegorz", "Patrycja"],
    "06-14": ["Elżbieta", "Justyn", "Tomasz"],
    "06-15": ["Witold", "Zofia", "Władysław"],
    "06-16": ["Stefan", "Angelika", "Bogdan"],
    "06-17": ["Lidia", "Leszek", "Maria"],
    "06-18": ["Julia", "Mieczysław", "Marcin"],
    "06-19": ["Gertruda", "Juliusz", "Paula"],
    "06-20": ["Barbara", "Raoul", "Sławomir"],
    "06-21": ["Alicja", "Ignacy", "Roman"],
    "06-22": ["Paulina", "Jan", "Wiktoria"],
    "06-23": ["Jacek", "Emil", "Danuta"],
    "06-24": ["Jan", "Łucja", "Święto Jana"],
    "06-25": ["Władysław", "Amelia", "Mieczysława"],
    "06-26": ["Paulina", "Tadeusz", "Wojciech"],
    "06-27": ["Cyryl", "Joanna", "Stefan"],
    "06-28": ["Ireneusz", "Krystyna", "Zbigniew"],
    "06-29": ["Piotr", "Paweł", "Maria"],
    "06-30": ["Marian", "Teodor", "Danuta"],
    "07-01": ["Mariana", "Jan", "Bartłomiej"],
    "07-02": ["Mikołaj", "Jagoda", "Oskar"],
    "07-03": ["Antoni", "Elżbieta", "Stefan"],
    "07-04": ["Malwina", "Marek", "Andrzej"],
    "07-05": ["Ksenia", "Michał", "Tadeusz"],
    "07-06": ["Ewa", "Tomasz", "Maria"],
    "07-07": ["Ryszard", "Wojciech", "Agnieszka"],
    "07-08": ["Olga", "Paweł", "Izabela"],
    "07-09": ["Ludwika", "Roman", "Radosław"],
    "07-10": ["Aleksandra", "Andrzej", "Walenty"],
    "07-11": ["Olga", "Paweł", "Juliusz"],
    "07-12": ["Maria", "Bernard", "Justyna"],
    "07-13": ["Stefan", "Teresa", "Eryk"],
    "07-14": ["Amelia", "Jacek", "Władysław"],
    "07-15": ["Bonifacy", "Marta", "Andrzej"],
    "07-16": ["Karolina", "Maksymilian", "Zofia"],
    "07-17": ["Bolesław", "Kamil", "Marta"],
    "07-18": ["Emil", "Maria", "Andrzej"],
    "07-19": ["Franciszek", "Łucja", "Stanisław"],
    "07-20": ["Aleksander", "Jan", "Anna"],
    "07-21": ["Daniel", "Wanda", "Mieczysław"],
    "07-22": ["Magdalena", "Julia", "Marek"],
    "07-23": ["Sławomir", "Anna", "Zbigniew"],
    "07-24": ["Krzysztof", "Kinga", "Adam"],
    "07-25": ["Anna", "Ewa", "Paweł"],
    "07-26": ["Anna", "Ignacy", "Grzegorz"],
    "07-27": ["Marta", "Wiktor", "Julia"],
    "07-28": ["Sławomir", "Mieczysław", "Alina"],
    "07-29": ["Krystyna", "Piotr", "Stefan"],
    "07-30": ["Jan", "Paweł", "Bogumił"],
    "07-31": ["Ignacy", "Ludwika", "Hieronim"],
    "08-01": ["Ferdynand", "Ignacy", "Piotr"],
    "08-02": ["Stefan", "Ewa", "Franciszek"],
    "08-03": ["Lidia", "Jakub", "Małgorzata"],
    "08-04": ["Jan", "Dominik", "Bogumił"],
    "08-05": ["Krzysztof", "Maria", "Dawid"],
    "08-06": ["Mikołaj", "Melania", "Wiktor"],
    "08-07": ["Justyna", "Oskar", "Sara"],
    "08-08": ["Cyryl", "Katarzyna", "Romuald"],
    "08-09": ["Roman", "Irena", "Marceli"],
    "08-10": ["Władysław", "Ewa", "Klemens"],
    "08-11": ["Zofia", "Wiktor", "Julia"],
    "08-12": ["Klara", "Andrzej", "Bogusław"],
    "08-13": ["Hipolit", "Anna", "Emil"],
    "08-14": ["Maksymilian", "Maria", "Stefan"],
    "08-15": ["Maria", "Józef", "Napoleon"],
    "08-16": ["Roch", "Tadeusz", "Elżbieta"],
    "08-17": ["Mieczysław", "Anita", "Andrzej"],
    "08-18": ["Helena", "Marian", "Grzegorz"],
    "08-19": ["Julia", "Bartłomiej", "Lucyna"],
    "08-20": ["Bernard", "Aneta", "Stefan"],
    "08-21": ["Jacek", "Róża", "Krystyna"],
    "08-22": ["Daria", "Józef", "Wanda"],
    "08-23": ["Andrzej", "Irena", "Ignacy"],
    "08-24": ["Bartłomiej", "Maria", "Zenon"],
    "08-25": ["Łucja", "Jacek", "Stanisław"],
    "08-26": ["Kazimierz", "Wanda", "Bolesław"],
    "08-27": ["Monika", "Augustyn", "Paweł"],
    "08-28": ["Stanisław", "Beata", "Grzegorz"],
    "08-29": ["Ryszard", "Sandra", "Justyna"],
    "08-30": ["Michał", "Krystyna", "Ludwik"],
    "08-31": ["Alojzy", "Sławomir", "Tadeusz"],
    "09-01": ["Bronisław", "Gaja", "Ryszard"],
    "09-02": ["Justyna", "Stefan", "Ziemowit"],
    "09-03": ["Józef", "Lidia", "Grzegorz"],
    "09-04": ["Rozalia", "Jan", "Maria"],
    "09-05": ["Henryk", "Teresa", "Adam"],
    "09-06": ["Michał", "Lidia", "Seweryn"],
    "09-07": ["Regina", "Ludwik", "Jacek"],
    "09-08": ["Maria", "Adrianna", "Mieczysław"],
    "09-09": ["Anna", "Antoni", "Stanisław"],
    "09-10": ["Aleksandra", "Tomasz", "Igor"],
    "09-11": ["Daniel", "Sylwia", "Bartłomiej"],
    "09-12": ["Mikołaj", "Emilia", "Julia"],
    "09-13": ["Krystyna", "Andrzej", "Lidia"],
    "09-14": ["Pius", "Maria", "Piotr"],
    "09-15": ["Mieczysław", "Aleksandra", "Ignacy"],
    "09-16": ["Kornelia", "Jerzy", "Henryk"],
    "09-17": ["Stefan", "Franciszek", "Zofia"],
    "09-18": ["Irena", "Marek", "Ludwika"],
    "09-19": ["Józef", "Zuzanna", "Maksymilian"],
    "09-20": ["Katarzyna", "Czesław", "Bernard"],
    "09-21": ["Mateusz", "Teresa", "Michał"],
    "09-22": ["Filip", "Ewa", "Józef"],
    "09-23": ["Otylia", "Krzysztof", "Maria"],
    "09-24": ["Gerard", "Maria", "Teodor", "Tomir", "Uniegost"],
    "09-25": ["Łucja", "Florian", "Paweł"],
    "09-26": ["Kosma", "Elżbieta", "Sylwester"],
    "09-27": ["Wincenty", "Ksenia", "Tomasz"],
    "09-28": ["Wacław", "Hania", "Łukasz"],
    "09-29": ["Michał", "Jacek", "Daniel"],
    "09-30": ["Hieronim", "Zofia", "Paweł"],
    "10-01": ["Heloiza", "Remigiusz", "Świętosawa"],
    "10-02": ["Teodor", "Aniela", "Julian"],
    "10-03": ["Franciszek", "Zofia", "Wincenty"],
    "10-04": ["Franciszka", "Jacek", "Justyna"],
    "10-05": ["Waleria", "Eryk", "Igor"],
    "10-06": ["Bruno", "Teresa", "Michał"],
    "10-07": ["Maria", "Ryszard", "Olga"],
    "10-08": ["Szymon", "Jadwiga", "Irena"],
    "10-09": ["Denis", "Wiktoria", "Anna"],
    "10-10": ["Franciszek", "Eugeniusz", "Maria"],
    "10-11": ["Brygida", "Wilhelm", "Seweryn"],
    "10-12": ["Wilhelmina", "Jan", "Ludwik"],
    "10-13": ["Edward", "Celina", "Krystyna"],
    "10-14": ["Karolina", "Andrzej", "Honorata"],
    "10-15": ["Teresa", "Michał", "Krzysztof"],
    "10-16": ["Jadwiga", "Florian", "Michał"],
    "10-17": ["Małgorzata", "Antoni", "Marcin"],
    "10-18": ["Łukasz", "Janina", "Tomasz"],
    "10-19": ["Wiktor", "Zofia", "Paweł"],
    "10-20": ["Jacek", "Ksenia", "Mieczysław"],
    "10-21": ["Urszula", "Kamil", "Jakub"],
    "10-22": ["Marek", "Hania", "Julian"],
    "10-23": ["Emil", "Irena", "Aleksandra"],
    "10-24": ["Antoni", "Rafał", "Małgorzata"],
    "10-25": ["Beata", "Łucja", "Bogdan"],
    "10-26": ["Daria", "Konrad", "Alojzy"],
    "10-27": ["Izydor", "Olga", "Sławomir"],
    "10-28": ["Judyta", "Sebastian", "Władysław"],
    "10-29": ["Michał", "Zenon", "Bożena"],
    "10-30": ["Łukasz", "Leon", "Julia"],
    "10-31": ["Oktawia", "Wiktor", "Marian"],
    "11-01": ["Anna", "Augustyn", "Bożena", "Elżbieta", "Franciszek", "Grzegorz", "Henryk", "Hubert", "Jakub", "Jan", "Jerzy", "Józef", "Kazimierz", "Krystyna", "Maria", "Mieczysław", "Paulina", "Rafał", "Ryszard", "Teresa", "Tomasz", "Wacław", "Wiktoria"],
    "11-02": ["Adolf", "Alina", "Bronisław", "Dionizy", "Dominik", "Ewa", "Ludwik", "Maria", "Mateusz", "Michał", "Mieczysław", "Olga", "Patrycja", "Piotr", "Romuald", "Stefan", "Sylwia", "Władysław"],
    "11-03": ["Hubert", "Kornelia", "Zenon"],
    "11-04": ["Karol", "Filip", "Maria"],
    "11-05": ["Wincenty", "Sylvia", "Daria"],
    "11-06": ["Leon", "Elżbieta", "Melania"],
    "11-07": ["Hubert", "Klemens", "Edward"],
    "11-08": ["Bernard", "Dymitr", "Teodor"],
    "11-09": ["Teodor", "Leonard", "Beata"],
    "11-10": ["Andrzej", "Eugeniusz", "Maurycy"],
    "11-11": ["Maria", "Mikołaj", "Karolina"],
    "11-12": ["Renata", "Wacław", "Grzegorz"],
    "11-13": ["Stanisław", "Kasia", "Jan"],
    "11-14": ["Jacek", "Filip", "Mieczysław"],
    "11-15": ["Albert", "Amelia"],
    "11-16": ["Marcjan", "Gertruda", "Błażej"],
    "11-17": ["Grzegorz", "Salomea", "Filip"],
    "11-18": ["Klaudia", "Romuald", "Zygmunt"],
    "11-19": ["Elżbieta", "Patryk", "Rafał"],
    "11-20": ["Andrzej", "Edyta", "Sylwia"],
    "11-21": ["Marian", "Cecylia", "Jan"],
    "11-22": ["Artur", "Kazimiera", "Aleksander"],
    "11-23": ["Klemens", "Aleksander", "Renata"],
    "11-24": ["Rafał", "Marta", "Kornelia"],
    "11-25": ["Katarzyna", "Andrzej", "Marian"],
    "11-26": ["Jan", "Zenon", "Cecylia"],
    "11-27": ["Elżbieta", "Władysław", "Janina"],
    "11-28": ["Jakub", "Stefania", "Antoni"],
    "11-29": ["Błażej", "Zofia", "Barbara"],
    "11-30": ["Andrzej", "Maura", "Justyna"],
    "12-01": ["Eligiusz", "Natalia", "Edmund"],
    "12-02": ["Barbara", "Balbina", "Franciszek"],
    "12-03": ["Aleksander", "Franciszek", "Justyna"],
    "12-04": ["Anna", "Barbara", "Grzegorz"],
    "12-05": ["Krzysztof", "Maria", "Sabina"],
    "12-06": ["Mikołaj", "Nikola", "Zofia"],
    "12-07": ["Ambroży", "Kornelia", "Stanisław"],
    "12-08": ["Maria", "Mieczysław", "Stefania"],
    "12-09": ["Anna", "Lech", "Wanda"],
    "12-10": ["Jolanta", "Roman", "Zygmunt"],
    "12-11": ["Daniel", "Wacław", "Anna"],
    "12-12": ["Aleksander", "Dariusz", "Ryszard"],
    "12-13": ["Łukasz", "Lucyna", "Eugeniusz"],
    "12-14": ["Barbara", "Albert", "Emil"],
    "12-15": ["Natasza", "Maria", "Tomasz"],
    "12-16": ["Adelaide", "Maria", "Zygmunt"],
    "12-17": ["Olimpia", "Maria", "Nataniel"],
    "12-18": ["Grzegorz", "Lucyna", "Jagoda"],
    "12-19": ["Faustyna", "Gabriela", "Jan"],
    "12-20": ["Dominik", "Rafał", "Magdalena"],
    "12-21": ["Piotr", "Tomasz", "Andrzej"],
    "12-22": ["Żaneta", "Julian", "Urszula"],
    "12-23": ["Ignacy", "Maria", "Olga"],
    "12-24": ["Adam", "Ewa", "Józef"],
    "12-25": ["Jezus"],
    "12-26": ["Szczepan", "Maria", "Stefan"],
    "12-27": ["Jan", "Tomasz", "Marian"],
    "12-28": ["Sylwester", "Jacek", "Edward"],
    "12-29": ["Tomasz", "Maria", "Sabina"],
    "12-30": ["Mieczysław", "Żaneta", "Andrzej"],
    "12-31": ["Sylwester", "Daniel", "Wiktoria"]

};

function updateNameday() {
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const key = `${month}-${day}`;
    const names = NAMEDAYS[key];
    const el = document.getElementById('namedayValue');
    el.textContent = names ? names.join(', ') : 'Brak danych na dziś.';
    // Wersja "na żywo" (kalendarz PL) nadpisuje tabelę lokalną, jeśli API odpowie
    fetch('https://api.abalin.net/today?country=pl&timezone=Europe/Warsaw').then(r => r.json()).then(d => {
        const n = d && d.data && d.data.namedays && d.data.namedays.pl;
        if (n && typeof n === 'string') el.textContent = n;
    }).catch(() => {});
}
updateNameday();
setInterval(updateNameday, CONFIG.refreshMs.nameday);

/* ==========================================================================
   NIETYPOWE ŚWIĘTA
   ========================================================================== */
async function loadHolidays() {
    const today = new Date();
    const day = today.getDate();
    const month = today.getMonth() + 1;
    const monthName = MONTHS_GENITIVE[month - 1];
    const url = `https://pniedzwiedzinski.github.io/kalendarz-swiat-nietypowych/${month}/${day}.json`;
    const container = document.getElementById('holidayText');
    try {
        const res = await fetch(url);
        const list = await res.json();
        if (list.length === 0) {
            container.innerHTML = `Dziś, ${day} ${monthName}, nie obchodzimy żadnych nietypowych świąt. 😴`;
        } else {
            let text = `Dziś (${day} ${monthName}) obchodzimy:<ul>`;
            text += list.map(s => `<li>${escapeHtml(s.name)}</li>`).join('');
            text += '</ul>';
            container.innerHTML = text;
        }
    } catch (e) {
        console.error('Błąd:', e);
        container.innerHTML = 'Nie udało się wczytać świąt 😕';
    }
}
loadHolidays();
setInterval(loadHolidays, CONFIG.refreshMs.holidays);

/* ==========================================================================
   AKTUALNOŚCI ZE STRONY SZKOŁY
   ========================================================================== */
const newsFallback = [
    { title: "14 września – Dzień Programisty", date: "17 września 2026", link: "https://www.zsi.kielce.pl/blog/2026/09/17/14-wrzesnia-dzien-programisty/" },
    { title: "Projekt „Dziś uczeń – jutro student” – nabór na rok szkolny 2026/2027", date: "11 września 2026", link: "https://www.zsi.kielce.pl/blog/2026/09/11/projekt-dzis-uczen-jutro-student-nabor-na-rok-szkolny-2026-2027/" },
    { title: "Spotkania z rodzicami", date: "7 września 2026", link: "https://www.zsi.kielce.pl/blog/2026/09/07/spotkania-z-rodzicami-3/" },
    { title: "Spotkanie z rodzicami uczniów klas pierwszych", date: "31 sierpnia 2026", link: "https://www.zsi.kielce.pl/blog/2026/08/31/spotkanie-z-rodzicami-uczniow-klas-pierwszych-2/" }
];

// Karty z aktualnościami — sam tekst (tytuł + data), bez zdjęć. Dane te same → nie przerysowujemy listy.
function renderNews(items, id = 'newsList') {
    const ul = document.getElementById(id);
    if (!ul) return;
    const list = items.slice(0, 4);
    const sig = JSON.stringify(list.map(i => [i.link, i.title, i.date]));
    if (ul.dataset.sig === sig) return;
    ul.dataset.sig = sig;
    ul.innerHTML = "";
    list.forEach(it => {
        const li = document.createElement('li');
        const d = document.createElement('span');
        d.className = 'news-date';
        d.textContent = it.date;
        const a = document.createElement('a');
        a.href = it.link; a.target = "_blank"; a.rel = "noopener noreferrer";
        a.textContent = it.title;
        li.append(d, a);
        ul.appendChild(li);
    });
}

const formatDatePl = d => new Date(d).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

// Pobiera 4 ostatnie wpisy ze strony na WordPressie: najpierw REST API, w razie błędu (np. CORS) kanał RSS przez rss2json.
async function fetchWpPosts(site) {
    try {
        const r = await fetch(`${site}/wp-json/wp/v2/posts?per_page=4&_fields=title,link,date`);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const data = await r.json();
        if (!Array.isArray(data) || !data.length) throw new Error('Brak danych');
        return data.map(p => ({
            title: decodeEntities(p.title && p.title.rendered ? p.title.rendered : 'Aktualność'),
            date: formatDatePl(p.date),
            link: p.link
        }));
    } catch (e) {
        console.warn('REST niedostępny, próbuję RSS:', site, e);
        const j = await fetch('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(site + '/feed/')).then(r => r.json());
        if (j.status !== 'ok' || !j.items || !j.items.length) throw new Error('RSS');
        return j.items.slice(0, 4).map(i => ({
            title: decodeEntities(i.title),
            date: formatDatePl(String(i.pubDate).replace(' ', 'T')),
            link: i.link
        }));
    }
}
async function loadNews() {
    try {
        renderNews(await fetchWpPosts(CONFIG.schoolSiteUrl));
    } catch (e) {
        console.error("Błąd aktualności:", e);
        renderNews(newsFallback);
    }
}
loadNews();
setInterval(loadNews, CONFIG.refreshMs.news);

/* ==========================================================================
   RADIOWĘZEŁ: EQUALIZER
   ========================================================================== */
const bellAudio = document.getElementById('bellAudio');
const equalizerBars = document.getElementById('equalizerBars');
if (bellAudio) {
    bellAudio.addEventListener('play', () => equalizerBars.classList.add('is-playing'));
    bellAudio.addEventListener('pause', () => equalizerBars.classList.remove('is-playing'));
    bellAudio.addEventListener('ended', () => equalizerBars.classList.remove('is-playing'));
}

/* ==========================================================================
   RADIOWĘZEŁ: KOLEJKA UTWORÓW
   ========================================================================== */
const QUEUE_VISIBLE_COUNT = 5;               // ile utworów z kolejki pokazać (reszta się nie mieści na totemie)

function formatQueueTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' });
}
function formatQueueDuration(sec) {
    sec = Number(sec);
    if (!(sec > 0)) return '';
    return Math.floor(sec / 60) + ':' + String(Math.round(sec % 60)).padStart(2, '0');
}
function queueMessage(list, text) {
    list.replaceChildren();
    const li = document.createElement('li');
    li.className = 'queue-empty';
    li.textContent = text;
    list.appendChild(li);
}
// Mała pomoc: tworzy element z klasą i tekstem
function createEl(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
}

// Pętla po tablicy piosenek: dla każdej powstaje jeden <li> z okładką, tytułem, autorem i godziną emisji
function renderQueue(songs) {
    const list = document.getElementById('queueList');
    if (!list) return;
    if (!songs.length) return queueMessage(list, 'Kolejka jest pusta');

    list.replaceChildren();
    songs.slice(0, QUEUE_VISIBLE_COUNT).forEach((song, i) => {
        const li = createEl('li', 'queue-item');
        li.appendChild(createEl('span', 'queue-pos', i + 1));

        const cover = createEl('img', 'queue-cover');
        cover.alt = '';
        cover.loading = 'lazy';
        cover.referrerPolicy = 'no-referrer';
        cover.onerror = () => { cover.style.visibility = 'hidden'; };
        if (song.coverUrl) cover.src = song.coverUrl;
        li.appendChild(cover);

        const text = createEl('div', 'queue-text');
        text.appendChild(createEl('strong', 'queue-title', song.title || 'Bez tytułu'));
        text.appendChild(createEl('span', 'queue-author', song.author || ''));
        li.appendChild(text);

        const when = createEl('div', 'queue-when');
        when.appendChild(createEl('span', 'queue-time', formatQueueTime(song.estimatedPlayAt)));
        when.appendChild(createEl('span', 'queue-dur', formatQueueDuration(song.durationSeconds)));
        li.appendChild(when);

        list.appendChild(li);
    });
}

// Serwer radia nie wysyła nagłówków CORS, więc totem nie może czytać jego API wprost. Kolejkę pobiera
// workflow GitHub Actions (.github/workflows/queue.yml) i zapisuje do pliku na gałęzi „queue-data”;
// stąd ją czytamy (raw.githubusercontent.com wysyła nagłówki CORS). Adres jest w CONFIG.queueUrl.
async function fetchQueueJson() {
    if (!CONFIG.queueUrl) throw new Error('Brak adresu kolejki: ustaw CONFIG.queueUrl');
    const r = await fetch(CONFIG.queueUrl + '?t=' + Date.now(), { cache: 'no-store' });   // ?t= omija bufor CDN
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
}

async function loadQueue() {
    const list = document.getElementById('queueList');
    if (!list || document.documentElement.classList.contains('is-night')) return;
    try {
        const data = await fetchQueueJson();
        const songs = Array.isArray(data.queue) ? data.queue : [];
        // plik może mieć kilka minut, więc pomijamy utwory, które już się skończyły
        const now = Date.now();
        renderQueue(songs.filter(s => {
            const t = Date.parse(s.estimatedPlayAt);
            return isNaN(t) || t + (Number(s.durationSeconds) || 0) * 1000 > now;
        }));
    } catch (e) {
        console.error('Błąd kolejki radiowęzła:', e);
        // zostawiamy ostatnio wyświetloną kolejkę; komunikat tylko, gdy nic jeszcze nie ma
        if (!list.querySelector('.queue-item')) queueMessage(list, 'Kolejka chwilowo niedostępna');
    }
}
loadQueue();
setInterval(loadQueue, CONFIG.refreshMs.queue);

/* ==========================================================================
   GALERIA: LIGHTBOX
   ========================================================================== */
function openLightbox(src, alt) {
    document.getElementById('lightboxImage').src = src;
    document.getElementById('lightboxImage').alt = alt || '';
    document.getElementById('lightbox').classList.add('is-open');
}
function closeLightbox() {
    document.getElementById('lightbox').classList.remove('is-open');
    document.getElementById('lightboxImage').src = '';
}
document.querySelectorAll('#erasmusGallery img').forEach(img => {
    img.style.cursor = 'zoom-in';
    img.tabIndex = 0;
    img.addEventListener('click', () => openLightbox(img.src, img.alt));
    img.addEventListener('keydown', e => { if (e.key === 'Enter') openLightbox(img.src, img.alt); });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLightbox(); });

/* ==========================================================================
   PASEK PRZEWIJANY (TICKER)
   ========================================================================== */
function buildTicker() {
    // Pasek: pogoda + prognoza (jeden wpis), powietrze, urodzeni, zmarli i kursy.
    // Tych informacji nie ma w kafelkach, więc nic się nie dubluje.
    const track = document.getElementById('tickerTrack');
    if (!track) return;
    const weather = tickerData.wx
        ? `🌡️ ${tickerData.wx}${tickerData.forecast ? ' · dalej: ' + tickerData.forecast : ''}`
        : (tickerData.forecast ? `🌡️ Kielce, prognoza: ${tickerData.forecast}` : '');
    const parts = [weather, tickerData.air, tickerData.births, tickerData.deaths, tickerData.fx].filter(Boolean);
    if (!parts.length) return;
    const html = parts.map(p => `<span class="ticker-item">${escapeHtml(p)}<span class="ticker-separator">●</span></span>`).join('');
    track.innerHTML = `<span class="ticker-half">${html}</span><span class="ticker-half">${html}</span>`;
    const chars = parts.reduce((s, p) => s + p.length, 0);
    track.style.animationDuration = Math.max(40, Math.round(chars * 0.2)) + 's';
}
setTimeout(buildTicker, 1500);
setInterval(buildTicker, CONFIG.refreshMs.ticker);


/* ==========================================================================
   POWIETRZE I SŁOŃCE
   Źródło: Open-Meteo (bez klucza).
   ========================================================================== */
function aqiLabel(v) {
    if (v == null) return '—';
    if (v <= 20) return 'bardzo dobra';
    if (v <= 40) return 'dobra';
    if (v <= 60) return 'umiarkowana';
    if (v <= 80) return 'dostateczna';
    if (v <= 100) return 'zła';
    return 'bardzo zła';
}
function kvRow(label, value) {
    const li = document.createElement('li');
    const a = document.createElement('span'); a.textContent = label;
    const b = document.createElement('strong'); b.textContent = value;
    li.append(a, b);
    return li;
}
async function loadAirAndSun() {
    const ul = document.getElementById('sunList');
    try {
        const q = `latitude=${CONFIG.location.lat}&longitude=${CONFIG.location.lon}&timezone=Europe%2FWarsaw`;
        const [air, sun] = await Promise.all([
            fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=european_aqi,pm2_5,pm10`).then(r => r.json()),
            fetch(`https://api.open-meteo.com/v1/forecast?${q}&daily=sunrise,sunset,uv_index_max&forecast_days=1`).then(r => r.json())
        ]);
        tickerData.air = `🌫️ Powietrze w Kielcach: ${aqiLabel(air.current.european_aqi)} (AQI ${Math.round(air.current.european_aqi)}) · PM2.5: ${Math.round(air.current.pm2_5)} · PM10: ${Math.round(air.current.pm10)} µg/m³`;
        const rise = sun.daily.sunrise[0], set = sun.daily.sunset[0];
        const mins = Math.round((new Date(set) - new Date(rise)) / 60000);
        ul.innerHTML = '';
        ul.append(
            kvRow('Wschód słońca', rise.slice(11, 16)),
            kvRow('Zachód słońca', set.slice(11, 16)),
            kvRow('Długość dnia', `${Math.floor(mins / 60)} h ${mins % 60} min`),
            kvRow('Maks. indeks UV', String(Math.round(sun.daily.uv_index_max[0])))
        );
        buildTicker();
    } catch (e) {
        console.error('Błąd Open-Meteo:', e);
        ul.innerHTML = '<li>Brak danych 😕</li>';
    }
}
loadAirAndSun();
setInterval(loadAirAndSun, CONFIG.refreshMs.air);

/* ==========================================================================
   KURSY WALUT
   Źródło: NBP, tabela A.
   ========================================================================== */
async function loadFx() {
    try {
        const data = await fetch('https://api.nbp.pl/api/exchangerates/tables/A/last/2/?format=json').then(r => r.json());
        const [prev, cur] = data;
        const parts = ['EUR', 'USD', 'GBP', 'CHF', 'CZK', 'NOK', 'SEK', 'UAH'].map(code => {
            const r = cur.rates.find(x => x.code === code), p = prev.rates.find(x => x.code === code);
            if (!r) return null;
            const arrow = p ? (r.mid > p.mid ? ' ▲' : r.mid < p.mid ? ' ▼' : ' ▬') : '';
            return `${code} ${r.mid.toFixed(code === 'CZK' || code === 'UAH' || code === 'NOK' || code === 'SEK' ? 4 : 4).replace('.', ',')} zł${arrow}`;
        }).filter(Boolean);
        tickerData.fx = `💶 Kursy NBP z ${cur.effectiveDate}: ${parts.join(' · ')}`;
        buildTicker();
    } catch (e) { console.error('Błąd NBP:', e); }
}
loadFx();
setInterval(loadFx, CONFIG.refreshMs.fx);

/* ==========================================================================
   TEGO DNIA W HISTORII
   Źródło: Wikipedia PL.
   ========================================================================== */
async function historyPl(now) {
    const title = encodeURIComponent(`${now.getDate()}_${MONTHS_GENITIVE[now.getMonth()]}`);
    const html = await fetch(`https://pl.wikipedia.org/api/rest_v1/page/html/${title}`).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out = { events: [], births: [], deaths: [] };
    let kind = '';
    doc.querySelectorAll('h2, h3, li').forEach(el => {
        if (/^H[23]$/.test(el.tagName)) {
            const t = el.textContent;
            kind = /urodzi/i.test(t) ? 'births' : /zmarl/i.test(t) ? 'deaths' : /wydarzenia/i.test(t) ? 'events' : (el.tagName === 'H2' ? '' : kind);
            return;
        }
        if (!kind) return;
        const m = el.textContent.trim().match(/^(\d{3,4})\s*[–—-]\s*(.+)$/s);
        if (m) out[kind].push({ year: +m[1], text: m[2].replace(/\s+/g, ' ').replace(/\[\d+\]/g, '') });
    });
    return out;
}
async function historyEn(now) {
    const get = t => fetch(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/${t}/${now.getMonth() + 1}/${now.getDate()}`).then(r => r.json()).then(d => (d[t] || []).filter(e => e.text && e.year).map(e => ({ year: e.year, text: e.text })));
    const [events, births, deaths] = await Promise.all([get('events'), get('births'), get('deaths')]);
    return { events, births, deaths };
}
function fillHistory(id, ev, n) {
    const ul = document.getElementById(id);
    if (!ev || !ev.length) { ul.innerHTML = '<li>Brak danych 😕</li>'; return; }
    ev.sort((x, y) => x.year - y.year);
    // rozsądny rozrzut lat: od starszych po najnowsze
    const step = n > 1 ? (ev.length - 1) / (n - 1) : 0;
    const pick = [...new Set(Array.from({ length: n }, (_, k) => ev[Math.round(k * step * 0.97)]))];
    ul.innerHTML = '';
    pick.forEach(e => {
        const li = document.createElement('li');
        const y = document.createElement('span'); y.className = 'ev-date'; y.textContent = e.year;
        li.append(y, document.createTextNode(e.text.length > 150 ? e.text.slice(0, 147) + '…' : e.text));
        ul.append(li);
    });
}
// Urodzeni i zmarli trafiają na dolny pasek: po TICKER_HISTORY_COUNT wpisów każdego rodzaju (razem 4), skrócone.
const TICKER_HISTORY_COUNT = 2;
function shortenForTicker(t, max = 56) {
    t = String(t).replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();   // bez nawiasów, np. „(zm. 1955)”
    if (t.length <= max) return t;
    const cut = t.slice(0, max), sp = cut.lastIndexOf(' ');
    return cut.slice(0, sp > 28 ? sp : max).replace(/[\s,;:–-]+$/, '') + '…';
}
function historyTickerLine(list, label, n) {
    if (!list || !list.length) return '';
    const sorted = [...list].sort((x, y) => x.year - y.year);
    const modern = sorted.filter(e => e.year >= 1700);            // starożytność rzadko coś mówi uczniom
    const pool = modern.length >= n ? modern : sorted;
    const picks = Array.from({ length: Math.min(n, pool.length) }, (_, k) => pool[Math.floor((k + 0.5) * pool.length / Math.min(n, pool.length))]);
    return `${label}: ` + picks.map(e => `${e.year} ${shortenForTicker(e.text)}`).join(' · ');
}
async function loadHistory() {
    const now = new Date();
    let h = null;
    for (const src of [historyPl, historyEn]) {
        try { const r = await src(now); if (r.events.length || r.births.length || r.deaths.length) { h = r; break; } } catch (e) { console.error('Historia:', e); }
    }
    if (!h) h = { events: [], births: [], deaths: [] };
    if (!h.births.length || !h.deaths.length) { try { const en = await historyEn(now); h.births = h.births.length ? h.births : en.births; h.deaths = h.deaths.length ? h.deaths : en.deaths; } catch (e) {} }
    fillHistory('historyList', h.events, 4);
    tickerData.births = historyTickerLine(h.births, '🎂 Tego dnia urodzili się', TICKER_HISTORY_COUNT);
    tickerData.deaths = historyTickerLine(h.deaths, '🕯️ Tego dnia zmarli', TICKER_HISTORY_COUNT);
    buildTicker();
}
loadHistory();
setInterval(loadHistory, CONFIG.refreshMs.history);


/* ==========================================================================
   PROGNOZA NA 3 DNI
   Źródło: Open-Meteo. Trafia na pasek razem z pogodą.
   ========================================================================== */
async function loadForecast() {
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${CONFIG.location.lat}&longitude=${CONFIG.location.lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FWarsaw&forecast_days=4`;
        const d = (await fetch(url).then(r => r.json())).daily;
        const parts = [];
        const WEEKDAYS_SHORT = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
        for (let i = 1; i < 4; i++) {
            const dow = i === 1 ? 'jutro' : WEEKDAYS_SHORT[new Date(d.time[i] + 'T12:00:00').getDay()];
            parts.push(`${dow} ${Math.round(d.temperature_2m_min[i])}…${Math.round(d.temperature_2m_max[i])}° 💧${d.precipitation_probability_max[i] ?? 0}%`);
        }
        tickerData.forecast = parts.join(', ');
        buildTicker();
    } catch (e) { console.error('Prognoza:', e); }
}
loadForecast();
setInterval(loadForecast, CONFIG.refreshMs.forecast);

/* ==========================================================================
   MIĘDZYNARODOWA STACJA KOSMICZNA (ISS)
   Źródło: wheretheiss.at.
   ========================================================================== */
function distKm(lat1, lon1, lat2, lon2) {
    const R = 6371, rad = x => x * Math.PI / 180;
    const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}
async function loadIss() {
    const ul = document.getElementById('issList');
    try {
        const s = await fetch('https://api.wheretheiss.at/v1/satellites/25544').then(r => r.json());
        ul.innerHTML = '';
        ul.append(
            kvRow('Pozycja', `${Math.abs(s.latitude).toFixed(1)}°${s.latitude >= 0 ? 'N' : 'S'} ${Math.abs(s.longitude).toFixed(1)}°${s.longitude >= 0 ? 'E' : 'W'}`),
            kvRow('Wysokość', `${Math.round(s.altitude)} km`),
            kvRow('Prędkość', `${Math.round(s.velocity).toLocaleString('pl-PL')} km/h`),
            kvRow('Od Kielc', `${Math.round(distKm(CONFIG.location.lat, CONFIG.location.lon, s.latitude, s.longitude)).toLocaleString('pl-PL')} km`)
        );
    } catch (e) { console.error('ISS:', e); ul.innerHTML = '<li>Brak danych 😕</li>'; }
}
loadIss();
setInterval(loadIss, CONFIG.refreshMs.iss);

/* ==========================================================================
   GITHUB: NOWE REPOZYTORIA TYGODNIA
   Źródło: GitHub.
   ========================================================================== */
async function loadGithub() {
    const ul = document.getElementById('githubList');
    try {
        const since = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
        const data = await fetch(`https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=5`).then(r => r.json());
        if (!Array.isArray(data.items)) throw new Error('Brak danych');
        ul.innerHTML = '';
        data.items.forEach(r => {
            const li = document.createElement('li');
            const a = document.createElement('a');
            a.href = r.html_url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = r.full_name;
            const st = document.createElement('strong'); st.textContent = '★ ' + r.stargazers_count.toLocaleString('pl-PL');
            li.append(a, st);
            ul.append(li);
        });
    } catch (e) { console.error('GitHub:', e); ul.innerHTML = '<li>Brak danych 😕</li>'; }
}
loadGithub();
setInterval(loadGithub, CONFIG.refreshMs.github);


/* ==========================================================================
   DOBRE WIADOMOŚCI
   Źródło: dobrewiadomosci.net.pl.
   ========================================================================== */
async function loadGood() {
    const ul = document.getElementById('goodList');
    try {
        renderNews(await fetchWpPosts(CONFIG.goodNewsSiteUrl), 'goodList');
    } catch (e) { console.error('Dobre wiadomości:', e); ul.innerHTML = '<li>Brak danych 😕</li>'; }
}
loadGood();
setInterval(loadGood, CONFIG.refreshMs.goodNews);

/* ==========================================================================
   KOSMICZNY KALENDARZ
   Źródło: NASA APOD.
   ========================================================================== */
// APOD działa teraz bez klucza (science.nasa.gov/wp-json/wp/v2/apod-basic).
(function cosmicCalendar() {
    const selD = document.getElementById('spaceDay');
    const selM = document.getElementById('spaceMonth');
    const selY = document.getElementById('spaceYear');
    if (!selD) return;
    const img = document.getElementById('spaceImage');
    const status = document.getElementById('spaceStatus');
    const titleEl = document.getElementById('spaceTitle');
    const metaEl = document.getElementById('spaceMeta');
    const headEl = document.getElementById('spaceHeading');
    const pad = n => String(n).padStart(2, '0');
    const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const plDate = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${MONTHS_GENITIVE[m - 1]} ${y}`; };
    const APOD_START = '1995-06-16';               // pierwszy dzień archiwum APOD
    const today = new Date();
    // Trzy listy zamiast natywnego pola daty — na ekranie dotykowym bez klawiatury są wygodniejsze
    const MONTHS_NOMINATIVE = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
    const fillSel = (sel, placeholder, items) => {
        sel.innerHTML = '';
        sel.append(new Option(placeholder, ''));
        items.forEach(([v, t]) => sel.append(new Option(t, v)));
    };
    fillSel(selD, 'Dzień', Array.from({ length: 31 }, (_, i) => [i + 1, String(i + 1)]));
    fillSel(selM, 'Miesiąc', MONTHS_NOMINATIVE.map((t, i) => [i + 1, t]));
    fillSel(selY, 'Rok', Array.from({ length: today.getFullYear() - 1995 + 1 }, (_, i) => [today.getFullYear() - i, String(today.getFullYear() - i)]));

    const cache = new Map();
    let reqId = 0, userUntil = 0, limitUntil = 0;

    const sleep = ms => new Promise(r => setTimeout(r, ms));

    // 1) APOD — od 29.09.2026 nowy adres (science.nasa.gov, bez klucza). Stary api.nasa.gov/planetary/apod
    //    zwraca teraz logo NASA dla KAŻDEJ daty, więc nie można go używać nawet jako zapasu.
    const stripHtml = v => {
        const s = (v && typeof v === 'object') ? (v.rendered || '') : String(v || '');
        const t = document.createElement('textarea');
        t.innerHTML = s.replace(/<[^>]+>/g, ' ');
        return t.value.replace(/\s+/g, ' ').trim();
    };
    async function fetchApod(date) {
        if (cache.has(date)) return cache.get(date);
        const yymmdd = date.slice(2).replace(/-/g, '');
        let r;
        try { r = await fetchWithTimeout(`https://science.nasa.gov/wp-json/wp/v2/apod-basic/${yymmdd}`, {}, 9000); }
        catch (e) { throw new Error(e.name === 'AbortError' ? 'timeout' : 'błąd sieci/CORS'); }
        if (!r.ok) throw new Error(r.status === 404 ? 'brak wpisu na ten dzień' : 'HTTP ' + r.status);
        let j = await r.json();
        if (Array.isArray(j)) j = j[0];
        if (!j) throw new Error('pusta odpowiedź');
        // `url` to teraz adres strony artykułu — obraz bierzemy z hdurl, a w razie braku z <img> w basic_html
        const html = typeof j.basic_html === 'object' && j.basic_html ? (j.basic_html.rendered || '') : String(j.basic_html || '');
        const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
        const full = String(j.hdurl || (m && m[1]) || j.thumbnail_url || '').replace(/^http:\/\//, 'https://');
        if (!full) throw new Error('brak obrazu');
        // duże oryginały zmniejszamy po stronie serwera NASA; gdy się nie uda, onerror wraca do oryginału (url2)
        const small = /science\.nasa\.gov\/wp-content/.test(full) && !full.includes('?') ? full + '?w=1280&h=1280&fit=clip' : full;
        const d = {
            media_type: j.media_type === 'video' ? 'video' : 'image',
            url: small, thumbnail_url: small, url2: full === small ? '' : full,
            title: stripHtml(j.title), copyright: stripHtml(j.copyright)
        };
        cache.set(date, d);
        return d;
    }

    // 2) Zapas: NASA Image and Video Library (bez klucza) — do 4 różnych tematów w danym roku, żeby pusty wynik nie kończył się błędem.
    async function fetchLibrary(date) {
        const y = +date.slice(0, 4);
        const topics = ['galaxy', 'nebula', 'planet', 'moon', 'mars', 'hubble', 'astronaut', 'comet', 'saturn', 'star', 'earth', 'rocket'];
        let last = 'pusto';
        for (const q of topics.sort(() => Math.random() - .5).slice(0, 4)) {
            try {
                const r = await fetchWithTimeout(`https://images-api.nasa.gov/search?q=${q}&media_type=image&year_start=${y}&year_end=${y}`, {}, 9000);
                if (!r.ok) { last = 'HTTP ' + r.status; continue; }
                const items = ((await r.json()).collection || {}).items || [];
                const ok = items.filter(i => i.links && i.links[0] && i.data && i.data[0]);
                if (!ok.length) continue;
                const it = ok[Math.floor(Math.random() * Math.min(ok.length, 40))];
                const thumb = it.links[0].href.replace(/^http:/, 'https:');
                return {
                    media_type: 'image', url: thumb.replace('~thumb.', '~medium.'), url2: thumb, title: it.data[0].title,
                    copyright: '', fallback: true, year: y,
                    nasaDate: String(it.data[0].date_created || '').slice(0, 10)
                };
            } catch (e) { last = e.name === 'AbortError' ? 'timeout' : 'błąd sieci'; }
        }
        throw new Error(last);
    }

    async function showEntry(date, heading) {
        const id = ++reqId;
        status.hidden = false; status.textContent = 'Łączę się z NASA…';
        let d, reason = '';
        try {
            d = await fetchApod(date);
        } catch (e) {
            reason = e.message;
            console.warn('APOD niedostępny (' + reason + '), używam NASA Image Library');
            try { d = await fetchLibrary(date); }
            catch (e2) {
                if (id !== reqId) return;
                console.error('NASA:', e, e2);
                img.hidden = true; status.hidden = false;
                status.textContent = `Brak danych z NASA 😕 (APOD: ${reason}; archiwum: ${e2.message})`;
                limitUntil = Date.now() + 2 * 60 * 1000;      // nie męczymy serwera przez 2 minuty
                return;
            }
        }
        if (id !== reqId) return;
        const src = String(d.media_type === 'image' ? (d.url || '') : (d.thumbnail_url || '')).replace(/^http:\/\//, 'https://');  // stare wpisy APOD mają http:// — przeglądarka blokuje je na https
        headEl.textContent = d.fallback ? `Kosmos w roku ${d.year} (archiwum NASA)` : heading;
        titleEl.textContent = d.title || '';
        metaEl.textContent = d.fallback
            ? `${d.nasaDate ? plDate(d.nasaDate) : d.year} · zdjęcie z archiwum NASA (Zdjęcie Dnia chwilowo niedostępne)`
            : `${plDate(date)}${d.copyright ? ' · © ' + String(d.copyright).replace(/\s+/g, ' ').trim() : ''}${d.media_type === 'video' ? ' · wideo (miniatura)' : ''}`;
        if (!src) { img.hidden = true; status.textContent = 'Tego dnia NASA pokazała wideo bez miniatury 🎬'; return; }
        img.onload = () => { if (id === reqId) { img.hidden = false; status.hidden = true; } };
        img.onerror = () => { if (id === reqId && d.url2 && img.src !== d.url2) { img.src = d.url2; return; } if (id === reqId) { img.hidden = true; status.hidden = false; status.textContent = 'Nie udało się wczytać zdjęcia 😕'; } };
        img.alt = d.title || 'Zdjęcie dnia NASA';
        img.src = src;
    }

    // Tryb automatyczny (totem bez dotyku): „Dziś w kosmosie” — dzisiejszy dzień i miesiąc w losowym roku z archiwum.
    function showTodayInSpace() {
        if (Date.now() < userUntil || Date.now() < limitUntil || document.documentElement.classList.contains('is-night')) return;
        const y = 1996 + Math.floor(Math.random() * (today.getFullYear() - 1996));
        let m = today.getMonth() + 1, d = today.getDate();
        if (m === 2 && d === 29) d = 28;
        showEntry(`${y}-${pad(m)}-${pad(d)}`, `Dziś w kosmosie — ${d} ${MONTHS_GENITIVE[m - 1]} ${y}`);
    }
    function userPick(value, heading) {
        userUntil = Date.now() + 60 * 1000;           // po ręcznym wyborze automat czeka minutę
        showEntry(value, heading);
    }
    function warn(msg) { ++reqId; img.hidden = true; status.hidden = false; status.textContent = msg; }
    function fromSelects() {
        const d = +selD.value, m = +selM.value, y = +selY.value;
        if (!d || !m || !y) return;                      // czekamy, aż wybrane będą wszystkie trzy
        if (new Date(y, m - 1, d).getMonth() !== m - 1) return warn('Taki dzień nie istnieje — sprawdź datę 🙂');
        const s = `${y}-${pad(m)}-${pad(d)}`;
        if (s < APOD_START) return warn('Archiwum NASA zaczyna się 16 czerwca 1995.');
        if (s > iso(today)) return warn('Ta data jeszcze nie nadeszła 🚀');
        userPick(s, 'Tak wyglądał kosmos w dniu Twoich urodzin:');
    }
    [selD, selM, selY].forEach(el => el.addEventListener('change', fromSelects));
    document.getElementById('spaceRandom').addEventListener('click', () => {
        const a = new Date(APOD_START).getTime(), b = today.getTime();
        const d = new Date(a + Math.random() * (b - a));
        userPick(iso(d), 'Losowy dzień w kosmosie:');
        selD.value = selM.value = selY.value = '';
    });
    showTodayInSpace();
    setInterval(showTodayInSpace, CONFIG.refreshMs.space);
})();

/* ==========================================================================
   NAUKA: PRACE NAUKOWE
   Źródło: CORE (core.ac.uk), zapasowo OpenAlex.
   ========================================================================== */
async function loadCore() {
    const box = document.getElementById('coreArticle');
    if (!box) return;
    const now = new Date();
    const topics = ['cybersecurity', 'machine learning', 'computer networks', 'web development', 'database systems',
        'operating systems', 'artificial intelligence education', 'programming education', 'cloud computing', 'internet of things'];
    const day = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5);
    const topic = topics[day % topics.length];
    const clean = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

    // 1) CORE v3. Adres MUSI kończyć się ukośnikiem: bez niego serwer robi przekierowanie 301, a przeglądarka blokuje je (CORS).
    async function fromCore() {
        const call = async q => {
            const base = `https://api.core.ac.uk/v3/search/works/?q=${encodeURIComponent(q)}&limit=12`;
            let r = null, err = '';
            try { r = await fetchWithTimeout(`${base}&api_key=${encodeURIComponent(CONFIG.coreApiKey)}`); } catch (e) { err = e.name === 'AbortError' ? 'timeout' : 'sieć/CORS'; }
            if (!r || !r.ok) {                                   // zapas: klucz w nagłówku
                try { r = await fetchWithTimeout(base, { headers: { Authorization: 'Bearer ' + CONFIG.coreApiKey } }); }
                catch (e) { throw new Error(err || (e.name === 'AbortError' ? 'timeout' : 'sieć/CORS')); }
            }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return ((await r.json()).results || []).filter(w => w.title);
        };
        let res = await call(`title:"${topic}" AND yearPublished>=${now.getFullYear() - 2}`);
        if (res.length < 2) res = await call(`"${topic}"`);
        res.sort((x, y) => String(y.publishedDate || y.yearPublished || '').localeCompare(String(x.publishedDate || x.yearPublished || '')));
        return res.map(w => ({
            title: clean(w.title),
            abstract: clean(w.abstract),
            authors: (w.authors || []).map(a => a.name).filter(Boolean).slice(0, 4).join(', '),
            year: w.yearPublished || '',
            venue: clean((w.journals && w.journals[0] && w.journals[0].title) || w.publisher || ''),
            link: `https://core.ac.uk/works/${w.id}`
        }));
    }

    // 2) Zapas: OpenAlex (też otwarty dostęp, bez klucza, działa z przeglądarki) — panel nie zostaje pusty, gdy CORE pada.
    async function fromOpenAlex() {
        const from = `${now.getFullYear() - 2}-01-01`;
        const r = await fetchWithTimeout(`https://api.openalex.org/works?search=${encodeURIComponent(topic)}&filter=is_oa:true,from_publication_date:${from}` +
            `&sort=publication_date:desc&per-page=12&select=id,title,publication_year,authorships,doi,primary_location,abstract_inverted_index`);
        if (!r.ok) throw new Error('OpenAlex HTTP ' + r.status);
        // OpenAlex zwraca abstrakt jako indeks odwrócony (słowo → pozycje) — składamy go z powrotem w tekst
        const rebuild = idx => {
            if (!idx) return '';
            const words = [];
            for (const [w, pos] of Object.entries(idx)) pos.forEach(p => { words[p] = w; });
            return words.filter(Boolean).join(' ');
        };
        return ((await r.json()).results || []).filter(w => w.title).map(w => ({
            title: clean(w.title),
            abstract: clean(rebuild(w.abstract_inverted_index)),
            authors: (w.authorships || []).map(a => a.author && a.author.display_name).filter(Boolean).slice(0, 4).join(', '),
            year: w.publication_year || '',
            venue: clean((w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || ''),
            link: (w.primary_location && w.primary_location.landing_page_url) || w.doi || w.id
        }));
    }

    // Wybieramy JEDEN artykuł: najlepiej z pełnym abstraktem (≥ 200 znaków). Przy każdym odświeżeniu (co 6 h) kolejny z listy.
    const pickOne = list => {
        const full = list.filter(a => a.abstract.length >= 200);
        const pool = full.length ? full : list.filter(a => a.abstract);
        if (!pool.length) return null;
        return pool[Math.floor(now.getTime() / (6 * 3600e3)) % pool.length];
    };

    let art = null, why = '', via = 'CORE';
    try { art = pickOne(await fromCore()); } catch (e) { why = e.message; console.warn('CORE:', e); }
    if (!art) {
        try { art = pickOne(await fromOpenAlex()); via = 'OpenAlex'; } catch (e) { console.error('OpenAlex:', e); why += ' / ' + e.message; }
    }
    if (!art) { box.textContent = `Brak danych 😕 (${why || 'pusto'})`; return; }

    document.getElementById('coreTopic').textContent = `Temat dnia: ${topic}` + (via === 'OpenAlex' ? ' · źródło zapasowe: OpenAlex' : '');
    box.textContent = '';
    const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; return n; };
    const card = el('div', 'core-card');
    const tags = el('div', 'core-tags');
    if (art.year) tags.append(el('span', 'core-tag core-tag--year', String(art.year)));
    if (art.venue) tags.append(el('span', 'core-tag', art.venue));
    const h = el('h3', 'core-title');
    const a = el('a', '', art.title);
    a.href = art.link; a.target = '_blank'; a.rel = 'noopener noreferrer';
    h.appendChild(a);
    card.append(tags, h);
    if (art.authors) card.append(el('div', 'core-authors', art.authors));
    card.append(el('div', 'core-divider'), el('div', 'core-label', 'Abstrakt'), el('p', 'core-abstract', art.abstract));
    const more = el('a', 'core-link', 'Czytaj całość w CORE →');
    more.href = art.link; more.target = '_blank'; more.rel = 'noopener noreferrer';
    card.append(more);
    box.append(card);
}
loadCore();
setInterval(loadCore, CONFIG.refreshMs.science);

/* ==========================================================================
   QUIZ SZTUKI
   Źródło: The Met Open Access.
   ========================================================================== */
(function artQuiz() {
    const box = document.getElementById('artOptions');
    if (!box) return;
    const MET_API_URL = 'https://collectionapi.metmuseum.org/public/collection/v1';
    const img = document.getElementById('artImage');
    const status = document.getElementById('artStatus');
    const questionEl = document.getElementById('artQuestion');
    const exEl = document.getElementById('artExplanation');
    const metaEl = document.getElementById('artMeta');
    const REVEAL_MS = 15000, NEXT_MS = 22000, AFTER_ANSWER_MS = 9000;

    // Epoki wyznaczane z daty powstania dzieła (uproszczenie — pełna data jest pokazywana w wyjaśnieniu).
    const EPOCHS = [
        { label: 'Średniowiecze', to: 1399 },
        { label: 'Renesans', to: 1599 },
        { label: 'Barok', to: 1749 },
        { label: 'Klasycyzm / romantyzm', to: 1849 },
        { label: 'Realizm / impresjonizm', to: 1914 },
        { label: 'Sztuka XX wieku', to: 9999 }
    ];
    const epochOf = y => EPOCHS.find(e => y <= e.to).label;
    const BASE_ARTISTS = ['Claude Monet', 'Vincent van Gogh', 'Rembrandt', 'Johannes Vermeer', 'Edgar Degas', 'Paul Cézanne',
        'Francisco de Goya', 'Raphael', 'Caravaggio', 'Pieter Bruegel the Elder', 'Jacques Louis David', 'Édouard Manet',
        'El Greco', 'Peter Paul Rubens', 'Georges Seurat', 'Pierre-Auguste Renoir', 'Titian', 'J. M. W. Turner'];
    const seenArtists = new Set();

    let ids = null, cur = null, ok = 0, n = 0, tReveal = null, tNext = null, busy = false;
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const clearTimers = () => { clearTimeout(tReveal); clearTimeout(tNext); };

    async function getIds() {
        if (ids) return ids;
        // „Highlights” = najsłynniejsze dzieła z europejskich zbiorów malarstwa (dział 11)
        // /v1/search wyłączono 1.10.2026; /v1.1/search zwraca domyślnie tylko 100 wyników — prosimy o max 500
        const resp = await fetch(`${MET_API_URL.replace('/v1', '/v1.1')}/search?hasImages=true&isHighlight=true&departmentId=11&q=painting&offset=0&limit=500`);
        if (!resp.ok) throw new Error('Met HTTP ' + resp.status);
        const j = await resp.json();
        if (!j.objectIDs || !j.objectIDs.length) throw new Error('Brak wyników');
        ids = j.objectIDs;
        return ids;
    }
    async function pickObject() {
        const list = await getIds();
        for (let i = 0; i < 8; i++) {
            const id = list[Math.floor(Math.random() * list.length)];
            try {
                const o = await fetch(`${MET_API_URL}/objects/${id}`).then(r => r.json());
                if (o && o.isPublicDomain && o.primaryImageSmall && o.artistDisplayName && o.objectBeginDate > 0) return o;
            } catch (e) { /* kolejna próba */ }
        }
        throw new Error('Nie znaleziono obiektu');
    }
    function meta() { metaEl.textContent = `Wynik ${ok}/${n} · obrazy z Metropolitan Museum of Art`; }

    function reveal(picked) {
        if (!cur || cur.done) return;
        cur.done = true;
        clearTimers();
        const o = cur.obj;
        box.querySelectorAll('button').forEach((b, k) => {
            b.disabled = true;
            if (cur.opts[k] === cur.answer) b.classList.add('is-good');
            else if (picked !== undefined && k === picked) b.classList.add('is-bad');
        });
        const good = picked !== undefined && cur.opts[picked] === cur.answer;
        if (picked !== undefined) { n++; if (good) ok++; }
        exEl.className = 'quiz-explanation' + (picked === undefined ? '' : good ? ' is-good' : ' is-bad');
        exEl.textContent = `${picked === undefined ? '💡' : good ? '✅ Dobrze!' : '❌ Nie tym razem.'} „${o.title}” — ${o.artistDisplayName}, ${o.objectDate || o.objectBeginDate}.`;
        meta();
        tNext = setTimeout(nextQuestion, picked === undefined ? NEXT_MS - REVEAL_MS : AFTER_ANSWER_MS);
    }

    async function nextQuestion() {
        if (busy) return;
        busy = true; clearTimers();
        box.innerHTML = ''; exEl.textContent = ''; exEl.className = 'quiz-explanation';
        status.hidden = false; status.textContent = 'Losuję obraz…';
        img.hidden = true;
        try {
            const o = await pickObject();
            seenArtists.add(o.artistDisplayName);
            const mode = Math.random() < 0.5 ? 'artist' : 'epoch';
            let answer, pool, question;
            if (mode === 'artist') {
                answer = o.artistDisplayName;
                pool = shuffle([...new Set([...seenArtists, ...BASE_ARTISTS])].filter(a => a !== answer)).slice(0, 3);
                question = 'Kto to namalował?';
            } else {
                answer = epochOf(o.objectBeginDate);
                pool = shuffle(EPOCHS.map(e => e.label).filter(l => l !== answer)).slice(0, 3);
                question = 'Z jakiej epoki pochodzi ten obraz?';
            }
            const opts = shuffle([answer, ...pool]);
            cur = { obj: o, opts, answer, done: false };
            questionEl.textContent = question;
            img.onload = () => { img.hidden = false; status.hidden = true; };
            img.onerror = () => { status.hidden = false; status.textContent = 'Nie udało się wczytać obrazu 😕'; };
            img.alt = 'Obraz do quizu — zgadnij autora lub epokę';   // tytuł i autor ukryte do czasu odpowiedzi
            img.src = o.primaryImageSmall;
            opts.forEach((t, k) => {
                const b = document.createElement('button');
                b.type = 'button'; b.className = 'quiz-option'; b.textContent = t;
                b.addEventListener('click', () => reveal(k));
                box.appendChild(b);
            });
            meta();
            tReveal = setTimeout(() => reveal(undefined), REVEAL_MS);
        } catch (e) {
            console.error('Met:', e);
            status.hidden = false; status.textContent = 'Brak danych z Met 😕';
            questionEl.textContent = '';
            tNext = setTimeout(nextQuestion, 60 * 1000);
        } finally { busy = false; }
    }
    document.getElementById('artNext').addEventListener('click', nextQuestion);
    nextQuestion();
})();

/* ==========================================================================
   BIBLIOTEKA: KSIĄŻKA DNIA
   Źródło: Open Library.
   ========================================================================== */
(async function bookOfTheDay() {
    const titleEl = document.getElementById('libraryTitle');
    if (!titleEl) return;
    try {
        const now = new Date();
        const dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5);
        const url = 'https://openlibrary.org/search.json?q=' + encodeURIComponent('subject:"computer science"') +
            `&sort=editions&limit=5&offset=${(dayOfYear % 40) * 5}&fields=key,title,author_name,first_publish_year,cover_i`;
        const j = await fetch(url).then(r => r.json());
        const b = (j.docs || []).find(d => d.cover_i) || (j.docs || [])[0];
        if (!b) throw new Error('Brak danych');
        titleEl.textContent = b.title;
        document.getElementById('libraryAuthor').textContent =
            [(b.author_name || []).slice(0, 2).join(', '), b.first_publish_year].filter(Boolean).join(' · ');
        if (b.cover_i) {
            const c = document.getElementById('libraryCover');
            c.textContent = '';
            const im = document.createElement('img');
            im.src = `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg`;
            im.alt = 'Okładka: ' + b.title;
            c.appendChild(im);
        }
        const pick = document.getElementById('libraryPick');
        const a = document.createElement('a');
        a.href = 'https://openlibrary.org' + b.key; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.className = 'library-link'; a.textContent = 'Zobacz w Open Library';
        pick.querySelector('.library-pick-text').appendChild(a);
    } catch (e) { console.error('Open Library:', e); titleEl.textContent = 'Brak danych 😕'; }
})();

/* ==========================================================================
   BOSOTEKA: WEHIKUŁ CZASU
   Źródło: Europeana.
   ========================================================================== */
(function europeanaTimeMachine() {
    const img = document.getElementById('europeanaImage');
    if (!img) return;
    const status = document.getElementById('europeanaStatus'), titleEl = document.getElementById('europeanaTitle'),
        metaEl = document.getElementById('europeanaMeta'), agoEl = document.getElementById('europeanaAge'), link = document.getElementById('europeanaLink');
    // Polskie zbiory cyfrowe z otwartą licencją — temat losowany przy każdej zmianie
    const themes = [['stara książka', '📜'], ['mapa', '🗺️'], ['rękopis', '✒️'], ['plakat', '🎨'], ['fotografia', '📷'],
        ['szkoła', '🏫'], ['instrument muzyczny', '🎻'], ['zamek', '🏰'], ['miasto', '🏙️'], ['kalendarz', '🗓️']];
    const pool = new Map();
    let busy = false, userUntil = 0, last = '';
    const formatYears = n => n === 1 ? '1 rok' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? n + ' lata' : n + ' lat';

    async function loadTheme(theme) {
        if (pool.has(theme)) return pool.get(theme);
        const u = `https://api.europeana.eu/record/v2/search.json?wskey=${encodeURIComponent(CONFIG.europeanaApiKey)}&query=${encodeURIComponent(theme)}` +
            `&qf=TYPE:IMAGE&qf=COUNTRY:poland&reusability=open&media=true&thumbnail=true&rows=30`;
        const r = await fetchWithTimeout(u, {}, 10000);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const items = ((await r.json()).items || []).filter(i => i.edmPreview && i.edmPreview[0] && i.title && i.title[0]);
        if (!items.length) throw new Error('Brak wyników');
        pool.set(theme, items);
        return items;
    }
    async function showNext(manual) {
        if (busy) return;
        if (!manual && (Date.now() < userUntil || document.documentElement.classList.contains('is-night'))) return;
        if (manual) userUntil = Date.now() + 60 * 1000;
        busy = true;
        try {
            const [theme, ico] = themes[Math.floor(Math.random() * themes.length)];
            const items = await loadTheme(theme);
            const it = items[Math.floor(Math.random() * items.length)];
            const src = it.edmPreview[0].replace(/^http:/, 'https:');
            if (src === last) return;
            last = src;
            const yr = parseInt((it.year || [])[0], 10), thisYear = new Date().getFullYear();
            titleEl.textContent = String(it.title[0]).replace(/\s+/g, ' ').trim();
            metaEl.textContent = [(it.dataProvider || [])[0], yr || ''].filter(Boolean).join(' · ');
            agoEl.textContent = yr && yr > 0 && yr <= thisYear ? `${ico} ${formatYears(thisYear - yr)} temu` : `${ico} ${theme}`;
            link.href = it.guid || 'https://www.europeana.eu'; link.hidden = false;
            img.onload = () => { img.hidden = false; status.hidden = true; };
            img.onerror = () => { img.hidden = true; status.hidden = false; status.textContent = 'Nie udało się wczytać zdjęcia 😕'; };
            img.alt = titleEl.textContent;
            img.src = src;
        } catch (e) {
            console.error('Europeana:', e);
            img.hidden = true; status.hidden = false; status.textContent = 'Brak danych z Europeany 😕';
        } finally { busy = false; }
    }
    document.getElementById('europeanaNext').addEventListener('click', () => showNext(true));
    showNext(true); userUntil = 0;
    setInterval(() => showNext(false), CONFIG.refreshMs.europeana);
})();

/* ==========================================================================
   TRYB TOTEMU 9:16
   Pionowy ekran: strona skalowana zoomem (projekt 720 px, na ekranie 1080 px).
   ========================================================================== */
const TOTEM_W = 720; // szerokość projektowa; na ekranie 1080 px całość jest powiększona 1,5×
function applyTotem() {
    const on = /[?&]totem/.test(location.search) || (innerHeight / innerWidth > 1.5 && innerWidth >= 700);
    document.documentElement.classList.toggle('is-totem', on);
    document.body.style.zoom = on ? String(innerWidth / TOTEM_W) : '';
    return on;
}
applyTotem();
addEventListener('resize', applyTotem);
(function autoScroll() {
    // Automatyczne przewijanie w trybie totemu. Dotknięcie/kliknięcie zatrzymuje je (można wtedy spokojnie czytać
    // i przewijać ręcznie); po RESUME_MS bez dotyku totem sam wraca do przewijania.
    const RESUME_MS = 30 * 1000;
    const root = document.documentElement;
    let pos = 0, dir = 1, wait = 0, paused = false, idle = null;

    const pill = document.createElement('button');
    pill.className = 'scroll-pause';
    pill.hidden = true;
    pill.textContent = '⏸ Przewijanie zatrzymane — dotknij, aby wznowić';
    document.body.appendChild(pill);

    function pause() {
        paused = true;
        pill.hidden = false;
        clearTimeout(idle);
        idle = setTimeout(resume, RESUME_MS);
    }
    function resume() {
        paused = false;
        pill.hidden = true;
        clearTimeout(idle);
        pos = window.scrollY;      // kontynuujemy od miejsca, w którym ktoś zostawił stronę
        wait = 0;
    }
    ['pointerdown', 'wheel', 'keydown'].forEach(ev => addEventListener(ev, e => {
        if (!root.classList.contains('is-totem') || root.classList.contains('is-night')) return;
        if (e.target === pill) return;
        pause();
    }, { passive: true }));
    pill.addEventListener('click', resume);

    setInterval(() => {
        if (root.classList.contains('is-night')) { pos = 0; dir = 1; wait = 0; paused = false; pill.hidden = true; return; } // noc: strona ukryta, zaczynamy od góry
        if (!root.classList.contains('is-totem')) return;
        if (paused) return;
        if (wait > 0) { wait--; return; }
        const max = root.scrollHeight - innerHeight;
        if (max <= 0) return;
        pos = Math.max(0, Math.min(max, pos + dir * 1.2));
        scrollTo(0, pos);
        if (pos >= max || pos <= 0) { dir = -dir; wait = 200; } // ~6 s postoju na końcach
    }, 30);
})();
// Odświeżanie co noc (ok. 3:00), żeby totem nie „zawisł” na starych danych
(function nightlyReload() {
    const n = new Date(), t = new Date(n.getFullYear(), n.getMonth(), n.getDate() + (n.getHours() >= 3 ? 1 : 0), 3, 0, 5);
    setTimeout(() => location.reload(), t - n);
})();


/* ==========================================================================
   TRYB NOCNY
   Po lekcjach całkowicie czarny ekran (nic na nim nie ma).
   ========================================================================== */
// Dzień: od poniedziałku do piątku, CONFIG.dayFrom–CONFIG.dayTo. Poza tym przedziałem oraz w całą sobotę i niedzielę jest noc.
// Podgląd bez czekania: dopisz ?night do adresu strony. ?day wyłącza tryb nocny.
(function nightMode() {
    const root = document.documentElement;
    const overlay = document.getElementById('night');
    const themeColor = document.getElementById('themeColor');
    if (!overlay) return;
    const toMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
    const DAY_FROM_MIN = toMin(CONFIG.dayFrom), DAY_TO_MIN = toMin(CONFIG.dayTo);
    const forced = /[?&]night/.test(location.search);
    const noNight = /[?&]day/.test(location.search);   // ?day — wyłącza tryb nocny (do testów i serwisu)
    const isNight = d => {
        if (noNight) return false;
        if (forced) return true;
        const dow = d.getDay();                        // 0 = niedziela, 6 = sobota
        if (dow === 0 || dow === 6) return true;       // weekend: cały czas noc
        const m = d.getHours() * 60 + d.getMinutes();
        return !(m >= DAY_FROM_MIN && m < DAY_TO_MIN);                 // dzień roboczy: dzień tylko w CONFIG.dayFrom–CONFIG.dayTo
    };
    let last = null;
    function tick() {
        const night = isNight(new Date());
        if (night === last) return;
        last = night;
        root.classList.toggle('is-night', night);
        overlay.classList.toggle('is-on', night);
        overlay.setAttribute('aria-hidden', String(!night));
        if (themeColor) themeColor.setAttribute('content', night ? '#000000' : '#080d1a');
        if (night) {
            if (typeof closeLightbox === 'function') closeLightbox();
            const au = document.getElementById('bellAudio'); if (au && !au.paused) au.pause();
        } else {
            scrollTo(0, 0);
        }
    }
    tick();
    setInterval(tick, 1000);
})();


/* ==========================================================================
   PLAKAT
   Pełny ekran, gdy w posters/posters.json jest aktywny wpis.
   ========================================================================== */
// Jak dodać plakat: wrzuć plik (JPG/PNG/WebP) do folderu posters/ i dopisz wpis w posters/posters.json, potem commit + push.
// Totem sam pobiera posters.json co 5 minut — bez przeładowania strony. Wpis może mieć "from" i "to" (RRRR-MM-DD, "to" włącznie),
// więc plakat sam się włączy i sam zniknie. Bez aktywnych wpisów totem wygląda jak zwykle.
// Podgląd przed commitem: dopisz ?poster=nazwa.jpg do adresu strony (plik z folderu posters/).
(function posterCycle() {
    const FOLDER = 'posters/';
    const root = document.documentElement;
    const box = document.getElementById('poster');
    const img = document.getElementById('posterImage');
    const bar = document.getElementById('posterTimer');
    if (!box || !img || !bar) return;

    const preview = (location.search.match(/[?&]poster=([^&]+)/) || [])[1];
    const cfg = { showSeconds: 20, breakSeconds: 40 };   // sekundy: ile plakat jest na ekranie / ile przerwy między pokazami
    let list = [], idx = 0, hideTimer = null, nextTimer = null;

    const today = () => {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    };
    const active = () => {
        const t = today();
        return list.filter(p => p && p.file && (!p.from || p.from <= t) && (!p.to || p.to >= t));
    };

    async function loadConfig() {
        if (preview) { list = [{ file: decodeURIComponent(preview) }]; return; }
        try {
            const r = await fetch(FOLDER + 'posters.json?t=' + Date.now(), { cache: 'no-store' });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const j = await r.json();
            const n = v => (Number(v) > 0 ? Number(v) : 0);
            cfg.showSeconds = n(j.showSeconds) || 20;
            cfg.breakSeconds = n(j.breakSeconds) || 40;
            list = Array.isArray(j.posters) ? j.posters : [];
        } catch (e) {
            list = [];   // brak pliku lub błąd — po prostu bez plakatu
        }
    }

    function scheduleNext(sec) {
        clearTimeout(nextTimer);
        nextTimer = setTimeout(showPoster, (sec || cfg.breakSeconds) * 1000);
    }

    function hidePoster() {
        clearTimeout(hideTimer);
        box.classList.remove('is-on');
        box.setAttribute('aria-hidden', 'true');
        scheduleNext();
    }

    function showPoster() {
        if (root.classList.contains('is-night')) return scheduleNext();
        const act = active();
        if (!act.length) return scheduleNext();
        const p = act[idx++ % act.length];
        const src = FOLDER + encodeURI(p.file);
        const probe = new Image();
        probe.onload = () => {
            const sec = Number(p.seconds) > 0 ? Number(p.seconds) : cfg.showSeconds;
            img.src = src;
            img.alt = p.description || 'Plakat';
            box.classList.add('is-on');
            box.setAttribute('aria-hidden', 'false');
            bar.style.transition = 'none';
            bar.style.transform = 'scaleX(1)';
            void bar.offsetWidth;
            bar.style.transition = 'transform ' + sec + 's linear';
            bar.style.transform = 'scaleX(0)';
            clearTimeout(hideTimer);
            hideTimer = setTimeout(hidePoster, sec * 1000);
        };
        probe.onerror = () => { console.warn('Plakat: nie udało się wczytać', src); scheduleNext(); };
        probe.src = src;
    }

    box.addEventListener('click', hidePoster);                                  // dotknięcie zamyka plakat do następnego cyklu
    addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('is-on')) hidePoster(); });
    setInterval(() => { if (root.classList.contains('is-night') && box.classList.contains('is-on')) hidePoster(); }, 1000);

    loadConfig().then(() => scheduleNext(preview ? 1 : cfg.breakSeconds));
    setInterval(loadConfig, CONFIG.refreshMs.posters);
})();

/* ==========================================================================
   PODPIĘCIE ZDARZEŃ HTML
   Zdarzenia podpinamy tutaj, a nie atrybutami onclick/onerror w index.html.
   ========================================================================== */

(function bindHtmlEvents() {
    const logo = document.getElementById('schoolLogo');
    if (logo) {
        logo.addEventListener('error', handleLogoError);
        if (logo.complete && logo.naturalWidth === 0) handleLogoError();   // błąd wystąpił, zanim skrypt się załadował
    }

    const quizNext = document.getElementById('quizNext');
    if (quizNext) quizNext.addEventListener('click', advanceQuiz);

    const lightbox = document.getElementById('lightbox');
    if (lightbox) lightbox.addEventListener('click', e => { if (e.target === lightbox) closeLightbox(); });
    const lightboxClose = document.querySelector('.lightbox-close');
    if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);

    document.querySelectorAll('[data-open-url]').forEach(btn => {
        btn.addEventListener('click', () => window.open(btn.dataset.openUrl, '_blank', 'noopener'));
    });
})();


/* ==========================================================================
   ŚNIEG I GRINCH
   Źródło: lokalny efekt interaktywny totemu.
   ========================================================================== */
const SNOW_CONFIG = {
    activeWindowOnly: true,
    startMonth: 12,
    startDay: 7,
    endMonth: 1,
    endDay: 15,
    flakeCount: 110,
    driftGrowIntervalMs: 45000,
    driftStepPercent: 10,
    clicksToClear: 5,
    grinchSuppressedAfterClearMs: 90 * 60 * 1000,
    defeatedPopupDurationMs: 5000,
    messages: [
        'Żadnych świąt nie będzie! Zakopałem wam totem pod toną śniegu!',
        'Po co komu święta i piosenki?! Zrobiłem tu własną śnieżycę — klikaj, jeśli dasz radę!',
        'Odwołuję święta na tym ekranie! Zanim odkopiesz totem, zasypie was znowu!',
        'Lampki zgaszone, prezenty schowane, a ekran pod śniegiem. Święta odwołane!',
        'Zrobiłem wam darmowy mróz na korytarzu! Żadnego kolędowania, tylko łopata i klikanie!',
        'I tak już po świętach... w mojej głowie! Kliknij kilka razy, jak chcesz to odkręcić.',
        'Podkręciłem zamieć na maksa! Żadnych świąt nie będzie na tym totemie!',
        'Myśleliście, że będzie miło i świątecznie? Haha, zasypałem was na zielono!'
    ]
};

function isWithinSnowSeason(date = new Date(), config = SNOW_CONFIG) {
    if (!config.activeWindowOnly) {
        return true;
    }

    const month = date.getMonth() + 1;
    const day = date.getDate();
    const currentMd = month * 100 + day;
    const startMd = config.startMonth * 100 + config.startDay;
    const endMd = config.endMonth * 100 + config.endDay;

    if (startMd <= endMd) {
        return currentMd >= startMd && currentMd <= endMd;
    }

    return currentMd >= startMd || currentMd <= endMd;
}

function randomBetween(min, max) {
    return min + Math.random() * (max - min);
}

function initSnowAndGrinch() {
    const overlay = document.getElementById('snowOverlay');
    const flakesContainer = document.getElementById('snowFlakes');
    const driftEl = document.getElementById('snowDrift');
    const grinchLayer = document.getElementById('grinchLayer');
    const grinchCard = grinchLayer?.querySelector('.grinch-layer__card');
    const counterEl = document.getElementById('snowClicksLeft');
    const messageEl = document.getElementById('grinchMessage');
    const toastEl = document.getElementById('grinchDefeatedToast');
    const toastTextEl = document.getElementById('grinchDefeatedText');

    if (!overlay || !flakesContainer || !driftEl || !grinchLayer || !counterEl) {
        return;
    }

    if (!isWithinSnowSeason()) {
        return;
    }

    let driftPercent = 0;
    let isBuried = false;
    let clicksLeft = SNOW_CONFIG.clicksToClear;
    let grinchSuppressedUntil = 0;
    let lastMessageIndex = -1;
    let toastTimeoutId = null;

    function isGrinchSuppressed() {
        return Date.now() < grinchSuppressedUntil;
    }

    function showDefeatedPopup() {
        if (!toastEl) {
            return;
        }
        const minutes = Math.round(SNOW_CONFIG.grinchSuppressedAfterClearMs / 60000);
        if (toastTextEl) {
            toastTextEl.textContent = `Grinch zatrzymany na ${minutes} min — na ekranie zostaje tylko padający śnieg.`;
        }
        toastEl.classList.add('is-visible');
        if (toastTimeoutId) {
            clearTimeout(toastTimeoutId);
        }
        toastTimeoutId = setTimeout(() => {
            toastEl.classList.remove('is-visible');
        }, SNOW_CONFIG.defeatedPopupDurationMs);
    }

    flakesContainer.innerHTML = '';
    for (let i = 0; i < SNOW_CONFIG.flakeCount; i += 1) {
        const flake = document.createElement('span');
        flake.className = 'snow-flake';

        const size = randomBetween(2.5, 11).toFixed(1);
        const leftPercent = randomBetween(-3, 102).toFixed(2);
        const fallDuration = randomBetween(4.5, 13.5).toFixed(2);
        const fallDelay = (-randomBetween(0, 14)).toFixed(2);
        const driftX = randomBetween(-65, 65).toFixed(1);
        const twinkleDuration = randomBetween(2.2, 5.5).toFixed(2);
        const twinkleDelay = (-randomBetween(0, 5)).toFixed(2);
        const minOpacity = randomBetween(0.2, 0.5).toFixed(2);
        const maxOpacity = randomBetween(0.7, 1.0).toFixed(2);

        flake.style.width = `${size}px`;
        flake.style.height = `${size}px`;
        flake.style.left = `${leftPercent}%`;
        flake.style.setProperty('--fall-duration', `${fallDuration}s`);
        flake.style.setProperty('--fall-delay', `${fallDelay}s`);
        flake.style.setProperty('--drift-x', `${driftX}px`);
        flake.style.setProperty('--twinkle-duration', `${twinkleDuration}s`);
        flake.style.setProperty('--twinkle-delay', `${twinkleDelay}s`);
        flake.style.setProperty('--flake-min-opacity', minOpacity);
        flake.style.setProperty('--flake-max-opacity', maxOpacity);

        flakesContainer.appendChild(flake);
    }

    function pickMessage() {
        const list = SNOW_CONFIG.messages;
        if (!Array.isArray(list) || list.length === 0) {
            return 'Żadnych świąt nie będzie! Kliknij kilka razy, żeby odśnieżyć totem.';
        }
        if (list.length === 1) {
            return String(list[0]);
        }
        let idx = Math.floor(Math.random() * list.length);
        if (idx === lastMessageIndex) {
            idx = (idx + 1) % list.length;
        }
        lastMessageIndex = idx;
        return String(list[idx]);
    }

    function triggerBuriedState() {
        if (isGrinchSuppressed()) {
            driftPercent = 0;
            driftEl.style.height = '0%';
            return;
        }

        isBuried = true;
        clicksLeft = SNOW_CONFIG.clicksToClear;
        driftPercent = 100;
        driftEl.style.height = '100%';
        overlay.classList.add('is-interactive');
        grinchLayer.classList.add('is-visible');
        counterEl.textContent = `Odśnieżanie: zostało ${clicksLeft} kliknięć`;
        if (messageEl) {
            messageEl.textContent = pickMessage();
        }
    }

    function clearSnowCompletely() {
        isBuried = false;
        driftPercent = 0;
        driftEl.style.height = '0%';
        grinchLayer.classList.remove('is-visible');
        overlay.classList.remove('is-interactive');
        grinchSuppressedUntil = Date.now() + SNOW_CONFIG.grinchSuppressedAfterClearMs;
        showDefeatedPopup();
    }

    overlay.addEventListener('click', () => {
        if (!isBuried) {
            return;
        }

        clicksLeft -= 1;
        driftPercent = Math.max(0, (clicksLeft / SNOW_CONFIG.clicksToClear) * 100);
        driftEl.style.height = `${driftPercent}%`;
        counterEl.textContent = `Odśnieżanie: zostało ${Math.max(0, clicksLeft)} kliknięć`;

        if (grinchCard) {
            grinchCard.classList.remove('is-shaken');
            void grinchCard.offsetWidth;
            grinchCard.classList.add('is-shaken');
        }

        if (clicksLeft <= 0) {
            clearSnowCompletely();
        }
    });

    setInterval(() => {
        if (isBuried || isGrinchSuppressed() || !isWithinSnowSeason()) {
            return;
        }
        driftPercent = Math.min(100, driftPercent + SNOW_CONFIG.driftStepPercent);
        driftEl.style.height = `${driftPercent}%`;
        if (driftPercent >= 100) {
            triggerBuriedState();
        }
    }, SNOW_CONFIG.driftGrowIntervalMs);
}

document.addEventListener('DOMContentLoaded', initSnowAndGrinch);