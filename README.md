# Flughafenwetter

Ein kleiner Wettercheck für die Flughäfen München (MUC), Berlin Brandenburg
(BER), Düsseldorf (DUS), Hamburg (HAM) und Stuttgart (STR). Datum und Stunde
der Vorhersage lassen sich für die kommenden vier Tage des aktuellen Monats
auswählen; vergangene Zeiten sind nicht auswählbar. Die
Stundenübersicht zeigt die Vorhersage für jede Stunde des gewählten Tages.
Bei Temperaturen unter 5 °C wird „No gas path cleaning“ angezeigt; unter 0 °C
zusätzlich „Cold weather procedure“. Ab 5,1 °C wird „Gas path cleaning“ grün angezeigt.
Die Wetterdaten werden zu jeder vollen
Stunde automatisch neu abgefragt. Die Wetterdaten stammen aus der
[Open-Meteo Forecast API](https://open-meteo.com/) und sind Modellvorhersagen,
keine direkten Flughafenmessungen.

## Start

```bash
python3 -m http.server 4173
```

Danach `http://localhost:4173` öffnen.
