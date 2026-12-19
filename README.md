# Prop Ledger

Lokale Web-App zum Tracken von **Futures**-Prop-Firm-Challenges (Topstep, Apex, Lucid, Tradeify, Take Profit Trader, MyFundedFutures, Bulenox, Earn2Trade, Alpha Futures, FundedNext Futures …). Ein Nutzer, kein Backend, keine Cloud: alle Daten liegen in IndexedDB im Browser. Zugangsdaten sind mit einem Master-Passwort verschlüsselt (PBKDF2-SHA256 600.000 Iterationen → AES-GCM-256, Schlüssel nur im Speicher, Auto-Lock).

Stack: Vite · React 18 · TypeScript · Tailwind · Dexie (IndexedDB) · Recharts · Web Crypto · PWA (vite-plugin-pwa) · Vitest.

## Setup unter ChromeOS (Linux-Container / Crostini)

1. **Linux aktivieren**: Einstellungen → Erweitert → Entwickler → *Linux-Entwicklungsumgebung* → Aktivieren (≥ 10 GB Speicher empfohlen).
2. **Node.js 22 LTS installieren** (Debian-Repo ist zu alt, daher nvm):

   ```bash
   sudo apt update && sudo apt install -y curl git
   ```

   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
   ```

   Terminal neu öffnen, dann:

   ```bash
   nvm install 22 && node -v
   ```

3. **Projekt holen und Abhängigkeiten installieren**:

   ```bash
   git clone <repo-url> prop-ledger && cd prop-ledger
   ```

   ```bash
   npm install
   ```

4. **Entwicklungsserver**:

   ```bash
   npm run dev
   ```

   Öffnen in Chrome unter `http://localhost:5173` (ChromeOS leitet `localhost` aus dem Container automatisch an den Browser weiter; ggf. unter Linux-Einstellungen → *Portweiterleitung* den Port 5173 freigeben).

5. **Produktions-Build + Preview** (empfohlen für den Alltag, Service Worker aktiv):

   ```bash
   npm run build && npm run preview
   ```

   Läuft unter `http://localhost:4173`.

6. **Als PWA installieren**: Im Chrome-Tab mit der Preview-URL rechts in der Adressleiste auf das Installieren-Symbol (Monitor mit Pfeil) klicken oder Menü ⋮ → *Streamen, speichern und teilen* → *Seite als App installieren*. Die App läuft danach in eigenem Fenster und offline. Hinweis: Die IndexedDB gehört zum Origin (`localhost:4173`) – immer denselben Port verwenden, sonst sieht die App eine leere Datenbank.

**Tests**:

```bash
npm test
```

## Erster Start

1. Master-Passwort festlegen (≥ 8 Zeichen). Es wird nirgends gespeichert; ohne Passwort sind die Zugangsdaten nicht wiederherstellbar, alle anderen Daten schon.
2. Optional: Dashboard → **Demo-Daten laden** (4 Kunden, 4 Firmen, 7 Challenge-Typen, 10 Accounts inkl. 1 Eigenkonto, 1 Copier-Gruppe mit 3 Accounts, 120 Trades auf NQ/MNQ/ES/MES, jede Challenge gehedged). **Einstellungen → Alle Daten löschen** setzt alles zurück (Master-Passwort bleibt).
3. EUR-Kurse pro Monat unter Einstellungen pflegen (EUR je 1 USD).

## Funktionen

