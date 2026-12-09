import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { seedIfEmpty } from './db/seed.js';
import { ENCRYPTION_META } from './services/cryptoService.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import progressAndBranchesRoutes from './routes/progressAndBranches.js';
import aiRoutes from './routes/ai.js';
import commerceAndCommunityRoutes from './routes/commerceAndCommunity.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(cors());
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'storyverse-api',
    version: '1.1.0',
    database: 'PostgreSQL',
    encryption: ENCRYPTION_META.algorithm,
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', catalogRoutes);
app.use('/api', progressAndBranchesRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api', commerceAndCommunityRoutes);

const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[StoryVerse PostgreSQL API Error]', err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера PostgreSQL.' });
});

const PORT = Number(process.env.PORT || 4000);

seedIfEmpty()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`[StoryVerse] PostgreSQL API (AES-256-GCM) running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[StoryVerse] Failed to initialize PostgreSQL:', err.message);
    process.exit(1);
  });
