# Teriash Obsidian — v0.2.21 (alpha)

Osobny, minimalistyczny motyw Nowego Interfejsu Margonem. Nie wymaga Galaxy, nie
nadpisuje jego ustawień i nie modyfikuje plików gry. Zachowuje oryginalne mechaniki,
grafiki przedmiotów, ikony, stany pingu, typów map i wyborów łupu.

## Instalacja z GitHuba

1. Rozpakuj ZIP i wgraj oba pliki do głównego katalogu publicznego repozytorium
   `Teriash/Teriash-Obsidian`, na gałąź `main`, zastępując poprzednie wersje.
2. Wyłącz **Teriash Themes / Galaxy** w Tampermonkey.
3. Otwórz aktualny adres instalacji:
   https://raw.githubusercontent.com/Teriash/Teriash-Obsidian/main/teriash-obsidian.user.js
4. Zatwierdź instalację lub aktualizację w Tampermonkey i odśwież grę.

**Ważne:** w wersjach do v0.2.14 adresy automatycznych aktualizacji
wskazywały na nieprawidłową nazwę repozytorium. Zainstaluj v0.2.15 ręcznie
z powyższego linku, aby naprawić również zapisane metadane aktualizacji.
Kolejne wersje publikuj pod identyczną nazwą pliku, zwiększając numer
`@version`. W Tampermonkey pozostaw włączone sprawdzanie aktualizacji.

## Zmiany w v0.2.21 — wcześniejszy start kamery
- Zachowano lekki start HUD-u z v0.2.20, ale natywny mechanizm kamery
  przygotowywany jest wcześniej, niezależnie od ładowania grafiki
  i przebudowy widgetów. Gdy pełny natywny viewport jest już gotowy,
  pierwsze poprawne przeliczenie NI może zastosować marginesy w tej
  samej aktualizacji.
- Motyw zapamiętuje wyłącznie geometrię okna, ustawień układu i czterech
  marginesów. Na następnym uruchomieniu wykorzystuje te wymiary, tylko
  gdy aktualna rozdzielczość, skala i konfiguracja są zgodne.
  Nie zapisuje danych postaci, współrzędnych bohatera ani mapy.
- Gdy rozmiar lub ustawienia się zmienią, mierzy bieżący układ ponownie.
  Pierwsze uruchomienie tej wersji przygotowuje profil do kolejnego
  odświeżenia. Natychmiast po weryfikacji pełnego widoku inicjalizuje
  kamerę; jeśli natywny resize nie jest jeszcze gotowy, zachowuje
  istniejące zabezpieczenia.
- Pojedynczą próbę powiększenia mapy można wykonać już przy
  `Engine.allInit`, bez czekania na obraz i bez rejestracji przedmiotów
  czy przebudowy HUD-u w tym momencie. Skrócono pierwszą kontrolę resize,
  zachowując konieczność dwóch zgodnych wyników.
- Nie zasłania ani nie opóźnia wyświetlania mapy. Lekka kontrola
  na początku uruchomienia ma limit 4 s; kończy się wcześniej, gdy
  kamera jest przygotowana. Nie zmieniono algorytmu kamery, focusu
  bohatera, obsługi przedmiotów ani układu widgetów.

Testy symulacyjne potwierdzają zastosowanie zapamiętanych marginesów
w pierwszym natywnym przeliczeniu, pomiar przy niezgodnym profilu
bez rekurencyjnego resize, zapis/odczyt i cofnięcie zmian. Pierwsza
widoczna klatka w konkretnym kliencie zależy od gotowości jego
canvasu; nie testowano zalogowanej gry.

## Zmiany w v0.2.20 — lekki start klienta
- Podczas natywnego ładowania gry motyw pozostawia aktywny wczesny CSS,
  lecz wstrzymuje własne przebudowy HUD-u, wyszukiwanie i stylowanie okien,
  zmianę rozmiaru mapy oraz timer kamery. Nie ukrywa ani nie blokuje mapy.
- Zamiast równoległych szybkich prób działa jedna lekka kontrola
  `Engine.allInit` i gotowości mapy co 120 ms. Po gotowości uruchamia
  standardowe funkcje jednorazowo. Uwzględniono ograniczony czas
  oczekiwania na flagę obrazu (1 s od gotowości silnika) oraz mechanizm
  awaryjny dla innego klienta (12 s); dotyczy to wyłącznie uruchamiania
  motywu, nie widoczności ani ładowania gry.
- Ograniczono liczbę wczesnych prób weryfikacji powiększonego widoku.
  Przed gotowością silnika dodatek nie wysyła własnego zdarzenia resize.
- Natywne przeliczanie kamery, układ Core, działanie ekwipunku i widgetów
  oraz adresy aktualizacji pozostają bez zmian. Kamera i przebudowany
  HUD mogą zostać zastosowane tuż po pierwszym natywnym obrazie mapy;
  priorytetem jest nieprzeszkadzanie w ładowaniu klienta.

Testy symulacyjne potwierdzają brak kosztownych operacji dodatku w
trakcie inicjalizacji, jednorazowe uruchomienie funkcji po gotowości,
fallback dla map z cache i starszego klienta, anulowanie, prawidłowy
offset i cofnięcie kamery. Rzeczywisty czas ładowania zależy też od
serwera, mapy, grafiki i pozostałych dodatków; wymaga pomiaru w grze.

## Zmiany w v0.2.19 — szybkie ładowanie mapy
- Całkowicie usunięto ukrywanie canvasu z v0.2.18. Gra wyświetla mapę
  zgodnie z własnym cyklem ładowania, bez czekania na gotowość obrazów,
  ustabilizowanie celu kamery lub dodatkowe klatki.
- Przy pierwszym uruchomieniu krótkotrwała kontrola gotowości (45 ms,
  maksymalnie 3,5 s) inicjuje kamerę bez zbędnego oczekiwania na
  standardowy timer 250 ms. Kończy się po pierwszej poprawnej aktualizacji
  kamery i pomiarze layoutu. W trakcie kontroli gra nie jest blokowana.
- Przy powiększaniu początkowej mapy dwa zgodne pomiary rozmiaru bitmapy,
  natywnego widoku NI i skali pozwalają zaakceptować resize wcześniej.
  W symulacji dostępność natywnego resize od razu daje akceptację po 45 ms.
  Jeśli nie ma zgodności, zachowano poprzednią kontrolę i możliwość
  cofnięcia po 900 ms.
- Przy późno inicjalizującym się silniku dodatek może nadal ustawić kamerę
  po pierwszej widocznej klatce. Priorytetem jest brak sztucznego opóźniania
  mapy. Bez zmiany algorytmu kamery, przedmiotów i widgetów z v0.2.17.

Testy symulacyjne: szybka akceptacja, opóźniona aktualizacja widoku,
resize wyłącznie CSS (cofnięcie), anulowanie i limit czasu szybkiego
startu oraz natywny offset z raportu użytkownika. Nie testowano w
zalogowanej grze.

