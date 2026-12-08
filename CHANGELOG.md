# Changelog

## Unveröffentlicht

### Veröffentlichung

- Öffentliches GitHub-Repository `didou7377/Einkaufsliste` eingerichtet.
- GitHub-Pages-Workflow ergänzt, der die App nach jedem Push auf `main` mit Node.js 22 baut und unter `https://didou7377.github.io/Einkaufsliste/` veröffentlicht.
- README um die öffentliche App-Adresse, Installation und den Hinweis auf ausschließlich lokale Einkaufsdaten ergänzt.

### Gestaltung

- Die Oberfläche verwendet jetzt den Hintergrund `#E6EAEE`, die Hauptfarbe `#3B1838` und den Akzent `#F5A623`. Browser- und PWA-Farben sowie App-Icons wurden an die neue Palette angepasst.
- Der Button „Neue Liste“ demonstriert einen Liquid-Fill-Effekt: Zwei weich rotierende Akzentflächen füllen ihn bei Hover, Tastaturfokus oder Berührung. Bei reduzierter Bewegung bleibt der Effekt statisch.

### Phase 5 – Sicherheitskorrektur: Kennungen beim Import

- Behoben: Eine Sicherung mit einer Kennung wie `__proto__` wurde angenommen. Beim anschließenden Zählen der Produkte je Liste veränderte das globale Objekteigenschaften im Browser (Prototype-Pollution). Kennungen von Listen und Produkten müssen jetzt aus 1–100 Buchstaben, Ziffern oder Bindestrichen bestehen; Namen, die jedes JavaScript-Objekt besitzt (`__proto__`, `constructor`, `toString` …) sowie `prototype`, werden mit „Liste n hat keine gültige Kennung.“ bzw. „Produkt n hat keine gültige Kennung.“ abgelehnt. Die vorhandenen Daten bleiben dabei unverändert. Sicherungen aus der App (UUIDs) sind nicht betroffen.
- Zusätzlich werden die Produktzähler je Liste und die internen Neulade-Zähler als `Map` geführt statt als einfaches Objekt, sodass auch bereits gespeicherte Daten keine Objekt-Prototypen erreichen.
- Neue Unit-Tests für reservierte und ungültige Kennungen (Sicherung, Repository mit bereits gespeicherten Altdaten, Store) und ein E2E-Test, der eine Sicherung mit `__proto__` über die Oberfläche ablehnt.

### Phase 5 – Fehlerbehebung: Bewegter langer Mausklick hakte Produkt ab

- Behoben: Wurde beim langen Mausklick auf ein Produkt die Maus um mehr als 10 px bewegt, brach zwar die Bearbeitung ab, beim Loslassen innerhalb der Zeile wurde das Produkt aber abgehakt. Ein durch Bewegen oder Scrollen abgebrochener Druck wird jetzt bis zum Loslassen verfolgt und sein abschließender Klick einmalig abgefangen – per Maus, Finger und Stift, bei Produkten und Listenkarten. Ein kurzer, unbewegter Klick hakt weiterhin ab bzw. öffnet die Liste.
- Der E2E-Test zum Bewegungsabbruch läuft jetzt auch per Maus (bisher übersprungen) und prüft in allen drei Browserprofilen, dass sich die Bearbeitung nicht öffnet und der Produktstatus unverändert bleibt – bei Bewegung innerhalb der Zeile und nach unten.

### Phase 5 – Neue Bedienung für Produkte und Listen (Nutzerfeedback)

