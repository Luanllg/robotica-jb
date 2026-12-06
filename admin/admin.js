/* Painel do site da Robótica — sem dependências. Fala com /api/* (veja a pasta api/). */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
let dados = null, aba = 'projetos';

const TIPOS = {
  projetos: {
    aba: 'Projetos', novo: 'Novo projeto', um: 'projeto', vazio: 'Nenhum projeto cadastrado ainda.',
    campos: [
      { n: 'titulo', r: 'Nome do projeto', t: 'text', obrig: 1, max: 120 },
      { n: 'descricao', r: 'Descrição', t: 'area', obrig: 1, max: 1500, ajuda: 'Conte o que é o projeto e o que os alunos fizeram.' },
      { n: 'autor', r: 'Quem fez (opcional)', t: 'text', max: 80, ajuda: 'Por exemplo: Turma 9º A.' }
    ]
  },
  eventos: {
    aba: 'Eventos', novo: 'Novo evento', um: 'evento', vazio: 'Nenhum evento cadastrado ainda.',
    campos: [
      { n: 'titulo', r: 'Nome do evento', t: 'text', obrig: 1, max: 120 },
      { n: 'data', r: 'Data', t: 'date', obrig: 1, par: 'dh' },
      { n: 'hora', r: 'Horário (opcional)', t: 'time', par: 'dh' },
      { n: 'local', r: 'Local (opcional)', t: 'text', max: 120 },
      { n: 'descricao', r: 'Descrição (opcional)', t: 'area', max: 1500 },
      { n: 'link', r: 'Link para saber mais (opcional)', t: 'url', max: 500, ajuda: 'Comece com https://. Aparece como botão “Saber mais”.' }
    ]
  },
  noticias: {
    aba: 'Novidades', novo: 'Nova novidade', um: 'novidade', vazio: 'Nenhuma novidade cadastrada ainda.',
    campos: [
      { n: 'titulo', r: 'Título', t: 'text', obrig: 1, max: 120 },
      { n: 'texto', r: 'Texto', t: 'area', obrig: 1, max: 2000 }
    ]
  }
};

/* ---------- Comunicação com o servidor ---------- */
async function api(caminho, metodo = 'GET', corpo, cru) {
  const r = await fetch(caminho, {
    method: metodo, credentials: 'same-origin',
    headers: cru ? { 'Content-Type': cru.type } : corpo !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: cru || (corpo !== undefined ? JSON.stringify(corpo) : undefined)
  });
  let j = {}; try { j = await r.json(); } catch (e) { /* sem corpo */ }
  if (!r.ok) {
    const e = new Error(j.erro || (r.status === 413 ? 'A foto é grande demais.' : 'Algo deu errado. Tente de novo.'));
    e.status = r.status; e.codigo = j.codigo;
    if (e.codigo === 'sem_login') { fecharJanelas(); aviso('Sua sessão expirou. Entre de novo.', true); iniciar(); }
    throw e;
  }
  return j;
}

function aviso(texto, erro) {
  const el = document.createElement('div');
  el.className = 'aviso' + (erro ? ' erro' : ''); el.textContent = texto;
  $('#avisos').appendChild(el);
  setTimeout(() => el.remove(), erro ? 7000 : 4500);
}
const fecharJanelas = () => document.querySelectorAll('dialog').forEach(d => d.remove());

/* ---------- Fotos: reduz no navegador antes de enviar ---------- */
async function prepararFoto(arquivo, { logo } = {}) {
  let img;
  try { img = await createImageBitmap(arquivo); }
  catch (e) { throw new Error('Não foi possível ler essa imagem. Use uma foto JPG, PNG ou WebP.'); }
  const manterPng = logo && arquivo.type === 'image/png';
  let lado = logo ? 800 : 1600, qualidade = 0.86;
  for (let i = 0; i < 4; i++) {
    const f = Math.min(1, lado / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * f)); c.height = Math.max(1, Math.round(img.height * f));
    const ctx = c.getContext('2d');
    if (!manterPng) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(ok => c.toBlob(ok, manterPng ? 'image/png' : 'image/jpeg', qualidade));
    if (blob && blob.size <= 3.8 * 1024 * 1024) return blob;
    lado = Math.round(lado * 0.75); qualidade = Math.max(0.6, qualidade - 0.08);
  }
  throw new Error('Essa imagem ficou grande demais mesmo reduzida. Tente outra foto.');
}
const enviarFoto = blob => api('/api/upload', 'POST', undefined, blob);

