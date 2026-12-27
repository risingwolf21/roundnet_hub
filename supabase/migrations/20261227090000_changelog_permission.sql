-- Right for the admin page that shows what each release brought (CHANGELOG.md).
INSERT INTO public.permissions(name, description)
VALUES ('admin.changelog.view', 'Changelog ansehen')
ON CONFLICT (name) DO NOTHING;