## Zmiany w v0.2.18 — kamera od pierwszej klatki
- Podczas pierwszego montowania canvasu motyw przygotowuje pełny widok
  wcześniej, bez dodatkowego oczekiwania na okresowy timer po finalnym
  pomiarze widgetów. Pierwsze pokazanie mapy następuje po natywnym
  przeliczeniu offsetu i ustabilizowaniu początkowego celu kamery.
- Tylko bitmapa mapy pozostaje chwilowo ukryta w trakcie przygotowania;
  natywny ekran ładowania, HUD i okna pozostają bez zmian. Dwie kolejne
  klatki przeglądarki dają silnikowi czas na wyrenderowanie docelowego
  obszaru przed odsłonięciem mapy.
- Zabezpieczenie przywraca widok po maksymalnie 2,8 s od zauważenia
  gotowości silnika (i najpóźniej 8 s od montowania canvasu), a także po
  wyłączeniu motywu lub kamery i w razie niezgodności. Nie ukrywa mapy
  podczas zwykłego chodzenia.
- Algorytm kamery z potwierdzonej wersji 0.2.17, rozmiary mapy, obsługa
  przedmiotów, kliknięcia i rozmieszczenie paneli są bez zmian.

Testy symulacyjne obejmują pierwsze odsłonięcie po poprawnym przesunięciu,
oczekiwanie na układ, gotowość mapy i cel kamery, środek mapy bez
przesunięcia, zmianę geometrii w trakcie inicjalizacji, wyłączenie opcji,
inny zoom, błąd konwersji i oba limity czasu. Wymaga potwierdzenia po
odświeżeniu zalogowanej gry.

## Zmiany w v0.2.17 — natywne ograniczenia kamery
- Zastąpiono eksperymentalne przesuwanie warstwy CSS mechanizmem opartym na
  funkcji NI `updateCanvasSizeMinMaxWHClipOffset` z raportu diagnostycznego.
  Canvas, jego rozmiar i układ paneli pozostają nieruchome.
- Po wykonaniu oryginalnego przeliczenia silnika rozszerzany jest wyłącznie
  widok przy rzeczywistej krawędzi mapy. Jednocześnie aktualizowane są
  natywny offset, granice widocznego obszaru i źródłowy prostokąt rysowania
  zwracany przez `getClip()`. Jeżeli natywny obszar przycinania obiektów
  ma potwierdzone współrzędne świata, również jest dopasowywany.
- Uwzględniono raport: mapa 50 × 50, widok 972 × 832, limit w prawo 628 px.
  Przy testowym marginesie 280 px offset kamery dochodzi do 908 px.
  Nie jest modyfikowana wielkość mapy, pozycja bohatera ani ruch sieciowy.
- Funkcja używa istniejącej opcji **Margines kamery (test)**. W tej wersji
  działa wyłącznie przy natywnym zoomie mapy 1×. Na osi, na której cała mapa
  jest mniejsza od widoku, zachowuje centrowanie NI. Wyłączenie funkcji
  usuwa przechwycenie metody i przywraca natywne parametry.
- Pomiary widgetów są buforowane. Przeliczenie kamery następuje w natywnym
  cyklu aktualizacji; nie dodano osobnej pętli rysowania, żadnej nakładki
  ani nowych obsług kliknięć i przeciągania przedmiotów.
- Kontrola zgodności offsetu i współrzędnych kliknięć przy pierwszym
  przesunięciu; w razie niezgodności przywracany jest natywny widok.
  Stan można odczytać z atrybutu `data-to-camera-state` na
  `.game-window-positioner` (np. `ready`, `active`,
  `native-validation-failed`, `map-zoom-not-1`).

Testy symulacyjne: odtworzono podane parametry, 4 krawędzie, narożnik,
środek, płynne aktualizacje bez kumulacji offsetu, blokadę dodatkowego
przesunięcia podczas gestu, małe mapy, inny zoom i cofnięcie przy
niezgodnej konwersji. Kod obsługi przedmiotów i Core nie został zmieniony.
Nie uruchamiano zalogowanego klienta NI — zgodność rysowania, dodatków
modyfikujących mapę oraz interakcji należy sprawdzić w grze.

## Zmiany w v0.2.16 — margines kamery (test)
- Nowa, domyślnie włączona opcja **Margines kamery (test)** w ustawieniach.
  Przy krawędzi mapy przesuwa rzeczywisty natywny obszar mapy, odsłaniając
  przejścia i postacie zasłaniane przez pływające panele. Pozostawia
  grafitowe tło w odsłoniętym obszarze poza mapą.
- Uwzględnia rzeczywiste położenie wyposażenia, toreb, statystyk, czatu,
  minimapy, Core i narożnych widgetów. Obsługuje cztery krawędzie.
- Panele nie zmieniają położenia. Margines wraca do zera po oddaleniu
  bohatera od krawędzi. Nie przesuwa kamery podczas gestu myszą,
  przeciągania przedmiotu ani edycji widgetów.
- Nie nadpisuje danych mapy, współrzędnych postaci, offsetu silnika,
  rozdzielczości canvasu ani obsługi ruchu, przedmiotów i walki.
  Nie wysyła żądań do serwera. Korzysta z natywnej transformacji
  współrzędnych, weryfikowanej przed i po zmianie. Jeśli klient nie
  udostępnia zgodnej geometrii, pozostaje zwykła kamera.
- Jeden lekki timer sprawdza pozycję co 250 ms; pomiary DOM wykonywane
  są tylko po zmianie pozycji, geometrii widgetów, zoomu lub mapy.
- Wyłączenie opcji, zmiana rozmiaru okna i wyłączenie motywu przywracają
  oryginalną pozycję mapy przed ewentualnym natywnym resize.

Testy: cztery krawędzie, narożnik, środek mapy, mała mapa, granica poza
widokiem, marginesy widgetów, weryfikacja natywnej konwersji współrzędnych,
cofnięcie przy nieprawidłowym przesunięciu / rozmiarze i sytuacja, gdy
mapa jest już pełnoekranowa. Testy są symulacjami, nie testem zalogowanej
gry. Najpierw sprawdź prawą krawędź, kliknięcia w odsłonięte przejście
oraz przekładanie przedmiotów. W przypadku niezgodności wyłącz opcję.

## Zmiany w v0.2.15 — adresy aktualizacji
- Poprawiono `@homepageURL`, `@updateURL` i `@downloadURL` na faktyczne
  repozytorium `Teriash/Teriash-Obsidian`.
- Bez zmian wyglądu, funkcji i zapisanych ustawień z v0.2.14.

## Zmiany w v0.2.14 — wyszukiwarki i sklep
- Usunięto z ustawień sekcję pełnej mapy, pomiar czasu układu oraz przycisk
  diagnostyki skrótów i EXP. Pełna mapa i dotychczasowe poprawki skrótów
  oraz EXP pozostają aktywne. Usunięto też zbędne zbieranie pomiarów.