- Langer Druck bzw. langer Mausklick (etwa eine halbe Sekunde) auf ein Produkt öffnet ausschließlich „Produkt bearbeiten“ für genau dieses Produkt – bei offenen und erledigten Produkten. Das Produkt wird dabei weder abgehakt noch verschoben. Kurzes Tippen hakt wie bisher ab.
- Ein Klick auf eine Liste öffnet sie. Ein langer Druck öffnet stattdessen den neuen Dialog „Liste bearbeiten“ mit Namensfeld, „Speichern“ und „Liste löschen“ (mit Rückfrage); die Liste wird dabei nicht geöffnet.
- Listen lassen sich sortieren: Jede Karte hat ausschließlich am rechten Rand eine durch eine Linie abgesetzte Ziehfläche ≡. Ziehen dort ändert die Reihenfolge per Finger oder Maus, ohne die Liste zu öffnen oder die Bearbeitung auszulösen. Per Tastatur: Ziehfläche fokussieren, Leertaste, Pfeiltasten, Enter (Escape bricht ab); Screenreader erhalten Ansagen.
- Die Gesten sind zuverlässig getrennt: Bewegt sich der Finger vor Ablauf der halben Sekunde um mehr als 10 px (Scrollen), wird nichts ausgelöst. Nach einem langen Druck wird der abschließende Klick abgefangen, sodass nie zusätzlich geöffnet oder abgehakt wird und der Dialog offen bleibt. Link-Vorschau, Lupe, Textauswahl und Kontextmenüs der Browser sind auf diesen Flächen abgeschaltet. Tastatur-Entsprechung für den langen Druck: Kontextmenü-Taste oder Umschalt+F10.
- Die Listenreihenfolge wird dauerhaft gespeichert. Neue Listen erscheinen oben; Umbenennen und Produktänderungen verschieben Listen nicht mehr (bisher rückte die zuletzt geänderte Liste nach oben). Bereits gespeicherte Listen behalten beim ersten Öffnen ihre bisherige Reihenfolge.
- Sicherung: Exportierte Dateien haben jetzt Version 3 und enthalten die Position jeder Liste. „Alles ersetzen“ stellt die Reihenfolge exakt wieder her; „Zusammenführen“ behält die vorhandene Reihenfolge und hängt neue Listen hinten an. Sicherungen der Versionen 1 und 2 lassen sich weiterhin importieren.
- Kurze Hinweise unter den Karten („Lange drücken zum Bearbeiten · rechts ≡ ziehen zum Sortieren“) und unter den Produkten („Tippen hakt ab · lange drücken bearbeitet“) machen die Gesten auffindbar. „⋯ → Bearbeiten“, „Liste umbenennen“ und „Liste löschen“ in der Detailansicht bleiben erhalten.

### Phase 5 – Stabile E2E-Läufe

- Behoben: E2E-Läufe scheiterten sporadisch beim Schließen von Browser-Kontexten mit `ENOENT` für Trace-Dateien unter `test-results/.playwright-artifacts-*/traces`, obwohl alle Testschritte bestanden. Playwright zeichnet Traces jetzt nur noch beim ersten Wiederholungsversuch auf (`trace: 'on-first-retry'`) statt für jeden Test.
- Das Ausgabeverzeichnis der E2E-Tests lässt sich über `E2E_OUTPUT_DIR` wählen, damit gleichzeitige Läufe (zusammen mit eigenem `E2E_PORT`) sich nicht gegenseitig die Artefakte löschen.
- Behoben: Der E2E-Test „Eingabefelder haben mindestens 16 px Schriftgröße“ maß direkt nach „Anlegen“, bevor die Eingabeleiste der neuen Liste gerendert war, und schlug in den WebKit-Profilen deshalb fehl. Er wartet jetzt vor jeder Messung auf das jeweilige Eingabefeld.

### Phase 5 – Menge je Produkt (Nutzerfeedback)

- Neben „Produkt …“ hat die Eingabeleiste ein Feld „Menge“. Was dort steht (z. B. „2“, „500 g“ oder „1 Packung“, höchstens 20 Zeichen), wird zusammen mit dem Produkt gespeichert. Enter im Produkt- oder Mengenfeld fügt hinzu; danach sind beide Felder leer und der Fokus steht wieder im Produktfeld. Die Menge ist optional.
- Die Menge erscheint als gut lesbares Kennzeichen rechts in der Produktzeile – bei offenen und erledigten Produkten, im Bearbeiten- und im Sortiermodus. Screenreader lesen sie als „Milch, Menge: 2 Liter“ vor.
- Im Bearbeiten-Modus zeigt „Produkt bearbeiten“ die Felder „Name des Produkts“ und „Menge (optional)“. Die Menge lässt sich ändern oder durch Leeren entfernen; Status und Position des Produkts bleiben dabei erhalten.
- Rückgängig nach dem Löschen stellt die Menge mit wieder her.
- Sicherung: Exportierte Dateien haben jetzt Version 2 und enthalten die Menge jedes Produkts; Import und Zusammenführen übernehmen sie. Die Menge wird beim Import auf Typ und Länge geprüft. Ältere Sicherungen (Version 1, ohne Menge) lassen sich weiterhin importieren.
- Behoben: Eine Sicherung der Version 2, in der bei einem Produkt die Menge (`quantity`) ganz fehlt, wurde bisher angenommen und konnte bei „Alles ersetzen“ die vorhandenen Daten verändern. Sie wird jetzt mit „Die Sicherung ist beschädigt: Produkt n hat keine Menge.“ abgelehnt; die Daten bleiben unverändert. Nur Version-1-Dateien dürfen die Menge weglassen.
- Bereits gespeicherte Produkte bleiben unverändert erhalten und haben einfach keine Menge.
- Der Platzhalter der Eingabeleiste lautet kurz „Produkt …“, damit er neben dem Mengenfeld auch auf schmalen iPhones vollständig sichtbar bleibt.

