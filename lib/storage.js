// Armazenamento do conteúdo (arquivo JSON) e das imagens.
//  - Na Vercel: Vercel Blob (precisa da variável BLOB_READ_WRITE_TOKEN, criada ao conectar o Blob ao projeto).
//  - No computador (npm run dev): pasta .data/, só para testes.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { HttpError } from './http.js';
import { normalizar, conteudoPadrao } from './content.js';

const ARQUIVO = 'dados/conteudo.json';
const temBlob = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const naVercel = () => !!process.env.VERCEL;

export function modo() {
  if (temBlob()) return 'blob';
  if (naVercel()) return 'sem-armazenamento';
  return 'local';
}

function exigirArmazenamento() {
  if (modo() === 'sem-armazenamento') {
    throw new HttpError(503, 'O armazenamento ainda não foi conectado: crie um Blob em Storage na Vercel e conecte ao projeto.', 'sem_armazenamento');
  }
}

export class ConflitoDeEdicao extends HttpError {
  constructor() { super(409, 'Outra pessoa salvou alterações ao mesmo tempo. Atualize a página e tente de novo.', 'conflito'); }
}

/* ---------- Vercel Blob ---------- */
const blob = {
  async ler() {
    const { get } = await import('@vercel/blob');
    const r = await get(ARQUIVO, { access: 'public', useCache: false });
    if (!r || r.statusCode !== 200) return { dados: null, etag: null };
    return { dados: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag };
  },
  async escrever(dados, etag) {
    const { put } = await import('@vercel/blob');
    try {
      await put(ARQUIVO, JSON.stringify(dados), {
        access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
        cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag } : {})
      });
    } catch (e) {
      if (/precondition/i.test(e?.name || '') || /precondition|etag/i.test(e?.message || '')) throw new ConflitoDeEdicao();
      throw e;
    }
  },
  async salvarImagem(buf, ext, tipo) {
    const { put } = await import('@vercel/blob');
    const r = await put(`imagens/${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${ext}`, buf, {
      access: 'public', contentType: tipo, addRandomSuffix: false, cacheControlMaxAge: 31536000
    });
    return r.url;
  },
  gerenciada: url => /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i.test(url || ''),
  async apagarImagem(url) { const { del } = await import('@vercel/blob'); await del(url); }
};

/* ---------- Pasta local (testes) ---------- */
const pasta = () => path.resolve(process.env.DATA_DIR || '.data');
const hash = txt => crypto.createHash('sha1').update(txt).digest('hex');
const local = {
  async ler() {
    try {
      const txt = await fs.readFile(path.join(pasta(), 'conteudo.json'), 'utf8');
      return { dados: JSON.parse(txt), etag: hash(txt) };
    } catch (e) { if (e.code === 'ENOENT') return { dados: null, etag: null }; throw e; }
  },
  async escrever(dados, etag) {
    const atual = await this.ler();
    if (etag && atual.etag && atual.etag !== etag) throw new ConflitoDeEdicao();
    await fs.mkdir(pasta(), { recursive: true });
    await fs.writeFile(path.join(pasta(), 'conteudo.json'), JSON.stringify(dados, null, 2));
  },
  async salvarImagem(buf, ext) {
    await fs.mkdir(path.join(pasta(), 'uploads'), { recursive: true });
    const nome = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
    await fs.writeFile(path.join(pasta(), 'uploads', nome), buf);
    return `/uploads/${nome}`;
  },
  gerenciada: url => /^\/uploads\/[\w.-]+$/.test(url || ''),
  async apagarImagem(url) { await fs.rm(path.join(pasta(), 'uploads', path.basename(url)), { force: true }); }
};

const driver = () => modo() === 'blob' ? blob : local;

export async function lerConteudo() {
  exigirArmazenamento();
  const { dados, etag } = await driver().ler();
  return { dados: dados ? normalizar(dados) : conteudoPadrao(), etag };
}

export async function gravarConteudo(dados, etag) {
  exigirArmazenamento();
  await driver().escrever(dados, etag);
}

// Lê, aplica a mudança e grava. Tenta de novo se houver conflito de edição imediato.
export async function alterar(mudanca) {
  for (let tentativa = 0; ; tentativa++) {
    const { dados, etag } = await lerConteudo();
    const [novo, imagensParaApagar, resultado] = mudanca(dados);
    try {
      await gravarConteudo(novo, etag);
    } catch (e) {
      if (e instanceof ConflitoDeEdicao && tentativa < 2) continue;
      throw e;
    }
    await Promise.allSettled(imagensParaApagar.filter(u => driver().gerenciada(u)).map(u => driver().apagarImagem(u)));
    return resultado;
  }
}

/* ---------- Imagens ---------- */
const TIPOS_IMAGEM = [
  { ext: 'jpg', tipo: 'image/jpeg', ok: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', tipo: 'image/png', ok: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'webp', tipo: 'image/webp', ok: b => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' }
];

export async function guardarImagem(buf) {
  exigirArmazenamento();
  if (!buf.length) throw new HttpError(400, 'Nenhuma imagem recebida.', 'imagem');
  const t = TIPOS_IMAGEM.find(x => x.ok(buf));
  if (!t) throw new HttpError(415, 'Formato não aceito. Use uma foto JPG, PNG ou WebP.', 'formato');
  return driver().salvarImagem(buf, t.ext, t.tipo);
}