- Przyciemniono całe wąskie obszary wokół wyszukiwarek, również te bez
  standardowej klasy NI. Nie zmieniono położenia pól ani ich obsługi.
- W sklepie NPC przywrócono widoczną siatkę 33 × 33 px także w pustych
  miejscach i nieprzewijanych listach. Grafiki i rzadkość przedmiotów
  pozostają natywne.
- Usunięto nakładające się nieprzezroczyste tło sklepu i przywrócono
  pierwszeństwo warstwy dolnych przycisków oraz ich grafik, także przy
  płatnościach Smoczymi Łuskami. Nie zmieniono geometrii okna sklepu.
- Kontrole Core, mapy, czatu i ekwipunku pozostają bez zmian.

Sprawdzono składnię i klasyfikację elementów w symulacji DOM oraz zgodność
kodu Core i obsługi mapy z v0.2.13. Wymagana weryfikacja wyglądu w grze.

## Zmiany w v0.2.13 — poprawka interakcji skrótów i EXP
- Na podstawie raportu diagnostycznego: nakładka `.slots-area-tip` obejmowała
  całe cztery skróty i zasłaniała prawdziwe widoki przedmiotów. W trybie Core
  przepuszcza teraz kursor do natywnych slotów i przedmiotów, również podczas
  inicjowania przeciągania. Po pierwszej klatce gestu przywracana jest natywna
  obsługa celu upuszczania. Ogólna podpowiedź pustych skrótów jest wyłączona
  w trybie Core podczas zwykłego najechania.
- Natywne bloki EXP w NI miały w raporcie rozmiar 0 × 0 mimo aktywnych
  natywnych powiązań tooltipów i widocznych wymiarów ich dzieci. Skrypt
  nadaje realnym elementom tooltipów powierzchnię dokładnie na fioletowym
  pasku, pozostawiając zerowej wysokości kontener bez zmian. Nie tworzy
  nowych tooltipów i nie oblicza zastępczych wartości doświadczenia.
- Nie zmieniono układu, skali, zapisanych pozycji HP, skrótów, mapy,
  ekwipunku, czatu ani innych widgetów. W razie błędu EXP panel Core
  pozostaje aktywny.

Weryfikacja: poprawna składnia JS i 13 symulacji uruchomienia Core, w tym
struktura EXP z raportu, brak paska, błąd jednej lub obu części i ukryty
natywny pasek. Geometria Core i skrótów identyczna z v0.2.12; reguły CSS
nakładki zweryfikowane statycznie. Nie testowano przeciągania ani tooltipów
w zalogowanym kliencie gry.

## Zmiany w v0.2.12 — przywrócenie Core
- Przywrócono algorytm rozmieszczania górnego połączonego HUD-u, slotów
  i ich kontenerów z v0.2.10. Nie zmieniono zapisanych pozycji i skali.
- Brak natywnego EXP (np. na postaci z maksymalnym poziomem), zerowe
  wymiary lub błąd pozycjonowania tooltipa nie wymagają już wyłączenia
  całego Core. Błąd opcjonalnej części EXP cofa tylko jej własne zmiany.
- Zachowano poprawkę hitboxów zajętych skrótów z v0.2.11 jako niezależną
  korektę wejścia; ewentualny błąd tej korekty nie wyłącza połączonego HUD-u.
- W ustawieniach pozostaje przycisk **Diagnostyka skrótów / EXP**.
  Raport działa także jeśli Core nie wystartował: pokazuje etap, problemy
  opcjonalnych elementów oraz geometrię natywnych skrótów i EXP.
  W razie problemu skopiuj zaznaczony raport Ctrl+C i wklej w rozmowie.
  Nie jest wysyłany automatycznie.
- Opcja **Połączony HUD Core** musi być włączona, aby widzieć górny HUD.

Testy: sprawdzono składnię i zgodność geometrii Core i slotów z v0.2.10,
a także dziewięć symulacji uruchomienia: normalny EXP, zerowy EXP,
brak natywnego paska, brak etykiety, błąd przesunięcia paska, jego części
lub tooltipa, błąd obserwatora i korekty hitboxów. We wszystkich
symulacjach połączony Core pozostawał aktywny. Nie testowano w zalogowanej
grze; rzeczywiste tooltipy oraz przeciąganie przedmiotów trzeba jeszcze
sprawdzić w używanej wersji NI.

## Zmiany w v0.2.10
- Okresowa natywna zagadka ma pierwszeństwo warstwy nad Obsidian Core.
  Jej pozycja, treść, odpowiedzi i kontrola gry pozostają natywne.
- Tła siatki toreb i ich dekoracyjne warstwy nie przechwytują kliknięć
  przedmiotów. Oryginalna siatka, przewijanie i odbiorniki przeciągania
  pozostają bez zmian, a rzeczywista warstwa przedmiotów zachowuje priorytet.
- Natywne skróty i odpowiadające im kontenery przedmiotów są rozmieszczane
  razem. Nowe przedmioty w niezależnej warstwie skrótów uruchamiają
  ponowne wyrównanie po zakończeniu przeciągania. Nie zmieniamy logiki
  skrótów ani obsługi przedmiotów; przy nierozpoznanej geometrii skrypt
  zachowuje natywny HUD zamiast ukrywać przedmioty.
- Nad widocznym paskiem EXP działają natywne powierzchnie postępu;
  osobna etykieta procentowa pozostaje tylko źródłem wartości i nie
  przechwytuje myszy. Podpowiedź ma pochodzić z gry, nie z obliczeń motywu.
- Zachowano pełną mapę, zapisane ustawienia, zabezpieczenie upuszczania
  na mapę i ograniczanie częstotliwości aktualizacji układu z v0.2.9.

Testy v0.2.10: kontrola składni JS i symulacja dopasowania ośmiu
niezależnych przedmiotów skrótów, dwóch natywnych obszarów EXP, wykluczenia
żywych odbiorników w torbie oraz ustawiania i usuwania znaczników warstw
zagadki. Nie przeprowadzono testu w zalogowanym kliencie gry; rzeczywiste
hitboxy, tooltipy i przeciąganie wymagają sprawdzenia po aktualizacji.

## Obsidian Core (domyślny od 0.2.7)
Połączony pływający HUD w górnej, środkowej części ekranu:
- Środkowy panel zachowuje prawdziwy profil, poziom, lokalizację, współrzędne,
  klan, złoto, SŁ i natywne przyciski.
- Zamiast kuli życia: poziomy czerwony pasek HP z bieżącym procentem,
  poniżej fioletowy EXP i natywny czas TTL; przy niskim HP delikatne ostrzeżenie.
- Cztery natywne sloty skrótów po lewej i cztery po prawej. Pozostałe widoczne
  kontrolki (np. paski walki) zachowane jako dodatkowe elementy Core.