### Phase 5 – Schutz vor Datenverlust und Qualitätsabschluss

- Rückgängig: Nach „Produkt löschen“ und „Alle entfernen“ erscheint unten 5 Sekunden lang ein Hinweis („„Brot“ gelöscht.“ bzw. „2 erledigte Produkte entfernt.“) mit „Rückgängig“. Antippen stellt die Produkte mit Status und Reihenfolge exakt wieder her. Die Rückfrage vor diesen beiden Aktionen entfällt; „Liste löschen“ fragt weiterhin nach.
- Der Rückgängig-Hinweis läuft nicht ab, solange Finger, Maus oder Tastaturfokus auf ihm liegen, und wirkt auch, wenn man inzwischen zur Übersicht gewechselt ist. Per Tastatur springt der Fokus nach dem Löschen auf „Rückgängig“ und danach auf das wiederhergestellte Produkt.
- Sicherung: In der Übersicht oben rechts öffnet „Sicherung“ einen Dialog. „Sicherung exportieren“ speichert alle Listen und Produkte als `einkauf-sicherung-JJJJ-MM-TT.json`; auf dem iPhone öffnet sich dafür das Teilen-Menü („In Dateien sichern“).
- „Sicherung importieren …“ prüft die Datei vollständig, bevor etwas geschrieben wird: Format und Version, Typen, Namenslängen, Zeitangaben, Zuordnung jedes Produkts zu einer Liste, doppelte Einträge und höchstens 5 MB. Ungültige, zu große oder fremde Dateien werden mit einer verständlichen Meldung abgelehnt; die vorhandenen Daten bleiben unverändert.
- Nach der Prüfung zeigt der Dialog Datum und Umfang der Sicherung und bietet „Zusammenführen“ (vorhandene Listen bleiben, bei gleicher Kennung gewinnt die zuletzt geänderte Fassung) oder „Alles ersetzen“. Der Import läuft in einer einzigen Transaktion.
- Barrierefreiheit: axe-Prüfung aller Bildschirme und Dialoge in hellem und dunklem Modus ohne Verstöße der Stufen „serious“ und „critical“. Behoben: Die grüne Akzentfarbe im hellen Modus ist etwas dunkler (`#177a43`), weil „Listen“ und andere grüne Textbuttons auf dem Hintergrund nur 4,3 : 1 Kontrast hatten; jetzt mindestens 4,6 : 1. Die Eingabeleiste ist als Formular „Produkt hinzufügen“ für Screenreader auffindbar.
- Leistung: `npm run budget` prüft das initiale JavaScript (40 KB gzip, Budget 60 KB), `npm run lighthouse` den Produktions-Build mit Lighthouse Mobile (Performance, Accessibility und Best Practices je 100).

### Phase 4 – Installierbare PWA und Offline-Betrieb

