# OTE spot (Tschechien)

Tschechische Day-Ahead-Strompreise von OTE für dynamische (Spot-)Tarife. Nur Tschechien, ohne Konto und ohne API-Schlüssel: Die Integration liest die öffentlichen OTE-Marktdaten (ein Preis pro Viertelstunde, in EUR/MWh) und den Tageskurs der CNB.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und danach den Store der externen Integrationen.
2. Suchen Sie **OTE spot (Tchéquie)** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration**:

- **Preiswährung**: CZK (Standard) oder EUR, für den Preis pro kWh.
- **Günstige Stunden pro Tag**: Wie viele der günstigsten Stunden des Tages als „günstiger Zeitraum“ gelten (Standard 4, 0 deaktiviert ihn).
- **Ersatz-Kurs EUR/CZK**: wird nur verwendet, solange der CNB-Kurs nicht abrufbar ist.
- Schaltfläche **OTE-Verbindung testen**: zeigt den aktuellen Preis.

## Nutzung

Legen Sie das Gerät **OTE spot price (Czechia)** über die Erkennung an. Es liefert den aktuellen Preis pro kWh in Ihrer Währung, den aktuellen Preis in EUR/MWh und den Tagesdurchschnitt. Die Werte werden jede Viertelstunde aktualisiert und im Verlauf gespeichert. OTE veröffentlicht die Preise für den Folgetag gegen 13 Uhr (Prager Zeit).

Es sind die reinen Marktpreise: Netzentgelte, Steuern und die Marge Ihres Anbieters sind nicht enthalten.

## Szenen und Dashboards

**Auslöser**

- **Preise für morgen veröffentlicht**: Variablen `date`, `min_price`, `max_price`, `average_price`, `currency`, `cheapest_hour_start`.
- **Günstiger Zeitraum beginnt**: wird ausgelöst, wenn die aktuelle Viertelstunde zu den günstigsten Stunden des Tages gehört. Filter nach Tageszeit (Nacht, Vormittag, Nachmittag, Abend). Variablen `price`, `price_eur_mwh`, `currency`, `until`, `day_part`.

**Aktionen**

- **Preise aktualisieren**: lädt die Daten erneut herunter. Ausgaben `slots_today`, `slots_tomorrow`.
- **Günstigstes Zeitfenster finden**: sucht die günstigste Stundenfolge (Dauer, Suchhorizont). Ausgaben `found`, `date`, `start`, `end`, `average_price`, `currency`.

**Widget**: **Spotpreise** zeigt den aktuellen Preis, Minimum, Maximum und Durchschnitt des Tages, die günstigste Stunde voraus und die Kurve der nächsten Preise.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-ote-spot-tchequie/issues).
