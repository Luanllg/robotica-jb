import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORTA = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://localhost:${PORTA}`;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rjb-'));
let srv, cookie = '';

// PNG 1x1 válido
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

const req = (p, { metodo = 'GET', corpo, headers = {}, login = true } = {}) => fetch(BASE + p, {
  method: metodo, body: corpo, headers: { ...(login && cookie ? { cookie } : {}), ...headers }
});
const json = (p, metodo, obj, extra) => req(p, { metodo, corpo: JSON.stringify(obj), headers: { 'content-type': 'application/json' }, ...extra });

before(async () => {
  srv = spawn('node', ['dev-server.js'], { env: { ...process.env, PORT: PORTA, DATA_DIR: DIR, ADMIN_PASSWORD: 'segredo-teste' }, stdio: 'pipe' });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + '/api/content'); return; } catch { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('servidor não subiu');
});
after(() => { srv.kill(); fs.rmSync(DIR, { recursive: true, force: true }); });

test('conteúdo público começa com os projetos iniciais e sem login', async () => {
  const r = await req('/api/content', { login: false });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.projetos.length, 2);
  assert.deepEqual(d.eventos, []);
  assert.match(d.config.email, /@/);
});

test('sem login, alterar dados é bloqueado', async () => {
  assert.equal((await json('/api/items?tipo=projetos', 'POST', { titulo: 'x', descricao: 'y' })).status, 401);
  assert.equal((await req('/api/upload', { metodo: 'POST', corpo: PNG })).status, 401);
  assert.equal((await json('/api/config', 'PUT', {})).status, 401);
});

test('login: senha errada falha, certa cria sessão', async () => {
  assert.equal((await json('/api/auth', 'POST', { senha: 'errada' })).status, 401);
  const r = await json('/api/auth', 'POST', { senha: 'segredo-teste' });
  assert.equal(r.status, 200);
  const sc = r.headers.get('set-cookie');
  assert.match(sc, /HttpOnly/); assert.match(sc, /SameSite=Strict/);
  cookie = sc.split(';')[0];
  const s = await (await req('/api/auth')).json();
  assert.equal(s.logado, true);
});

test('cookie adulterado não vale', async () => {
  const falso = 'rjb_sessao=' + (Math.floor(Date.now() / 1000) + 9999) + '.assinaturafalsa';
  const s = await (await req('/api/auth', { headers: { cookie: falso }, login: false })).json();
  assert.equal(s.logado, false);
});

test('pedido vindo de outro site é bloqueado', async () => {
  const r = await json('/api/items?tipo=noticias', 'POST', { titulo: 'a', texto: 'b' }, { headers: { origin: 'https://malvado.example', 'content-type': 'application/json' } });
  assert.equal(r.status, 403);
});

test('cria projeto, valida campos e lista no conteúdo público', async () => {
  assert.equal((await json('/api/items?tipo=projetos', 'POST', { titulo: '', descricao: 'x' })).status, 400);
  assert.equal((await json('/api/items?tipo=projetos', 'POST', { titulo: 'a', descricao: 'b', imagem: 'javascript:alert(1)' })).status, 400);
  assert.equal((await json('/api/items?tipo=foo', 'POST', { titulo: 'a' })).status, 400);
  const r = await json('/api/items?tipo=projetos', 'POST', { titulo: '  Robô novo ', descricao: 'Feito pelos alunos', campoExtra: 'ignorado' });
  assert.equal(r.status, 200);
  const { item } = await r.json();
  assert.equal(item.titulo, 'Robô novo');
  assert.equal(item.campoExtra, undefined);
  const pub = await (await req('/api/content', { login: false })).json();
  assert.equal(pub.projetos.length, 3);
});

