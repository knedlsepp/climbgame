# Projekt 8a – Der Weg zur 40

Ein kleines 16-Bit-Browserspiel als Geschenk zum 40. Geburtstag: Unser Held will
noch als 39-Jähriger eine **8a** bouldern. Dafür bleiben ihm 16 Tage.

## Spielablauf

Jeder Tag ist eine Entscheidung:

- **Boulderhalle** – das aktuelle Projekt versuchen (7a → 7b → 7c → 8a), 3 Versuche pro Tag.
  Pfeiltasten wie angezeigt drücken, der **Grip** leert sich mit jedem Zug und an
  Leisten und Slopern schneller. Am Henkel mit *runter* ausschütteln. Bei **DYNO!**
  A im grünen Bereich drücken. Die Route bleibt pro Tag gleich – Projektieren lohnt sich.
- **Kinder-Kettlebells** – Rhythmusspiel: Valentin (←) und Luisa (→) im Takt stemmen. Gibt **Kraft**.
- **Julia-Hebefigur** – Anlauf abpassen, dann die große Hebefigur ausbalancieren. Gibt **Ausdauer**.

Kraft macht jeden Zug billiger und das Dyno-Fenster größer, Ausdauer vergrößert den
Grip-Tank. Schafft er die 8a vor dem 40er – oder ist der Geburtstag schneller da?
Am Ende wird so oder so gefeiert.

## Steuerung

| Taste | Aktion |
| --- | --- |
| Pfeiltasten / WASD | greifen, Menü, Balance |
| Leertaste / Enter | A (bestätigen, Dyno, Hebefigur) |
| Esc / Backspace | B (zurück) |
| M | Ton an/aus |

Auf dem Handy erscheint ein Touch-Gamepad.

## Personalisieren

In [`src/config.ts`](src/config.ts) Name, Anzahl der Tage und die Glückwunsch-Nachricht anpassen.
Name und Nachricht gehen auch per URL: `?name=Max&msg=Alles%20Gute!`

## Entwickeln

```sh
npm install
npm run dev      # lokaler Server
npm run build    # Produktion nach dist/
```

Zum Testen einzelner Szenen: `?scene=boulder&grade=3&stats=70` (auch `kids`, `julia`, `finale`, `hub`).

## Deployment

Der Workflow `.github/workflows/deploy.yml` baut bei jedem Push auf `main` und
veröffentlicht auf GitHub Pages. Einmalig unter *Settings → Pages → Source* „GitHub Actions“ auswählen.

Grafik und Musik sind komplett selbst im Code erzeugt (Pixel-Figuren und Chiptune
per WebAudio); einzige fremde Melodie ist „Happy Birthday“ (gemeinfrei).
Schrift: Press Start 2P (SIL Open Font License).
