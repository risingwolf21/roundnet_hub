-- Info text shown above the item list (/keys). Set per tenant; an empty value or no row hides it.
-- Seeded with the text the app showed before (from the translations), so nothing changes until it is edited.
insert into public.app_config (key, value)
values (
  'items_info_text',
  'Bitte euren Schlüssel gut aufbewahren und Übergaben eintragen! Wer unverschuldet den Schlüssel verloren hat (z.B. Diebstahl), wird von der Abteilung unterstützt. Wer den Schlüssel selbst verschuldet verliert (z.B. verlegt), muss für den neuen Schlüssel selbst aufkommen. Grundsätzlich ist immer die eingetragene Person für den Schlüssel verantwortlich!'
)
on conflict (key) do nothing;