test('evento: data obrigatória e válida, hora e link validados', async () => {
  const base = { titulo: 'Mostra', local: 'Pátio' };
  assert.equal((await json('/api/items?tipo=eventos', 'POST', base)).status, 400);
  assert.equal((await json('/api/items?tipo=eventos', 'POST', { ...base, data: '2026-02-30' })).status, 400);
  assert.equal((await json('/api/items?tipo=eventos', 'POST', { ...base, data: '2026-12-05', hora: '25:00' })).status, 400);
  assert.equal((await json('/api/items?tipo=eventos', 'POST', { ...base, data: '2026-12-05', link: 'ftp://x' })).status, 400);
  const r = await json('/api/items?tipo=eventos', 'POST', { ...base, data: '2026-12-05', hora: '14:00', link: 'https://exemplo.com' });
  assert.equal(r.status, 200);
});

test('upload: aceita imagem, rejeita arquivo que não é imagem, serve o arquivo', async () => {
  const bad = await req('/api/upload', { metodo: 'POST', corpo: Buffer.from('<svg onload=alert(1)>'), headers: { 'content-type': 'image/png' } });
  assert.equal(bad.status, 415);
  const big = await req('/api/upload', { metodo: 'POST', corpo: Buffer.alloc(4.5 * 1024 * 1024, 1), headers: { 'content-type': 'image/png' } });
  assert.equal(big.status, 413);
  const ok = await req('/api/upload', { metodo: 'POST', corpo: PNG, headers: { 'content-type': 'image/png' } });
  assert.equal(ok.status, 200);
  const { url } = await ok.json();
  assert.match(url, /^\/uploads\/.+\.png$/);
  const img = await req(url, { login: false });
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
});

test('trocar e excluir imagem apaga o arquivo antigo', async () => {
  const subir = async () => (await (await req('/api/upload', { metodo: 'POST', corpo: PNG, headers: { 'content-type': 'image/png' } })).json()).url;
  const a = await subir(), b = await subir();
  const { item } = await (await json('/api/items?tipo=noticias', 'POST', { titulo: 'N', texto: 'T', imagem: a })).json();
  const arq = u => path.join(DIR, 'uploads', path.basename(u));
  assert.ok(fs.existsSync(arq(a)));
  await json(`/api/items?tipo=noticias&id=${item.id}`, 'PUT', { titulo: 'N2', texto: 'T', imagem: b });
  assert.ok(!fs.existsSync(arq(a)), 'imagem antiga deveria sumir');
  assert.ok(fs.existsSync(arq(b)));
  assert.equal((await req(`/api/items?tipo=noticias&id=${item.id}`, { metodo: 'DELETE' })).status, 200);
  assert.ok(!fs.existsSync(arq(b)), 'imagem do item excluído deveria sumir');
  assert.equal((await req(`/api/items?tipo=noticias&id=${item.id}`, { metodo: 'DELETE' })).status, 404);
});

test('configurações: valida e salva', async () => {
  assert.equal((await json('/api/config', 'PUT', { email: 'invalido', endereco: 'x', mapa: 'y' })).status, 400);
  const r = await json('/api/config', 'PUT', { email: 'escola@exemplo.com', endereco: 'Rua A, 1', mapa: 'Escola', redes: [{ nome: 'Instagram', url: 'https://instagram.com/x' }, { nome: 'Vazio', url: '' }] });
  assert.equal(r.status, 200);
  const pub = await (await req('/api/content', { login: false })).json();
  assert.equal(pub.config.email, 'escola@exemplo.com');
  assert.equal(pub.config.redes.length, 1);
});

test('conflito de edição é detectado pelo etag', async () => {
  const { lerConteudo, gravarConteudo, ConflitoDeEdicao } = await import('../lib/storage.js');
  process.env.DATA_DIR = DIR;
  const { dados, etag } = await lerConteudo();
  await gravarConteudo({ ...dados, noticias: [{ id: 'x', titulo: 'outra pessoa', texto: 't' }] }, etag); // alguém salva
  await assert.rejects(() => gravarConteudo(dados, etag), ConflitoDeEdicao); // etag velho
});

test('sem senha configurada, o painel avisa em vez de abrir', async () => {
  const { adminConfigurado } = await import('../lib/auth.js');
  const guarda = process.env.ADMIN_PASSWORD; delete process.env.ADMIN_PASSWORD;
  assert.equal(adminConfigurado(), false);
  if (guarda) process.env.ADMIN_PASSWORD = guarda;
});
