/* ===== Site da Robótica – EE José Bonifácio =====
   O conteúdo (projetos, eventos, novidades e dados de contato) é gerenciado em /admin
   e chega por /api/content. Não é preciso mexer neste arquivo para atualizar o site. */
const LIBRAS = true; // tradutor VLibras (governo federal); false para desligar

/* Valores usados até o conteúdo carregar (ou se o servidor estiver fora do ar) */
const PADRAO = {
  email: 'erivelton.ramos@educacao.mg.gov.br',
  endereco: 'Rua Prefeito Edgard Ferreira, Centro — Poço Fundo, MG',
  mapa: 'Escola Estadual José Bonifácio, Poço Fundo - MG',
  formUrl: '', redes: [], logo: ''
};
let CONFIG = { ...PADRAO };

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const okImg = u => /^(https:\/\/|img\/|\/uploads\/)/i.test(u || '') ? u : '';
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const PAGES = [['index', 'Início'], ['sobre', 'Sobre'], ['projetos', 'Projetos'], ['agenda', 'Agenda'], ['contato', 'Contato']];

/* ---------- Acessibilidade ---------- */
let fs = +store.get('fs') || 100;
function applyA11y() {
  document.documentElement.style.fontSize = fs + '%';
  const on = store.get('hc') === '1';
  document.body.classList.toggle('hc', on);
  const b = $('#hc'); if (b) b.setAttribute('aria-pressed', on);
}

/* ---------- VLibras: tradutor de Libras do governo federal (vlibras.gov.br) ---------- */
function vlibras() {
  if (!LIBRAS || $('[vw]')) return;
  document.body.insertAdjacentHTML('beforeend', '<div vw class="enabled"><div vw-access-button class="active"></div><div vw-plugin-wrapper><div class="vw-plugin-top-wrapper"></div></div></div>');
  const s = document.createElement('script');
  s.src = 'https://vlibras.gov.br/app/vlibras-plugin.js';
  s.onload = () => new window.VLibras.Widget('https://vlibras.gov.br/app');
  document.body.appendChild(s);
}

/* ---------- Cabeçalho e rodapé ---------- */
function marca() {
  const logo = okImg(CONFIG.logo) || 'img/logo.svg';
  return `<img src="${esc(logo)}" alt="" width="46" height="46"><span><b>Robótica</b><small>Escola Estadual José Bonifácio</small></span>`;
}
function rodape() {
  const redes = (CONFIG.redes || []).map(r => `<a href="${esc(r.url)}" rel="noopener" target="_blank">${esc(r.nome)}</a>`).join(' &nbsp; ');
  $('#rodape').innerHTML = `<div class="foot"><div class="wrap"><p><strong>Projeto de Robótica — Escola Estadual José Bonifácio</strong></p>
    <p>${esc(CONFIG.endereco)}</p>
    <p>Contato: <a href="mailto:${esc(CONFIG.email)}">${esc(CONFIG.email)}</a></p>${redes ? `<p>${redes}</p>` : ''}</div></div>`;
}
function chrome() {
  vlibras();
  const cur = document.body.dataset.page;
  $('#topo').innerHTML = `<div class="top"><div class="wrap bar">
    <a class="brand" href="index.html" aria-label="Robótica José Bonifácio, página inicial">${marca()}</a>
    <div class="tools" role="group" aria-label="Acessibilidade">
      <button class="tool" data-fs="-10" aria-label="Diminuir tamanho da letra">A−</button>
      <button class="tool" data-fs="10" aria-label="Aumentar tamanho da letra">A+</button>
      <button class="tool" id="hc" aria-pressed="false">Alto contraste</button></div></div>
    <nav class="wrap" aria-label="Principal"><button class="menu" aria-expanded="false" aria-controls="nav">Menu</button>
    <ul id="nav">${PAGES.map(([k, n]) => `<li><a href="${k}.html"${k === cur ? ' aria-current="page"' : ''}>${n}</a></li>`).join('')}</ul></nav></div>`;
  rodape();
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.fs) { fs = Math.min(150, Math.max(80, fs + +t.dataset.fs)); store.set('fs', fs); applyA11y(); }
    if (t.id === 'hc') { store.set('hc', store.get('hc') === '1' ? '0' : '1'); applyA11y(); }
    if (t.classList.contains('menu')) { const o = $('#nav').classList.toggle('open'); t.setAttribute('aria-expanded', o); }
  });
}
function aplicarConfig() {
  $('.brand').innerHTML = marca();
  rodape();
}

