import { rota, enviar, lerJson, HttpError } from '../lib/http.js';
import { adminConfigurado, logado, senhaCorreta, criarSessao, encerrarSessao, exigirMesmoSite, podeTentar, registrarFalha, limparFalhas, ipDe } from '../lib/auth.js';
import { modo } from '../lib/storage.js';

const SEM_CACHE = { 'Cache-Control': 'no-store' };
const espera = ms => new Promise(r => setTimeout(r, ms));

export default rota(['GET', 'POST', 'DELETE'], async (req, res) => {
  if (req.method === 'GET') {
    return enviar(res, 200, { configurado: adminConfigurado(), logado: logado(req), armazenamento: modo() !== 'sem-armazenamento' }, SEM_CACHE);
  }
  exigirMesmoSite(req);
  if (req.method === 'DELETE') { encerrarSessao(req, res); return enviar(res, 200, { ok: true }, SEM_CACHE); }

  if (!adminConfigurado()) throw new HttpError(503, 'O painel ainda não foi configurado: defina a senha ADMIN_PASSWORD na Vercel.', 'sem_senha');
  const ip = ipDe(req);
  if (!podeTentar(ip)) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.', 'limite');
  const { senha } = await lerJson(req, 2048);
  if (!senhaCorreta(senha)) {
    registrarFalha(ip);
    await espera(700);
    throw new HttpError(401, 'Senha incorreta.', 'senha');
  }
  limparFalhas(ip);
  criarSessao(req, res);
  enviar(res, 200, { ok: true }, SEM_CACHE);
});
