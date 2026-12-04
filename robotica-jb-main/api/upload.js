import { rota, enviar, lerCorpo } from '../lib/http.js';
import { exigirLogin } from '../lib/auth.js';
import { guardarImagem } from '../lib/storage.js';

const LIMITE = 4 * 1024 * 1024; // a Vercel aceita até 4,5 MB por pedido; o painel já reduz as fotos antes de enviar

export default rota(['POST'], async (req, res) => {
  exigirLogin(req);
  const url = await guardarImagem(await lerCorpo(req, LIMITE));
  enviar(res, 200, { ok: true, url }, { 'Cache-Control': 'no-store' });
});
