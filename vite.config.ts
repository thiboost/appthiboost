import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import {
  getAppBuildId,
  injectBuildIdIntoHtml,
  stampServiceWorkerSource,
} from './server/appVersion';

function thiboostVersionStampPlugin(initialBuildId: string): Plugin {
  return {
    name: 'thiboost-version-stamp',
    transformIndexHtml(html) {
      const activeBuildId = getAppBuildId({ cacheMs: 1000 }) || initialBuildId;
      return injectBuildIdIntoHtml(html, activeBuildId);
    },
    writeBundle(options) {
      const outDir = options.dir || path.resolve(__dirname, 'dist');
      const finalBuildId = getAppBuildId({ cacheMs: 0 }) || initialBuildId;

      try {
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(
          path.join(outDir, 'version.json'),
          JSON.stringify(
            {
              buildId: finalBuildId,
              builtAt: new Date().toISOString(),
            },
            null,
            2
          ),
          'utf8'
        );

        const distIndex = path.join(outDir, 'index.html');
        if (fs.existsSync(distIndex)) {
          const html = fs.readFileSync(distIndex, 'utf8');
          fs.writeFileSync(distIndex, injectBuildIdIntoHtml(html, finalBuildId), 'utf8');
        }

        const distSw = path.join(outDir, 'sw.js');
        if (fs.existsSync(distSw)) {
          const sw = fs.readFileSync(distSw, 'utf8');
          fs.writeFileSync(distSw, stampServiceWorkerSource(sw, finalBuildId), 'utf8');
        }
      } catch (err) {
        console.warn('[thiboost-version-stamp] Non-blocking warning:', err);
      }
    },
  };
}

export default defineConfig(() => {
  const buildId = getAppBuildId({ cacheMs: 0 });
  return {
    base: './',
    define: {
      __THIBOOST_BUILD_ID__: JSON.stringify(buildId),
    },
    plugins: [react(), tailwindcss(), thiboostVersionStampPlugin(buildId)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      outDir: 'dist',
      chunkSizeWarningLimit: 5000,
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
