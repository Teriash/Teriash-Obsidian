# Teriash Obsidian — v0.1.1 (alpha)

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
- **Przywróć położenie**: przywraca domyślny układ i pokazuje ukryte panele, nie wyłącza testu powiększonej mapy.
- Gdy ukryjesz ikonę O, ustawienia są nadal dostępne z menu Tampermonkey.
- Jeśli Galaxy jest uruchomiony, Obsidian pozostaje nieaktywny, aby nie mieszać motywów.

## Powiększenie widocznej mapy — eksperyment
Przezroczyste belki odsłaniają jedynie obszar, który gra już renderuje.
Opcja **Testuj pełniejszą mapę** próbuje zwiększyć geometrię natywnej warstwy mapy,
a następnie wywołuje standardowe zdarzenie resize. Nie rozciąga bitmapy kanwy i nie
podmienia mechaniki ruchu. Jeżeli gra nie zwiększy własnej rozdzielczości renderowania
albo nie zachowa skali, skrypt automatycznie przywróci pierwotną geometrię.
Opcja nie jest domyślnie aktywna i nie zapamiętuje się po odświeżeniu.
Przy ewentualnym przesunięciu kliknięć, błędach minimapy lub zasłonięciu mapy
kliknij przycisk przywrócenia natywnego rozmiaru albo odśwież grę.
Powiększenie zależy od implementacji NI na danym świecie.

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
