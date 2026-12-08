# Todo

## Laufende Pflege

- [x] Oberfläche, Browser-Theme, PWA-Manifest und App-Icons auf die neue Farbpalette umstellen
- [x] Liquid-Fill-Effekt am primären Button als interaktives Beispiel umsetzen
- [x] Öffentliches Repository `didou7377/Einakufsliste` anlegen
- [x] Automatische GitHub-Pages-Bereitstellung für `main` einrichten
- [ ] GitHub-Pages-Adresse auf einem Smartphone öffnen und die Offline-Installation manuell prüfen

## Phase 1 – Grundgerüst und Listenverwaltung (umgesetzt)

### Setup
- [x] Vite-Projekt mit Svelte 5 und TypeScript anlegen (`package.json`, `vite.config.ts`, `tsconfig.json`)
- [x] npm-Skripte: `dev`, `build`, `preview`, `check`, `lint`, `test`, `test:e2e` (zusätzlich `start` = Build + Vorschau)
- [x] ESLint mit Svelte-Plugin; Regel gegen `{@html}`
- [x] Vitest einrichten (inkl. `fake-indexeddb` für Repository-Tests)
- [x] Playwright einrichten mit Projekten „iPhone SE“ (WebKit), „iPhone 15 Pro Max“ (WebKit), „Desktop Chrome“
- [x] `.gitignore` (`node_modules`, `dist`, Testberichte)

### App-Shell und Gestaltung
- [x] `index.html` mit Viewport (`viewport-fit=cover`), `theme-color` hell/dunkel, CSP-Meta-Tag (im Build), deutscher Sprache
- [x] `tokens.css` mit Farben, Abständen, Radien für hell und dunkel
- [x] `base.css`: Reset, Systemschrift, `100dvh`, Safe-Area-Abstände, `overscroll-behavior`, Tap-Feedback
- [x] `App.svelte` als Shell mit Router-Ausgabe

### Routing und Daten
- [x] `router.ts`: Hash-Router für `#/` und `#/liste/<id>`, Rückfall auf Übersicht
- [x] `validation.ts`: Namensregeln (Trim, 1–60 Zeichen für Listen) mit Unit-Tests
- [x] `db.ts`: IndexedDB `einkauf` v1 mit Stores `lists`, `items` (Index `byList`), `meta`
- [x] `repository.ts`: `getLists`, `createList`, `renameList`, `deleteList` (inkl. Produkte in derselben Transaktion) mit Unit-Tests
- [x] Hinweisbildschirm, falls IndexedDB nicht verfügbar ist
- [x] `lists.svelte.ts`: reaktiver Store (Löschen wird erst nach abgeschlossener Transaktion angezeigt)

### Oberfläche
- [x] `BottomSheet.svelte` (Namenseingabe, Bestätigung), fokussiert Eingabe, schließbar per Abbrechen/Escape/Tippen auf den Hintergrund
- [x] `ListOverview.svelte` + `ListCard.svelte` mit Leerzustand und „Neue Liste“-Button unten
- [x] Liste anlegen → direkt in Detailansicht öffnen
- [x] `ListDetail.svelte`: Kopfzeile mit Zurück, Titel, „⋯“ (`ActionMenu.svelte`), Leerzustand
- [x] Liste umbenennen und nach Bestätigung löschen

### Prüfung
- [x] E2E: Anlegen, Umbenennen, Löschen, Persistenz nach Neuladen, unbekannte Listen-ID
- [x] E2E: Touch-Flächen ≥ 44 × 44, Button im unteren Drittel, kein horizontales Scrollen (320–430 px)
- [x] E2E: Dunkelmodus, Eingabe-Schriftgröße ≥ 16 px, keine Drittanbieter-Anfragen
- [x] README-Startweg prüfen, CHANGELOG und ROADMAP aktualisieren

