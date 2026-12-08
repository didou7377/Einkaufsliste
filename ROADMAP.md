# Roadmap

Grundlage: `.matrix/SPEC.md` (Funktionsumfang, Entwurf, Abnahmekriterien) und
`.matrix/ARCHITECTURE.md`. Jede Phase baut auf der vorherigen auf und endet
mit einer lauffähigen, im Browser prüfbaren Version.

## Laufende Pflege

- [x] Farbpalette auf Hintergrund `#E6EAEE`, Hauptfarbe `#3B1838` und Akzent `#F5A623` umgestellt
- [x] Liquid-Fill-Beispiel am Button „Neue Liste“ ergänzt
- [x] Öffentliches GitHub-Repository und automatische Bereitstellung über GitHub Pages eingerichtet

## Planung (abgeschlossen, wartet auf Freigabe)

- [x] Spezifikation mit Entwurf, Nutzerabläufen und Abnahmekriterien
- [x] Architektur, Datenmodell und Betriebskonzept
- [x] Phasenplan
- [ ] Freigabe durch den Nutzer

## Phase 1 – Grundgerüst und Listenverwaltung

Ergebnis: Mobile App-Shell im Browser, in der Einkaufslisten angelegt,
geöffnet, umbenannt und gelöscht werden; die Daten bleiben nach dem Neuladen
erhalten.

Status: umgesetzt und automatisiert geprüft (Unit- und E2E-Tests grün);
manuelle Prüfung auf einem echten iPhone steht noch aus.

- [x] Projekt-Setup (Vite, Svelte 5, TypeScript, Lint, Vitest, Playwright mit WebKit-iPhone-Profilen)
- [x] Mobile App-Shell mit Design-Tokens, Hell/Dunkel, Safe Areas
- [x] Hash-Router für Übersicht und Listendetail
- [x] IndexedDB-Speicher und Repository für Listen
- [x] Listenübersicht mit Leerzustand und „Neue Liste“-Button im Daumenbereich
- [x] Liste anlegen über Bottom Sheet, danach direkt geöffnet
- [x] Listendetail-Gerüst mit Kopfzeile, Zurück und „⋯“-Menü
- [x] Liste umbenennen und nach Bestätigung löschen

## Phase 2 – Produkte erfassen und abhaken

Ergebnis: Eine vollständig nutzbare Einkaufsliste: Produkte eintragen,
abhaken, wieder aktivieren, bearbeiten und löschen.

Status: umgesetzt und automatisiert geprüft (Unit- und E2E-Tests grün in allen
drei Browserprofilen, inkl. Fokusverbleib beim Abhaken per Tastatur); die Sichtbarkeit der Eingabeleiste bei geöffneter
Tastatur auf einem echten iPhone ist noch manuell zu bestätigen.

- [x] Repository für Produkte (hinzufügen, abhaken, umbenennen, löschen) inkl. Aktualisierung der Liste
- [x] Eingabeleiste fest unten, Mehrfacheingabe; Ausgleich der Bildschirmtastatur über `visualViewport`
- [x] Produkt per Antippen abhaken und wieder aktivieren (kurze Animation, abgeschaltet bei reduzierter Bewegung)
- [x] Bereiche „Offen“ und „Erledigt“; reaktivierte Produkte kehren an ihre Position zurück
- [x] Bearbeiten-Modus mit Bottom Sheet zum Umbenennen und Löschen
- [x] „Alle entfernen“ für erledigte Produkte (mit Bestätigung)
- [x] Zähler „offen / erledigt“ in der Listenübersicht

## Phase 3 – Umsortieren

Ergebnis: Offene Produkte lassen sich per Drag-and-drop und alternativ im
Sortiermodus mit Pfeil-Buttons dauerhaft umsortieren.

Status: umgesetzt und automatisiert geprüft (Unit- und E2E-Tests grün in allen
drei Browserprofilen; Touch in Chromium über echte Touch-Eingabe, in WebKit über
Touch-Pointer-Ereignisse). Das Ziehen mit dem Finger auf einem echten iPhone ist
noch manuell zu bestätigen. Der gemeldete Fehler „leere schwarze Vorschau“
(Einbettungssperre im Vorschau-Header, kein sichtbarer Ladezustand) ist
behoben und per E2E-Test abgesichert.

- [x] Reine Sortierlogik mit lückenloser Neuvergabe der Positionen
- [x] Drag-and-drop am Griff per Touch und Maus (Pointer Events, Auto-Scroll)
- [x] Sortiermodus mit ▲/▼-Buttons über „⋯ → Sortieren“
- [x] Tastaturbedienung des Griffs mit Screenreader-Ansagen
- [x] Persistenz der Reihenfolge

## Phase 4 – Installierbare PWA und Offline-Betrieb

Ergebnis: Die App lässt sich auf den Home-Bildschirm legen, startet im
Vollbild und funktioniert ohne Netz.

