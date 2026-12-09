import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const distDir = path.join(clientRoot, 'dist');
const assetsDir = path.join(distDir, 'assets');
const publicDir = path.join(clientRoot, 'public');

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(assetsDir, { recursive: true });

// 1. Copy PWA manifest, Service Worker, and PNG/SVG icons
if (fs.existsSync(publicDir)) {
  for (const file of fs.readdirSync(publicDir)) {
    fs.copyFileSync(path.join(publicDir, file), path.join(distDir, file));
  }
}

// 2. Copy AES-256-GCM encrypted database file into production assets
const encDbSrc = path.join(clientRoot, 'data/storyverse-db.enc');
if (!fs.existsSync(encDbSrc)) {
  throw new Error('Encrypted database file client/data/storyverse-db.enc is missing!');
}
fs.copyFileSync(encDbSrc, path.join(assetsDir, 'storyverse-db.enc'));

// 3. Bundle React client with esbuild
await esbuild.build({
  entryPoints: [path.join(clientRoot, 'src/main.jsx')],
  bundle: true,
  minify: true,
  sourcemap: false,
  format: 'esm',
  target: ['es2020'],
  jsx: 'automatic',
  loader: { '.js': 'jsx', '.jsx': 'jsx', '.css': 'css' },
  outfile: path.join(assetsDir, 'app.js'),
  define: {
    'process.env.NODE_ENV': '"production"',
    '__STORYVERSE_API_URL__': JSON.stringify(process.env.VITE_API_URL || ''),
  },
});

const rawHtml = fs.readFileSync(path.join(clientRoot, 'index.html'), 'utf8');
const builtHtml = rawHtml
  .replace('</head>', '  <link rel="stylesheet" href="./assets/app.css" />\n  </head>')
  .replace('<script type="module" src="/src/main.jsx"></script>', '<script type="module" src="./assets/app.js"></script>');

fs.writeFileSync(path.join(distDir, 'index.html'), builtHtml, 'utf8');
fs.writeFileSync(path.join(distDir, '404.html'), builtHtml, 'utf8');

console.log('[StoryVerse] Built client/dist (PWA + Service Worker + AES-256-GCM DB)');
