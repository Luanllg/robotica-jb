import crypto from 'node:crypto';
import { HttpError } from './http.js';

const COOKIE = 'rjb_sessao';
const DURACAO_S = 12 * 60 * 60; // 12 horas

const senhaConfigurada = () => process.env.ADMIN_PASSWORD || '';
export const adminConfigurado = () => senhaConfigurada().length > 0;

// Segredo da sessão: SESSION_SECRET, ou derivado da senha (trocar a senha encerra as sessões antigas).
const segredo = () => process.env.SESSION_SECRET
  || crypto.createHash('sha256').update('rjb-sessao:' + senhaConfigurada()).digest('hex');

const assinar = texto => crypto.createHmac('sha256', segredo()).update(texto).digest('base64url');

function iguais(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export const senhaCorreta = tentativa => adminConfigurado() && iguais(tentativa, senhaConfigurada());

const seguro = req => (req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';

export function criarSessao(req, res) {
  const exp = Math.floor(Date.now() / 1000) + DURACAO_S;
  const valor = `${exp}.${assinar(String(exp))}`;
  res.setHeader('Set-Cookie', `${COOKIE}=${valor}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DURACAO_S}${seguro(req) ? '; Secure' : ''}`);
}

export function encerrarSessao(req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${seguro(req) ? '; Secure' : ''}`);
}

function lerCookie(req, nome) {
  for (const par of (req.headers.cookie || '').split(';')) {
    const i = par.indexOf('=');
    if (i > 0 && par.slice(0, i).trim() === nome) return decodeURIComponent(par.slice(i + 1).trim());
  }
  return '';
}

export function logado(req) {
  if (!adminConfigurado()) return false;
  const [exp, sig] = lerCookie(req, COOKIE).split('.');
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  if (+exp < Date.now() / 1000) return false;
  const esperado = assinar(exp);
  return sig.length === esperado.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperado));
}

// Proteção contra pedidos vindos de outros sites (CSRF): o cookie é SameSite=Strict e, além disso,
// pedidos que alteram dados só valem se o Origin (quando enviado) for o próprio site.
export function exigirMesmoSite(req) {
  const origem = req.headers.origin;
  if (!origem) return;
  let host = '';
  try { host = new URL(origem).host; } catch { /* inválido */ }
  const meu = req.headers['x-forwarded-host'] || req.headers.host;
  if (host !== meu) throw new HttpError(403, 'Pedido bloqueado por segurança.', 'origem');
}

export function exigirLogin(req) {
  if (!adminConfigurado()) throw new HttpError(503, 'O painel ainda não foi configurado: defina a senha ADMIN_PASSWORD na Vercel.', 'sem_senha');
  if (req.method !== 'GET') exigirMesmoSite(req);
  if (!logado(req)) throw new HttpError(401, 'Sua sessão expirou. Entre de novo.', 'sem_login');
}

// Limite simples de tentativas de login (por instância do servidor; reduz tentativas em sequência).
const falhas = new Map();
const JANELA_MS = 10 * 60 * 1000, MAX_FALHAS = 8;
export function podeTentar(ip) {
  const f = falhas.get(ip);
  return !(f && Date.now() - f.desde < JANELA_MS && f.n >= MAX_FALHAS);
}
export function registrarFalha(ip) {
  const f = falhas.get(ip);
  if (!f || Date.now() - f.desde >= JANELA_MS) falhas.set(ip, { n: 1, desde: Date.now() });
  else f.n++;
}
export const limparFalhas = ip => falhas.delete(ip);
export const ipDe = req => (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '?').split(',')[0].trim();
