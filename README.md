# KRÉTA MCP

Ezzel a Claude (vagy más, MCP-t ismerő AI) meg tudja nézni a saját (vagy szülőként a gyereked) KRÉTA-adatait, és segít a tanulásban:

- „Miből állok a legrosszabbul?”
- „Hány ötös kell, hogy 3,5 fölött legyek matekból?”
- „Milyen dogáim lesznek a jövő héten? Csinálj hozzájuk tanulási tervet!”

**Csak olvas:** nincs benne olyan funkció, ami bármit módosítana a KRÉTA-ban. Diák- és szülői fiókkal használható, tanárival nem.

> Nem hivatalos program, nincs kapcsolata a KRÉTA fejlesztőivel vagy üzemeltetőivel. A belépéshez a hivatalos
> diák- és szülői app azonosítóját használja, mert nem ismert, hogy lehetne sajátot kérni. A KRÉTA változása miatt bármikor
> elromolhat. Mindenki a saját felelősségére használja.

## Mit lát az AI?

| Megkapja | Nem kapja meg |
| --- | --- |
| jegyek, átlagok | jelszó, belépési token |
| órarend, tanórák témája | név, születési adatok, lakcím |
| házi feladatok, dolgozatok | üzenetek |
| hiányzások, feljegyzések | a tanárok neve külön adatként |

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

Szülőként a belépés: `npm run login:parent`, a bekötésnél pedig kell még: `-e KRETA_ACCOUNT=parent`. Egy belépés egy
gyerek adatait látja.

Ellenőrzés: az `npm run check` csak darabszámokat és mezőneveket ír ki, a jegyeidet nem.

## A belépésed

A belépés a saját gépedre kerül, a felhasználói mappádon belül a `.config/kreta-mcp` mappába. **Ezt soha
ne küldd el senkinek**, mert ezzel más is elérné a KRÉTA-fiókodat. Ha már nem kell a program, töröld ezt a mappát.

## Kipróbálás kitalált adatokkal

Az `npm run fake` elindít egy kamu KRÉTA-t. A bekötésnél ilyenkor kell még: `-e KRETA_MODE=fake`

Tesztek: `npm install`, majd `npm test`

## Licenc

[AGPL-3.0](LICENSE.md)
