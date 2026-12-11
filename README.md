# Ascandir - FoundryVTT Companion

Dein Charakter auf einen Blick, für Foundry VTT v14 und dnd5e 6.x. Optik und Bausteine wie das **Ascandir Combat HUD**: Portrait mit Werte-Chips, Holzpaneele mit Banner, Bildkacheln, Pergament-Schublade für Attribute und Fertigkeiten, Pergament-Tooltip für Beschreibungen. Das im Combat HUD gewählte Design (Rustikal, Gotik, Themer) wird übernommen.

Alle Daten kommen live aus Foundry. Alles, was ihr per **Plutonium** importiert habt (Zauber, Talente, Völker, Klassen, Gegenstände), erscheint also automatisch, inklusive der vollen Beschreibungstexte.

## Was es kann

- **Immer sichtbar oben:** Porträt, Volk/Klasse/Hintergrund, Level, Trefferpunkte (mit temporären TP), RK, Initiative, Bewegung, Übungsbonus, passive Wahrnehmung, Zauber-SG, Inspiration, Erschöpfung, Zustände. Bei 0 TP erscheinen die Todesrettungswürfe (anklickbar).
- **Übersicht:** Attribute mit Modifikator und Rettungswurf, alle Fertigkeiten. Ein Klick würfelt (Shift = Vorteil, Strg = Nachteil).
- **Zauber:** nach Grad sortiert, mit Zauberplätzen (inkl. Paktmagie), Komponenten, Zeitaufwand, Reichweite, Konzentration (K) und Ritual (R). Vorbereiten per Klick aufs Buch-Symbol, Filter „Nur vorbereitete“.
- **Merkmale:** Herkunft & Klassen, Klassenmerkmale, Volksmerkmale, Hintergrund, Talente, jeweils mit Nutzungen (z. B. 3/4).
- **Inventar:** Geld, Traglast, Gegenstände nach Art, Behälter-Inhalt eingerückt, Ausrüsten per Klick aufs Schild.
- **Gruppe:** alle Gruppenmitglieder mit Porträt, RK, Trefferpunkten, Zuständen und Zauberplätzen. Die Gruppe und die SL-Vorgaben (TP genau / nur Balken / nur Verletzungsgrad, Zauberplätze, Todesrettungswürfe, Porträt-Quelle) kommen aus **Ascandir - Groupoverview**. Ohne das Modul wird die dnd5e-Hauptgruppe genommen. Antippen eines eigenen Charakters wechselt zu ihm.
- **Anklicken = nachlesen:** Jeder Zauber, jedes Merkmal und jeder Gegenstand zeigt auf Pergament die Kennzahlen und die komplette Beschreibung. Verweise im Text (z. B. auf einen anderen Zauber) öffnen sich direkt dort. Mit „Wirken“/„Benutzen“ wird der Eintrag ganz normal in Foundry ausgelöst.
- **Suche** in Zaubern, Merkmalen und Inventar.
- **Eigenes Fenster:** Mit dem Pfeil-Symbol wandert der Companion in ein eigenes Browserfenster, das man auf den zweiten Monitor oder die Xeneon Edge ziehen kann. Er passt sich der Größe an: schmal = Liste, darauf tippen öffnet die Beschreibung; breit = Liste und Beschreibung nebeneinander; sehr breit (Xeneon Edge) = alles in Spalten.
- **Widget für die Corsair Xeneon Edge** über die [Ascandir Xeneon Toolsuite](https://github.com/Ascandir/Ascandir---Xeneon-Toolsuite) (siehe unten).
- Übernimmt automatisch das Design des **Ascandir Combat HUD**, erscheint im **Ascandir Manager**-Menü.

## Installation

Manifest-URL in Foundry unter *Add-on-Module → Modul installieren* einfügen:

```
https://github.com/Ascandir/Ascandir---FoundryVTT-Companion/releases/latest/download/module.json
```

## Öffnen

- Knopf **📖 Companion öffnen** in der Token-Werkzeugleiste links (bzw. im Ascandir-Menü, wenn der Manager aktiv ist)
- Tastenkürzel **Shift + C** (änderbar unter *Steuerung konfigurieren*)
- Im Charakterbogen oben rechts unter ⋮ → *Companion öffnen*
- Makro: `game.modules.get("ascandir-foundryvtt-companion").api.open()` bzw. `.popout()`

Gehören dir mehrere Charaktere (oder bist du SL), kannst du oben über den Namen umschalten.

## Eigenes Fenster (2. Monitor / Xeneon Edge)

1. Im Companion oben auf das Pfeil-Symbol klicken (oder Knopf *Companion als eigenes Fenster*).
2. Blockiert der Browser das Fenster: Pop-ups für eure Foundry-Adresse erlauben (Symbol rechts in der Adressleiste) und erneut klicken.
3. Fenster auf den gewünschten Bildschirm ziehen, Größe anpassen. Für die Xeneon Edge: Edge im Desktop-Modus, Fenster dorthin ziehen und mit Win + ↑ maximieren. Mit der Einstellung *Schriftgröße* lässt sich alles größer machen.

Das Fenster bleibt mit Foundry verbunden und aktualisiert sich live. Lädt Foundry neu, verbindet es sich danach automatisch wieder (Einstellung *Eigenes Fenster wiederherstellen*). Würfel- und Auswahl-Dialoge erscheinen im Foundry-Hauptfenster.

## Widget auf der Xeneon Edge (Toolsuite)

1. In der Ascandir Xeneon Toolsuite das Modul **FoundryVTT Companion** installieren (bringt das iCUE-Widget mit).
2. Hier in Foundry die Einstellung **Mit Xeneon Toolsuite verbinden** einschalten (nur auf dem PC mit der Toolsuite).
3. Chrome/Edge fragt einmal, ob die Seite auf Apps auf diesem Gerät zugreifen darf: **Zulassen**.

Das Widget zeigt dann deinen Charakter live, Würfe, Wirken und Benutzen vom Widget landen ganz normal in Foundry. Der Browser mit Foundry muss dafür offen bleiben.

## Einstellungen (pro Spieler)

- **Würfe ohne Dialog** (an): Klicks würfeln sofort. Aus: normaler Würfeldialog.
- **Eigenes Fenster wiederherstellen** (an)
- **Schriftgröße** (70–200 %)
- **Mit Xeneon Toolsuite verbinden** (aus) und **Toolsuite-Port** (47803)
