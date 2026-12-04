// Utilitários HTTP simples (sem depender dos helpers da Vercel, para rodar igual no computador).
export class HttpError extends Error {
  constructor(status, mensagem, codigo) { super(mensagem); this.status = status; this.codigo = codigo; }
}

export function enviar(res, status, corpo, cabecalhos = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(cabecalhos)) res.setHeader(k, v);
  res.end(JSON.stringify(corpo));
}

export async function lerCorpo(req, limite) {
  const partes = []; let total = 0;
  for await (const p of req) {
    total += p.length;
    if (total > limite * 4) { req.destroy(); break; } // abandona envios absurdos
    if (total <= limite) partes.push(p);              // acima do limite: lê o resto sem guardar, para o navegador receber a resposta
  }
  if (total > limite) throw new HttpError(413, 'O arquivo é grande demais.', 'grande_demais');
  return Buffer.concat(partes);
}

export async function lerJson(req, limite = 64 * 1024) {
  const buf = await lerCorpo(req, limite);
  try { return JSON.parse(buf.toString('utf8') || '{}'); }
  catch { throw new HttpError(400, 'Dados inválidos.', 'json_invalido'); }
}

export function consulta(req) { return new URL(req.url, 'http://local').searchParams; }

// Envolve um handler: trata erros e permite só os métodos listados.
export function rota(metodos, fn) {
  return async (req, res) => {
    try {
      if (!metodos.includes(req.method)) {
        res.setHeader('Allow', metodos.join(', '));
        throw new HttpError(405, 'Método não permitido.');
      }
      await fn(req, res);
    } catch (e) {
      if (e instanceof HttpError) return enviar(res, e.status, { erro: e.message, codigo: e.codigo }, { 'Cache-Control': 'no-store' });
      console.error(e);
      enviar(res, 500, { erro: 'Algo deu errado no servidor. Tente de novo em instantes.' }, { 'Cache-Control': 'no-store' });
    }
  };
}