- Einkauf ist jetzt eine installierbare Web-App: Web-App-Manifest (Name „Einkauf“, Vollbild-Start, Farben) sowie App-Icons in 192 und 512 Pixeln, ein maskierbares Icon für Android und ein Apple-Touch-Icon für den iPhone-Home-Bildschirm.
- Offline-Betrieb: Ein Service Worker speichert beim ersten Besuch alle Dateien der App. Danach startet Einkauf auch ohne Netz, inklusive direkt geöffneter Listen; alle Funktionen (Listen, Produkte, Abhaken, Bearbeiten, Umsortieren) laufen offline.
- Update-Hinweis: Liegt eine neue Version vor, erscheint oben „Neue Version verfügbar.“ mit „Neu laden“. Erst nach dem Antippen wird gewechselt; die Listen bleiben erhalten. „×“ (Später) blendet den Hinweis aus. Die installierte App sucht auch beim Zurückkehren in den Vordergrund nach Updates.
- Installationshinweis in iOS Safari: Auf der Listenübersicht erklärt eine Karte „Teilen → Zum Home-Bildschirm“. Nach dem Schließen erscheint sie nie wieder; in der installierten App und in anderen Browsern erscheint sie nicht.
- Dauerhafte Speicherung: Sobald es die erste Liste gibt, bittet Einkauf den Browser einmalig, die Daten nicht automatisch zu löschen (`navigator.storage.persist()`).
- Sortiermodus: Der Hinweis unter den Pfeilen lautet jetzt „Mit den Pfeilen änderst du die Reihenfolge. Nach „Fertig“ kannst du Zeilen auch am Griff ≡ ziehen.“ und verweist nicht mehr auf einen dort fehlenden Griff.

### Phase 3 – Umsortieren

- Offene Produkte haben rechts einen Griff ≡. Finger oder Maus darauf legen und ziehen: Die Zeile hebt sich ab, die anderen Zeilen weichen aus, Loslassen speichert die neue Reihenfolge. Nur der Griff startet das Ziehen; Scrollen und Antippen der Zeile verschieben nie etwas.
- Beim Ziehen an den oberen oder unteren Rand (unter der Kopfzeile bzw. über der Eingabeleiste) scrollt die Liste automatisch mit.
- Neuer Sortiermodus über „⋯ → Sortieren“: Jede offene Zeile zeigt große Pfeil-Buttons ▲/▼, die das Produkt um genau eine Position verschieben; ▲ beim ersten und ▼ beim letzten Produkt sind deaktiviert. „Fertig“ kehrt in den Einkaufsmodus zurück.
- Tastaturbedienung des Griffs: Leertaste oder Enter nimmt das Produkt auf, Pfeiltasten verschieben, Leertaste oder Enter legt ab, Escape bricht ohne Änderung ab. Ein Screenreader sagt Aufnehmen, jede neue Position, Ablegen und Abbruch an.
- Die Reihenfolge wird dauerhaft gespeichert, die Positionen werden dabei lückenlos neu vergeben. Erledigte Produkte bleiben dem offenen Produkt zugeordnet, dem sie vorher folgten, und kehren beim Reaktivieren dorthin zurück.
- Erledigt-Bereich: Werden zwei Produkte innerhalb derselben Millisekunde abgehakt, steht jetzt zuverlässig das zuletzt abgehakte oben.
- Behoben: Die lokale Vorschau (`npm start`, Port 4310) blieb in eingebetteten Vorschauansichten vollständig leer bzw. schwarz, weil ihr Header `frame-ancestors 'none'` jede Einbettung verbot. Die Vorschau sendet die Content-Security-Policy jetzt ohne diese Direktive; für den Produktionshost ist sie im README beschrieben.
- Behoben: Beim Start erscheint nach kurzer Verzögerung „Einkauf wird geladen …“ statt einer leeren Seite. Antwortet der lokale Speicher nicht innerhalb von 5 Sekunden, erscheint der Hinweis „Speichern nicht möglich“ mit „Erneut versuchen“; scheitert der Start der Oberfläche selbst, erscheint eine Meldung mit der Bitte um Neuladen.

### Phase 2 – Produkte erfassen und abhaken

