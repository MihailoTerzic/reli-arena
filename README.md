# Reli arena – Three.js + cannon-es

Mala 3D igra: terenski džip, rampe, reka koja silazi sa brda, veliko močvarno jezero, blato i predmeti koji se ruše.
Grafika: **Three.js**, fizika: **cannon-es**, alati: **Vite** + **Tailwind CSS** (čist JavaScript, bez frejmvorka).

## Pokretanje
Potreban je [Node.js](https://nodejs.org) (LTS, verzija 20.19 ili novija).

```bash
npm install        # jednom, preuzima biblioteke
npm run dev        # razvoj: otvori http://localhost:5173 (prikazan je i link za telefon na istoj wifi mreži)
```

| Komanda | Šta radi |
|---|---|
| `npm run dev` | razvojni server sa trenutnim osvežavanjem |
| `npm run build` | produkcijski build u `dist/` (ceo folder se može okačiti na Netlify / GitHub Pages) |
| `npm run preview` | proba produkcijskog builda lokalno |
| `npm run single` | pravi samostalan `dist/igra.html` (kod, stil i modeli u jednom fajlu, radi dvoklikom bez servera) |

## Komande u igri
| Taster | Akcija |
|---|---|
| W A S D / strelice | gas, kočnica/rikverc, skretanje |
| Space | ručna kočnica (zanos) |
| Shift | turbo |
| Miš (posle klika na igru) / točkić | pogled oko auta / zum (Esc oslobađa kursor) |
| F | okreni auto na točkove |
| R | vrati auto na početak |
| C | pogled unazad |
| M | zvuk uključen/isključen |
| Esc | pauza (meni) |

Telefon: levo pečurka (gas/kočnica/skretanje), desno turbo, ručna kočnica i FLIP, gore ↺ (vrati auto) i ☰ (meni); kamera se okreće prevlačenjem prsta.

## Struktura
```
index.html                 samo HTML (klase iz Tailwind-a), bez stilova i skripti u sebi
vite.config.js             Vite + Tailwind plugin
public/models/*.glb        3D modeli (vidi CREDITS.md)
scripts/single-file.mjs    spaja build u jedan fajl (npm run single)
src/
  main.js                  ulazna tačka: povezuje sve delove i vrti glavnu petlju
  styles/
    main.css               Tailwind + redosled uvoza
    theme.css              boje, font, animacije, prilagođene varijante (touch:, short:, narrow:, phone-portrait:)
    components/            hud.css, menus.css, touch.css – ponovo upotrebljive klase
  core/                    renderer.js (scena, nebo, sunce), physics.js (cannon-es svet), input.js (tastatura),
                           assets.js + gameAssets.js (učitavanje modela), config.js, device.js
  world/                   terrain.js (teren, reka, jezero, planina), props.js (kutije, drveće), rocks.js (zidovi, kamenje), swamp.js
  game/                    vehicle.js (džip), setup.js (sklapanje sveta), cameraRig.js (GTA kamera + miš),
                           score.js (poeni)
  audio/audio.js           procedurni zvuk (bez audio fajlova)
  ui/                      hud.js, menus.js (START GAME + pauza), touch.js (dodir)
```

## Podešavanja
`src/core/config.js`: veličina arene, gravitacija, korak fizike, broj iteracija solvera, `showStartScreen` (false = igra kreće odmah, bez START GAME ekrana).

## Hosting
`npm run build` pravi folder `dist/` (statički fajlovi). Prevuci `dist` na [Netlify Drop](https://app.netlify.com/drop) ili ga okači na GitHub Pages / Vercel.
Pre javnog objavljivanja upiši autore i licence modela u `CREDITS.md` (CC-BY traži navođenje autora).
