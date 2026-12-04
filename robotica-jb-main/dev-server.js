// Servidor local para testar o site e o painel no computador: npm run dev
// (Na Vercel este arquivo não é usado.) Os dados ficam na pasta .data/ — só para testes.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const PORTA = +process.env.PORT || 3000;
if (!process.env.ADMIN_PASSWORD) { process.env.ADMIN_PASSWORD = 'robotica'; console.log('Senha do painel (teste local): robotica'); }

const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const PUBLICO = /^\/(index|sobre|projetos|agenda|contato)\.html$|^\/(css|js|img|admin)\//;

async function arquivo(res, caminho) {
  try {
    const dados = await fs.readFile(caminho);
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(caminho).toLowerCase()] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    res.end(dados);
  } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Não encontrado'); }
}

http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://local');
  let rel; try { rel = decodeURIComponent(pathname); } catch { rel = '/'; }
  if (rel.includes('..')) { res.writeHead(400); return res.end(); }

  if (rel.startsWith('/api/')) {
    const nome = rel.slice(5).replace(/[^a-z]/g, '');
    try { return (await import(pathToFileURL(path.join(RAIZ, 'api', nome + '.js')).href)).default(req, res); }
    catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') console.error(e); res.writeHead(404); return res.end(); }
  }
  if (rel.startsWith('/uploads/')) return arquivo(res, path.join(path.resolve(process.env.DATA_DIR || path.join(RAIZ, '.data')), 'uploads', path.basename(rel)));
  if (rel === '/') rel = '/index.html';
  if (rel === '/admin' || rel === '/admin/') rel = '/admin/index.html';
  if (!PUBLICO.test(rel)) { res.writeHead(404); return res.end('Não encontrado'); }
  arquivo(res, path.join(RAIZ, rel));
}).listen(PORTA, () => console.log(`Site: http://localhost:${PORTA}   Painel: http://localhost:${PORTA}/admin`));