### Kleinigkeiten
- [ ] Manuelle Prüfung auf einem echten iPhone (Safe Areas, Bottom Sheet mit Bildschirmtastatur)
- [x] Zurück-Button nutzt `history.back()`, wenn die Liste aus der Übersicht geöffnet wurde; der Browser-Verlauf wächst nicht mehr

## Phase 2 – Produkte erfassen und abhaken (umgesetzt)

- [x] `validation.ts`: Produktnamen getrimmt, 1–80 Zeichen
- [x] `order.ts` (Teil Phase 2): Aufteilung „Offen“ (nach Position) / „Erledigt“ (zuletzt abgehakt oben), nächste Position, Abhaken ohne Positionsänderung, Zähler
- [x] Repository: `getItems`, `getItemCounts`, `addItem`, `setChecked`, `renameItem`, `deleteItems`; jede Änderung aktualisiert `updatedAt` der Liste in derselben Transaktion
- [x] `items.svelte.ts`: optimistische Anzeige beim Hinzufügen und Abhaken, Schreibvorgänge strikt in Aufrufreihenfolge, Neuladen mit Hinweis bei Speicherfehler
- [x] `AddItemBar.svelte`: fest unten, `visualViewport`-Ausgleich, Feld bleibt nach dem Hinzufügen leer und fokussiert, leere Eingaben werden ignoriert
- [x] `ItemRow.svelte`: ganze Zeile als Kontrollkästchen (56 px), Stift im Bearbeiten-Modus, Animation (Ausweichen, Einblenden, Häkchen)
- [x] Bearbeiten-Modus über „⋯ → Bearbeiten“ mit „Fertig“ in der Kopfzeile; Bottom Sheet zum Umbenennen und Löschen (mit Bestätigung)
- [x] „Alle entfernen“ mit Bestätigung
- [x] Zähler „offen / erledigt“ bzw. „Alles erledigt ✓“ / „Noch keine Produkte“ auf den Listenkarten
- [x] Unit-Tests (Validierung, Reihenfolge, Repository, Store, Tastatur-Ausgleich) und E2E-Tests für alle Abnahmekriterien der Phase
- [x] Blocker [produkt-toggle-fokusverlust]: Fokus bleibt nach Abhaken/Reaktivieren per Leertaste/Enter auf dem verschobenen Produkt (Rückfall: Nachbarzeile, „Alle entfernen“, Eingabeleiste); E2E-Test in allen drei Profilen

### Kleinigkeiten für die nächste Version
- [ ] Manuelle Prüfung auf einem echten iPhone: Eingabeleiste bei geöffneter Tastatur, Tastatur bleibt nach „＋“ offen
- [x] Löschen eines Produkts fragt nicht mehr nach; „Rückgängig“ ersetzt die Rückfrage (Phase 5)

## Phase 3 – Umsortieren (umgesetzt)

- [x] `order.ts`: `moveIndex` und `reorderOpen` (lückenlose Neuvergabe aller Positionen; erledigte Produkte bleiben hinter dem offenen Produkt, dem sie folgten) mit Unit-Tests für oben, unten, Anfang, Ende und gemischte Listen
- [x] `sortable.ts`: Pointer Events nur am Griff, angehobene Zeile, ausweichende Nachbarn, Auto-Scroll am Rand (zwischen Kopfzeile und Eingabeleiste), Abbruch bei `pointercancel`/Escape
- [x] `ItemRow.svelte`: Griff ≡ (52 × 56 px, `touch-action: none`) nur bei offenen Produkten im Einkaufsmodus
- [x] `SortMode.svelte` über „⋯ → Sortieren“ mit ▲/▼ (44 × 44 px), deaktivierten Randpfeilen, Hinweis und „Fertig“; Fokus bleibt auf dem Pfeil des verschobenen Produkts
- [x] Tastaturbedienung des Griffs (Leertaste/Enter aufnehmen, Pfeiltasten, Leertaste/Enter ablegen, Escape/Tab abbrechen) mit `aria-live`-Ansagen; Fokus bleibt nach dem Ablegen auf dem Griff
- [x] Persistenz über `reorderOpenItems` (eine Transaktion, Prüfung der Reihenfolge, Liste rückt nach oben); optimistische Anzeige im Store
- [x] E2E-Tests für Maus, Touch, nur Griff, Auto-Scroll, Tastatur, Sortiermodus und Reaktivieren nach dem Umsortieren
- [x] Prüfbefund [checked-order-timestamp-tie]: Abhak-Zeitpunkt steigt streng monoton (`nextCheckedAt`), im Store und im Repository; Unit-Tests für gleiche Zeitwerte
- [x] Nutzerfeedback „Vorschau leer/schwarz“: Vorschau-Header ohne `frame-ancestors 'none'` (einbettbar), sichtbarer Ladezustand, 5-s-Zeitlimit beim Öffnen von IndexedDB, Startfehlermeldung; Unit- und E2E-Tests (Einbettung im iframe, nie antwortende IndexedDB)