/* Bloco de foto reutilizável: mostra prévia, escolhe, troca e remove. Guarda o estado em `foto`. */
function blocoFoto(container, foto, { logo } = {}) {
  const desenhar = () => {
    const src = foto.previa || foto.url;
    container.innerHTML = `<div class="foto">
      ${src ? `<img src="${esc(src)}" alt="Prévia da imagem escolhida">` : ''}
      <div class="col">
        <p style="margin:0 0 .5rem"><strong>${src ? 'Imagem escolhida' : logo ? 'Nenhum logo enviado' : 'Nenhuma foto escolhida'}</strong></p>
        <label class="btn sec peq" style="margin:0;display:inline-block"><input type="file" accept="image/*" id="arq">${src ? 'Trocar' : 'Escolher'} ${logo ? 'imagem' : 'foto'}</label>
        ${src ? '<button type="button" class="btn sec peq" id="tirar">Remover</button>' : ''}
        <p class="ajuda">${logo ? 'PNG com fundo transparente funciona melhor.' : 'A foto é reduzida automaticamente para o site carregar rápido.'}</p>
        <p class="ajuda" id="foto-estado" role="status"></p>
      </div></div>
      ${src && !logo ? `<label for="alt">Descrição da foto (opcional)</label>
      <input type="text" id="alt" value="${esc(foto.alt)}" maxlength="200">
      <p class="ajuda">Diga o que aparece na foto. Quem usa leitor de tela ouve esse texto. Se ficar vazio, usamos o título.</p>` : ''}`;
    $('#arq', container).onchange = async ev => {
      const arq = ev.target.files[0]; if (!arq) return;
      const est = $('#foto-estado', container); est.textContent = 'Preparando a imagem…';
      try {
        foto.arquivo = await prepararFoto(arq, { logo });
        if (foto.previa) URL.revokeObjectURL(foto.previa);
        foto.previa = URL.createObjectURL(foto.arquivo);
        desenhar();
      } catch (e) { est.textContent = e.message; }
    };
    const t = $('#tirar', container);
    if (t) t.onclick = () => { foto.url = ''; foto.arquivo = null; foto.previa = ''; foto.alt = ''; desenhar(); };
    const alt = $('#alt', container); if (alt) alt.oninput = () => { foto.alt = alt.value; };
  };
  desenhar();
}
// Envia a imagem pendente (se houver) e devolve o endereço final
async function resolverFoto(foto) {
  if (foto.arquivo) {
    const { url } = await enviarFoto(foto.arquivo);
    foto.url = url; foto.arquivo = null;
  }
  return foto.url;
}

/* ---------- Telas ---------- */
async function iniciar() {
  try {
    const st = await api('/api/auth');
    if (!st.configurado) return telaConfigurar();
    if (!st.logado) return telaEntrar();
    await carregarPainel(st);
  } catch (e) {
    app.innerHTML = `<div class="entrada"><div class="caixa"><h1>Não foi possível abrir o painel</h1><p>${esc(e.message)}</p><button class="btn" id="de-novo">Tentar de novo</button></div></div>`;
    $('#de-novo').onclick = iniciar;
  }
}