- **Personen**: jeder Account ist auf eine Person registriert (`personId`). Dashboard-Karte „Pro Person“ (Accounts aktiv/gesprengt, rote Accounts, Payout-bereit, Funded-Kapital, investiert, Payouts, Netto, Trading-PnL), Personen-Spalte in Risiko-Tabelle, Accounts und Journal, Personen-Filter überall, Seite „Personen“ mit Verwaltung. Cashflows zählen über ihren Account zur Person.
- **Firmen, Accounts, Cashflows, Trades** (CRUD), Kette Eval → PA → Live über `parentAccountId`, Tags, Copier-Gruppen.
- **Instrumente** (NQ, MNQ, ES, MES, YM, MYM, RTY, M2K, CL, MCL, GC, MGC vorbelegt, editierbar, erweiterbar). Kontraktmonate (`NQH27`, `MNQZ6`, `NQ 03-27`, `CON.F.US.MNQ.Z26`, `/MESH27`, `F.US.ENQH25`) werden auf das Root-Symbol gemappt.
- **Trading-Day**: Session 18:00–17:00 ET, Trades ab 18:00 ET zählen zum nächsten Handelstag, Wochenende → Montag. Speicherung in UTC, Anzeige Europe/Berlin (US- und EU-Sommerzeitwechsel korrekt).
- **Drawdown**: Static, EOD-Trailing, Intraday-Trailing (inkl. MFE-Peaks, MAE-Breach) mit Trailing-Lock (Startbalance + X), Daily Loss Limit. Payouts werden als Abhebungen verbucht (senken Balance, heben HWM nicht).
- **Consistency** (größter Tag ≤ X % vom Gesamtprofit + nötiger Zusatzprofit), **Payout-Berechtigung** (qualifizierte Tage seit letztem Payout, Mindestprofit/Tag, Buffer, Cap, Mindestpayout, Payouts bis Live, Consistency) inkl. maximalem Payout brutto/netto nach gestaffeltem Split.
- **Dashboard**: KPIs (investiert, ausgezahlt, Netto, ROI, Abo-Kosten, Account-Zahlen, Pass-Raten, Ø Kosten pro bestandenem Eval / 1. Payout, Funded-Kapital, Trading-PnL Eval/PA/Eigen, Hedge-Ergebnis und Netto inkl. Hedge), Charts (kumulierter Cashflow, Netto pro Firma, Monatskosten/Payouts, Equity mit Liquidation-Level, Kalender-Heatmap, PnL nach Instrument/Wochentag/Uhrzeit), USD/EUR-Umschalter.
- **Risiko-Tabelle** mit Abstand zum Liquidation-Level in $, Punkten (NQ/MNQ/ES/MES), Ticks, DLL-Abstand, Target-Fortschritt, Trading-Tage, Consistency, Payout-Status, Ampel.
- **Filter** (Zeitraum, Firma, Status, Typ, Plattform, Instrument, Tags, Copier-Gruppe) auf Dashboard, Journal, Cashflows, Accounts, Risiko.
- **Import**: CSV mit Spalten-Mapping (pro Preset gespeichert), Presets Tradovate Performance, Tradovate Orders/Fills (FIFO), Rithmic R|Trader Pro Order History (FIFO), NinjaTrader Trade Performance, ProjectX/TopstepX, generisch. Teil-Fills, Scale-in/out und Reversals per FIFO. Duplikate über externalId + Account, sonst Zeit + Preis + Menge. Importierter PnL hat Vorrang, Abweichung > $1 wird markiert (⚑).
- **Hedge pro Challenge** (kein eigener Bereich): Im Account-Formular „Gehedged über“ = Konto mit den Gegenpositionen. Gegen-Trades dort werden automatisch zugeordnet (Gegenrichtung, gleicher Basiswert inkl. Mini/Micro, Entry ±5 min; bei mehreren Challenges gewinnt die nächstliegende). Normale Trades auf dem Hedge-Konto zählen nicht. Hedges auf nicht importierten Konten als **Hedge-Buchung** (±$) erfassen. Einzelne Trades im Journal oder Trade-Formular fest einer Challenge zuweisen oder ausschließen. Anzeige an jeder Challenge: Hedge-Ergebnis, Challenge-Ergebnis (Payouts + Refunds − Kosten) und **Gesamt inkl. Hedge**; Spalten „Hedge“ / „Netto inkl. Hedge“ in Accounts und Kunden-Detail; KPI im Dashboard. Alte Hedge-Gruppen werden beim Update automatisch umgewandelt.
- **Copier**: Erkennung (gleicher Kontrakt, gleiche Richtung, Entry ±3 s, ≥ 2 Accounts), Summen-PnL, Slippage vs. Leader, fehlende Fills.
- **Abos**: laufende Monatsabos mit nächstem Abrechnungsdatum, Kündigungs-Erinnerung für beendete Evals.
- **Backup**: JSON-Export der kompletten DB (Credentials bleiben verschlüsselt), optional zusätzlich komplett mit dem Master-Passwort verschlüsselt; Restore Merge/Overwrite; Hinweis, wenn das letzte Backup > 7 Tage alt ist. CSV-Export Cashflows (EUR inkl. Kurs, für die Steuer) und Trades.

