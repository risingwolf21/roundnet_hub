# Benötigte Gegenstände: echte Gegenstände statt fester Hallenliste

![Mockup](mockup.png)

Varianten mit wischbaren Sheets (14.12.2026): [variants.html](variants.html)

![Varianten](variants.png)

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

## Entscheidungen (Karl, 14.12.2026)

| Thema | Entscheidung |
| --- | --- |
| Datenmodell | `events.required_items bigint[]` und `event_series.required_items bigint[]` (IDs aus `items`, leer = nichts benötigt). Die Serien-Funktionen kopieren das Array genauso wie vorher die Spalte. |
| Gelöschter Gegenstand | Die App kann Gegenstände nicht löschen. Unbekannte IDs werden von der UI ignoriert, deshalb gibt es keinen Trigger. |
| Migration der Daten | Jeder Hallen-Typ wird auf alle Gegenstände dieses Typs abgebildet, zum Beispiel `mtvStorage` auf alle 4 Kellerschlüssel („jeder davon geht“). Das gilt für Serien und Events. |
| Hallen-Typ | `items.type`, `events.required_item`, `event_series.required_item`, das Enum `ItemType` und die Übersetzungen `itemType.*` entfallen. |
| Gruppe am Gegenstand | Entfällt ebenfalls („wird nicht genutzt“). Alle angemeldeten Nutzer (keine Gäste) sehen alle Gegenstände, Übergaben erfordern nur `items.update.holder`, und Empfänger kann jeder sein. In Karlsruhe lagen alle 8 Schlüssel in „Roundnet Karlsruhe“, das dieses Recht hat. |
| Auswahl im Event-Dialog | Variante **B**: Eine Zeile zeigt die gewählten Gegenstände als Chips. Ein Tipp öffnet ein wischbares Sheet mit Checkboxen (Farbe, Name, Halter). „Fertig“ und Wischen übernehmen die Auswahl. Ohne Feature `items` ist die Zeile ausgeblendet. |
| Event-Seite | Varianten **E+F**: Kommt ein Halter, erscheint eine kurze Zeile („Anna kommt ✓“ oder „Du bringst X mit“). Ein Tipp öffnet ein Sheet mit jedem Gegenstand, seinem Halter und dessen Antwort (kommt, abgesagt, offen, nicht vergeben). Kommt niemand, erscheint stattdessen eine gelbe Box mit den Haltern, die noch nicht zugesagt haben. Halter sehen dort „Ich komme und bringe ihn mit“ (sagt zu). Bei vergangenen oder abgesagten Events entfällt die Box. |
| Event-Liste | Der Hinweis „Gegenstand fehlt“ erscheint, wenn kein Halter zu- oder als Trainer angesagt hat. Ihn sehen nur Trainer (`event.signup.trainer`), Personen mit `event.manage.attendees` und Halter eines benötigten Gegenstands. Grundlage ist die neue Spalte `events_user_view.required_item_holder_attending`. |
| Gegenstand anlegen | Variante **H**: ein wischbares Sheet mit Name, 7 festen Farbpunkten und einem breiten „Speichern“. Das Sheet aus den Ankündigungen ist dafür nach `src/components/SwipeSheet.tsx` gewandert. |
| Pushes | Keine neuen Pushes. |

## Tests

- pgTAP: `071_keys_policies` (Übergabe ohne Gruppe, Sichtbarkeit, `required_item_holder_attending`), `086` und `089` (Übergabe- und RLS-Matrix ohne Gruppe).
- Unit: `requiredItems.test.ts` (Zustände der Zeile), `keysRepository.test.ts`.
- Playwright: `bring-items.spec.ts` (Gegenstand im Sheet wählen; Flow `items.required.page`: Halter sagt über die Box zu, Mitglied sieht „kommt ✓“ und das Detail-Sheet), `corrections.spec.ts` und `costs-keys.spec.ts` (ohne Typ und Gruppe).
