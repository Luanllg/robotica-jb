import { rota, enviar, lerJson, consulta, HttpError } from '../lib/http.js';
import { exigirLogin } from '../lib/auth.js';
import { alterar } from '../lib/storage.js';
import { TIPOS, criarItem, editarItem, removerItem } from '../lib/content.js';

// Cria (POST), edita (PUT) ou exclui (DELETE) um projeto, evento ou novidade.
export default rota(['POST', 'PUT', 'DELETE'], async (req, res) => {
  exigirLogin(req);
  const q = consulta(req), tipo = q.get('tipo'), id = q.get('id');
  if (!TIPOS.includes(tipo)) throw new HttpError(400, 'Tipo de conteúdo desconhecido.', 'tipo');
  if (req.method !== 'POST' && !id) throw new HttpError(400, 'Falta indicar qual item.', 'id');

  let item;
  if (req.method === 'DELETE') item = await alterar(d => removerItem(d, tipo, id));
  else {
    const corpo = await lerJson(req);
    item = await alterar(d => req.method === 'POST' ? criarItem(d, tipo, corpo) : editarItem(d, tipo, id, corpo));
  }
  enviar(res, 200, { ok: true, item }, { 'Cache-Control': 'no-store' });
});