/* ---------- Dados ---------- */
let pedido = null;
function carregar() {
  return pedido ??= fetch('/api/content').then(r => {
    if (!r.ok) throw new Error('http ' + r.status);
    return r.json();
  }).then(d => {
    CONFIG = { ...PADRAO, ...(d.config || {}) };
    const dia = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
    d.eventos = (d.eventos || []).map(e => ({ ...e, _d: dia(e.data) }));
    aplicarConfig();
    return d;
  }).catch(e => { pedido = null; throw e; });
}

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const hora = h => { const m = /^(\d{2}):(\d{2})$/.exec(h || ''); return m ? (m[2] === '00' ? `${+m[1]}h` : `${+m[1]}h${m[2]}`) : ''; };
const dataLonga = d => d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const ITENS = new Map();

const card = tipo => p => {
  const key = tipo + ':' + p.id; ITENS.set(key, { tipo, p });
  const img = okImg(p.imagem), d = p._d;
  const quando = [hora(p.hora), p.local].filter(Boolean).map(esc).join(', ');
  return `<article class="card${d ? ' ev' : ''}" data-abrir="${esc(key)}">${img ? `<img src="${esc(img)}" alt="${esc(p.alt || p.titulo)}" loading="lazy">` : ''}<div class="corpo">
  ${d ? `<span class="dia" aria-hidden="true"><b>${d.getDate()}</b>${MES[d.getMonth()]}</span>` : ''}<h3>${esc(p.titulo)}</h3>
  ${quando ? `<p class="meta">${quando}</p>` : ''}<p class="desc">${esc(p.descricao || p.texto)}</p>${p.autor ? `<p class="meta">Por ${esc(p.autor)}</p>` : ''}
  <p class="mais"><button type="button" data-abrir="${esc(key)}" aria-label="Ver detalhes: ${esc(p.titulo)}">Ver detalhes</button></p></div></article>`;
};

/* Janela com todos os detalhes de um item */
function abrirDetalhe(key) {
  const it = ITENS.get(key); if (!it) return;
  const { p } = it, img = okImg(p.imagem), d = p._d;
  let dlg = $('#detalhe');
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.id = 'detalhe'; dlg.className = 'detalhe'; dlg.setAttribute('aria-labelledby', 'det-t');
    dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.fechar')) dlg.close(); });
    document.body.appendChild(dlg);
  }
  const quando = d ? [dataLonga(d), hora(p.hora)].filter(Boolean).join(', às ') : '';
  const link = /^https?:\/\//i.test(p.link || '') ? `<p><a class="btn" href="${esc(p.link)}" rel="noopener" target="_blank">Saber mais</a></p>` : '';
  dlg.innerHTML = `<button class="fechar" type="button">Fechar</button>${img ? `<img src="${esc(img)}" alt="${esc(p.alt || p.titulo)}">` : ''}
    <div class="corpo"><h2 id="det-t">${esc(p.titulo)}</h2>
    ${quando ? `<p class="meta"><strong>${esc(quando)}</strong></p>` : ''}${p.local ? `<p class="meta">Local: ${esc(p.local)}</p>` : ''}
    <p class="texto">${esc(p.descricao || p.texto)}</p>${p.autor ? `<p class="meta">Por ${esc(p.autor)}</p>` : ''}${link}</div>`;
  dlg.showModal();
}
document.addEventListener('click', e => {
  if (e.target.closest('a')) return;
  const alvo = e.target.closest('[data-abrir]'); if (alvo) abrirDetalhe(alvo.dataset.abrir);
});

