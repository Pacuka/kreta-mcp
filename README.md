# KRÉTA MCP

Ezzel a Claude (vagy más, MCP-t ismerő AI) meg tudja nézni a saját (vagy szülőként a gyereked) KRÉTA-adatait, és segít a tanulásban:

- „Miből állok a legrosszabbul?”
- „Hány ötös kell, hogy 3,5 fölött legyek matekból?”
- „Milyen dogáim lesznek a jövő héten? Csinálj hozzájuk tanulási tervet!”

Diák- és szülői fiókkal használható, tanárival nem.

> Nem hivatalos program, nincs kapcsolata a KRÉTA fejlesztőivel vagy üzemeltetőivel. A belépéshez a hivatalos
> diák- és szülői app azonosítóját használja, mert nem ismert, hogy lehetne sajátot kérni. A KRÉTA változása miatt bármikor
> elromolhat. Mindenki a saját felelősségére használja.

## Mit tud?

| Funkció | Diák | Szülő |
| --- | :-: | :-: |
| Jegyek és súlyozott átlagok | ✓ | ✓ |
| Jegytervező: mennyi jegy kell egy adott átlaghoz, mi lenne, ha… | ✓ | ✓ |
| Órarend, elmaradt és helyettesített órák, tanévrendi események | ✓ | ✓ |
| Házi feladatok, bejelentett dolgozatok | ✓ | ✓ |
| Hiányzások, késések, feljegyzések | ✓ | ✓ |
| E-ügyintézés: az ügyek típusa, állapota és a döntés | | ✓ |
| Hiányzás igazolása: az AI előkészíti, a szülő küldi be | | ✓ |
| Üzenet egy tanárnak: az AI megírja, a szülő küldi el | | ✓ |

Nem tud beérkezett üzenetet olvasni, fogadóórára jelentkezni, és semmi mást sem tud módosítani a KRÉTA-ban.

## Hogyan működik?

1. A program a saját gépeden fut, közvetlenül a KRÉTA szervereivel beszél, köztes szerver nincs.
2. Ugyanazt a mobilos felületet (API-t) használja, mint a hivatalos diák- és szülői app, és azok azonosítójával lép be. Az
   adatlekérésnél viszont `kreta-mcp` néven mutatkozik be, nem adja ki magát a hivatalos appnak.
3. Az AI csak a fenti funkciókat hívhatja meg. A választ a program előbb megszűri, és csak a szükséges mezőket adja tovább.

### Hiányzás igazolása és üzenet a tanárnak

Csak ez a kettő jut el az iskolához, ezért mindkettő két lépésből áll:

1. Szülőként megkéred az AI-t, például: „Készíts gondviselői igazolást keddre, mert beteg volt.” Vagy: „Írd meg Kovács
   Annának, hogy Pistike holnap hiányozni fog.” Ez csak egy vázlatot ment a gépre.
2. A szülő a `kreta-mcp` mappában elindítja: `npm run submit`. Itt átnézi a teljes szöveget és
   minden adatot. Csak akkor megy el, ha beírja, hogy `KÜLDÉS`.

Az AI-nak nincs olyan funkciója, amivel ő maga beküldhetné. Az orvosi, hivatalos, szolgáltatói és kikérő igazoláshoz fájl is
kell, ezt a beküldésnél kéri a program, az AI nem kapja meg. A vázlat egy nap után lejár. Ha a KRÉTA nem válaszol, a program
nem küldi újra magától, hanem szól, hogy nézd meg az ügyek listáját.

Egy üzenet egy tanárnak mehet, csatolmány nélkül, és elküldés után nem vonható vissza.

**Igazolást és üzenetet csak a gyermek szülője vagy más törvényes képviselője küldhet be, a saját fiókjával.**

## Mit lát az AI?