### Kleinigkeiten für die nächste Version
- [ ] Manuelle Prüfung auf einem echten iPhone: Ziehen am Griff mit dem Finger, Auto-Scroll, keine versehentliche Textauswahl oder Lupe
- [ ] Optional: Tasten Pos1/Ende springen beim Verschieben per Tastatur an Anfang bzw. Ende

## Phase 4 – Installierbare PWA und Offline-Betrieb (umgesetzt)

- [x] Icons aus `scripts/generate-icons.mjs` (192, 512, maskable 512, `apple-touch-icon` 180) in `public/icons/`
- [x] Manifest über `vite-plugin-pwa` (Name, Kurzname, `start_url`/`scope` relativ, `display: standalone`, Farben, Sprache)
- [x] Apple-Meta-Tags und `apple-touch-icon` in `index.html`
- [x] Service Worker (`generateSW`) mit Precaching aller Build-Dateien, `navigateFallback`, Bereinigung alter Caches
- [x] `npm audit` ohne Befunde (Override für `glob` in `workbox-build`)
- [x] Update-Hinweis „Neue Version verfügbar – Neu laden“ (`UpdateBanner.svelte`, Strategie „prompt“, Prüfung beim Zurückkehren in die App)
- [x] `InstallHint.svelte` nur in iOS Safari außerhalb des Standalone-Modus; Schließen wird in `meta` gespeichert
- [x] `navigator.storage.persist()` einmalig, sobald die erste Liste existiert
- [x] Unit-Tests (Plattformerkennung, Speicheranfrage, Meta-Speicher, Hinweis-Store) und E2E-Tests (Manifest/Icons, Chrome-Installierbarkeit, Offline-Betrieb, Update mit echtem Versionswechsel, Installationshinweis, Speicheranfrage)
- [x] Prüfbefund [sortiermodus-griff-hinweis]: Hinweistext im Sortiermodus beschreibt nur noch verfügbare Bedienung

### Kleinigkeiten für die nächste Version
- [ ] Manuelle Prüfung auf einem echten iPhone: Installation über „Zum Home-Bildschirm“, Start im Vollbild, Safe Areas im Standalone-Modus, Offline-Start im Flugmodus
- [ ] Optional: kurzer Hinweis „Bereit für Offline-Nutzung“ nach dem ersten vollständigen Zwischenspeichern

## Phase 5 – Schutz vor Datenverlust und Qualitätsabschluss (umgesetzt)