## Struktur

```
src/lib/calc/      reine Berechnungsfunktionen + Vitest-Tests
src/lib/crypto/    PBKDF2/AES-GCM-Layer
src/lib/import/    CSV-Presets, Mapping, Konvertierung (FIFO)
src/db/            Dexie-Schema (versioniert), Repository, Backup, Demo-Daten
src/state/         Vault (Lock/Auto-Lock), Live-Daten, Filter, Settings
src/pages/         Views
src/components/    UI-Bausteine, Formulare, Charts
```

## Annahmen

- Cashflow-Beträge sind immer positiv; Payout und Refund sind Einnahmen, alle anderen Typen Kosten. Payout-Beträge werden als Auszahlungsbetrag behandelt; der Split wird nur für „Max. Payout netto“ angewandt.
- Pass-Raten zählen nur abgeschlossene Versuche (aktive Accounts ohne Ergebnis bleiben außen vor).
- Laufende Monatskosten = Abos aktiver Accounts plus noch nicht gekündigte Abos beendeter Evals.
- Ohne Trades werden die manuell gepflegten Felder Balance/HWM verwendet.

## Challenge-Typen

Regeln (Target, Drawdown-Art/-Höhe, Lock, DLL, Kontrakte, Consistency, Payout-Regeln) und Preis werden **einmal pro Firma und Plan** unter *Challenge-Typen* angelegt (neue Firma direkt im Formular möglich). Beim Account wählt man nur noch den Typ: Firma, Größe, Phase, Regeln, Preis und ein Label wie „Apex 50k Eval #3“ werden übernommen, der Kauf wird optional direkt als Cashflow gebucht. Änderungen am Typ werden auf alle verknüpften Accounts übertragen; „individuell“ löst einen Account vom Typ. Mit *Folge-Typ* (z. B. Eval → PA) erzeugt „+ Folge-Account“ den PA direkt mit den richtigen Regeln.

## Kunden-CRM

*Kunden* ersetzt „Personen“: Status (Interessent/aktiv/pausiert/beendet), Kontakt (Telefon, E-Mail, Messenger), Notiz-Verlauf und ein **Deal** pro Kunde:

- Split ich/Kunde per Auswahl (10/90 … 90/10 oder individuell)
- Basis: *Payouts brutto* (Kosten trägt, wer zahlt) oder *Gewinn nach Kosten* (Kosten werden anteilig geteilt)
- Payouts gehen an Kunde/mich, Kosten zahlt Kunde/ich

Daraus berechnet: mein Anteil, Kundenanteil und der **Saldo** (wer wem was schuldet) abzüglich erfasster Abrechnungen. Kunden-Detailseite: KPIs, Rechenweg, Verlauf (Notizen, Payouts, Zahlungen), Challenges laufend/archiv, Abrechnungen, Cashflows.

**Archivieren / Löschen:** Challenges (Accounts), Challenge-Typen und Kunden lassen sich archivieren (verschwinden aus Listen, Risiko, Abos und Auswahlfeldern; Historie bleibt in allen Summen) oder löschen.

## Startinvestment vs. Payout

