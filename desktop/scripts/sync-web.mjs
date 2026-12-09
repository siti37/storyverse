import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(__dirname, '..');
const clientDist = path.resolve(desktopRoot, '../client/dist');
const webDir = path.join(desktopRoot, 'web');

if (!fs.existsSync(clientDist)) {
  throw new Error('client/dist not found — run `npm run build` in root first!');
}

fs.rmSync(webDir, { recursive: true, force: true });
fs.cpSync(clientDist, webDir, { recursive: true });
console.log('[StoryVerse Desktop] Synced client/dist -> desktop/web');