function telaConfigurar() {
  app.innerHTML = `<div class="entrada"><div class="caixa"><h1>Falta configurar o painel</h1>
    <p>Para proteger o site, o painel precisa de uma senha criada na Vercel (o serviço que hospeda o site).</p>
    <ol><li>Na Vercel, abra este projeto e vá em <strong>Settings → Environment Variables</strong>.</li>
    <li>Crie a variável <code>ADMIN_PASSWORD</code> com a senha que você quer usar.</li>
    <li>Em <strong>Storage</strong>, crie um <strong>Blob</strong> (acesso <em>Public</em>) e conecte ao projeto. É onde ficam as fotos e os textos.</li>
    <li>Em <strong>Deployments</strong>, clique em <strong>Redeploy</strong> e depois recarregue esta página.</li></ol>
    <p class="ajuda">O passo a passo completo está no arquivo GUIA-DO-PAINEL.md do projeto.</p></div></div>`;
}

function telaEntrar(erro) {
  app.innerHTML = `<div class="entrada"><div class="caixa"><h1>Painel do site</h1>
    <p>Entre para cadastrar projetos, eventos, novidades e fotos.</p>
    <form id="entrar"><label for="senha" style="margin-top:0">Senha</label>
    <input type="password" id="senha" autocomplete="current-password" required autofocus>
    <div id="erro-login" role="alert">${erro ? `<p class="msg-erro">${esc(erro)}</p>` : ''}</div>
    <p style="margin-bottom:0"><button class="btn" type="submit">Entrar</button></p></form></div></div>`;
  $('#entrar').onsubmit = async ev => {
    ev.preventDefault();
    const b = ev.target.querySelector('button'); b.disabled = true; b.textContent = 'Entrando…';
    try { await api('/api/auth', 'POST', { senha: $('#senha').value }); iniciar(); }
    catch (e) { telaEntrar(e.message); $('#senha').focus(); }
  };
}

async function carregarPainel(st) {
  try { dados = await api('/api/content?fresco=1'); }
  catch (e) {
    dados = null;
    app.innerHTML = cabecalho() + `<div class="wrap"><div class="msg-erro" role="alert"><strong>Não foi possível carregar o conteúdo.</strong><br>${esc(e.message)}</div><button class="btn" id="de-novo">Tentar de novo</button></div>`;
    $('#de-novo').onclick = iniciar; ligarSair(); return;
  }
  desenharPainel(st);
}

const cabecalho = () => `<header class="topo"><div class="wrap"><div class="marca"><img src="/img/logo.svg" alt="">Painel do site</div>
  <div class="acoes"><a class="btn" href="/" target="_blank" rel="noopener">Ver o site</a><button class="btn" id="sair" type="button">Sair</button></div></div></header>`;
const ligarSair = () => { const s = $('#sair'); if (s) s.onclick = async () => { await api('/api/auth', 'DELETE').catch(() => {}); iniciar(); }; };

function desenharPainel() {
  const abas = [...Object.entries(TIPOS).map(([k, v]) => [k, v.aba]), ['config', 'Configurações']];
  app.innerHTML = cabecalho() + `<main class="wrap"><div class="abas" role="tablist" aria-label="Seções do painel">
    ${abas.map(([k, n]) => `<button role="tab" id="aba-${k}" aria-selected="${k === aba}" aria-controls="conteudo" data-aba="${k}" tabindex="${k === aba ? 0 : -1}">${n}</button>`).join('')}</div>
    <section id="conteudo" role="tabpanel" aria-labelledby="aba-${aba}"></section></main>`;
  ligarSair();
  document.querySelectorAll('[data-aba]').forEach(b => {
    b.onclick = () => { aba = b.dataset.aba; desenharPainel(); };
    b.onkeydown = e => {
      const i = abas.findIndex(a => a[0] === aba), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) { aba = abas[(i + d + abas.length) % abas.length][0]; desenharPainel(); $('#aba-' + aba).focus(); }
    };
  });
  aba === 'config' ? desenharConfig() : desenharLista(aba);
}

/* ---------- Listas ---------- */
const fmtData = s => { const [a, m, d] = s.split('-'); return `${d}/${m}/${a}`; };
const hora = h => { const m = /^(\d{2}):(\d{2})$/.exec(h || ''); return m ? (m[2] === '00' ? `${+m[1]}h` : `${+m[1]}h${m[2]}`) : ''; };
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const trecho = (s, n = 90) => { s = String(s || '').replace(/\s+/g, ' '); return s.length > n ? s.slice(0, n).trim() + '…' : s; };

