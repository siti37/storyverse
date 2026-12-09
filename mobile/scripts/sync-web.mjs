import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '..');
const clientDist = path.resolve(mobileRoot, '../client/dist');
const wwwDir = path.join(mobileRoot, 'www');

if (!fs.existsSync(clientDist)) {
  throw new Error('client/dist not found — run `npm run build` in root first!');
}

fs.rmSync(wwwDir, { recursive: true, force: true });
fs.cpSync(clientDist, wwwDir, { recursive: true });
console.log('[StoryVerse Mobile] Synced client/dist -> mobile/www');