Status: umgesetzt und automatisiert geprüft (Unit- und E2E-Tests grün in allen
drei Browserprofilen: Offline-Neustart mit allen Funktionen der Phasen 1–3,
Update-Hinweis mit echtem Versionswechsel, Installationshinweis,
Installierbarkeitsprüfung von Chrome ohne Fehler). Noch manuell auf einem
echten iPhone zu bestätigen: Start vom Home-Bildschirm im Vollbild und Safe
Areas im Standalone-Modus (A14).

- [x] Web-App-Manifest, App-Icons (inkl. maskable) und Apple-Touch-Icon
- [x] Service Worker mit Precaching aller Assets
- [x] Update-Hinweis „Neue Version – Neu laden“
- [x] Einmaliger, schließbarer Installationshinweis für iOS Safari
- [x] Anfrage dauerhafter Speicherung (`navigator.storage.persist()`)

## Phase 5 – Schutz vor Datenverlust und Qualitätsabschluss

Ergebnis: Löschaktionen sind rückgängig machbar, Daten lassen sich sichern
und wiederherstellen, und die App erfüllt die Leistungs- und
Barrierefreiheitsziele.

Status: umgesetzt und automatisiert geprüft (Unit- und E2E-Tests grün in allen
drei Browserprofilen; axe ohne Befunde der Stufen „serious/critical“ in hell
und dunkel; Lighthouse Mobile 100/100/100; initiales JavaScript 40 KB gzip;
`npm audit` ohne Befunde). Noch manuell auf einem echten iPhone zu bestätigen:
Export über das Teilen-Menü („In Dateien sichern“) und Import aus der
Dateien-App. Die E2E-Suite läuft reproduzierbar grün (Blocker „instabile
Trace-Artefakte“ behoben: Traces nur beim ersten Wiederholungsversuch,
vollständige Suite dreimal hintereinander ohne Fehler). Blocker
„Prototype-Pollution über Backup-Kennungen“ behoben: Der Import lehnt
reservierte und ungültige Kennungen ab, Zähler je Liste werden als `Map`
geführt (Unit- und E2E-Tests).

Auf Nutzerwunsch in dieser Phase vorgezogen: optionale Menge je Produkt
(F14, A9a) – umgesetzt und automatisiert geprüft (Unit- und E2E-Tests grün in
allen drei Browserprofilen, axe ohne Befunde, Lighthouse 100/100/100).
Version-2-Sicherungen ohne Menge werden abgelehnt (Blocker behoben, Unit-
und E2E-Test).

Auf Nutzerwunsch in dieser Phase vorgezogen: neue Bedienung für Produkte und
Listen (F15, A9b) – langer Druck bzw. langer Mausklick auf ein Produkt öffnet
ausschließlich dessen Bearbeitung; Klick auf eine Liste öffnet sie, langer
Druck öffnet ihre Bearbeitung; Listen sind über eine Ziehfläche am rechten
Kartenrand sortierbar; die Reihenfolge wird dauerhaft gespeichert und ist in
der Sicherung (Format Version 3) enthalten. Umgesetzt und automatisiert
geprüft (Unit- und E2E-Tests grün in allen drei Browserprofilen, per Maus,
Touch und Tastatur; axe ohne Befunde; Lighthouse 100/100/100). Blocker „bewegter
langer Mausklick hakt Produkt ab“ behoben: Bewegen während des Drückens bricht
auch mit der Maus ab, ohne zu bearbeiten oder abzuhaken (E2E per Maus und
Touch in allen drei Profilen). Langer Druck
und Ziehen der Listen mit dem Finger auf einem echten iPhone sind noch
manuell zu bestätigen.

- [x] Rückgängig-Toast für Produkt löschen und „Alle entfernen“ (ersetzt die Bestätigung)
- [x] Export aller Daten als JSON-Datei
- [x] Import mit vollständiger Validierung (Ersetzen oder Zusammenführen)
- [x] Barrierefreiheits-Prüfung mit axe und Behebung der Befunde
- [x] Leistungsprüfung (Lighthouse, Bundle-Budget) und Behebung der Befunde
- [x] Menge je Produkt erfassen, anzeigen, bearbeiten und in Sicherung/Wiederherstellung berücksichtigen (Nutzerfeedback)
- [x] Langer Druck auf ein Produkt öffnet dessen Bearbeitung (Nutzerfeedback)
- [x] Klick öffnet eine Liste, langer Druck öffnet „Liste bearbeiten“ (Nutzerfeedback)
- [x] Listen über Ziehfläche am rechten Kartenrand sortieren; Reihenfolge dauerhaft und in Sicherung/Wiederherstellung (Nutzerfeedback)

## Später (nicht geplant, nur nach neuer Freigabe)

- Nutzerfeedback aus dem Praxiseinsatz einarbeiten
- Mögliche Erweiterungen gemäß Nicht-Zielen der Spezifikation (z. B. Teilen)