- Natywny ping w osobnym polu po prawej stronie pasków HP/EXP.
- Ustawienie **Rozmiar Core** (65–135%, domyślnie 100%) skaluje cały moduł.
  Jeśli ekran jest zbyt wąski, rozmiar faktyczny może być automatycznie mniejszy.
- W trybie **Przesuwaj panele** uchwyt „Obsidian Core” przesuwa cały zestaw.
  Położenie, skala i włączenie Core są zapamiętywane lokalnie.
- Wyłączenie opcji **Połączony HUD Core** przywraca oddzielne panele z 0.2.6.
  Skrypt także zachowa poprzedni HUD, jeśli nie rozpozna natywnych kontrolek lub
  ich geometrii — status w menu informuje o tym.

## Ustawienia
- Mała ikona **O** obok górnych lewych widgetów otwiera ustawienia.
- **Widoczność tła**: 50–96% (dotyczy pływających powierzchni).
- **Przesuwaj panele**: przeciągnij podpisane uchwyty nad wykrytymi grupami UI;
  okno ustawień znika na czas przesuwania; zakończ przesuwanie przyciskiem ✓ po ustawieniu pozycji. Położenie zapisuje się w Tampermonkey.
- **Ukryj ekwipunek / czat**: ukrywa wykryte grupy wizualnie, bez usuwania danych.
- **Przywróć położenie**: przywraca domyślny układ i pokazuje ukryte panele, przywraca też natywne wymiary czatu. Pełna mapa pozostaje domyślna.
- Gdy ukryjesz ikonę O, ustawienia są nadal dostępne z menu Tampermonkey.
- Jeśli Galaxy jest uruchomiony, Obsidian pozostaje nieaktywny, aby nie mieszać motywów.

## Pełna mapa i czat
Mapa automatycznie zajmuje cały dostępny obszar gry. Nie ma przełącznika rozmiaru mapy.
Skrypt powiększa natywną warstwę mapy i używa standardowego zdarzenia resize,
bez rozciągania bitmapy kanwy i podmiany funkcji ruchu. Powiększenie jest ponawiane
po zmianie rozmiaru okna i odtworzeniu kanwy. Jeśli silnik nie potrafi zachować
prawidłowej rozdzielczości i skali, skrypt ze względów technicznych przywróci
natywną geometrię. Ewentualny problem z trafianiem kliknięć należy zgłosić;
w razie potrzeby można wyłączyć cały motyw.

- **Czat:** przeciągnij mały uchwyt ↗ w prawym górnym rogu czatu. W prawo zwiększasz
  szerokość, w górę wysokość; w przeciwnych kierunkach zmniejszasz. Rozmiar jest
  zapisywany lokalnie, a dolna krawędź pozostaje przy dotychczasowym położeniu,
  jeśli pozwala na to rozmiar okna. Przycisk „Przywróć rozmiar czatu” resetuje same wymiary.
- **Kliknięcia mapy:** puste części przezroczystych belek, szerokie dekoracyjne
  kontenery i wolna część prawej kolumny przepuszczają kliknięcia do mapy.
  Rzeczywiste przyciski, sloty, przedmioty i inne kontrolki nadal obsługują mysz.
- **Torby / ekwipunek:** w trybie przesuwania jeden uchwyt ma przesuwać razem
  nawigację toreb, siatkę przedmiotów i ich tła. Wyposażenie postaci oraz statystyki
  mają własne, niezależne uchwyty i zapamiętywane pozycje.

## Zakres wersji
- Przezroczyste tła górnej, dolnej i bocznych belek (bez usuwania kontrolek).
- Małe oddzielne panele HUD, skróty, aktywne widgety, grafitowa oprawa czatu,
  minimapy, ekwipunku, zwykłych tooltipów i podstawowych okien.
- Edytor położeń wykrytych paneli, bez przepinania DOM i bez ingerencji w silnik gry.
- Brak zewnętrznych grafik, bibliotek, połączeń sieciowych i cyklicznych timerów.
  Jeden obserwator zmiany struktury gry i obserwacja rozmiarów paneli, bez skanowania
  przy ruchu kursora, zmianie tekstu czatu, wartości HP ani klatkach renderowania.

## Status testów
ALPHA: sprawdzona składnia JavaScript oraz logika ustawień, ograniczeń przesuwania i
mechanizmu przywracania rozmiaru w symulacji. Nie sprawdzono działania na zalogowanej
grze ani wizualnego wyglądu w przeglądarce — ostateczne rozmieszczenie zależy od
natywnego układu NI, rozdzielczości i konfiguracji gracza. Brakujące selektory trzeba
dostosować po pierwszych testach. Nie włączaj obu motywów jednocześnie.

## Zmiany w v0.1.1
- Usunięcie tła znanych srebrnych separatorów bocznych i dekoracji wokół XP/TTL; bez usuwania obszarów klikalnych lub rzeczywistych wartości pasków.
- Uniesiony dolny HUD z uwzględnieniem rzeczywistych wymiarów widocznych części, także kuli HP.
- Grafitowe sloty skrótów, niezależne grupy widgetów w czterech narożnikach i odstępy 10–12 px od ich dotychczasowych pozycji.
- Zneutralizowane tło nawigacji toreb i statystyk; bez zmiany grafik przedmiotów i kolorów rzadkości.
- Mniej kolizji z ustawieniami: przycisk O po prawej od lewego górnego zestawu widgetów, panel składa się podczas edycji.
- Dotychczas zapisane pozycje profilu, czatu, dolnego HUD-u i wykrytych paneli zachowane. Grupy widgetów otrzymują nowe niezależne identyfikatory. Można przywrócić bieżące domyślne pozycje.
- Testy lokalne: składnia JS i funkcje ograniczeń położenia, identyfikacji narożników, powiększenia mapy i przywracania rozmiaru. Nie testowano tej wersji w zalogowanej grze; selektory bazują na poprzednim motywie i przesłanych zrzutach.

## Zmiany w v0.1.2
- Domyślna pełna mapa z ponownym dopasowaniem po zmianie rozmiaru okna.
- Swobodna zmiana szerokości i wysokości czatu, lokalny zapis wymiarów i reset samego rozmiaru.
- Przepuszczanie kliknięć przez puste kontenery HUD, przy zachowaniu rzeczywistych obszarów interaktywnych.
- Wykrywanie toreb i siatki ekwipunku jako wspólnej grupy, także gdy natywne tła są osobnymi elementami.
- Sprawdzono składnię i symulacje logiki pełnej mapy, ponownego dopasowania, wymiarów czatu oraz grupowania ekwipunku. Nie testowano na zalogowanej grze — rzeczywista struktura NI i dodatków może wymagać dalszego dostosowania selektorów.

## Zmiany w v0.1.3
- Naprawiono kotwiczenie dolnej krawędzi czatu i pola wpisywania: niezależne
  wyrównanie pola względem ekranu po zmianie wymiarów i po przesunięciu rodzica.
