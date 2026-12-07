# Totem informacyjny ZSI Kielce

Strona wyświetlana na totemie w Zespole Szkół Informatycznych w Kielcach: zegar i plan dnia, pogoda, aktualności, kolejka utworów radiowęzła, quizy, ciekawostki z nauki i kosmosu oraz plakaty. Obok totemu w repozytorium znajduje się quiz językowy na Europejski Dzień Języków (`quiz-edj/`). Całość to statyczne pliki (bez kroku budowania), publikowane przez GitHub Pages.

## Spis treści

* [Struktura repozytorium](#struktura-repozytorium)
* [Uruchomienie lokalne](#uruchomienie-lokalne)
* [Parametry adresu (podgląd i testy)](#parametry-adresu-podgląd-i-testy)
* [Konfiguracja](#konfiguracja)
* [Konwencje w repozytorium](#konwencje-w-repozytorium)
* [Plakaty](#plakaty)
* [Kolejka radiowęzła i harmonogramy (cron jobs)](#kolejka-radiowęzła-i-harmonogramy-cron-jobs)
* [Publikacja](#publikacja)

## Struktura repozytorium

```text
totem/
├── index.html                    układ strony totemu
├── style.css                     style (zmienne --color-*, sekcje z banerami)
├── script.js                     logika (blok CONFIG na górze, sekcje z banerami)
├── posters/                      plakaty pokazywane na całym ekranie (posters.json + obrazy)
├── quiz-edj/                     quiz „Jaki to język?” (index.html, style.css, script.js, audio/*.mp3)
├── .github/workflows/queue.yml   pobieranie kolejki radiowęzła (workflow „Update radio queue”)
└── README.md
```

## Uruchomienie lokalne

Wystarczy dowolny serwer statyczny (otwarcie pliku bezpośrednio z dysku nie zadziała, ponieważ strona pobiera dane):

```bash
python3 -m http.server 8000
```

* Totem: `http://localhost:8000/`
* Quiz: `http://localhost:8000/quiz-edj/`

## Parametry adresu (podgląd i testy)

| Parametr | Efekt |
|---|---|
| `?totem` | układ pionowy 9:16 (1080×1920), jak na ekranie totemu |
| `?night` / `?day` | wymusza tryb nocny / dzienny, bez czekania na godziny |
| `?poster=nazwa.jpg` | pokazuje plakat z folderu `posters/` po sekundzie, bez względu na daty |

## Konfiguracja

Wszystkie zmienne ustawienia (klucze API, adresy serwisów WordPress, lokalizacja, godziny trybu nocnego, częstotliwość odświeżania każdego kafelka) znajdują się w obiekcie `CONFIG` na początku `script.js`. Ustawienia quizu są w obiekcie `CONFIG` na początku `quiz-edj/script.js`.

Uwaga o bezpieczeństwie: repozytorium jest publiczne, więc każdy może zobaczyć kod front-endu. W `CONFIG` przechowujemy wyłącznie darmowe klucze (najlepiej z ograniczeniem do domeny). Jeśli któryś klucz został ujawniony lub nadużyty, należy wygenerować nowy u dostawcy i zaktualizować go w `CONFIG`. PIN organizatora quizu (`adminPin`) również jest widoczny w kodzie i chroni wyłącznie przed przypadkowym wejściem.

## Konwencje w repozytorium

### Język i nazewnictwo

Nazwy techniczne (pliki, foldery, funkcje, zmienne, klasy, `id`, klucze JSON) piszemy po angielsku, a komentarze i teksty widoczne dla użytkownika po polsku.

| Element | Zasada | Przykłady |
|---|---|---|
| Pliki i foldery | małe litery, `kebab-case`, bez spacji | `quiz-edj/`, `posters.json` |
| Funkcje i zmienne JS | `camelCase`, funkcja = czasownik + rzecz | `loadNews`, `updateClock`, `showQuizQuestion` |
| Stałe JS | `UPPER_SNAKE_CASE` | `QUIZ_LENGTH`, `LESSON_SCHEDULE`, `NAMEDAYS` |
| Ustawienia | wyłącznie w obiekcie `CONFIG` | `CONFIG.refreshMs.weather` |
| Klucze JSON | `camelCase` | `showSeconds`, `estimatedPlayAt` |
| `id` w HTML | `camelCase`, przedrostek = nazwa panelu | `spaceImage`, `quizOptions`, `playButton` |
| Klasy CSS | `kebab-case`, modyfikator `--`, stan `is-*` | `panel--news`, `btn--primary`, `is-open` |
| Zmienne CSS | `--color-*`, `--radius-*`, `--font-*`, `--shadow-*` | `--color-accent`, `--radius-lg` |

### Komentarze, commity i CSS

* **Komentarze:** każdy plik zaczyna się nagłówkiem z opisem i konwencjami, a każda sekcja ma ujednolicony baner (w HTML, CSS i JS) wskazujący również źródło danych:
  ```text
  /* ==========================================================================
     POGODA
     Źródło: WeatherAPI.com (klucz w CONFIG).
     ========================================================================== */
  ```
  W HTML stosujemy `<!-- ========== NAZWA ========== -->`. Wcięcia: 4 spacje.
* **Commity:** komunikaty piszemy po angielsku w trybie rozkazującym, np. `Add Code Week poster`, `Fix queue refresh`.
* **CSS:** `style.css` rozrastał się przez kolejne poprawki, dlatego późniejsze sekcje (np. nakładki wizualne) mogą nadpisywać wcześniejsze reguły. Nie przestawiaj sekcji bez sprawdzenia wyglądu.

## Plakaty

Szczegóły dodawania plakatów opisuje [`posters/README.md`](posters/README.md).

## Kolejka radiowęzła i harmonogramy (cron jobs)

### Dlaczego dane idą przez GitHuba

Serwer radia nie zwraca nagłówków CORS dla zapytań z przeglądarki totemu, dlatego totem nie pobiera kolejki bezpośrednio z API radia. Zamiast tego workflow GitHub Actions `.github/workflows/queue.yml` (**Update radio queue**) pobiera kolejkę, sprawdza czy zawartość uległa zmianie i zapisuje `queue.json` na osobnej gałęzi `queue-data` (nadpisując historię jednym commitem). Totem odpytuje ten plik z `raw.githubusercontent.com` (adres w `CONFIG.queueUrl`).

Osobna gałąź `queue-data` pozwala uniknąć uruchamiania wdrożeń GitHub Pages przy każdej zmianie kolejki (wdrożenia z `main` mają miękki limit buildów na godzinę, a aktualizacje kolejki nie wymagają przebudowy całej strony).

### Jak działają cron jobs w tym projekcie

**Cron job** to zadanie uruchamiane automatycznie według harmonogramu czasowego (np. co kilka minut, w wybrane dni tygodnia lub określonych godzinach). Standardowy zapis składa się z pięciu pól:

```text
┌───────────── minuta (0–59)
│ ┌───────────── godzina (0–23)
│ │ ┌───────────── dzień miesiąca (1–31)
│ │ │ ┌───────────── miesiąc (1–12)
│ │ │ │ ┌───────────── dzień tygodnia (0–6 lub 1–7, gdzie 0/7 to niedziela)
│ │ │ │ │
* * * * *
```

* `*` — każda wartość,
* `*/5` — co 5 jednostek,
* `6-17` — zakres wartości (np. godziny),
* `1-5` — dni tygodnia od poniedziałku do piątku.

W tym projekcie harmonogramy działają dwutorowo:

1. **Zewnętrzny harmonogram (`cron-job.org`):** wysyła żądanie `POST` na endpoint `https://api.github.com/repos/radio-SWITCH/totem/actions/workflows/queue.yml/dispatches` z nagłówkami `Authorization: Bearer <TOKEN>` (token PAT z uprawnieniem `workflow` oraz — dla repozytoriów prywatnych — `repo`) i `Accept: application/vnd.github+json` oraz treścią `{"ref":"main"}`. Dzięki temu wyzwala zdarzenie `workflow_dispatch` w regularnych odstępach czasu i w wybranej strefie czasowej (np. `Europe/Warsaw`).
2. **Harmonogram w GitHub Actions (`on.schedule` w `queue.yml`):** działa jako zapasowy harmonogram w czasie UTC. Ponieważ GitHub traktuje `schedule` w trybie *best-effort* (przebiegi mogą być opóźniane lub pomijane przy obciążeniu), zewnętrzny cron zapewnia bardziej przewidywalne wyzwalanie.

Uruchomienie można też zawsze wymusić ręcznie w zakładce **Actions → Update radio queue → Run workflow**.

### Ważne uwagi techniczne

* **Buforowanie (cache):** zarówno `raw.githubusercontent.com`, jak i przeglądarka na totemie mogą buforować `queue.json` przez kilka minut, więc zmiana kolejki na ekranie może pojawić się z opóźnieniem względem uruchomienia workflow.
* **Obsługa błędów na totemie:** chwilowy błąd sieciowy lub opóźnienie pobierania nie powinny kasować aktualnie wyświetlanej kolejki ani zamieniać jej na komunikat o niedostępności — komunikat o braku pozycji powinien pojawiać się dopiero przy poprawnej odpowiedzi z pustą listą.
* **Równoległe przebiegi i bezpieczeństwo:** w `queue.yml` warto utrzymać kontrolę współbieżności (`concurrency`), aby starsze uruchomienia nie blokowały nowszych, a token używany w `cron-job.org` należy traktować jako poufny (w razie ujawnienia należy go unieważnić i wygenerować nowy).

## Publikacja

Strona totemu i quizu jest publikowana przez GitHub Pages z gałęzi `main` (**Settings → Pages → Deploy from a branch: `main`**, folder `/ (root)`). Po wypchnięciu zmian na `main` uruchamia się wbudowany workflow `pages-build-deployment` i publikuje aktualizację zwykle w ciągu kilku minut.