- [x] `undo.ts`: ein Rückgängig-Angebot für 5 s, ein neues ersetzt das alte, Pause bei Zeiger oder Fokus auf dem Hinweis
- [x] `Toast.svelte` und `toast.svelte.ts`: Rückgängig-Hinweis und kurze Meldungen in einer stets vorhandenen `aria-live`-Region über der Eingabeleiste
- [x] Repository `restoreItems`: gelöschte Produkte unverändert zurück (Status, Position, Zeitstempel), Abbruch bei gelöschter Liste
- [x] Produkt löschen und „Alle entfernen“ ohne Rückfrage, stattdessen Rückgängig; wirkt auch nach dem Wechsel in die Übersicht
- [x] Tastatur: Fokus springt nach dem Löschen auf „Rückgängig“ und danach auf das wiederhergestellte Produkt
- [x] `backup.ts`: Format `einkauf-backup` v1, vollständige Prüfung (Struktur, Typen, Längen, Referenzen, Dubletten, 5 MB), nur bekannte Felder werden übernommen
- [x] Repository `exportAll` / `importAll` (Ersetzen oder Zusammenführen in einer Transaktion; Einstellungen in `meta` bleiben)
- [x] `BackupSheet.svelte` über „Sicherung“ in der Übersicht; Export als Download bzw. über das iOS-Teilen-Menü
- [x] axe-Prüfung (`tests/e2e/a11y.spec.ts`) aller Bildschirme und Dialoge in hell und dunkel; Befund behoben: Akzentfarbe hell `#177a43` (vorher 4,3 : 1 auf dem Hintergrund)
- [x] Eingabeleiste als benannte Formular-Landmarke (axe-Hinweis „region“)
- [x] `npm run budget` (≤ 60 KB gzip) und `npm run lighthouse` (Mobile, Schwellen aus der Spezifikation)
- [x] Unit-Tests (Sicherung, Rückgängig-Puffer, Toast-Store, Repository, Store) und E2E-Tests (Rückgängig, Sicherung, Barrierefreiheit)

### Menge je Produkt (Nutzerfeedback, in Phase 5 vorgezogen)
- [x] Datenmodell: Feld `quantity` (Freitext, getrimmt, 0–20 Zeichen); ältere Datensätze ohne Feld werden beim Lesen mit `""` ergänzt
- [x] `validateItemQuantity` und Repository `addItem(…, { quantity })`, `editItem(id, { name, quantity })`
- [x] Eingabeleiste mit zusätzlichem Feld „Menge“; Enter in beiden Feldern fügt hinzu, danach sind beide leer und der Fokus steht im Produktfeld
- [x] Mengen-Kennzeichen rechts in der Produktzeile (offen, erledigt, Bearbeiten-Modus, Sortiermodus), für Screenreader als „Menge: …“
- [x] Bearbeiten-Sheet (`ItemSheet.svelte`) mit Name und Menge; Menge leeren entfernt sie
- [x] Sicherungsformat Version 2 mit `quantity`; Version 1 bleibt importierbar; Prüfung von Typ und Länge der Menge
- [x] Rückgängig stellt die Menge mit wieder her
- [x] Unit-Tests (Validierung, Repository inkl. Altdaten, Store, Sicherung) und E2E-Tests (`tests/e2e/quantity.spec.ts`, axe mit Menge)
- [x] Blocker [backup-v2-menge-fehlt]: Version-2-Sicherung, in der bei einem Produkt `quantity` fehlt, wird mit „Produkt n hat keine Menge.“ abgelehnt; nur Version 1 liest fehlende Mengen als leer; Unit- und E2E-Test in allen drei Profilen