function ordenar(tipo, itens) {
  if (tipo === 'eventos') {
    const h = hojeISO();
    const prox = itens.filter(e => e.data >= h).sort((a, b) => a.data.localeCompare(b.data));
    const pass = itens.filter(e => e.data < h).sort((a, b) => b.data.localeCompare(a.data));
    return [...prox, ...pass];
  }
  return [...itens].sort((a, b) => String(b.criado || '').localeCompare(String(a.criado || '')));
}

function desenharLista(tipo) {
  const T = TIPOS[tipo], itens = ordenar(tipo, dados[tipo]), h = hojeISO();
  const sub = i => tipo === 'eventos' ? [fmtData(i.data), hora(i.hora), i.local].filter(Boolean).join(', ') : trecho(i.descricao || i.texto);
  $('#conteudo').innerHTML = `<div class="cab"><h2>${T.aba}</h2><button class="btn" id="novo" type="button">${T.novo}</button></div>
    ${itens.length ? `<ul class="lista">${itens.map(i => `<li class="item">
      ${i.imagem ? `<img class="mini" src="${esc(i.imagem.startsWith('img/') ? '/' + i.imagem : i.imagem)}" alt="">` : '<span class="mini sem-foto">sem foto</span>'}
      <div><h3>${esc(i.titulo)}${tipo === 'eventos' && i.data < h ? '<span class="etiqueta">Já aconteceu</span>' : ''}</h3><p class="sub">${esc(sub(i))}</p></div>
      <div class="botoes"><button class="btn sec peq" type="button" data-editar="${esc(i.id)}" aria-label="Editar ${esc(i.titulo)}">Editar</button>
      <button class="btn sec peq" type="button" data-excluir="${esc(i.id)}" aria-label="Excluir ${esc(i.titulo)}">Excluir</button></div></li>`).join('')}</ul>`
    : `<div class="vazio"><p><strong>${T.vazio}</strong></p><p>Clique em “${T.novo}” para começar.</p></div>`}`;
  $('#novo').onclick = () => abrirForm(tipo);
  document.querySelectorAll('[data-editar]').forEach(b => b.onclick = () => abrirForm(tipo, dados[tipo].find(i => i.id === b.dataset.editar)));
  document.querySelectorAll('[data-excluir]').forEach(b => b.onclick = () => confirmarExclusao(tipo, dados[tipo].find(i => i.id === b.dataset.excluir)));
}