| Megkapja | Nem kapja meg |
| --- | --- |
| jegyek, átlagok | jelszó, belépési token |
| órarend, tanórák témája | név, születési adatok, lakcím |
| házi feladatok, dolgozatok | a KRÉTA-ban lévő üzenetek |
| hiányzások, feljegyzések | a tanárok neve külön adatként (kivétel: üzenet címzettje) |
| az ügyek állapota és döntése | az ügyek indoklása, csatolmányai, a tanuló azonosítója |

A tanárok által írt szövegekben (például a feljegyzésekben) lehetnek nevek. **Amit az AI lekér, az eljut az AI
szolgáltatójához is.** Ha ez nem fér bele, ne használd. Ha még nem vagy 18 éves, beszéld meg a szüleiddel, és nézd meg,
hány éves kortól használható az adott AI.

## Telepítés

Kell hozzá a [Node.js](https://nodejs.org) (legalább 22-es) és a git.

```sh
git clone https://github.com/Pacuka/kreta-mcp
cd kreta-mcp
npm install --omit=dev
npm run login
```

A jelszót a KRÉTA saját oldalán kell megadni, ez a program nem látja. Belépés után egy üres vagy hibás oldal jön be. Ennek
a teljes címét kell a címsorból a terminálba másolni.

Bekötés a Claude Code-ba (a mappa teljes útvonalával):

```sh
claude mcp add kreta -- node /a/mappa/helye/kreta-mcp/src/index.mjs
```

Szülőként a belépés (a szülő saját fiókjával): `npm run login:parent`, a bekötésnél pedig kell még: `-e KRETA_ACCOUNT=parent`. Egy belépés egy
gyerek adatait látja.

Ellenőrzés: az `npm run check` (szülőként előtte `KRETA_ACCOUNT=parent`) csak darabszámokat és mezőneveket ír ki, a jegyeidet nem.

## A belépésed

A belépés a saját gépedre kerül, a felhasználói mappádon belül a `.config/kreta-mcp` mappába. **Ezt soha
ne küldd el senkinek**, mert ezzel más is elérné a KRÉTA-fiókodat. Ha már nem kell a program, futtasd: `npm run logout`. Ez a KRÉTA-nál is
érvényteleníti a belépést.

## Adatvédelem

A program készítője semmilyen adatot nem kap meg. A részletek az [adatkezelési tájékoztatóban](PRIVACY.md) vannak.

## Kipróbálás kitalált adatokkal

Az `npm run fake` elindít egy kamu KRÉTA-t. A bekötésnél ilyenkor kell még: `-e KRETA_MODE=fake`

Tesztek: `npm install`, majd `npm test`

## Home Assistant

Ha az otthoni automatizálásban is használnád a KRÉTA-adatokat, ehhez
[majorcs](https://github.com/majorcs) készített egy külön bővítményt:
**[Kreta Home Assistant](https://github.com/majorcs/kreta-homeassistant)** (MIT licenc). Naptárba teszi az órarendet és a
bejelentett dolgozatokat, és jelzi, hogy ma vagy holnap van-e tanítás. Így például iskolai napokon magától felkapcsolódhat
reggel a villany.

Önállóan működik, nem kell hozzá a KRÉTA MCP. A kettő együtt is használható: ha a Home Assistant saját
[MCP-szerverét](https://www.home-assistant.io/integrations/mcp_server/) is bekötöd ugyanabba az AI-ba, kérhetsz ilyet:
„Nézd meg, mikor kezdek holnap, és állítsd be hozzá az ébresztőfényt.”

Ez tőlünk független projekt, a kódja nincs benne ebben a programban. A KRÉTA-jelszót is elkéri, ezért telepítés előtt
olvasd el a leírását. A hibáit ott jelentsd, ne itt.

## Köszönet

- [majorcs](https://github.com/majorcs): [Kreta Home Assistant](https://github.com/majorcs/kreta-homeassistant)
- [CsPS0](https://github.com/CsPS0): [kreta-docs](https://github.com/CsPS0/kreta-docs), a KRÉTA API közösségi leírása (MIT),
  ez segített az üzenetek címzésénél

## Licenc

[AGPL-3.0](LICENSE.md)