### Gesten und Listenreihenfolge (Nutzerfeedback, in Phase 5 vorgezogen)
- [x] Datenmodell: Feld `position` je Liste; neue Listen oben (`min − 1`); ältere Listen erhalten beim ersten Lesen Positionen in der bisherigen Reihenfolge
- [x] `order.ts`: `orderLists`, `topListPosition`, `reorderLists` (lückenlose Neuvergabe) mit Unit-Tests
- [x] Repository `reorderLists` (eine Transaktion, Prüfung der Reihenfolge); Umbenennen und Produktänderungen verschieben Listen nicht mehr
- [x] `ListsStore.reorder`: optimistische Anzeige, Schreibvorgänge in Aufrufreihenfolge, bei Fehler Meldung und Neuladen
- [x] `long-press.ts`: 500 ms, Abbruch bei mehr als 10 px Bewegung, Scrollen oder `pointercancel`; Klick nach dem langen Druck wird abgefangen; kein Kontextmenü, keine Link-Vorschau; Kontextmenü-Taste/Umschalt+F10
- [x] Langer Druck auf ein Produkt (offen, erledigt, Bearbeiten-Modus) öffnet genau dessen Bearbeitungs-Sheet
- [x] `ListCard.svelte`: Link zum Öffnen, langer Druck öffnet „Liste bearbeiten“ (Name, „Liste löschen“ mit Rückfrage); Ziehfläche ≡ (52 px, Trennlinie) nur am rechten Rand
- [x] Listen sortieren per Finger, Maus und Tastatur (`sortable.ts`, jetzt auch mit Abständen zwischen Karten) mit `aria-live`-Ansagen
- [x] Sicherungsformat Version 3 mit Listenposition; Versionen 1 und 2 bleiben importierbar; Zusammenführen behält die vorhandene Reihenfolge
- [x] Sichtbare Gestenhinweise in Übersicht und Liste
- [x] E2E `tests/e2e/gestures.spec.ts` (Maus und Touch in allen drei Profilen, Tastatur, kein Mehrfachauslösen), Sicherung mit Reihenfolge, axe für „Liste bearbeiten“
- [x] Blocker [mausbewegung-loest-produktaktion-aus]: Ein durch Bewegen oder Scrollen abgebrochener Druck wird bis `pointerup` verfolgt, sein Klick einmalig abgefangen; kurzer unbewegter Klick unverändert. E2E-Bewegungsabbruch nicht mehr übersprungen: Maus und Touch in allen drei Profilen, Sheet bleibt geschlossen, Produktstatus unverändert

### Qualitätsabschluss
- [x] Blocker [e2e-trace-artefakte-instabil]: Traces nur beim ersten Wiederholungsversuch (`on-first-retry`), Ausgabeverzeichnis über `E2E_OUTPUT_DIR` wählbar; Wettlauf im Test „Eingabefelder ≥ 16 px“ behoben; gemeldeter Testsatz parallel und mit einem Worker sowie die vollständige Suite dreimal hintereinander grün, ohne Artefaktfehler
- [x] Blocker [backup-id-prototype-pollution]: Import-Kennungen nur noch `[A-Za-z0-9-]{1,100}`, Eigenschaftsnamen von `Object.prototype` und `prototype` abgelehnt; `getItemCounts` liefert eine `Map`, `ListsStore.counts`/`restoreVersion` sind `SvelteMap`s; Unit-Tests (Sicherung, Repository mit Altdaten, Store) und E2E-Test „reservierte Kennung“ in allen drei Profilen

### Kleinigkeiten für die nächste Version
- [ ] Manuelle Prüfung auf einem echten iPhone: Eingabeleiste mit Mengenfeld bei geöffneter Tastatur
- [ ] Optional: Schnellwahl für häufige Mengen (z. B. Plus/Minus für Stückzahlen)
- [ ] Manuelle Prüfung auf einem echten iPhone: Export über „In Dateien sichern“, Import aus der Dateien-App, Rückgängig-Hinweis über dem Home-Indikator
- [ ] Optional: Hinweis „Letzte Sicherung vor n Tagen“ in der Übersicht
- [ ] Optional: Rückgängig auch für „Liste löschen“ (derzeit weiterhin mit Rückfrage, wie in der Spezifikation vorgesehen)
- [ ] Manuelle Prüfung auf einem echten iPhone: langer Druck auf Produkt und Liste ohne Lupe/Link-Vorschau, Ziehen der Listen mit dem Finger
- [ ] Optional: dezente Fortschrittsanzeige während des langen Drucks
- [ ] Optional: Listen auch im Sortiermodus mit ▲/▼ verschieben (derzeit Ziehen und Tastatur)

