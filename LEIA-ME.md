# Site da Robótica – EE José Bonifácio

Site do Projeto de Robótica da Escola Estadual José Bonifácio (Poço Fundo/MG), com painel para cadastrar projetos, eventos, novidades e fotos sem mexer em código.

**Quem vai cuidar do site:** leia o [GUIA-DO-PAINEL.md](GUIA-DO-PAINEL.md). Ele explica a configuração inicial na Vercel (senha e armazenamento) e o uso do painel em `/admin`.

## Publicar na Vercel
1. Suba esta pasta para um repositório no GitHub e importe em vercel.com/new (Framework: "Other", sem build).
2. Siga a seção 1 do guia (criar o Blob e a senha `ADMIN_PASSWORD`) e faça um Redeploy.

## Acessibilidade
- Botões de tamanho da letra (A− e A+) e **alto contraste** em azul-escuro e verde-claro, que cansa menos a vista que preto e amarelo.
- Tradutor de **Libras** VLibras (governo federal) ativo em todas as páginas. Para desligar: `LIBRAS = false` no começo de `js/main.js`.
- Cartões de projetos, eventos e novidades abrem uma janela com os detalhes completos; navegação por teclado funciona.

## Identidade visual
Azul-escuro (`#0c2340`) e o verde da cerca da fachada da escola (`#4f8a3a`). As cores ficam no começo de `css/style.css` e de `admin/admin.css`. O logo pode ser trocado no painel (Configurações); sem logo, aparece o robô padrão (`img/logo.svg`).

## Mapa e endereço
O mapa abre com o pino da escola no centro. O endereço e a busca do mapa são editados no painel (Configurações). As fontes consultadas divergem no número da rua (124 ou 160): confirme com a direção.
