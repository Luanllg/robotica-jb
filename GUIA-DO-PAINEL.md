# Guia do painel do site

O conteúdo do site (projetos, eventos, novidades, fotos, e-mail e redes sociais) é cadastrado em um **painel com senha**, em `seu-site.vercel.app/admin`. Não é preciso mexer em código, no GitHub ou em planilha.

## 1. Configuração inicial (uma vez só, na Vercel)

Quem assumir o site precisa ter acesso ao projeto na Vercel (vercel.com).

1. **Criar o armazenamento das fotos e textos**
   - Abra o projeto na Vercel e clique em **Storage**.
   - **Create Database → Blob**. Escolha acesso **Public** e conecte ao projeto.
   - A Vercel cria sozinha a variável `BLOB_READ_WRITE_TOKEN`.
2. **Criar a senha do painel**
   - **Settings → Environment Variables**.
   - Nome: `ADMIN_PASSWORD`. Valor: a senha (use uma longa, com letras e números).
   - Marque *Production*, *Preview* e *Development* e salve.
3. **Publicar de novo**: **Deployments → … (três pontos) → Redeploy**.
4. **Testar**: abra `/admin`, entre com a senha e cadastre uma novidade. Ela deve aparecer na página inicial em até 1 minuto.

Opcional: crie também `SESSION_SECRET` (qualquer texto longo e aleatório). Sem ela, o painel já funciona: o segredo é derivado da senha.

## 2. Usando o painel

| Aba | Para quê |
|---|---|
| **Projetos** | Trabalhos dos alunos, com foto, descrição e autoria. Os 3 mais recentes aparecem na página inicial. |
| **Eventos** | Nome, data, horário, local, descrição, link e foto. Data de hoje em diante vai para “Próximos eventos”; data passada vai para “Eventos realizados” sozinha. |
| **Novidades** | Avisos curtos que aparecem na página inicial. |
| **Configurações** | Logo da escola, e-mail, endereço, busca do mapa, formulário de contato e redes sociais. |

- **Fotos**: escolha o arquivo no computador ou celular. O painel reduz a imagem sozinho (máx. 1600 px) antes de enviar. Formatos: JPG, PNG, WebP.
- **Descrição da foto**: ajuda quem usa leitor de tela. Se ficar vazia, o site usa o título.
- **Excluir** remove o item do site e apaga a foto dele.
- Depois de salvar, o site público pode levar **até 1 minuto** para mostrar a mudança (é um cache proposital, para o site ficar rápido).
- Se duas pessoas salvarem ao mesmo tempo, o painel avisa para atualizar a página, e nada é sobrescrito sem aviso.

## 3. Trocar a senha

Altere o valor de `ADMIN_PASSWORD` em **Settings → Environment Variables** e faça **Redeploy**. Todas as sessões abertas são encerradas. Em caso de suspeita de acesso indevido, troque a senha na hora.

## 4. Limites do plano gratuito

O plano gratuito (Hobby) da Vercel tem cota de armazenamento e de operações do Blob. Para um site escolar, com fotos reduzidas e poucas atualizações por semana, ela dura bastante. Se aparecer aviso de cota na Vercel, apague fotos de itens antigos pelo painel.

## 5. Testar no computador (para quem programa)

```bash
npm install
npm run dev      # site em http://localhost:3000 e painel em /admin
npm test         # testes da API
```

No computador, a senha do painel é `robotica` e os dados ficam na pasta `.data/` (só para testes, nunca vai para o site publicado).

## 6. Como o projeto é organizado

```
index.html, sobre.html, projetos.html, agenda.html, contato.html   páginas públicas
css/style.css, js/main.js                                           visual e comportamento do site
admin/                                                              painel (HTML, CSS e JS)
api/                                                                funções do servidor (Vercel)
  content.js    entrega o conteúdo público
  auth.js       login e logout
  items.js      cria, edita e exclui projetos, eventos e novidades
  config.js     salva as configurações
  upload.js     recebe as fotos
lib/                                                                código compartilhado (validação, login, armazenamento)
tests/                                                              testes automáticos
```

Segurança em resumo: senha só no servidor (variável de ambiente); sessão em cookie assinado (`HttpOnly`, `SameSite=Strict`, 12 horas); pedidos que alteram dados são recusados se vierem de outro site; upload só aceita JPG/PNG/WebP de verdade (confere o conteúdo do arquivo, não só o nome) com limite de 4 MB; todo texto é validado no servidor e escapado ao aparecer no site.

## Problemas comuns

- **“Falta configurar o painel”**: falta `ADMIN_PASSWORD`, ou faltou o Redeploy depois de criá-la.
- **“O armazenamento ainda não foi conectado”**: crie o Blob em Storage e conecte ao projeto, depois faça Redeploy.
- **“Sua sessão expirou”**: entre de novo (a sessão dura 12 horas).
- **A foto não sobe**: use JPG, PNG ou WebP. Fotos HEIC do iPhone funcionam no Safari; em outros navegadores, converta para JPG antes.
- **A mudança não aparece no site**: espere 1 minuto e recarregue com Ctrl+F5.
