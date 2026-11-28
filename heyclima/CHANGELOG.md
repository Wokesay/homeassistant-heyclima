# Änderungen

## 0.2.3

- Klimagerät antwortet nicht: Im Modus `heyclima` zeigt die App kurze Aussetzer jetzt in Stufen statt sofort rot. Bis 15 Minuten steht nur eine ruhige Info („antwortet gerade nicht“, ohne Schritte), ab 15 Minuten ein gelber Hinweis mit den ersten Schritten, ab 60 Minuten die rote Karte wie bisher. Die Zeit rechnet die App mit der Dauer vom Server; eine falsch gehende Uhr verschiebt die Stufen nicht. Fällt ein Gerät oft kurz aus (ab 10-mal in 7 Tagen), erscheint der gelbe Hinweis gleich. Im Modus `homeassistant` gibt es keine Meldungen zur Bridge, dort ändert sich dazu nichts.
- Im Modus `homeassistant` zeigt die App „taut ab“ und „wärmt vor“, wenn die Entität `hvac_action` `defrosting` bzw. `preheating` meldet (Kachel, Raumseite, Verlauf in der Heizfarbe). Im Modus `heyclima` kommt die Anzeige von der Bridge, sobald deren Firmware sie meldet.
- Hilfe: neuer Abschnitt „Klimagerät kurz nicht erreichbar“ und erklärte Lampe der Bridge. Die Links führen auf die Hilfe des HeyClima-Servers, in der englischen Oberfläche auf den englischen Abschnitt.

## 0.2.2

- Raumseite auf breiten Bildschirmen: links steht jetzt alles zum Bedienen (Regler, Einschalten, Fühler, Betriebsart, Lüfter, Luftrichtung), rechts Zeitplan mit Schlaf-Timer, Werte und Verlauf. Auf dem Handy bleibt alles wie bisher.

## 0.2.1

- Behoben: Weißer Bildschirm in der Seitenleiste von Home Assistant. Der Supervisor ruft die App mit einem doppelten Schrägstrich am Anfang des Pfads auf; der Proxy lehnte das mit 400 ab. Mehrere Schrägstriche vorn werden jetzt zu einem (der Zielhost bleibt fest).

## 0.2.0

- Option `control` (Vorgabe `false`): mit `true` kann die Oberfläche im Modus `homeassistant` die `climate.*`-Entitäten steuern (Betriebsart, Soll, Lüfter, Schwenken, Aus/Ein). Der Relay lässt dafür nur `call_service` mit Domäne `climate` und den Diensten `set_hvac_mode`, `set_temperature`, `set_fan_mode`, `set_swing_mode` für eine einzelne, dem Browser gemeldete Entität durch, baut die Anfrage neu auf, prüft Werte gegen Listen und Bereich der Entität, begrenzt die Rate (5/s je Verbindung, 60/min insgesamt) und meldet nur ok oder einen festen Fehlercode. Ohne `control` bleibt alles wie in der reinen Anzeige (nur lesen). Bei einem Fehler zeigt die Oberfläche wieder den Zustand von Home Assistant mit Hinweis. Ungeprüft gegen ein echtes Home Assistant; vor dem Einschalten streng prüfen (DOCS.md, „Steuern“).
- Nachbesserung nach der strengen Prüfung: je Gerät nur eine Sendung zugleich (Reihenfolge Betriebsart, Soll), „Aus“ und Betriebsarten nur, wenn die Entität sie anbietet, Hinweis statt stillem Verwerfen, Regler gesperrt bei Entitäten ohne einzelnen Sollwert, Bestätigung gegen die tatsächlich gesendeten Werte, Text bei abgebrochener Verbindung („Ergebnis unklar“); Relay: `busy` vor dem Kontingent, Betriebsart je Entität höchstens alle 3 s.

- Stufe 2, nur Anzeige: Option `mode: heyclima | homeassistant`. Im Modus `homeassistant` zeigt die App die `climate.*`-Entitäten von Home Assistant, ohne HeyClima-Konto. Der Proxy bekommt den Supervisor-Token (`homeassistant_api: true`) und stellt `/ha/ws` bereit: ein Relay, der nur `auth`, `ping`, `get_states` und `subscribe_events` (`state_changed`) durchlässt und auf `climate` filtert; der Token erreicht den Browser nie. Kein Schreiben.

- Web-App läuft unter dem Ingress-Pfad (Serveradresse, WebSocket, Verlauf, Hilfe-Links, gemerkte Anmeldung bei wechselndem Token); Browser-Test hinter dem Proxy.
- Proxy: SIGTERM beendet auch bei offenem WebSocket, Zeitlimit bis zum WebSocket-Upgrade, `Location` wird bei leerem Ingress-Pfad nie zu `//host`, `window.__HEYCLIMA_SERVER__` für Links auf den echten Server.

## 0.1.0 (Gerüst)

- Erstes Gerüst: Ingress-Eintrag „HeyClima“, Proxy (Web-App ausliefern, `/api` und WebSocket `/api/events` an `server_url` leiten, nur Supervisor-Ingress).