Jede Kostenbuchung (Eval-Kauf, Reset, Abo, Aktivierung …) hat **„Bezahlt aus“**: *Startinvestment* (eigenes Geld, Standard), *Payout* oder *Payout von Challenge X* (die Auswahl zeigt, wie viel vom Payout der Challenge noch frei ist). Beim Anlegen einer Challenge direkt neben „als Kosten buchen“ wählbar, sonst im Cashflow-Formular.

Dashboard: „Gesamt investiert“ aufgeteilt in Startinvestment / aus Payouts, „Gesamt ausgezahlt“ mit reinvestiert / Cash-out, KPI **Startinvestment** mit „noch nicht zurückverdient“ bzw. ROI auf das eigene Geld. Account-Detail: ausgezahlt und davon reinvestiert. Cashflow-Liste und CSV-Export: Spalte „Bezahlt aus“. Bestehende Kosten gelten als Startinvestment.

## Meine ID

Jede Challenge hat eine persönliche ID (Standard `C-0001`, fortlaufend; frei änderbar, z. B. `MAX-01`, muss eindeutig sein). Bestehende Challenges werden beim Update nach Kaufdatum durchnummeriert. Die ID steht in Accounts-Liste (eigene Spalte, sortierbar, Suchfeld), Account-Detail, Kunden-Detail, Risiko-Tabelle, Trade-Journal, Cashflows, allen Account-Auswahlfeldern und den CSV-Exporten; die Journal-Suche findet sie ebenfalls.

## Dashboard bearbeiten
„Dashboard bearbeiten“ oben rechts: KPI-Kacheln und Widgets per Drag & Drop oder ↑/↓ verschieben, Breite umschalten (1/1 · 1/2 · 1/3), per Auge ausblenden; ausgeblendete Elemente erscheinen im Bearbeitungsbanner und lassen sich wieder einblenden. „Standard“ setzt alles zurück. Layout liegt in den Einstellungen (IndexedDB) und ist im Backup enthalten.

## Indikator (Case-Opening & Roulette)
Eigene Seite unter Übersicht → „Indikator“ (alte Adresse `#/case` leitet weiter). Spaßfunktionen, Ergebnis jeweils vor der Animation per `crypto.getRandomValues` gezogen; die Animation steuert nur noch dorthin.

- **Case-Opening:** LONG/SHORT 50/50. Seltenheitsstufen (Standard 70 %, Selten 20 %, Episch 8 %, Legendär 2 %) sind reine Optik.
- **Slot-Maschine (Trade-O-Mat):** Hebel ziehen (Kugel nach unten ziehen, klicken oder Leertaste), drei Walzen stoppen nacheinander. Nur 3× LONG oder 3× SHORT = Einstieg, alles andere = kein Einstieg. Pro Spin vorab gezogen: Einstieg mit Chance 1:N (wählbar 1:4 / 1:6 / 1:8 / 1:12 / 1:20, Standard 1:8), dann 50/50 Long/Short. Fehlspins zeigen nie drei gleiche Symbole; in 30 % der Fehlspins gibt es einen „Knapp vorbei“ mit verlangsamter dritter Walze.
- **Cracky:** Stein per Drag & Drop (oder Button/Leertaste) an Cracky geben → Trip mit Psychedelic-Hintergrund und Gemurmel → er zeigt nach oben/unten und ruft LONG oder SHORT. Richtung 50/50 per Web Crypto, „Konfidenz“ 69–420 % ist reine Deko.
- **Magische Miesmuschel:** Optional Frage eintippen, Ring an der Schnur wegziehen und loslassen (oder Button/Enter). Die Schnur schnellt zurück, die Muschel denkt kurz nach und antwortet per Sprechblase und, mit Sound an, per Browser-Sprachausgabe. 47,5 % Long, 47,5 % Short, 5 % „Frag später nochmal“ (Web Crypto).
- **Roulette:** Europäischer Kessel, 37 Fächer, gleichverteilt (Rejection Sampling, kein Modulo-Bias). Rot → SHORT (18/37 = 48,65 %), Schwarz → LONG (48,65 %), 0 → kein Trade (2,70 %).

