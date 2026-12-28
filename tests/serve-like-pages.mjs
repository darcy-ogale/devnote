// Serves the built app the way GitHub Pages does: plain files, inside a folder named after the repository.
//   npm run build && node tests/serve-like-pages.mjs      then open http://localhost:5173/devnote/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist', import.meta.url));
const folder = '/devnote/';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
};

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === folder.slice(0, -1)) return res.writeHead(301, { Location: folder }).end();
  if (pathname.startsWith(folder) && req.method === 'GET') {
    const file = normalize(join(root, pathname.slice(folder.length) || 'index.html'));
    if (file.startsWith(root)) {
      try {
        const contents = await readFile(file);
        return res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(contents);
      } catch { /* fall through to "not found" */ }
    }
  }
  res.writeHead(404).end('Not found');
}).listen(Number(process.env.PORT || 5173), () => console.log('Serving dist/ at /devnote/'));