- Fest unten platzierte Eingabeleiste „Produkt hinzufügen …“: Enter oder „＋“ fügt das Produkt am Ende von „Offen“ hinzu, das Feld bleibt leer und fokussiert; leere Eingaben werden ignoriert, Namen sind auf 80 Zeichen begrenzt.
- Bei geöffneter Bildschirmtastatur rückt die Eingabeleiste über die `visualViewport`-API über die Tastatur.
- Antippen einer Produktzeile hakt das Produkt ab bzw. aktiviert es wieder; reaktivierte Produkte kehren an ihre frühere Position zurück. Hinzufügen und Abhaken erscheinen sofort, gespeichert wird im Hintergrund in fester Reihenfolge; schlägt das Speichern fehl, wird die Liste neu geladen und ein Hinweis angezeigt.
- Getrennte Bereiche „Offen · n“ (nach Position) und „Erledigt · n“ (zuletzt abgehakt oben, gedimmt und durchgestrichen) mit kurzer Animation, die bei reduzierter Bewegung entfällt.
- Bearbeiten-Modus über „⋯ → Bearbeiten“: Zeilen zeigen einen Stift, Antippen öffnet ein Bottom Sheet zum Umbenennen und Löschen (mit Rückfrage); „Fertig“ kehrt in den Einkaufsmodus zurück.
- Tastaturbedienung beim Abhaken: Wird eine fokussierte Produktzeile mit Leertaste oder Enter abgehakt bzw. reaktiviert, bleibt der Fokus auf dem verschobenen Produkt (bei Tastatur wird es in den sichtbaren Bereich gerollt); fehlt die Zeile, rückt der Fokus auf eine Nachbarzeile, „Alle entfernen“ oder die Eingabeleiste. Zuvor landete der Fokus auf dem Dokument.
- „Alle entfernen“ im Bereich „Erledigt“ mit Bestätigung.
- Listenkarten zeigen „n offen · m erledigt“, „Alles erledigt ✓“ oder „Noch keine Produkte“ statt des Änderungszeitpunkts; jede Produktänderung rückt die Liste in der Übersicht nach oben.
- Der Zurück-Button nutzt den Browser-Verlauf, wenn die Liste aus der Übersicht geöffnet wurde, statt neue Verlaufseinträge anzulegen.

### Phase 1 – Grundgerüst und Listenverwaltung

- Projekt mit Vite, Svelte 5 und TypeScript aufgesetzt; ESLint (inkl. Verbot von `{@html}`), svelte-check, Vitest und Playwright (iPhone SE und iPhone 15 Pro Max auf WebKit, Desktop Chrome) eingerichtet.
- Mobile App-Shell mit Design-Tokens, automatischem Hell-/Dunkelmodus, Systemschrift, Safe Areas, `100dvh` und Tap-Feedback.
- Akzent-, Gefahr- und Sekundärtextfarbe im hellen Modus leicht abgedunkelt, damit der Textkontrast mindestens 4,5 : 1 beträgt.
- Hash-Router für `#/` und `#/liste/<id>`; unbekannte oder fehlerhafte Adressen führen zur Übersicht.
- IndexedDB-Datenbank `einkauf` (Version 1, Stores `lists`, `items` mit Index `byList`, `meta`) mit versionierten Migrationen und Repository für Listen; Löschen einer Liste entfernt ihre Produkte in derselben Transaktion.
- Verständlicher Hinweis, falls der Browser keinen lokalen Speicher erlaubt.
- Listenübersicht mit Leerzustand, Karten (zuletzt geänderte zuerst) und „Neue Liste“-Button im Daumenbereich.
- Liste anlegen über ein Bottom Sheet mit Vorbelegung „Einkaufsliste“ und Namensprüfung (getrimmt, 1–60 Zeichen); die neue Liste öffnet sich direkt.
- Listendetail mit Kopfzeile, Zurück-Button, „⋯“-Menü und Leerzustand; Liste umbenennen sowie nach Bestätigung löschen.
- Content-Security-Policy im Produktions-Build (Meta-Tag und Header der Vorschau); keine externen Ressourcen.
- `npm run start` baut die App und startet die lokale Vorschau auf Port 4310 (fehlende Abhängigkeiten werden vorher installiert).

### Planung

- Spezifikation mit visuellem Entwurf, Nutzerabläufen, Funktionsumfang, Nicht-Zielen und Abnahmekriterien erstellt (`.matrix/SPEC.md`).
- Architektur festgelegt: statische Svelte-5-App mit Vite, lokaler Speicherung in IndexedDB und optionaler PWA (`.matrix/ARCHITECTURE.md`).
- Phasenplan mit fünf aufeinander aufbauenden Implementierungsphasen erstellt (`ROADMAP.md`, `.matrix/PLAN.json`).
