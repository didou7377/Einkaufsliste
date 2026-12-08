# Einkauf – Einkaufslisten-Web-App für das iPhone

Eine einfache, moderne Einkaufslisten-App, die direkt im Browser läuft und in
erster Linie für iPhones und andere Smartphones optimiert ist. Es ist keine
native App und kein App Store nötig; optional lässt sich die App als PWA auf
den Home-Bildschirm legen und offline nutzen.

## Zweck

- Einkaufslisten anlegen und Produkte eintragen
- Optional eine Menge je Produkt angeben (z. B. „2“ oder „500 g“) und später ändern
- Produkte durch Antippen abhaken und wieder aktivieren
- Produkte per Drag-and-drop oder im Sortiermodus mit Pfeil-Buttons umsortieren
- Langes Drücken auf ein Produkt oder eine Liste öffnet deren Bearbeitung
- Listen über die Ziehfläche ≡ am rechten Kartenrand in eine eigene Reihenfolge bringen
- Große Touch-Flächen und Bedienelemente im Daumenbereich für einhändige Nutzung
- Alle Daten bleiben lokal auf dem Gerät – kein Konto, kein Server, kein Tracking

Details zum Projektfortschritt stehen in der [Roadmap](ROADMAP.md).

## Status

Alle fünf Phasen sind umgesetzt: Einkaufslisten anlegen, öffnen, umbenennen
und löschen; Produkte über die Eingabeleiste unten eintragen, per Antippen
abhaken und wieder aktivieren, im Bearbeiten-Modus umbenennen und löschen
sowie erledigte Produkte gesammelt entfernen. Die Übersicht zeigt pro Liste
„offen / erledigt“. Offene Produkte lassen sich am Griff ≡ per Finger, Maus
oder Tastatur verschieben oder über „⋯ → Sortieren“ mit Pfeil-Buttons
umsortieren. Die App ist als PWA installierbar, funktioniert nach dem ersten
Laden ohne Netz und bietet neue Versionen mit „Neu laden“ an. Gelöschte
Produkte lassen sich 5 Sekunden lang mit „Rückgängig“ zurückholen, und über
„Sicherung“ in der Übersicht werden alle Daten als JSON-Datei exportiert und
wieder importiert (Ersetzen oder Zusammenführen). Zu jedem Produkt lässt sich
eine optionale Menge erfassen, die in der Zeile angezeigt, im Bearbeiten-Modus
geändert und in der Sicherung mitgespeichert wird. Ein langer Druck bzw.
langer Mausklick auf ein Produkt öffnet dessen Bearbeitung; ein Klick auf eine
Liste öffnet sie, ein langer Druck öffnet „Liste bearbeiten“ (Umbenennen,
Löschen). Listen lassen sich an der Ziehfläche ≡ am rechten Kartenrand per
Finger, Maus oder Tastatur sortieren; die Reihenfolge wird gespeichert und
ist in der Sicherung enthalten. Offen sind nur noch die
manuellen Prüfungen auf einem echten iPhone (siehe [Roadmap](ROADMAP.md)).

## Startweg

Voraussetzung: Node.js 22 LTS (oder neuer) und npm.

```bash
npm install          # Abhängigkeiten installieren (.npmrc schließt Dev-Abhängigkeiten auch bei NODE_ENV=production ein)
npm run dev          # Entwicklungsserver unter http://localhost:4310
npm run dev -- --host  # zusätzlich im WLAN erreichbar, z. B. zum Testen in Safari auf dem iPhone
npm run build        # statischen Produktions-Build nach dist/ erzeugen
npm run preview      # Produktions-Build lokal ansehen unter http://127.0.0.1:4310
npm start            # Build und Vorschau in einem Schritt
```

Der Port lässt sich über die Umgebungsvariable `PORT` ändern.

## Öffentliche App

GitHub Pages veröffentlicht die App nach jedem Push auf `main` automatisch:

<https://didou7377.github.io/Einkaufsliste/>

Beim ersten Aufruf mit Internet werden alle App-Dateien für den Offline-Betrieb
gespeichert. Auf dem iPhone lässt sich die App über „Teilen“ →
„Zum Home-Bildschirm“ installieren. Einkaufslisten bleiben ausschließlich im
Browser des jeweiligen Geräts und werden nicht in dieses Repository übertragen.

Qualitätsprüfungen:

```bash
npm run check        # Typprüfung (svelte-check, TypeScript)
npm run lint         # ESLint
npm test             # Unit-Tests (Vitest)
npm run test:e2e     # End-to-End-Tests inkl. axe-Barrierefreiheit (Playwright, iPhone-Profile auf WebKit, Ports 4319 und 4320)
npm run budget       # nach dem Build: initiales JavaScript ≤ 60 KB gzip
npm run lighthouse   # nach dem Build: Lighthouse Mobile (Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, Port 4317)
```

Vor dem ersten E2E-Lauf einmalig die Browser installieren:
`npx playwright install webkit chromium`.

Jeder E2E-Lauf leert beim Start sein Ausgabeverzeichnis (`test-results/`).
Sollen zwei Läufe gleichzeitig laufen, braucht jeder eigene Ports und ein
eigenes Verzeichnis, z. B. `E2E_PORT=4419 E2E_OUTPUT_DIR=test-results-2 npm run test:e2e`.
Traces zeichnet Playwright nur beim ersten Wiederholungsversuch auf (in der CI
mit `retries: 1`); lokal bei Bedarf mit `npx playwright test --trace on`.

Bereitstellung: Der Inhalt von `dist/` kann auf jedem statischen HTTPS-Host
veröffentlicht werden. HTTPS ist für die PWA-Funktionen erforderlich. Der
Build enthält die Content-Security-Policy als Meta-Tag; der Host sollte sie
zusätzlich als Header senden und dabei `frame-ancestors 'none'` ergänzen
(Schutz vor Einbettung durch fremde Seiten). Die lokale Vorschau
(`npm start`) lässt diese Direktive bewusst weg, damit sie in
Vorschauansichten eingebettet werden kann. `index.html` und `sw.js` sollten
mit `Cache-Control: no-cache` ausgeliefert werden, damit Updates zuverlässig
ankommen; die gehashten Dateien unter `assets/` dürfen langfristig gecacht
werden.

Auf dem iPhone als App nutzen: Seite in Safari über HTTPS öffnen → Teilen →
„Zum Home-Bildschirm“. Service Worker und Offline-Betrieb gibt es nur in
sicheren Kontexten (HTTPS oder `localhost`/`127.0.0.1`); über eine
LAN-Adresse mit `http://` läuft die App ohne Offline-Funktion.

Die App-Icons in `public/icons/` erzeugt `node scripts/generate-icons.mjs`.

Datensicherung: Die Listen liegen nur im Browser des Geräts. „Sicherung →
Sicherung exportieren“ erzeugt die Datei `einkauf-sicherung-JJJJ-MM-TT.json`
(Format `einkauf-backup`, Version 3 mit Mengen und Listenreihenfolge; Dateien
der Versionen 1 und 2 lassen sich weiterhin importieren); auf dem iPhone öffnet sich dafür das
Teilen-Menü („In Dateien sichern“). „Sicherung importieren …“ prüft die
Datei vollständig (höchstens 5 MB) und ersetzt danach entweder alle Listen
oder führt sie mit den vorhandenen zusammen (bei gleicher Kennung gewinnt die
zuletzt geänderte Fassung; die vorhandene Listenreihenfolge bleibt, neue
Listen werden hinten angefügt).
