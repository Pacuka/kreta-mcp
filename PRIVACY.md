# Adatkezelés: KRÉTA MCP

Utoljára frissítve: 2026. december 25.

**Röviden: a program a te gépeden fut, és a készítője semmilyen adatot nem kap meg. Amit viszont az AI lekér vele, az eljut
az AI szolgáltatójához is (például a Claude esetén az Anthropichoz).**

## Kihez jutnak el az adatok?

| Hova | Mi | Mikor |
| --- | --- | --- |
| KRÉTA (`*.e-kreta.hu`) | a belépésed és a lekérdezések | amikor használod |
| Az AI szolgáltatója, amelyikkel használod | a lent felsorolt KRÉTA-adatok és a beszélgetés | amikor az AI meghív egy funkciót |
| Az iskola, a KRÉTA-n keresztül | a hiányzás igazolása és a csatolt fájl, vagy a tanárnak írt üzenet | csak ha a szülő a `npm run submit` végén beírja, hogy `KÜLDÉS` |
| A program készítője | semmi | soha |

A programnak nincs saját szervere, nem gyűjt statisztikát, nincs benne reklám és követés. A telepítéskor a git és az npm a
GitHubról és az npm szervereiről tölti le a fájlokat.

## Mit kap meg az AI?

Csak azt, amit egy adott kérdéshez lekér:

- jegyek, átlagok, a jegyek témája és súlya
- órarend: tantárgy, terem, téma, elmaradt vagy helyettesített óra
- házi feladatok szövege és a csatolmányok neve, bejelentett dolgozatok
- hiányzások, késések és az igazoltságuk
- tanári feljegyzések
- szülőként az ügyek típusa, időszaka, állapota és a döntés
- az igazolás vagy az üzenet vázlata, amit az AI-jal készíttetsz
- üzenetnél a címzett tanár neve, illetve ha több tanárra is illik a megadott név, legfeljebb öt név

**Az indoklásban és az üzenetben egészségügyi adat is lehet.** Csak annyit írj bele, amennyi az iskolának kell.

Nem adja tovább az AI-nak: a jelszót, a belépési tokent, a tanuló nevét, oktatási azonosítóját, születési adatait és
lakcímét, a többi tanár nevét külön adatként, a KRÉTA-ban lévő üzeneteket, a korábbi ügyek indoklását és az igazoláshoz csatolt fájlt. A
tanárok által írt szövegekben viszont lehetnek nevek vagy más személyes adatok, ezeket a program nem szűri ki.

Hogy az AI szolgáltatója meddig őrzi meg a beszélgetést, és felhasználja-e tanításra, azt az ő tájékoztatója és a
fiókod beállításai határozzák meg. Használat előtt ezt nézd meg.

## Mit ment el a gépeden?

A felhasználói mappádon belül a `.config/kreta-mcp` mappába:

- `live.token.json` és `parent.token.json`: a diák- és a szülői belépés. Titkosítás nélkül, de Linuxon és Macen csak a
  saját felhasználód olvashatja. **Aki megszerzi, elérheti vele a KRÉTA-fiókot.**
- `draft.json`: az igazolás vagy az üzenet vázlata. Egy nap után már nem küldhető be, beküldéskor pedig törlődik.

A jegyeket és a többi lekért adatot a program nem menti el. Az AI-alkalmazás viszont megőrizheti a beszélgetést.

## Törlés

Az `npm run logout` a KRÉTA-nál is érvényteleníti a mentett belépéseket, és törli a fenti fájlokat. Az AI-val folytatott
beszélgetéseket az AI alkalmazásában tudod törölni, a KRÉTA-ban tárolt adatokról az iskola tud intézkedni.

## Kiskorúak és mások adatai

- Csak a saját adataiddal, szülőként a saját gyermekedével használd. Más fiókjával ne lépj be.
- Ha még nem vagy 18 éves, beszéld meg a szüleiddel, és nézd meg, hány éves kortól használható az adott AI.
- Tanári fiókkal a program szándékosan nem használható, mert azzal más gyerekek adatai kerülnének az AI-hoz.

## Kapcsolat

Kérdés vagy hiba: a [GitHub hibajegyek](https://github.com/Pacuka/kreta-mcp/issues) között. Ezek nyilvánosak, ezért ne írj
beléjük személyes adatot vagy tokent. Biztonsági hibát a
[privát bejelentőn](https://github.com/Pacuka/kreta-mcp/security/advisories/new) jelents.

A KRÉTA saját adatkezeléséről az iskolád és a KRÉTA üzemeltetője ad tájékoztatást. Ez a program nem hivatalos, nincs velük
kapcsolatban.