/* ---------- Formulário de projeto, evento ou novidade ---------- */
function abrirForm(tipo, item) {
  const T = TIPOS[tipo], dlg = document.createElement('dialog');
  dlg.setAttribute('aria-labelledby', 'f-t');
  const foto = { url: item?.imagem || '', alt: item?.alt || '', arquivo: null, previa: '' };
  const campo = c => {
    const v = esc(item?.[c.n] ?? ''), id = 'c-' + c.n, req = c.obrig ? ' required' : '';
    const ctl = c.t === 'area' ? `<textarea id="${id}" name="${c.n}" maxlength="${c.max}"${req}>${v}</textarea>`
      : `<input type="${c.t}" id="${id}" name="${c.n}" value="${v}"${c.max ? ` maxlength="${c.max}"` : ''}${req}${c.t === 'url' ? ' placeholder="https://"' : ''}>`;
    return `<div><label for="${id}">${c.r}</label>${ctl}${c.ajuda ? `<p class="ajuda">${c.ajuda}</p>` : ''}</div>`;
  };
  const cs = T.campos, corpo = [];
  for (let i = 0; i < cs.length; i++) {
    if (cs[i].par && cs[i + 1]?.par === cs[i].par) { corpo.push(`<div class="duas">${campo(cs[i])}${campo(cs[i + 1])}</div>`); i++; }
    else corpo.push(campo(cs[i]));
  }
  dlg.innerHTML = `<form id="form" novalidate><h2 id="f-t">${item ? `Editar ${T.um}` : T.novo}</h2>
    ${corpo.join('')}<div class="rotulo">Foto (opcional)</div><div id="foto-bloco"></div>
    <div id="f-erro" role="alert"></div>
    <div class="rodape-form"><button type="button" class="btn sec" id="cancelar">Cancelar</button><button type="submit" class="btn" id="salvar">Salvar</button></div></form>`;
  document.body.appendChild(dlg);
  blocoFoto($('#foto-bloco', dlg), foto);
  const fechar = () => { if (foto.previa) URL.revokeObjectURL(foto.previa); dlg.close(); dlg.remove(); };
  $('#cancelar', dlg).onclick = fechar;
  dlg.addEventListener('cancel', e => { e.preventDefault(); fechar(); });
  $('#form', dlg).onsubmit = async ev => {
    ev.preventDefault();
    const f = ev.target, erroEl = $('#f-erro', dlg), btn = $('#salvar', dlg);
    const falta = cs.find(c => c.obrig && !f.elements[c.n].value.trim());
    if (falta) { erroEl.innerHTML = `<p class="msg-erro">Preencha o campo “${falta.r}”.</p>`; f.elements[falta.n].focus(); return; }
    btn.disabled = true; btn.textContent = 'Salvando…'; erroEl.innerHTML = '';
    try {
      const corpoItem = Object.fromEntries(cs.map(c => [c.n, f.elements[c.n].value]));
      corpoItem.imagem = await resolverFoto(foto); corpoItem.alt = foto.url ? foto.alt : '';
      await api(`/api/items?tipo=${tipo}${item ? `&id=${encodeURIComponent(item.id)}` : ''}`, item ? 'PUT' : 'POST', corpoItem);
      dados = await api('/api/content?fresco=1');
      fechar(); desenharLista(tipo);
      aviso(`Salvo. O site mostra a mudança em até 1 minuto.`);
    } catch (e) {
      erroEl.innerHTML = `<p class="msg-erro">${esc(e.message)}</p>`;
      btn.disabled = false; btn.textContent = 'Salvar';
    }
  };
  dlg.showModal();
  $('input,textarea', dlg).focus();
}

function confirmarExclusao(tipo, item) {
  const dlg = document.createElement('dialog'); dlg.setAttribute('aria-labelledby', 'x-t');
  dlg.innerHTML = `<div class="conf"><h2 id="x-t">Excluir “${esc(item.titulo)}”?</h2>
    <p>O item sai do site e a foto dele é apagada. Isso não dá para desfazer.</p><div id="x-erro" role="alert"></div>
    <div class="rodape-form"><button class="btn sec" id="nao" type="button">Cancelar</button><button class="btn perigo" id="sim" type="button">Excluir</button></div></div>`;
  document.body.appendChild(dlg);
  const fechar = () => { dlg.close(); dlg.remove(); };
  $('#nao', dlg).onclick = fechar; dlg.addEventListener('cancel', e => { e.preventDefault(); fechar(); });
  $('#sim', dlg).onclick = async () => {
    const b = $('#sim', dlg); b.disabled = true; b.textContent = 'Excluindo…';
    try {
      await api(`/api/items?tipo=${tipo}&id=${encodeURIComponent(item.id)}`, 'DELETE');
      dados = await api('/api/content?fresco=1'); fechar(); desenharLista(tipo); aviso('Excluído.');
    } catch (e) { $('#x-erro', dlg).innerHTML = `<p class="msg-erro">${esc(e.message)}</p>`; b.disabled = false; b.textContent = 'Excluir'; }
  };
  dlg.showModal(); $('#nao', dlg).focus();
}

