import crypto from 'node:crypto';
import { HttpError } from './http.js';

export const TIPOS = ['projetos', 'eventos', 'noticias'];

export const CONFIG_PADRAO = {
  email: 'erivelton.ramos@educacao.mg.gov.br',
  endereco: 'Rua Prefeito Edgard Ferreira, Centro — Poço Fundo, MG',
  mapa: 'Escola Estadual José Bonifácio, Poço Fundo - MG',
  formUrl: '',
  redes: [],
  logo: ''
};

// Conteúdo inicial: aparece até alguém salvar a primeira alteração no painel.
export function conteudoPadrao() {
  return {
    projetos: [
      { id: 'inicial-robo', titulo: 'Robô com sensor ultrassônico', descricao: 'Carro de quatro rodas com Arduino e sensor que detecta obstáculos, montado pelos alunos.', imagem: 'img/robo.jpg', alt: 'Robô de quatro rodas com sensor ultrassônico', autor: '', criado: '2026-01-01T00:00:00.000Z' },
      { id: 'inicial-laser', titulo: 'Peças cortadas a laser', descricao: 'Estruturas dos protótipos desenhadas no computador e cortadas na máquina a laser do laboratório.', imagem: 'img/laser.jpg', alt: 'Máquina de corte a laser com peças de madeira recortadas', autor: '', criado: '2026-01-01T00:00:01.000Z' }
    ],
    eventos: [],
    noticias: [],
    config: { ...CONFIG_PADRAO }
  };
}

const LIMITES = { titulo: 120, descricao: 1500, texto: 2000, autor: 80, local: 120, alt: 200, link: 500 };

const texto = (v, max, nome, obrigatorio = false) => {
  const s = String(v ?? '').replace(/\r\n/g, '\n').trim();
  if (obrigatorio && !s) throw new HttpError(400, `Preencha o campo “${nome}”.`, 'campo');
  if (s.length > max) throw new HttpError(400, `O campo “${nome}” aceita até ${max} caracteres.`, 'campo');
  return s;
};

// Imagens aceitas: enviadas pelo painel (https ou /uploads/) ou as que já vêm na pasta img/ do site.
const IMAGEM_OK = /^(https:\/\/[^\s]+|\/uploads\/[\w./-]+|img\/[\w./-]+)$/i;
const imagem = v => {
  const s = String(v ?? '').trim();
  if (s && !IMAGEM_OK.test(s)) throw new HttpError(400, 'Imagem inválida. Envie a foto de novo.', 'imagem');
  return s;
};
const urlHttp = (v, nome) => {
  const s = String(v ?? '').trim();
  if (!s) return '';
  if (!/^https?:\/\/[^\s]+$/i.test(s) || s.length > LIMITES.link) throw new HttpError(400, `O endereço em “${nome}” precisa começar com https://`, 'campo');
  return s;
};
const dataValida = v => {
  const s = String(v ?? '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!m || d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) throw new HttpError(400, 'Escolha uma data válida para o evento.', 'campo');
  return s;
};

// Limpa e valida um item vindo do painel. Só campos conhecidos passam.
export function validarItem(tipo, d) {
  if (!TIPOS.includes(tipo)) throw new HttpError(400, 'Tipo de conteúdo desconhecido.', 'tipo');
  d = d || {};
  if (tipo === 'projetos') return {
    titulo: texto(d.titulo, LIMITES.titulo, 'Título', true),
    descricao: texto(d.descricao, LIMITES.descricao, 'Descrição', true),
    autor: texto(d.autor, LIMITES.autor, 'Autoria'),
    imagem: imagem(d.imagem), alt: texto(d.alt, LIMITES.alt, 'Descrição da imagem')
  };
  if (tipo === 'eventos') {
    const hora = String(d.hora ?? '').trim();
    if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new HttpError(400, 'Horário inválido.', 'campo');
    return {
      titulo: texto(d.titulo, LIMITES.titulo, 'Nome do evento', true),
      data: dataValida(d.data), hora,
      local: texto(d.local, LIMITES.local, 'Local'),
      descricao: texto(d.descricao, LIMITES.descricao, 'Descrição'),
      link: urlHttp(d.link, 'Link para saber mais'),
      imagem: imagem(d.imagem), alt: texto(d.alt, LIMITES.alt, 'Descrição da imagem')
    };
  }
  return {
    titulo: texto(d.titulo, LIMITES.titulo, 'Título', true),
    texto: texto(d.texto, LIMITES.texto, 'Texto', true),
    imagem: imagem(d.imagem), alt: texto(d.alt, LIMITES.alt, 'Descrição da imagem')
  };
}

export function validarConfig(d) {
  d = d || {};
  const email = texto(d.email, 120, 'E-mail de contato', true);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Digite um e-mail válido em “E-mail de contato”.', 'campo');
  const redes = (Array.isArray(d.redes) ? d.redes : []).slice(0, 8).map(r => ({
    nome: texto(r?.nome, 40, 'Nome da rede social', true),
    url: urlHttp(r?.url, 'Endereço da rede social')
  })).filter(r => r.url);
  return {
    email,
    endereco: texto(d.endereco, 200, 'Endereço', true),
    mapa: texto(d.mapa, 200, 'Busca do mapa', true),
    formUrl: urlHttp(d.formUrl, 'Endereço do formulário'),
    redes,
    logo: imagem(d.logo)
  };
}

export const novoId = () => crypto.randomBytes(6).toString('hex');

// Aplica uma mudança no conteúdo e devolve [novoConteudo, imagensParaApagar].
export function criarItem(dados, tipo, entrada) {
  const item = { id: novoId(), ...validarItem(tipo, entrada), criado: new Date().toISOString() };
  return [{ ...dados, [tipo]: [...dados[tipo], item] }, [], item];
}
export function editarItem(dados, tipo, id, entrada) {
  const atual = dados[tipo].find(i => i.id === id);
  if (!atual) throw new HttpError(404, 'Esse item não existe mais. Atualize a página.', 'nao_existe');
  const novo = { ...atual, ...validarItem(tipo, entrada) };
  const apagar = atual.imagem && atual.imagem !== novo.imagem ? [atual.imagem] : [];
  return [{ ...dados, [tipo]: dados[tipo].map(i => i.id === id ? novo : i) }, apagar, novo];
}
export function removerItem(dados, tipo, id) {
  const atual = dados[tipo].find(i => i.id === id);
  if (!atual) throw new HttpError(404, 'Esse item não existe mais. Atualize a página.', 'nao_existe');
  return [{ ...dados, [tipo]: dados[tipo].filter(i => i.id !== id) }, atual.imagem ? [atual.imagem] : [], atual];
}
export function salvarConfig(dados, entrada) {
  const nova = validarConfig(entrada);
  const apagar = dados.config.logo && dados.config.logo !== nova.logo ? [dados.config.logo] : [];
  return [{ ...dados, config: nova }, apagar, nova];
}

// Garante o formato do arquivo salvo (por exemplo, se faltar algum campo).
export function normalizar(bruto) {
  const base = conteudoPadrao();
  const d = bruto && typeof bruto === 'object' ? bruto : {};
  return {
    projetos: Array.isArray(d.projetos) ? d.projetos : base.projetos,
    eventos: Array.isArray(d.eventos) ? d.eventos : [],
    noticias: Array.isArray(d.noticias) ? d.noticias : [],
    config: { ...CONFIG_PADRAO, ...(d.config || {}) }
  };
}
