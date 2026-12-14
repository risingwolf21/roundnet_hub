# Benötigte Gegenstände: echte Gegenstände statt fester Hallenliste

![Mockup](mockup.png)

## Ziel

Gegenstände (`/keys`) sind nicht mehr nur Karlsruher Hallenschlüssel. München will auch andere Dinge verwalten, etwa Netze, Balltaschen oder den Erste-Hilfe-Kasten. Dafür entfällt die feste Hallenliste (`ItemType`: `mtvStorage`, `mtvGym`, `mtvGymPalazzo`, `goethe`):

1. Ein Gegenstand hat nur noch Name, Farbe und optional eine Gruppe. Es gibt kein Typ-Feld mehr, in keiner Community.
2. Unter „Benötigte Gegenstände“ wählt ein Event einen oder mehrere **echte Gegenstände** aus der Liste, zum Beispiel beide Kellerschlüssel. Einer davon reicht.
3. Die Event-Seite zeigt den benötigten Gegenstand, wer ihn hat und ob diese Person kommt. Heute wird `required_item` zwar gespeichert, aber nirgends angezeigt.

## Stand heute (gelesen am 14.12.2026)

- `items.type` ist `NOT NULL` (Enum `ItemType`). Deshalb kann man keinen Gegenstand ohne Halle speichern, und die Auswahl „Nichts“ wird mit „braucht einen Typ“ abgelehnt.
- `events.required_item` und `event_series.required_item` speichern einen Hallen-Typ. Gelesen wird das nur vom Event-Dialog. Seite, Liste und Pushes nutzen es nicht.
- Daten Karlsruhe: 8 Gegenstände (4× `mtvStorage`, 2× `goethe`, 1× `mtvGym`, 1× `mtvGymPalazzo`). 9 Serien haben einen Typ gesetzt (8× `mtvStorage`, 1× `goethe`). 290 vergangene Events haben einen Typ, kein zukünftiges Event.
- Daten München: keine Gegenstände, kein Event mit Typ.

## Entscheidungen (Vorschlag)

| Thema | Vorschlag |
| --- | --- |
| Datenmodell | `events.required_items bigint[]` und `event_series.required_items bigint[]` (IDs aus `items`). Ein Array lässt sich in den Serien-Funktionen genauso kopieren wie heute die Spalte und braucht keine Join-Tabelle. |
| Gelöschter Gegenstand | Ein Trigger auf `items` entfernt die ID aus allen Arrays. Die UI ignoriert zusätzlich IDs, die sie nicht kennt. |
| Migration der Daten | `mtvStorage` → alle 4 Kellerschlüssel, `goethe` → beide Goethe-Schlüssel, `mtvGym` und `mtvGymPalazzo` → den jeweiligen Schlüssel. Das gilt für Serien und Events (auch vergangene, damit der Verlauf stimmt). |
| Aufräumen | `items.type`, `events.required_item` und `event_series.required_item` werden gelöscht, ebenso das Enum `ItemType` und die Übersetzungen `itemType.*`. `edit_item` verliert `p_type`. |
| Auswahl im Event-Dialog | Schalter „Benötigte Gegenstände“ (`ToggleRow`) mit einer Liste von Checkboxen: Farbe, Name, „bei X“. Es erscheinen nur Gegenstände, die die Gruppe des Events sehen darf (ohne Gruppe oder mit derselben Gruppe). Beim Einschalten ist nichts vorausgewählt; Speichern ohne Auswahl schaltet den Schalter wieder aus. Ohne Feature `items` wird der Schalter ausgeblendet. |
| Event-Seite | Eine `InfoRow` mit Schlüssel-Symbol im oberen Block. Ihre Unterzeile hat drei Zustände: „Anna hat ihn und kommt ✓“ (grün), „⚠ Anna und Ben haben noch nicht zugesagt“ (gelb) und „Du hast ihn – bitte mitbringen“. Bei mehreren Gegenständen wird ein Halter genannt, der kommt, sonst die Anzahl. |
| Pushes | Keine neuen Pushes (siehe Push-Volumen). |

## Offene Fragen an Karl

1. **Event-Liste:** Soll die Liste einen „🔑 fehlt“-Hinweis zeigen, wenn niemand mit dem Gegenstand zugesagt hat? Falls ja: für alle oder nur für Trainer und Admins? Mein Vorschlag ist „nur für Personen mit `event.manage`“, damit Spieler nicht unnötig beunruhigt werden.
2. **Mapping:** Passt es, dass `mtvStorage` alle 4 Kellerschlüssel (grün, blau/violett, gelb, schwarz) bekommt? Oder öffnen nicht alle davon den Keller?
3. **Sichtbarkeit:** Sollen auch Gegenstände anderer Gruppen auswählbar sein, wenn man sie selbst sehen darf? Mein Vorschlag ist nein, weil die Teilnehmer sie sonst nicht sehen.

## Schritte

1. Migration: neue Spalten, Daten-Mapping, Trigger, Funktionen anpassen (`insert_event_with_bring_items`, `apply_series_occurrences`, Serien-Insert und -Sync, `events_user_view`, `edit_item`), alte Spalten und Enum löschen. Danach Typen neu generieren.
2. pgTAP: Mapping, Trigger beim Löschen eines Gegenstands, `edit_item` ohne Typ, Serie kopiert `required_items`.
3. UI: Gegenstand-Dialog ohne Typ, Event-Dialog mit Mehrfachauswahl, `InfoRow` auf der Event-Seite (de/en), eventuell Hinweis in der Liste (Frage 1).
4. Tests: Unit-Test für die Zustandslogik der Zeile. Playwright: `corrections.spec.ts` (wählt heute „MTV Keller“ und muss angepasst werden), ein neuer Flow `keys.requiredForEvent` (Event wählt Gegenstand, Seite zeigt den Halter) und `coverage-manifest.json`.
5. Playwright-Workflow auf dem Branch ausführen, PR auf „ready“ setzen.