## Prüfbefunde

- [x] [checked-order-timestamp-tie] (behoben in Phase 3) Zeitgleiche Abhakvorgänge sind nicht nach Aktionsreihenfolge sortiert: Erledigte Produkte werden ausschließlich über checkedAt absteigend und bei Gleichstand über ihre ursprüngliche Position sortiert. Da checkedAt aus Date.now() mit Millisekundenauflösung stammt, erhalten zwei unmittelbar aufeinanderfolgende Abhakvorgänge denselben Wert; dann steht nicht zwingend das zuletzt abgehakte Produkt oben. Das betrifft die Funktion „Erledigt (zuletzt abgehakt oben)“. Reproduzierbarer Nachweis: Zwei offene Produkte mit Position 0 und 1 nacheinander mit withChecked(..., true, 1000) abhaken; checkedItems liefert Position 0 vor Position 1, obwohl Position 1 zuletzt abgehakt wurde. Eine monoton steigende logische Abhakreihenfolge verwenden, etwa einen persistierten Sequenzwert, oder checkedAt bei jeder Aktion garantiert größer als den bisher höchsten Wert setzen; dazu einen Unit-Test für identische Zeitwerte ergänzen. (src/lib/order.ts:14)

## Prüfbefunde

- [x] [sortiermodus-griff-hinweis] (behoben in Phase 4) Sortiermodus verweist auf nicht sichtbaren Griff: Beobachtung: Im Sortiermodus erscheint der Hinweis "Tipp: Du kannst Zeilen auch am Griff ≡ ziehen.", obwohl die Sortierzeilen dort nur die Pfeil-Buttons ▲/▼ anzeigen und keinen Griff enthalten. Erwartetes Verhalten: Rückmeldungen und Hinweise im Sortiermodus sollten nur die dort tatsächlich verfügbaren Bedienmöglichkeiten beschreiben oder klar sagen, dass Ziehen am Griff außerhalb des Sortiermodus möglich ist. Betroffenes Abnahmekriterium: "Im Sortiermodus verschiebt ▲/▼ ein Produkt um genau eine Position; ▲ am ersten und ▼ am letzten Produkt sind deaktiviert" sowie der Prüfbereich verständliche Rückmeldungen. Reproduzierbarer Nachweis: Liste mit offenen Produkten öffnen, "Weitere Aktionen" -> "Sortieren" wählen; unter den Pfeil-Buttons steht der Griff-Hinweis, aber es gibt keinen Griff zum Bedienen. Konkrete Lösung: Den Hinweis im Sortiermodus entfernen oder in einen passenden Hinweis wie "Mit den Pfeilen änderst du die Reihenfolge." ändern. (src/components/SortMode.svelte:67)

## Prüfbefunde

- [ ] [menge-badge-schmaler-viewport] Mengen-Badge verengt Produktzeile stark: Beobachtung: Bei 320 px Breite und einer erlaubten 20-Zeichen-Menge steht die Menge rechts als flexibles Badge neben dem Produktnamen; dadurch bleiben fuer den Namen nur rund 69 px Breite, die Zeile waechst auf etwa 131 px Hoehe und die visuelle Hierarchie der Produktliste wirkt deutlich gequetscht. Erwartet ist eine auf schmalen Viewports weiterhin ruhige Produktzeile, in der Name und Menge klar sichtbar sind, ohne den modernen Listenrhythmus stark zu brechen. Betroffenes Abnahmekriterium: Die beim Hinzufuegen oder Bearbeiten eingegebene Menge ist in der Produktzeile klar sichtbar. Reproduzierbarer Nachweis: In Chromium mit 320 x 667 px Viewport eine Liste anlegen, Produkt 'Sehr langes Produkt mit Menge' mit Menge '12345678901234567890' hinzufuegen; die Produktzeile misst ca. 131 px Hoehe, das Mengen-Badge ca. 72 px Hoehe. Konkrete Loesung: Fuer schmale Viewports die Menge unter dem Produktnamen oder als zweite Zeile innerhalb des Textblocks darstellen, statt Name und Menge dauerhaft nebeneinander zu erzwingen. (src/components/ItemRow.svelte:180)