/* Estados de carregamento, vazio e erro */
const esqueleto = sel => { const e = $(sel); if (e) { e.setAttribute('aria-busy', 'true'); e.innerHTML = '<div class="skel"></div>'.repeat(3); } };
const fill = (sel, tipo, arr, vazio) => {
  const e = $(sel); if (!e) return;
  e.removeAttribute('aria-busy');
  e.innerHTML = arr.length ? arr.map(card(tipo)).join('') : `<p class="vazio">${vazio}</p>`;
};
const falha = (sels, tentar) => sels.forEach(sel => {
  const e = $(sel); if (!e) return;
  e.removeAttribute('aria-busy');
  e.innerHTML = '<div class="erro" role="alert"><strong>Não foi possível carregar o conteúdo.</strong><br>Confira sua internet e tente de novo.<br><button class="btn" type="button">Tentar de novo</button></div>';
  e.querySelector('button').onclick = tentar;
});

const porData = (x, y) => (x._d || 0) - (y._d || 0);
const maisNovo = (x, y) => String(y.criado || '').localeCompare(String(x.criado || ''));

async function paginaDeDados(pg) {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const prox = a => a.filter(e => !e._d || e._d >= hoje).sort(porData);
  const pass = a => a.filter(e => e._d && e._d < hoje).sort((x, y) => porData(y, x));
  const alvos = { index: ['#ult-projetos', '#prox-eventos', '#noticias'], projetos: ['#lista'], agenda: ['#futuros', '#passados'] }[pg];
  if (!alvos) return;
  alvos.forEach(esqueleto);
  try {
    const d = await carregar();
    if (pg === 'index') {
      fill('#ult-projetos', 'projetos', [...d.projetos].sort(maisNovo).slice(0, 3), 'Os primeiros projetos aparecem aqui em breve.');
      fill('#prox-eventos', 'eventos', prox(d.eventos).slice(0, 3), 'Nenhum evento marcado por enquanto.');
      fill('#noticias', 'noticias', [...d.noticias].sort(maisNovo).slice(0, 3), 'Sem novidades por enquanto.');
      const sec = $('#sec-noticias'); if (sec && !d.noticias.length) sec.hidden = true;
    }
    if (pg === 'projetos') fill('#lista', 'projetos', [...d.projetos].sort(maisNovo), 'Nenhum projeto cadastrado ainda.');
    if (pg === 'agenda') {
      fill('#futuros', 'eventos', prox(d.eventos), 'Nenhum evento marcado por enquanto.');
      fill('#passados', 'eventos', pass(d.eventos), 'Os eventos já realizados aparecem aqui.');
    }
  } catch (e) { falha(alvos, () => paginaDeDados(pg)); }
}

function paginaContato() {
  const mapa = () => {
    const q = encodeURIComponent(CONFIG.mapa);
    $('#mapa').src = `https://www.google.com/maps?q=${q}&z=17&output=embed`;
    $('#rota').href = `https://www.google.com/maps/dir/?api=1&destination=${q}`;
    $('#end').textContent = CONFIG.endereco;
    $('#mail').textContent = CONFIG.email; $('#mail').href = 'mailto:' + CONFIG.email;
  };
  mapa();
  carregar().then(mapa).catch(() => {});
  const f = $('#form'), st = $('#st'), botao = f.querySelector('button[type=submit]');
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (f.elements.website.value) return; /* proteção básica contra robôs (honeypot) */
    const d = new FormData(f);
    if (!CONFIG.formUrl) {
      st.textContent = 'Abrindo o seu programa de e-mail para enviar a mensagem…';
      location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent('Contato pelo site — ' + d.get('nome'))}&body=${encodeURIComponent(d.get('mensagem') + '\n\n' + d.get('email'))}`;
      return;
    }
    botao.disabled = true; st.textContent = 'Enviando…';
    try {
      const r = await fetch(CONFIG.formUrl, { method: 'POST', body: d, headers: { Accept: 'application/json' } });
      if (!r.ok) throw 0;
      f.reset(); st.textContent = 'Mensagem enviada. Obrigado pelo contato!';
    } catch (e) { st.textContent = 'Não foi possível enviar. Tente de novo ou escreva para ' + CONFIG.email + '.'; }
    botao.disabled = false;
  });
}

document.addEventListener('DOMContentLoaded', () => {
  chrome(); applyA11y();
  const pg = document.body.dataset.page;
  if (pg === 'contato') paginaContato(); else if (pg === 'sobre') carregar().catch(() => {}); else paginaDeDados(pg);
});
