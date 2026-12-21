import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DEFAULT_ROOT_FILES = [
  'index.html',
  'package.json',
  'metadata.json',
  'vite.config.ts',
  'public/sw.js',
  'public/manifest.json',
];

const IGNORED_DIRS = new Set(['node_modules', 'dist', '.git', '.aistudio']);

let cachedDevBuildId: string | null = null;
let cachedDevTimestamp = 0;

let cachedDistBuildId: string | null = null;
let cachedDistMtime = 0;

function collectFilesRecursively(dirPath: string, rootDir: string, out: string[]): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        collectFilesRecursively(fullPath, rootDir, out);
      }
      continue;
    }
    if (entry.isFile()) {
      out.push(path.relative(rootDir, fullPath).replace(/\\/g, '/'));
    }
  }
}

/**
 * Computes a deterministic SHA-256 build fingerprint of the frontend application source files.
 * Changes automatically whenever any source file, HTML, manifest, or service worker is modified.
 */
export function computeProjectFingerprint(rootDir = process.cwd()): string {
  const relPaths = new Set<string>();

  for (const rel of DEFAULT_ROOT_FILES) {
    const full = path.join(rootDir, rel);
    if (fs.existsSync(full)) {
      relPaths.add(rel);
    }
  }

  const srcDir = path.join(rootDir, 'src');
  if (fs.existsSync(srcDir)) {
    const srcFiles: string[] = [];
    collectFilesRecursively(srcDir, rootDir, srcFiles);
    for (const rel of srcFiles) {
      relPaths.add(rel);
    }
  }

  const sortedPaths = Array.from(relPaths).sort();
  const hash = crypto.createHash('sha256');

  for (const rel of sortedPaths) {
    const full = path.join(rootDir, rel);
    try {
      const stat = fs.statSync(full);
      hash.update(rel);
      hash.update('\0');
      // Read full content for code/config files; use size+mtime for large binary assets
      if (stat.size <= 512 * 1024 && /\.(ts|tsx|js|jsx|mjs|cjs|css|html|json|svg)$/i.test(rel)) {
        hash.update(fs.readFileSync(full));
      } else {
        hash.update(`${stat.size}:${Math.floor(stat.mtimeMs)}`);
      }
      hash.update('\n');
    } catch {
      // skip unreadable file
    }
  }

  return `tb-${hash.digest('hex').slice(0, 12)}`;
}

/**
 * Returns the active application build ID.
 * - In production, reads dist/version.json so server & built client stay strictly synchronized.
 * - In development, recomputes the fingerprint briefly cached (1.5s) so edits are picked up live.
 */
export function getAppBuildId(options?: {
  rootDir?: string;
  preferDistManifest?: boolean;
  cacheMs?: number;
}): string {
  const envId = (process.env.APP_BUILD_ID || '').trim();
  if (envId) return envId;

  const rootDir = options?.rootDir || process.cwd();
  const preferDist = Boolean(options?.preferDistManifest);

  if (preferDist) {
    const versionFile = path.join(rootDir, 'dist', 'version.json');
    try {
      if (fs.existsSync(versionFile)) {
        const stat = fs.statSync(versionFile);
        if (!cachedDistBuildId || stat.mtimeMs !== cachedDistMtime) {
          const parsed = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
          if (parsed && typeof parsed.buildId === 'string' && parsed.buildId.trim()) {
            cachedDistBuildId = parsed.buildId.trim();
            cachedDistMtime = stat.mtimeMs;
          }
        }
        if (cachedDistBuildId) return cachedDistBuildId;
      }
    } catch {
      // fall through to live fingerprint computation
    }
  }

  const cacheMs = options?.cacheMs ?? 1500;
  const now = Date.now();
  if (cachedDevBuildId && now - cachedDevTimestamp < cacheMs) {
    return cachedDevBuildId;
  }

  const computed = computeProjectFingerprint(rootDir);
  cachedDevBuildId = computed;
  cachedDevTimestamp = now;
  return computed;
}

/**
 * Stamps the Service Worker source with the active build ID so cache names change on every update.
 */
export function stampServiceWorkerSource(source: string, buildId: string): string {
  const safeBuildId = String(buildId || '').replace(/[^a-zA-Z0-9._-]/g, '');
  if (source.includes('__THIBOOST_BUILD_ID__')) {
    return source.replace(/__THIBOOST_BUILD_ID__/g, safeBuildId);
  }
  return source.replace(
    /const\s+CACHE_NAME\s*=\s*['"][^'"]+['"];/,
    `const CACHE_NAME = 'thiboost-cache-${safeBuildId}';`
  );
}

/**
 * Injects the active build ID into HTML metadata and inline bootstrap variable.
 */
export function injectBuildIdIntoHtml(html: string, buildId: string): string {
  const safeBuildId = String(buildId || '').replace(/[^a-zA-Z0-9._-]/g, '');
  const metaTag = `<meta name="thiboost-build-id" content="${safeBuildId}" />`;
  const scriptTag = `<script>window.__THIBOOST_BUILD_ID__="${safeBuildId}";</script>`;

  let updated = html;

  if (updated.includes('__THIBOOST_BUILD_ID__')) {
    updated = updated.replace(/__THIBOOST_BUILD_ID__/g, safeBuildId);
  } else if (/<meta\s+name=["']thiboost-build-id["'][^>]*>/i.test(updated)) {
    updated = updated.replace(
      /<meta\s+name=["']thiboost-build-id["'][^>]*>/i,
      metaTag
    );
  } else if (updated.includes('</head>')) {
    updated = updated.replace('</head>', `    ${metaTag}\n  </head>`);
  }

  if (/window\.__THIBOOST_BUILD_ID__\s*=\s*["'][^"']*["'];?/.test(updated)) {
    updated = updated.replace(
      /window\.__THIBOOST_BUILD_ID__\s*=\s*["'][^"']*["'];?/,
      `window.__THIBOOST_BUILD_ID__="${safeBuildId}";`
    );
  } else if (updated.includes('</head>')) {
    updated = updated.replace('</head>', `    ${scriptTag}\n  </head>`);
  }

  return updated;
}