/* ---------- Configurações do site ---------- */
function desenharConfig() {
  const c = dados.config, foto = { url: c.logo || '', alt: '', arquivo: null, previa: '' }, redes = (c.redes || []).map(r => ({ ...r }));
  $('#conteudo').innerHTML = `<div class="cab"><h2>Configurações</h2></div>
    <form id="cfg" novalidate style="background:#fff;border:1.5px solid var(--linha);border-radius:8px;padding:0 1.5rem 1.5rem">
    <div class="rotulo">Logo da escola ou do projeto</div><div id="logo-bloco"></div>
    <p class="ajuda">Aparece no topo de todas as páginas. Sem logo, o site usa o robô padrão.</p>
    <label for="g-email">E-mail de contato</label><input type="email" id="g-email" value="${esc(c.email)}" required maxlength="120">
    <p class="ajuda">Aparece no rodapé e na página Contato. Mensagens do formulário chegam aqui.</p>
    <label for="g-end">Endereço da escola</label><input type="text" id="g-end" value="${esc(c.endereco)}" required maxlength="200">
    <label for="g-mapa">Busca do mapa</label><input type="text" id="g-mapa" value="${esc(c.mapa)}" required maxlength="200">
    <p class="ajuda">O texto que o Google Maps procura para colocar o pino. Dica: teste em maps.google.com.</p>
    <label for="g-form">Endereço do formulário de contato (opcional)</label><input type="url" id="g-form" value="${esc(c.formUrl)}" placeholder="https://formspree.io/f/..." maxlength="500">
    <p class="ajuda">Com um serviço como Formspree ou Web3Forms, as mensagens chegam direto no e-mail. Vazio: abre o programa de e-mail de quem escreve.</p>
    <div class="rotulo">Redes sociais</div><div class="redes" id="redes"></div>
    <p><button type="button" class="btn sec peq" id="mais-rede">Adicionar rede social</button></p>
    <div id="g-erro" role="alert"></div>
    <div class="rodape-form"><button class="btn" type="submit" id="g-salvar">Salvar</button></div></form>`;
  blocoFoto($('#logo-bloco'), foto, { logo: true });
  const desenharRedes = () => {
    $('#redes').innerHTML = redes.length ? redes.map((r, i) => `<div class="rede">
      <input type="text" aria-label="Nome da rede ${i + 1}" placeholder="Instagram" value="${esc(r.nome)}" data-i="${i}" data-k="nome" maxlength="40">
      <input type="url" aria-label="Endereço da rede ${i + 1}" placeholder="https://instagram.com/..." value="${esc(r.url)}" data-i="${i}" data-k="url" maxlength="500">
      <button type="button" class="btn sec peq" data-tirar="${i}" aria-label="Remover rede ${i + 1}">Remover</button></div>`).join('')
      : '<p class="ajuda">Nenhuma rede cadastrada. Só adicione depois de confirmar com a direção.</p>';
    document.querySelectorAll('#redes input').forEach(inp => inp.oninput = () => { redes[+inp.dataset.i][inp.dataset.k] = inp.value; });
    document.querySelectorAll('[data-tirar]').forEach(b => b.onclick = () => { redes.splice(+b.dataset.tirar, 1); desenharRedes(); });
  };
  desenharRedes();
  $('#mais-rede').onclick = () => { redes.push({ nome: '', url: '' }); desenharRedes(); $$last(); };
  const $$last = () => { const l = document.querySelectorAll('#redes input[data-k=nome]'); l[l.length - 1]?.focus(); };
  $('#cfg').onsubmit = async ev => {
    ev.preventDefault();
    const btn = $('#g-salvar'), erroEl = $('#g-erro'); btn.disabled = true; btn.textContent = 'Salvando…'; erroEl.innerHTML = '';
    try {
      const logo = await resolverFoto(foto);
      const r = await api('/api/config', 'PUT', {
        email: $('#g-email').value, endereco: $('#g-end').value, mapa: $('#g-mapa').value, formUrl: $('#g-form').value,
        redes: redes.filter(x => x.nome.trim() || x.url.trim()), logo
      });
      dados.config = r.config; aviso('Salvo. O site mostra a mudança em até 1 minuto.'); desenharConfig();
    } catch (e) { erroEl.innerHTML = `<p class="msg-erro">${esc(e.message)}</p>`; btn.disabled = false; btn.textContent = 'Salvar'; }
  };
}

iniciar();