- Podczas chowania czatu przez natywny przycisk C skrypt nie usuwa nadanych wymiarów.
  Nowo utworzony czat ze zapisanym rozmiarem jest odsłaniany dopiero po odtworzeniu
  układu. Uchwyt zmiany rozmiaru nadal znajduje się w prawym górnym rogu.
- Arkusz stylów i ustawienia motywu są instalowane przy document-start, zanim
  zostanie wykryta kanwa gry. Przezroczyste belki i podstawowy wygląd okien są CSS,
  a nie późniejszą podmianą grafiki; nie dodano cyklicznego skanowania.
- Rozszerzona, grafitowa oprawa okien i widgetów na podstawie selektorów Galaxy:
  klany (w tym skarbiec i strój), Otchłań, konfiguracja, umiejętności, zadania,
  świat, ranking, premium, aukcje, depozyt, handel, sklep, poczta, grupa, minutnik,
  mapa podręczna, gracze, konsola, wylogowanie i inne natywne okna. Wspólny motyw
  obejmuje nagłówki, zamykanie, listy, zakładki, pola, suwaki, dolne panele i tipy.
  Grafiki przedmiotów, stany łupu, mechaniki i położenie kontrolek są zachowane.
- Do wykrycia małych okien oraz okien dialogowych używane są ich natywne tytuły;
  rozpoznawanie następuje po dodaniu markup, bez stałej pętli odpytywania gry.
- Testy lokalne: składnia JS, natywne powiększanie mapy, zachowanie geometrii
  ukrytego czatu, ponowne pokazanie, obie osie zmiany rozmiaru, pole wpisywania
  osadzone w czacie i obok niego. Nie wykonano testów w zalogowanej grze —
  rzeczywiste selektory oraz wygląd/klikalność wszystkich okien wymagają weryfikacji.

## Zmiany w v0.1.4
- Pole wpisywania jest przypięte do dolnej krawędzi okna czatu, a nie
  do pierwotnego położenia jego osobnego kontenera. Szerokość i położenie
  dopasowują się do historii czatu, również przy zmianie rozmiaru.
- Zachowane ustawienia rozmiaru, przesuwanie grupy oraz natywne chowanie C.
  Poprawka nie zmienia kolorystyki ani innych paneli.
- Sprawdzono składnię i symulacje układu; nie testowano w zalogowanej grze.

## Zmiany w v0.1.5 — pływający ekwipunek
- Dwa niezależne moduły: „Wyposażenie / statystyki” i „Torby / przedmioty”.
  W domyślnym układzie pierwszy jest wyrównany u góry, drugi pod nim, przy
  prawej krawędzi. W trybie edycji każdy ma osobny uchwyt. Dotychczas zapisane
  położenie wyposażenia i ekwipunku ma pierwszeństwo; wcześniejsza pozycja
  statystyk służy jako zapasowa pozycja wspólnego modułu.
- Torby są centrowane nad właściwą siatką przedmiotów. Mniej ozdobnych ramek,
  grafitowe tła i delikatne obramowania; zachowane natywne grafiki, kolory
  rzadkości i wymiary pól. Wyróżnienie aktywnej torby wykorzystuje natywne
  klasy / atrybuty zaznaczenia, nie zgaduje stanu na podstawie kliknięć.
- Mały przycisk „Torby” obok dolnego modułu zwija samą nawigację toreb i siatkę.
  Wyposażenie i statystyki zostają widoczne. Stan jest zapisywany lokalnie.
  Dotychczasowa opcja „Ukryj ekwipunek” nadal ukrywa oba moduły.
- Przywrócenie położenia resetuje także zwinięcie toreb. Poprawka czatu z v0.1.4
  pozostaje w kodzie. Nie zmieniono silnika, funkcji ruchu ani obsługi przedmiotów.
- Testy: składnia oraz symulacja czterech wariantów położenia toreb (wąski /
  szeroki pasek, wspólny / osobny kontener), niezależne przesuwanie, zapis
  zwinięcia, przywracanie natywnych pozycji i regresja czatu. Testy wyglądu i
  faktycznego przeciągania przedmiotów w NI wymagają uruchomienia gry.

## Zmiany w v0.1.6
- Usunięta dodatkowa sztuczna siatka 33 px w ekwipunku. Przywrócono
  natywny rozstaw, położenie i powtarzanie tekstury slotów, zachowując
  grafitowe przyciemnienie samego tła. Nie zmieniono położenia przedmiotów.
- Przycisk „Torby” jest kotwiczony do rzeczywistej krawędzi rzędu toreb,
  z odstępem 3 px i wyśrodkowany pionowo; nadal pamięta stan zwinięcia.
- Liczba zestawu broni i tarcza chęci walki są wykrywane w prawych
  narożnikach wyposażenia i przesuwane w lewo, do wolnych narożników panelu.
  Nie podmieniono ich grafik, stanów, tooltipów ani obsługi kliknięć.
  Dla wersji NI z nieznanymi klasami wykorzystywane są ograniczone kryteria
  geometryczne i cechy natywnego elementu. Nie przesuwamy normalnych
  slotów wyposażenia. Jeżeli element nie zostanie rozpoznany albo jego
  przesunięcie koliduje z realnym slotem, pozostaje w natywnej pozycji.
- Sprawdzono składnię, symulacje układu v0.1.5, odstęp przycisku toreb,
  oba warianty zagnieżdżenia przycisków wyposażenia oraz regresję czatu.
  Faktyczne selektory przycisków i wygląd slotów wymagają testu w grze.


## Zmiany w v0.1.7
- Przywrócono widoczne krawędzie wszystkich 42 pól torby. Siatka ma 7 kolumn
  i 6 rzędów, a rozmiar komórek wynika z rzeczywistych wymiarów natywnego
  panelu. Szersze zgodne warianty NI obsługują wielokrotność siedmiu kolumn;
  przy nieznanej geometrii pozostaje natywne tło.
- Nakładające się warstwy dekoracyjne tła zostały wygaszone bez usuwania
  elementów. Grafiki, kolory rzadkości i położenie przedmiotów oraz obsługa
  przeciągania pozostają natywne.
- Przycisk „Torby” znajduje się teraz w warstwie HUD gry zamiast w
  nadrzędnej warstwie ustawień motywu. Tooltipy mają nad nim pierwszeństwo.
  Przycisk nadal podąża za rzędem toreb i zachowuje stan zwinięcia.
- Sprawdzono składnię i symulacje geometrii oraz warstw. Ostateczny wygląd
  i interakcje wymagają potwierdzenia w uruchomionej grze.


## Zmiany w v0.1.8
- Usunięto wspólną dekoracyjną belkę za ikonami toreb. Każde natywne pole
  torby ma osobną grafitową ramkę wewnątrz swojego rzeczywistego obszaru.
  Nie zmieniono rozstawu ikon, ich hitboxów, wyboru ani liczników.
