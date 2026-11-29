import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { app, enrichAllReceipts } from './app';

const port = Number(process.env.PORT ?? 3000);

async function startServer() {
  await enrichAllReceipts();

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' || fs.existsSync(distDir);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`AMU Tuition Portal running at http://localhost:${port}`);
  });
}

startServer();
