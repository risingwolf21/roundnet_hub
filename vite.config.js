import { sentryVitePlugin } from "@sentry/vite-plugin";
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { visualizer } from 'rollup-plugin-visualizer';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function pathFromPublicUrl(publicUrl) {
  try {
    if (!publicUrl) return '/';
    const u = new URL(publicUrl);
    // leere oder "/" -> root
    return u.pathname && u.pathname !== '/' ? (u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`) : '/';
  } catch {
    // falls nur ein Pfad übergeben wurde (z. B. "/foo/")
    return publicUrl.startsWith('/') ? publicUrl : `/${publicUrl}`;
  }
}

/**
 * Is this module loaded on start-up, i.e. statically reachable from the entry? Modules that only lazy
 * routes use must stay out of the start-up chunks, or every first visit would download them.
 */
function loadedOnStartup(id, getModuleInfo, seen = new Set()) {
  if (seen.has(id)) return false;
  seen.add(id);
  const info = getModuleInfo(id);
  if (!info) return false;
  return (
    info.isEntry ||
    info.importers.some(
      (importer) => !isReexportBarrel(getModuleInfo(importer)) && loadedOnStartup(importer, getModuleInfo, seen)
    )
  );
}

/**
 * The index files of these libraries only re-export hundreds of icons, date functions and UI parts. Rollup links an
 * import from such a file straight to the module that is used, so being imported by a start-up index file says
 * nothing: without this check every icon, date function and UI part used by any lazy page would land in the start-up
 * `vendor` chunk. (Other libraries' index files are left alone, so their start-up code stays in `vendor`.)
 */
const BARREL_LIBRARIES = /\/node_modules\/(lucide-react|date-fns|@base-ui\/react)\//;
const barrelCache = new Map();
function isReexportBarrel(info) {
  if (!info || !BARREL_LIBRARIES.test(info.id) || info.code == null) return false;
  if (!barrelCache.has(info.id)) {
    const code = info.code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const statements = code.split(';').map((x) => x.trim()).filter(Boolean);
    barrelCache.set(info.id, statements.length > 0 && statements.every((x) => /^(export|import)\b|^['"]use strict['"]$/.test(x)));
  }
  return barrelCache.get(info.id);
}

export default defineConfig(async ({ mode }) => {
  const env = loadEnv(mode, './environments', ''); // same folder as envDir below

  const APP_NAME = env.VITE_WEBSITE_NAME ?? 'App';
  const SHORT_NAME = env.VITE_SHORT_NAME ?? APP_NAME;
  const THEME_COLOR = env.VITE_THEME_COLOR ?? '#0b5fff';
  const BG_COLOR = env.VITE_BG_COLOR ?? '#ffffff';
  const PUBLIC_URL = env.VITE_PUBLIC_URL; // z.B. https://munich-roundnet.web.app/  oder https://host/app/
  const BASE_PATH = pathFromPublicUrl(PUBLIC_URL); // leitet base/scope/start_url ab
  const START_URL = env.VITE_START_URL ?? BASE_PATH; // überschreibbar
  const SCOPE = env.VITE_SCOPE ?? BASE_PATH; // überschreibbar
  const ICON_PREFIX = env.VITE_ICON_PREFIX ?? '/icons'; // z.B. /icons/roundnet-karlsruhe oder /icons/munich-roundnet
  const ENABLE_PWA_DEV = env.VITE_PWA_DEV === 'true'; // SW im Dev aktiv? meist false
  const IS_ANALYZE = mode === 'analyze';
  // Long-press menu on the app icon. The manifest is the same for every player, so it only links pages that no
  // feature or permission can lock.
  const SHORTCUTS = [
    { name: 'Benachrichtigungen', url: 'notifications' },
    { name: 'Gruppen', url: 'groups/list' },
  ];

  return {
    base: BASE_PATH,
    envDir: './environments',
    plugins: [
      // e2e code coverage (playwright.yml sets E2E_COVERAGE=true); never active in normal dev/prod.
      process.env.E2E_COVERAGE === 'true' &&
        // ESM-only package and the config is bundled as CJS → load it lazily.
        (await import('vite-plugin-istanbul')).default({
          include: 'src/**/*',
          exclude: ['node_modules', 'src/**/*.test.*', 'src/types/**'],
          extension: ['.ts', '.tsx'],
          requireEnv: false,
          forceBuildInstrument: false,
        }),
      react(),
      tailwindcss(),
      sentryVitePlugin({
        authToken: process.env.SENTRY_AUTH_TOKEN,
        org: "roundnet-karlsruhe",
        project: "roundnet-karlsruhe",
        // Upload the source maps (readable stack traces in Sentry), then delete them so they are not deployed.
        sourcemaps: { filesToDeleteAfterUpload: ['build/**/*.map'] },
        // By default a failed upload (e.g. a revoked token) stops the build and with it the deploy.
        // On GitHub Actions the "::warning" line becomes an annotation on the run's summary, so a failing upload is seen.
        errorHandler: (err) =>
          console.warn(`::warning title=Sentry source maps not uploaded::${err.message.replace(/\r?\n/g, '%0A')}`),
      }),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'service-worker.ts',
        registerType: 'prompt',
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webp,woff2}'],
          maximumFileSizeToCacheInBytes: 3000000
        },
        devOptions: {
          enabled: ENABLE_PWA_DEV,
          type: 'module',
        },
        manifest: {
          // Same value the browser derived from start_url before, so installed apps keep their identity.
          id: START_URL,
          name: APP_NAME,
          short_name: SHORT_NAME,
          // Shown with the screenshots in Android's install dialog.
          description: 'Trainings, Gruppen und Benachrichtigungen deines Roundnet-Vereins an einem Ort.',
          start_url: START_URL,
          scope: SCOPE,
          display: 'standalone',
          background_color: BG_COLOR,
          theme_color: THEME_COLOR,
          // Links and push clicks open in the already running app instead of a second window.
          launch_handler: { client_mode: ['navigate-existing', 'auto'] },
          shortcuts: SHORTCUTS.map((shortcut) => ({ ...shortcut, url: `${BASE_PATH}${shortcut.url}` })),
          icons: [
            { src: `${ICON_PREFIX}/favicon.ico`, sizes: '48x48', type: 'image/x-icon' },
            {
              src: `${ICON_PREFIX}/android-chrome-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable',
            },
            {
              src: `${ICON_PREFIX}/android-chrome-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
          // Android's install dialog shows these (scripts/manifest-screenshots.mjs takes them with demo data).
          screenshots: [
            { name: 'home', label: 'Startseite mit dem nächsten Training', form_factor: 'narrow', sizes: '824x1830' },
            { name: 'events', label: 'Alle kommenden Trainings und Events', form_factor: 'narrow', sizes: '824x1830' },
            { name: 'notifications', label: 'Benachrichtigungen', form_factor: 'narrow', sizes: '824x1830' },
            { name: 'events-wide', label: 'Trainings und Events am Computer', form_factor: 'wide', sizes: '1280x800' },
          ].map(({ name, ...screenshot }) => ({ src: `${ICON_PREFIX}/screenshots/${name}.jpg`, type: 'image/jpeg', ...screenshot })),
          ...(env.VITE_MANIFEST_CANONICAL_URL
            ? { related_applications: [{ platform: 'webapp', url: env.VITE_MANIFEST_CANONICAL_URL }] }
            : {}),
        },
        // Only the install dialog needs the manifest screenshots; don't download them with every app update.
        includeAssets: ['**/*', '!**/screenshots/**'],
      }),
      IS_ANALYZE && visualizer({ open: true, gzipSize: true }),
    ].filter(Boolean),
    build: {
      target: 'es2020',
      // Source maps are only built when they can be uploaded to Sentry (SENTRY_AUTH_TOKEN is set), 'hidden' = no link in the bundle.
      sourcemap: process.env.SENTRY_AUTH_TOKEN ? 'hidden' : false,
      outDir: 'build', // CRA's default build output
      rollupOptions: {
        output: {
          // Smaller updates: a chunk's file name changes with every chunk it imports, so start-up code that every
          // lazy page imports must not live in a chunk that names the lazy pages. Libraries go to `vendor` (changes
          // only on dependency updates), shared app code to `app`, translations to `i18n`, and only `routes` (plus the
          // tiny entry) lists the pages. A change in one page then renames ~4 files instead of ~150 (see PR).
          // Modules that are not assigned below are placed by Rollup where they are really used, instead of being pulled
          // into the chunk of the first manual-chunk module that imports them.
          onlyExplicitManualChunks: true,
          manualChunks(id, { getModuleInfo }) {
            if (id.includes('vite/preload-helper')) return 'vendor';
            if (id.includes('/node_modules/') && loadedOnStartup(id, getModuleInfo)) return 'vendor';
            // Each language file stays its own chunk, loaded only when that language is used.
            if (id.includes('/src/translation/locales/')) return;
            if (id.includes('/src/translation/')) return 'i18n';
            if (/\/src\/(AppRoutes\.tsx|routes\/|features\/auth\/AuthGate\.tsx)/.test(id)) return 'routes';
            if (id.includes('/src/') && !/\/src\/(index|App)\.tsx$/.test(id) && loadedOnStartup(id, getModuleInfo)) return 'app';
          },
        },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/tests/setupTests.ts',
      // date-fns is hundreds of small files that every test file would load one by one (over a second each time):
      // bundle them into one file first.
      deps: { optimizer: { client: { enabled: true, include: ['date-fns', 'date-fns/locale'] } } },
      include: ['src/**/*.test.{ts,tsx}'],
    },
    server: {
      port: 5173,
      strictPort: false,
    },
    preview: { port: 4173 },
    define: {
      APP_VERSION: JSON.stringify(process.env.npm_package_version),
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  };
});