- Samo tło siatki przedmiotów ma około 74% krycia przy domyślnej wartości
  suwaka widoczności. Przedmioty, numery i oznaczenia rzadkości pozostają
  w oryginalnym stanie. Usunięto również nakładające się tła pod siatką.
- Przy wystarczającej liczbie widocznych przedmiotów siatka dopasowuje
  dokładność odstępu i punkt początkowy do środków ich natywnych pól.
  W razie braku wiarygodnych danych używa poprzedniego rozstawu 7 × 6
  (lub zgodnej szerokiej siatki). Nietypową geometrię pozostawia natywną.
- Zachowano poprawkę warstw tooltipów i przycisku „Torby” z v0.1.7.
- Testy składni oraz symulacje geometrii, przezroczystości, ochrony ikon
  i warstw dekoracyjnych przeszły poprawnie. Wygląd w działającym NI
  wymaga potwierdzenia po instalacji.


## Zmiany w v0.1.9
- Całkowicie usunięto tła i ramki za ikonami toreb oraz dodatkowe
  dekoracyjne podkłady paska. Aktywną torbę może wskazywać tylko
  cienka kreska na dole. Grafiki, rozstaw, liczniki i kliknięcia
  pozostają natywne.
- Ujednolicono malowanie tła ekwipunku. Przy domyślnej wartości
  suwaka jedna warstwa grafitowego tła ma około 56% krycia.
  Usunięto poprzednie, konfliktujące reguły z nieprzezroczystym
  kolorem oraz nakładające się natywne podkłady i ich pseudoelementy.
  Zachowano podział siatki, położenie przedmiotów i kolory rzadkości.
- Wykrywanie dodatkowych warstw ogranicza się do kontenera toreb
  i siatki podczas aktualizacji układu, bez ciągłego skanowania gry.
  Nie zmieniono warstw tooltipów ani ustawień użytkownika.
- Sprawdzono składnię i symulacje typowych oraz dodatkowych warstw
  tła. Wygląd na mapie wymaga potwierdzenia w uruchomionym NI.


## Zmiany w v0.2.0
- Usunięto także tła na samych kontenerach grafik toreb (w tym dodatkowe
  warstwy sprite GUI i bezpiecznie rozpoznane pseudoelementy). Zachowano
  grafiki przedmiotów, liczniki, oznaczenie aktywnej torby i tło siatki v0.1.9.
- Zmieniono przesuwanie wyposażenia i toreb: zamiast samej wizualnej
  translacji CSS używane są rzeczywiste pozycje left/top/right/bottom.
  Kontrola porównuje przesunięcie obszarów upuszczania, ich wielkość
  i współrzędne offsetLeft/offsetTop. W przypadku niezgodności przywracane
  jest natywne położenie tych paneli. Reszta interfejsu nadal jest pływająca.
- Skrypt nie przebudowuje układu podczas trzymania przedmiotu myszą;
  obszary upuszczania ekwipunku pozostają interaktywne, a znane natywne
  elementy przeciągania nie otrzymują wymuszonych pointer-events.
- Dodano opcję „Natywne położenie ekwipunku” w ustawieniach Obsidian.
  Przywraca ona oryginalną pozycję toreb i wyposażenia, zachowując motyw
  oraz zapisane własne pozycje do ponownego użycia. To tryb zgodności,
  jeżeli dany klient NI opiera się na innych współrzędnych.
- Nie zmieniono funkcji gry odpowiedzialnych za przenoszenie, wyrzucanie lub
  niszczenie przedmiotów. Komunikat potwierdzający pozostaje nienaruszony.
- Testy składni oraz symulacje położenia lewego/prawego kotwiczenia,
  wykrywania błędnych offsetów, powrotu do natywnego układu, ochrony
  podczas przeciągania i podmiany dekoracyjnych warstw grafik przeszły
  poprawnie. Rzeczywiste upuszczanie przedmiotów nadal wymaga testu
  w grze (najpierw na tanim przedmiocie; anuluj ewentualny komunikat).

## v0.2.1 — zgodność przeciągania i tło ikon toreb

- Uwzględniono natywną klasę `interface-element-bag-eq-icon-background`
  (znaną również z selektorów Galaxy) oraz dekoracyjne kafelki w obrębie
  paska toreb. Usuwane są wyłącznie warstwy tła, cienia i obrzeży, także
  w pseudoelementach. Ikony, liczby i siatka pod torbami pozostają.
- Domyślnie po aktualizacji włączona jest opcja **Zgodność ekwipunku z NI**.
  Układ wyposażenia i toreb wraca na natywne współrzędne, a reguły
  Obsidian wymuszające obsługę kliknięć w prawej kolumnie są wyłączone.
  Zachowano zapisane własne położenia. Można je przywrócić odznaczając
  zgodność, lecz przesuwanie ekwipunku jest obecnie eksperymentalne.
  W trybie zgodności niektóre puste fragmenty prawej kolumny mogą znów
  przechwytywać kliknięcia; pełna mapa i styl pozostają aktywne.
- Na czas trzymania przedmiotu zawieszane są również pozostałe reguły
  przechwytywania/przepuszczania kliknięć Obsidian i aktualizacje układu,
  a przełącznik Torby nie przechwytuje upuszczenia. Przywracanie reguł
  następuje dopiero po natywnych zdarzeniach pointerup i mouseup.
- Nie podmieniono funkcji gry, zdarzeń upuszczania ani komunikatu
  potwierdzenia wyrzucenia. Nie ma automatycznego akceptowania.
- Test lokalny: składnia, migracja ustawień, zachowanie własnych pozycji,
  cykl blokady, warunkowe selektory pointer-events i selektory tła.
  Nadal konieczny test rzeczywistego przenoszenia w NI. Najpierw użyj
  taniego przedmiotu i anuluj nieoczekiwany komunikat.

### Jeżeli komunikat nadal występuje

1. Zweryfikuj, że panel O pokazuje wersję 0.2.1 i zaznaczoną opcję
   Zgodność ekwipunku z NI. Odśwież grę.
2. Jeśli to nie pomaga, testowo wyłącz motyw opcją Motyw aktywny
   i odśwież grę; sprawdź, czy problem występuje też bez Obsidian.
3. Jeżeli błąd występuje wyłącznie w Obsidian, poniższy jednorazowy
   kod diagnostyczny w konsoli F12 pokazuje rzeczywisty cel zdarzenia
   i warstwy pod kursorem. Uruchom go, po czym przeciągnij tani przedmiot.
   Kod nie klika, nie zmienia danych gry i przestaje nasłuchiwać po 30 s.

