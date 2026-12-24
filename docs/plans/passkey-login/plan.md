# Passkey login

Log in with Face ID, fingerprint or device PIN instead of a password, using Supabase's experimental passkey support
([docs](https://supabase.com/docs/guides/auth/passkeys)).

![Mockup](mockup.png)

Built (360 px Karlsruhe, 320 px Munich colours):

![Karlsruhe](built-karlsruhe-360.png)
![Munich](built-munich-320.png)

## What gets built

1. **Login page:** a second button "Mit Passkey einloggen". No email needed, the device offers the account.
2. **Konto → Passkeys:** list, add and remove passkeys. The name (e.g. "iCloud Keychain") comes from Supabase.
3. Cancelling the device prompt shows no error. An unknown or removed passkey gets a clear message.
4. Without passkey support in the browser, the login button is hidden and the page explains why.

The password stays: passkeys are an extra way in, and "Passwort vergessen?" is the way back after losing a device.

## Checked on the local Supabase stack

Registering, logging in, listing and removing a passkey works from start to finish in Chromium with a simulated
fingerprint sensor. Not checked: iPhone (WebKit cannot simulate one), so that needs a try on a real phone.

## Assumptions

- The passkey domain is the current address of each app (`roundnet-karlsruhe.web.app`, `munich-roundnet.web.app`).
  **Moving an app to another domain later makes all its passkeys unusable**; players then log in by password and add a
  new one.
- Guests on a trial have no email, and Supabase does not allow passkeys for them, so they don't see the page.
- Left out: renaming passkeys, passkey suggestions inside the email field, a prompt to set one up after login.

## Steps

1. Update `@supabase/supabase-js` 2.93.2 → 2.121.0 (passkeys need 2.105.0 or later). One type error to fix in
   `AnnouncementRepository.ts`. The new version also retries failed reads itself (turned off, React Query does that) and
   reports lost live connections as errors (ignored for Sentry, as before). It
   also logs out the device before asking the server, so our own fallback in `signOut.ts` is gone → verify: type check and unit tests
2. Login button → verify: unit tests for cancel, unknown passkey and unexpected error
3. Passkeys page → verify: unit tests, 320/360 px screenshots in both themes
4. Playwright test with a simulated sensor: add a passkey, log out, log in with it, remove it. Turns passkeys on in
   `e2e/supabase.config.toml` → verify: green CI run

## For Karl, before the release

In Supabase, for each project: Authentication → Passkeys → enable, then

| | Karlsruhe | Munich |
| --- | --- | --- |
| Relying Party Display Name | Roundnet Karlsruhe | Munich Roundnet |
| Relying Party ID | `roundnet-karlsruhe.web.app` | `munich-roundnet.web.app` |
| Relying Party Origins | `https://roundnet-karlsruhe.web.app` | `https://munich-roundnet.web.app` |