Sound per Web Audio (oben rechts abschaltbar), Leertaste/Enter überspringt, Esc schließt. Verlauf und Statistik lokal im Browser (localStorage).

## Live-Trend (NQ / MNQ)

Zwei Datenquellen (Tabs auf der Seite):

**Kostenlos (Standard):** Yahoo Finance `NQ=F` / `MNQ=F` (~10 min verzögert, So–Fr fast 24 h, alle 20 s abgefragt) + Alpaca IEX `QQQ` in Echtzeit (WebSocket, 9:30–16:00 ET). Während der US-Börsenzeit bestimmt QQQ das Gesamturteil, sonst die Futures. Yahoo braucht einen CORS-Proxy: `proxy/cloudflare-worker.js` als Cloudflare Worker deployen (Free Tier 100k Requests/Tag), URL unter **Datenquelle einrichten** eintragen. Alpaca: kostenloses Konto → Paper Trading → API Keys.

**MT5-Bridge (z. B. Vantage NAS100, Echtzeit, 23 h, 0 $):** Expert Advisor `proxy/PropLedgerBridge.mq5` (im Einrichtungsdialog mit Proxy-URL + Kanal-ID vorbefüllt herunterladen) schickt alle 3 s die M1-Kerzen des Chart-Symbols an den Worker, der sie in Cloudflare D1 ablegt (Binding `DB`); Live-Trend pollt alle 3 s. Server-Zeit wird im EA nach UTC umgerechnet. Der EA handelt nicht.

### ProjectX

Navigation **Live-Trend** (`#/trend`). Unter **ProjectX-Zugang** Benutzername + API-Key hinterlegen (AES-GCM-verschlüsselt mit dem Master-Passwort, nur im aktiven Zugang), API-/Realtime-URL (Default TopstepX: `api.topstepx.com` / `rtc.topstepx.com`) und Kontrakte (Default `NQZ6, MNQZ6`, bei Rollover z. B. `NQH7, MNQH7`).

- Daten: `POST /api/Auth/loginKey` → `Contract/search` → `History/retrieveBars` (1m, ~1500 Bars) + SignalR-Market-Hub (`GatewayQuote`, `GatewayTrade`); Tail-Resync alle 60 s.
- Analyse je 1m / 5m / 15m, fünf Signale à ±1: Kurs vs. EMA 21, EMA-9/21/50-Staffel, EMA-21-Steigung (5 Bars), +DI vs. −DI (14), Kurs vs. Session-VWAP (ab 18:00 ET). Totzonen = 0,25–0,3 × ATR(14).
- Gesamtscore −100..+100: Gewichtung 1:2:3, je Timeframe gedämpft mit ADX/25 (min. 0,3). ≥ +20 Aufwärts, ≥ +60 stark, ≤ −20 Abwärts, sonst Seitwärts.
- **Demo** startet einen Random-Walk-Feed ohne API-Key.
- Läuft komplett im Browser: Blockt die ProjectX-API CORS, als API-URL einen lokalen Proxy eintragen.

## Mehrere Zugänge
Auf dem Sperrbildschirm „Neuer Zugang“ → Name + Farbe → danach eigenes Master-Passwort festlegen. Jeder Zugang hat eine eigene IndexedDB-Datenbank (`prop-ledger-<id>`, der ursprüngliche Zugang bleibt `prop-ledger`) und ein eigenes Master-Passwort; Daten mischen sich nie. Wechseln über den Sperrbildschirm (Zugang anklicken → dessen Passwort) oder Einstellungen → Zugänge. Dort auch Umbenennen und Löschen (nur nicht-aktive Zugänge, mit deren Master-Passwort + Namensbestätigung). Alles lokal pro Browser/Gerät, kein Server.