```js
(() => {
  const describe = n => {
    if (!(n instanceof Element)) return null;
    const r = n.getBoundingClientRect(), st = getComputedStyle(n);
    return { tag: n.tagName, id: n.id,
      cls: String(n.className).slice(0, 180),
      pointer: st.pointerEvents, z: st.zIndex,
      x: Math.round(r.x), y: Math.round(r.y),
      w: Math.round(r.width), h: Math.round(r.height) };
  };
  const events = ['pointerdown', 'pointerup', 'mouseup'];
  const log = e => {
    if (e.button !== 0) return;
    console.log('OBSIDIAN DROP', e.type, e.clientX, e.clientY,
      document.documentElement.classList.contains('to-item-hold'));
    console.table([describe(e.target),
      ...document.elementsFromPoint(e.clientX,e.clientY).slice(0,8).map(describe)]);
  };
  events.forEach(t => document.addEventListener(t, log, true));
  setTimeout(() => events.forEach(t => document.removeEventListener(t, log, true)), 30000);
})();
```

## v0.2.4 — natywne upuszczanie przedmiotów, bez zmiany rozmiaru mapy (historia)

Na podstawie diagnostyki w prawdziwej grze zidentyfikowano rejestrację
obszaru wyrzucania w `Engine.map.groundItems.initDrop`. Oryginalny
mechanizm NI rejestruje `Engine.map.$worldPane` jako obszar upuszczania.
Po rozszerzeniu mapy pokrywa się on z ekwipunkiem.

- Poprawka korzysta z istniejącego rejestratora `pointerDroppable`.
  Pomija wyłącznie funkcję upuszczania na mapę, jeśli współrzędne
  zwolnienia wskazują widoczną natywną siatkę, wyposażenie lub torby.
  Natywne procedury przenoszenia przedmiotów pozostają bez zmian.
- Przedmiot wypuszczony poza tymi obszarami jest obsługiwany przez
  oryginalny mechanizm gry, łącznie z komunikatem potwierdzenia.
  Skrypt sam nie wysyła żądań przeniesienia, nie akceptuje komunikatów
  i nie generuje zdarzeń upuszczenia.
- Gdy motyw jest wyłączony, warunek nie ingeruje w obsługę gry.
  Rejestracja jest kontrolowana po zmianie obiektu mapy; nieznany
  inicjalizator jest pozostawiany bez zmian.
- Usunięto poprzednie testowe mechanizmy chwilowego zmniejszania mapy
  oraz wymuszania natywnych granic kontenera podczas upuszczania.
  Nie ma już opcji „Test natywnej mapy” i „Zapasowe przenoszenie”.
  Nie są też zmieniane granice kanwy ani jej pointer-events podczas
  przeciągania. Zostaje wyłącznie chwilowe wstrzymanie przestawiania
  paneli UI do zakończenia gestu i zachowany pełny rozmiar mapy.
- Dotychczasowy wygląd, przezroczystość, zapisane pozycje i rozmiar
  czatu pozostają bez zmian.

**Weryfikacja:** użytkownik potwierdził na serwerze poprawne przeniesienie
przedmiotu i brak komunikatu o wyrzuceniu po zastosowaniu warunku w konsoli.
W pełnym pakiecie usunięto dodatkowo wcześniejsze mechanizmy tymczasowej
geometrii, które mogły powodować czarne prostokąty. Testy lokalne objęły
składnię JS, wszystkie trzy obszary UI, zachowanie oryginalnego wywołania
na wolnej mapie, schowane panele, wyłączenie motywu oraz wymianę obiektu
mapy. Usunięcie czarnych prostokątów w grze wymaga jeszcze potwierdzenia.

Po aktualizacji odśwież stronę, aby usunąć tymczasowy kod z konsoli
i stare procedury. Przetestuj przeniesienie taniego przedmiotu w torbie,
do wyposażenia i między torbami, a także kliknięcia po obu stronach mapy.
Przy próbie upuszczenia na rzeczywistej mapie sprawdź komunikat i go anuluj.


## v0.2.5 — stały widget toreb, przesuwanie modułu i obsługa czatu

- Przycisk **Torby** jest wyrównany do lewej krawędzi siatki przedmiotów;
  wysokość względem ikon nawigacji nie zmienia się. Nie znika podczas
  klikania lub przytrzymywania przedmiotu. Po przesunięciu modułu podąża
  za siatką, także w edytorze. Pozostaje dostępny po zwinięciu toreb.
- W edytorze układu uchwyt **Torby / przedmioty** jest niezależny od opcji
  „Natywne położenie wyposażenia”. Przesuwa fizycznie natywne elementy
  nawigacji toreb i siatki, wraz z ich hitboxami i istniejącymi tłami.
  Przesunięcie jest zapisywane lokalnie. Oryginalny domyślny układ toreb
  pozostaje w miejscu do chwili ręcznego przesunięcia.
- Widoczne okno wiadomości oraz pole wpisywania czatu przechwytują mysz
  wewnątrz swoich rzeczywistych prostokątów. Własne kontrolki, linki,
  przewijanie i pole tekstowe zachowują natywne zdarzenia. Kliknięcie
  w obszar czatu jest dodatkowo wykluczone z funkcji chodzenia po mapie.
  Kliknięcie w istniejące pole wpisywania przywraca mu fokus, jeśli
  natywne pole jest widoczne i aktywne. Mapa poza czatem pozostaje klikalna.
- Mechanizm v0.2.4 wykluczający upuszczenie na mapę nie został zmieniony.
  W razie niestandardowej geometrii, której nie można bezpiecznie
  przesunąć, istniejące zabezpieczenie zachowuje natywny układ modułów.

Testy lokalne: sprawdzono składnię, pozycję i widoczność przycisku w stanach
przytrzymania/edycji/zwinięcia, niezależność przesuwania toreb i zapis przesunięcia
w kodzie, filtrowanie kliknięć mapy nad czatem oraz regresję handlera upuszczania.
Nie udało się uruchomić lokalnego Chromium (brak pliku wykonywalnego), dlatego
działanie w zalogowanej grze — zwłaszcza trafianie w pole wpisywania i geometria
fizycznego przesuwania — wymaga potwierdzenia po instalacji.


## Zmiany w v0.2.6
- Oddzielne uchwyty: „Wyposażenie”, „Statystyki”, „Torby / przedmioty”.
- Usunięto przestarzały tryb blokady natywnego wyposażenia. Każdy z trzech
  paneli jest dostępny do przesuwania, gdy jest widoczny.
- Przesuwanie wykorzystuje wspólne przesunięcie wizualne natywnych elementów
  (razem z ich rzeczywistymi obszarami interakcji), bez przepinania DOM,
  zmiany rozmiaru kanwy i wymuszania zmiany offsetLeft/offsetTop.
  Usunięty walidator fizycznego układu nie cofa już przesunięcia.
- Główne sloty toreb, siatka, tła i przycisk „Torby” poruszają się razem.
  Osobne położenia wyposażenia i statystyk zapisują się niezależnie.
