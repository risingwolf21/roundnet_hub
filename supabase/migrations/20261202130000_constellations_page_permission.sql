-- Right for the standalone constellations page (/constellations): mix teams outside of a training.
-- Rounds stay on the device, so the page needs no new tables or functions.

INSERT INTO public.permissions(name, description)
VALUES ('constellations.use', 'Konstellationen ohne Training erstellen')
ON CONFLICT (name) DO NOTHING;
