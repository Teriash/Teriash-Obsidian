# Teriash Obsidian — v0.2.3 (alpha)

Osobny, minimalistyczny motyw Nowego Interfejsu Margonem. Nie wymaga Galaxy, nie
nadpisuje jego ustawień i nie modyfikuje plików gry. Zachowuje oryginalne mechaniki,
grafiki przedmiotów, ikony, stany pingu, typów map i wyborów łupu.

## Instalacja z GitHuba
1. Rozpakuj ZIP. Utwórz **osobne** publiczne repozytorium `Teriash/obsidian-theme` (gałąź `main`).
2. Wgraj `teriash-obsidian.user.js` i `README.md` bez dodatkowego podfolderu.
3. Wyłącz **Teriash Themes / Galaxy** w Tampermonkey.
4. Po wgraniu pliku otwórz:
   https://www.tampermonkey.net/script_installation.php#url=https://github.com/Teriash/obsidian-theme/raw/refs/heads/main/teriash-obsidian.user.js
5. Zatwierdź instalację i odśwież grę na NI.

Jeśli repozytorium ma inną nazwę, zmień w nagłówku skryptu `@homepageURL`,
`@updateURL` i `@downloadURL` oraz odpowiednio link instalacyjny. Adresy aktualizacji
w pierwszym wydaniu zakładają powyższą nazwę repozytorium, które trzeba utworzyć.
Można też od razu zainstalować kod lokalnie przez Tampermonkey, bez GitHuba.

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
  nawigację toreb, siatkę przedmiotów i ich tła, niezależnie od wyposażenia postaci.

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

## v0.2.2 — prawe kliknięcia i rzeczywisty obszar upuszczania

- W zwykłej rozgrywce puste miejsca prawej kolumny znów przepuszczają
  kliknięcia na mapę, niezależnie od ustawienia zgodności położenia.
  Przycisk Torby, siatka, wyposażenie, statystyki i widgety zachowują
  własne obszary interakcji. Wyłączone/zwinięte panele pozostają ukryte.
- W trakcie przeciągania sprawdzana jest rzeczywista lista elementów pod
  kursorem. Jeżeli jest tam widoczny natywny slot wyposażenia, siatka
  torby albo ikona torby, powiększona warstwa mapy nie uczestniczy w
  trafianiu myszą. Obraz mapy nie zmienia rozmiaru. Poza tymi celami oraz
  po zakończeniu przeciągania mapa ma natywną obsługę. Nie generujemy
  żadnego syntetycznego zdarzenia ani nie zmieniamy logiki wyrzucania.
- W trakcie trzymania przedmiotu odroczono też próby ponownego
  powiększenia mapy. Wygląd toreb, siatki i pozostałych paneli bez zmian.
- Przycisk **Test natywnej mapy** pod statusem mapy jest jednorazową
  diagnostyką sesji, nie ustawieniem rozmiaru. Tymczasowo przywraca
  oryginalną geometrię mapy, pozostawiając motyw włączony. Ponowne
  naciśnięcie lub odświeżenie gry przywraca tryb pełnej mapy.
- Test lokalny: składnia, rozdzielenie zgodności od klikalności,
  rozpoznawanie slotu/torby/mapy/okna modalnego, zwinięte torby,
  zakończenie ochrony i odroczony resize. Bez weryfikacji na żywym NI.
  Mechanizm zabezpiecza DOM hit-testing, ale jeżeli Engine klasyfikuje
  upuszczenie na podstawie swoich współrzędnych mapy, konieczna jest
  dalsza diagnostyka (test poniżej).

### Szybki test błędu

1. Na pełnej mapie kliknij puste pole po prawej stronie, a następnie
   przełóż tani przedmiot w obrębie jednej torby i spróbuj przełożyć go
   do innej torby/ekwipunku. Nie zatwierdzaj komunikatu wyrzucania.
2. Jeśli pojawia się nadal, kliknij O → Test natywnej mapy i powtórz
   tę samą próbę. Zgłoś, czy bez pełnej mapy błąd nadal występuje.
   Nie trzeba pozostawiać tego trybu na stałe.
3. Jeżeli problem występuje w obu przypadkach, porównaj z całkowicie
   wyłączonym Obsidian i odświeżoną grą. Wynik pozwoli ustalić,
   czy przyczyna leży w rozszerzonej mapie, czy w innym elemencie.

## v0.2.3 — rzeczywiste granice upuszczania na pełnej mapie

Test użytkownika w wersji 0.2.2 potwierdził: po tymczasowym powrocie
do natywnego rozmiaru mapy przekładanie przedmiotów działa normalnie.
Samo wyłączenie trafiania w kanwę nie wystarczyło.

- Gdy użytkownik rzeczywiście przeciągnie przedmiot i upuści nad
  widoczną siatką, ikoną torby albo slotem wyposażenia, skrypt
  tymczasowo przywraca oryginalny prostokąt kontenera game-layer.
  Kanwa nadal jest jego dzieckiem, lecz pozostaje w dokładnie tym
  samym miejscu i powiększonym rozmiarze dzięki niezależnym właściwościom
  CSS. Jej bufor pikseli, renderowanie i metody Engine nie są zmieniane.
  Nie jest wysyłane zdarzenie resize w tym trybie.
- Zmiana jest krótka: od zdarzenia zwolnienia do zakończenia natywnych
  procedur upuszczenia. Po zakończeniu, anulowaniu, utracie fokusu,
  wymianie elementu mapy lub wyłączeniu motywu usuwane są wszystkie
  tymczasowe właściwości i znaczniki.
- Przed użyciem sprawdzany jest oryginalny kontener, skala, pozycja
  i rzeczywista geometria kanwy. Jeżeli po zastosowaniu granic pozycja
  obrazu się nie zgadza, zmiana jest cofana i panel O informuje
  o niezgodności. Status „użyto natywnych granic” oznacza poprawną
  geometrię DOM, nie potwierdzenie prawidłowej akcji serwera.
- Pełna mapa i klikanie po prawej pozostają domyślne. Wygląd toreb,
  ekwipunku, czatu i pozostałych paneli nie zmienia się.
- **Zapasowe przenoszenie** (domyślnie wyłączone): na wypadek gdy
  dany klient NI rozpoznaje wyrzucanie za pomocą wewnętrznych wymiarów
  kanwy zamiast DOM. Po rzeczywistym rozpoczęciu przeciągania na krótko
  przywraca oryginalną rozdzielczość mapy (taką samą jak potwierdzony
  test natywnej mapy), a po upuszczeniu automatycznie ją powiększa.
  W tym opcjonalnym trybie mapa może się na chwilę zmniejszyć i
  przerysować. Nie aktywuje się przy zwykłym kliknięciu bez przeciągania.
- Testy lokalne: poprawność składni, symulowane granice przy skalach
  75%, 100%, 125% i marginesach, niezmieniony rozmiar bufora i prostokąt
  kanwy, rollback niezgodnego układu, geometria przy zwolnieniu,
  cele nad siatką i zwykłą mapą, sprzątanie oraz tryb zapasowy.
  Rzeczywisty kod silnika obsługujący upuszczenie nie był dostępny do
  testów; działanie głównego rozwiązania w NI należy potwierdzić.

Po aktualizacji nie włączaj trybu zapasowego od razu. Sprawdź najpierw
przenoszenie taniego przedmiotu przy pełnej mapie i pozostawionych
natywnych współrzędnych wyposażenia. Jeśli nadal pojawi się komunikat,
anuluj go i sprawdź status pod przyciskiem O. Zgłoś rezultat — pozwoli
to odróżnić problem geometrii DOM od wewnętrznych wymiarów Engine.