- Dotychczasowe ustawienia czatu, innych widgetów i zapisana pozycja toreb
  (jeśli nie pochodziła ze starego eksperymentalnego trybu) są zachowane.
  Przy pierwszym uruchomieniu wyposażenie i statystyki zachowują natywne
  położenie, jeśli wcześniej były zablokowane.
- Nie zmieniono dotychczasowej osłony natywnego upuszczania na mapę ani
  zabezpieczenia kliknięć czatu. Testy lokalne sprawdzają logikę przesunięć,
  zapis trzech niezależnych pozycji, odtworzenie i odczyt obszarów upuszczania
  po przesunięciu. Nie przeprowadzono testów na zalogowanej grze.


## Zmiany w v0.2.7
- Pierwsze wydanie Core, z domyślnym wspólnym HUD-em u góry.
- Ujednolicony rozmiar oraz osobna, zapamiętywana pozycja całego Core.
- Procent HP, EXP i czas TTL pobierane z natywnego tekstu gry poprzez
  obserwację zmian. Skróty, profil, przyciski i oryginalne obszary tooltipów
  pozostają w ich natywnych hierarchiach DOM. Nie wysyłamy żądań za gracza.
- Osłona natywnego upuszczania na mapę pozostaje aktywna; dodatkowo
  wyklucza rzeczywiste widoczne obszary Core, bez blokady pustych fragmentów mapy.
- Dotychczasowe niezależne pozycje toreb, wyposażenia, statystyk, czatu
  i pozostałych widgetów pozostają bez zmian.
- Testy lokalne: składnia JS i symulacja geometrii przy kilku rozdzielczościach,
  suwaka skali, przesuwania, ponownego odtwarzania pozycji, aktualizacji
  wartości i przejścia do starego HUD-u. Kod powiększania mapy niezmieniony.
  Wersja alpha: nie uruchomiono w zalogowanej grze, dlatego wygląd,
  przeciąganie przedmiotów do skrótów i działanie tooltipów wymagają testu w NI.


## Zmiany w v0.2.8 — podpowiedzi i porządek Core
- Rzeczywiste, niewidoczne powierzchnie HP, EXP i TTL mają granice odpowiadające
  nowym paskom; także bardzo cienki natywny pasek EXP zostaje przeniesiony.
- Oryginalny tooltip doświadczenia jest kotwiczony przy widocznym pasku EXP
  i nie jest wyświetlany po najechaniu poza niego. Normalne podpowiedzi nad
  rozpoznanymi polami Core są wyrównywane do ich rzeczywistych prostokątów.
- Wskaźnik pingu (również gdy w NI jest oddzielony od dolnego HUD-u) ma miejsce
  po prawej stronie centralnych pasków i jest przesuwany razem z Core.
- Rozpoznane natywne pola profilu są ułożone w trzech osobnych rzędach:
  nick; mapa, współrzędne, świat; złoto i SŁ z przyciskami. Jeżeli nie uda się
  rozpoznać wszystkich sześciu pól, pozostaje oryginalny układ profilu.
- Bez zmian: ustawienia skali, pełna mapa, czat, ekwipunek, torby,
  statystyki i osłona natywnego upuszczania przedmiotów.
- Testy lokalne: składnia JS i symulacja części UI, w tym 4-pikselowy
  natywny pasek EXP, wyznaczanie pola najechania, rozłączne pola profilu,
  ping poza akcjami, wspólne przesuwanie, zapis, skala i powrót do natywnego
  HUD-u. Zalogowany klient NI nie był dostępny do testów; konieczna jest
  weryfikacja faktycznych tooltipów i wyglądu w grze.


## Zmiany w v0.2.9 — odciążenie gry i Obsidian Dock

### Wydajność
- Usunięto globalny nasłuch ruchu myszy i obserwację całego DOM na potrzeby
  tooltipów Core. Podpowiedzi są teraz obsługiwane wyłącznie w trakcie
  rzeczywistego najechania na natywne pole Core, bez obserwowania zmian
  stylów i bez pętli odświeżania. Zachowano oryginalną treść tooltipów.
- Przeliczenia wszystkich paneli są łączone i ograniczone do najwyżej
  około 4 na sekundę. Zmiany tekstu, czat, liczniki, animacje i większość
  zmian itemów nie powodują ponownej budowy HUD-u.
- Zmiana szerokości pól profilu powoduje jedynie lokalne wyrównanie
  profilu, nie całego interfejsu. Aktualne wartości HP/EXP/TTL pozostają
  aktualizowane natywnie. Ostrzeżenie o niskim HP jest statyczne.
- Ustawienia zawierają licznik „Układ / 10 s”, ostatni oraz maksymalny
  czas przeliczenia układu. Licznik jest odświeżany przy otwieraniu menu
  i po rzeczywistym przeliczeniu, nie przez osobny interwał.
- Pełna mapa i mechanizm natywnego przeciągania przedmiotów pozostały
  bez zmian. Większy obszar mapy może nadal obciążać renderowanie gry.

### Dock
- Cztery niezależne grupy: górna lewa, górna prawa, dolna lewa i dolna prawa.
  Liczba przycisków jest dynamiczna, dodatkowe ikony przechodzą do kolejnego
  rzędu. Przyciski zachowują natywne zdarzenia i funkcje.
- Nowy kompaktowy grafitowy pasek bez indywidualnych ramek, subtelne
  podświetlenia i minimalistyczne autorskie ikony dla rozpoznanych stałych
  funkcji. Nierozpoznane i stanowe ikony zachowują natywną grafikę;
  neutralne ikony mają bardziej jednolity kolor. Liczniki zostają.
- Strzałka na końcu każdego Docka zwija lub rozwija niezależną grupę.
  Zwinięte kontrolki nie przechwytują kliknięć. Położenie i stan zwinięcia
  są zapisywane lokalnie. Każdy Dock można przeciągnąć w edytorze.
- Opcja „Obsidian Dock” umożliwia powrót do poprzedniego wyglądu.
  Suwaki „Rozmiar Dock” (75–140%) oraz „Tło Dock” (40–96%) są wspólne
  dla wszystkich Docków, niezależne od rozmiaru i tła Core.
- Przy niezgodnej geometrii konkretnej grupy zachowujemy jej dotychczasowe
  natywne przyciski zamiast ryzykować ich zniknięcie.

### Testy
Sprawdzono składnię JavaScript, 144 kombinacje geometrii Docków, symulację
czterech grup z łącznie 27 natywnymi przyciskami, zwijanie, przesuwanie,
odtwarzanie natywnego układu oraz ograniczanie 1000 zdarzeń do 5 przeliczeń
(w ciągu 1,3 s wraz z ostatnim oczekującym przeliczeniem) i zatrzymywanie
obsługi tooltipów po opuszczeniu pola. Zalogowany klient NI nie był
dostępny, więc faktyczne FPS, kompatybilność ikon oraz tooltipów wymagają
sprawdzenia w grze po aktualizacji.