## Prüfbefunde

- [ ] [menge-sortierbuttons-ohne-kontext] Menge fehlt in Sortierbutton-Namen: Beobachtung: Im Sortiermodus steht die Menge zwar sichtbar in der Zeile, die Pfeil-Buttons erhalten ihre zugänglichen Namen aber nur aus dem Produktnamen, z. B. "Milch nach oben". Bei zwei Produkten mit gleichem Namen und unterschiedlicher Menge können Tastatur- und Screenreader-Nutzer die betroffenen Sortieraktionen nicht eindeutig zuordnen. Erwartetes Verhalten: Wenn die Menge zur Unterscheidung oder zum Verständnis der Produktzeile beiträgt, muss sie auch in den zugänglichen Namen der zugehörigen Bedienelemente erscheinen. Betroffenes Abnahmekriterium: Die beim Hinzufügen oder Bearbeiten eingegebene Menge ist in der Produktzeile klar sichtbar und bleibt in den Phase-5-Abläufen erhalten. Reproduzierbarer Nachweis: Zwei Produkte "Milch" mit Mengen "1 l" und "2 l" anlegen, "Weitere Aktionen" -> "Sortieren" öffnen und per Tab zu den Pfeil-Buttons wechseln; beide Zeilen melden nur "Milch nach oben" bzw. "Milch nach unten", obwohl visuell unterschiedliche Mengen angezeigt werden. Konkrete Lösung: Die Menge in die aria-labels der Sortierpfeile aufnehmen, z. B. "Milch, Menge: 1 l, nach oben", oder die Buttons über aria-labelledby mit Produktname und Mengenkennzeichen verbinden. (src/components/SortMode.svelte:48)

## Prüfbefunde

- [ ] [export-vor-schreibabschluss] Export wartet laufende Schreibvorgänge nicht ab: Beobachtung: Hinzufügen, Abhaken und Umsortieren werden optimistisch angezeigt und anschließend über asynchrone Store-Warteschlangen gespeichert. Beim Öffnen der Sicherung liest BackupSheet jedoch sofort einen Datenbank-Snapshot, ohne ItemsStore.settled() oder ListsStore.settled() abzuwarten, und exportiert später genau diesen Snapshot. Bei verzögerter IndexedDB kann die Sicherung daher bereits sichtbare Produkte, Statusänderungen, Mengen oder eine neue Listenreihenfolge auslassen. Erwartet ist, dass der Export alle zum Auslösezeitpunkt sichtbaren Daten enthält. Betroffen sind die Kriterien, dass Export und Import alle Listen und Produkte einschließlich Reihenfolge, Status und Menge wiederherstellen und dass die Listenreihenfolge im Export erhalten bleibt. Reproduzierbarer Nachweis: Einen Repository-Schreibvorgang künstlich verzögern, über ItemsStore.add oder ListsStore.reorder eine sichtbare Änderung auslösen und vor Auflösung des Schreibvorgangs das Sicherungs-Sheet öffnen; exportAll liefert den vorherigen Datenbankstand, obwohl die Oberfläche bereits den neuen Stand zeigt. Die bestehenden E2E-Tests umgehen dieses Zeitfenster durch expectSaved beziehungsweise expectSavedListOrder. Konkrete Lösung: Vor dem Erzeugen des Export-Snapshots eine zentrale Schreibbarriere für alle offenen Store-Warteschlangen abwarten und den Snapshot erst danach frisch über exportAll lesen; den verzögerten Schreibfall mit einem automatisierten Test absichern. (src/components/BackupSheet.svelte:25)
