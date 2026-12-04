import { rota, enviar, lerJson } from '../lib/http.js';
import { exigirLogin } from '../lib/auth.js';
import { alterar } from '../lib/storage.js';
import { salvarConfig } from '../lib/content.js';

export default rota(['PUT'], async (req, res) => {
  exigirLogin(req);
  const corpo = await lerJson(req);
  const config = await alterar(d => salvarConfig(d, corpo));
  enviar(res, 200, { ok: true, config }, { 'Cache-Control': 'no-store' });
});
