# No Morning

[Zagraj w przeglądarce](https://no-morning.vercel.app) • „There is no morning.”

Przetrwaj nocną zmianę od 00:00 do 06:00. Jedna sekunda to dwie minuty w sklepie. Przed pierwszą grą ustaw głośność. Gra zawiera nagłe dźwięki, zbliżenia potworów i migające światło. W ustawieniach można ograniczyć błyski i wstrząsy.

## Sterowanie

- Białe oczy — użyj spacji, kliknij lub dotknij ekranu. Błysk w pierwszych 0,43 s daje premię.
- Czerwone oczy — nie świeć. Przeczekaj do zniknięcia stwora.
- Klawisze 1–3 lub kliknięcie wybierają kartę. Esc włącza pauzę, M wycisza, F przełącza pełny ekran.

## Uruchomienie

Wymagane są Node.js 24+, npm i przeglądarka z WebGL 2 oraz Web Audio. Pliki graficzne, fonty i dźwięki są lokalne. Gra nie wysyła żądań do ElevenLabs i nie potrzebuje kluczy API.

```sh
npm ci
npm run dev
```

W drugim terminalu uruchom testy. Test przeglądarkowy korzysta z Chrome, serwera pod adresem http://127.0.0.1:5173 i zapisuje zrzuty w ignorowanym katalogu .qa. Zmienna GAME_URL pozwala sprawdzić również wdrożenie. Tylko serwer deweloperski udostępnia testom wewnętrzny stan symulacji i miernik dźwięku.

```sh
npm test
npm run smoke
npm run build
npm run preview
```

## Wersja 2.0

Alejka jest renderowana w całości w 3D z miejsca kasjera. Dwa regały z produktami, chłodziarki, kasa i sufit reagują na zmiany światła. Na mokrej posadzce widać odbicia. Puszki odbijają się od podłogi i zostają w alejce. W głębi sklepu czasem pojawia się cień albo otwierają się drzwi lodówki.

Cztery rodzaje przeciwników mają własne tempo i ruchy. Jeden pełznie po ziemi, inny schodzi z sufitu. Podczas gry wskazówkami są dźwięk i kolor oczu. Zasady można sprawdzić w menu.

## Moduły

- `src/game.ts` steruje zegarem, przejściami stanów, baterią, obrażeniami i EXP. Testy mogą podać własny generator liczb losowych.
- `src/events.ts` losuje zdarzenia w tle i spotkania. `src/cards.ts` definiuje pulę kart i ich efekty.
- `src/scene.ts` łączy scenę Three.js, kamerę i oświetlenie. Za wyposażenie sklepu odpowiadają `interior.ts`, `fixtures.ts`, `shelves.ts` i `cans.ts`.
- `floor.ts` oblicza odbicia z drugiej kamery. `lens.ts` przetwarza gotową klatkę. `torch.ts` rysuje latarkę.
- `monster.ts` buduje i animuje sylwetki. `encounter.ts` wyznacza ruch przeciwnika w sklepie podczas podejścia, ataku, odwrotu i skoku.
- `src/audio.ts` odpowiada za miks przestrzenny, pogłos i limiter. Próbki pochodzą z ElevenLabs Sound Effects v2. Identyfikatory źródłowe są w `audio-manifest.json`.
- `src/main.ts` obsługuje wejście, zapis ustawień i rekordu w localStorage oraz pętlę klatek. `src/ui.ts` i `src/style.css` tworzą polski interfejs.

Vercel buduje katalog `dist` po wysłaniu zmian do gałęzi `main`.
