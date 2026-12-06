import { rota, enviar, consulta } from '../lib/http.js';
import { lerConteudo } from '../lib/storage.js';

// Conteúdo público do site (projetos, eventos, novidades e configurações de contato).
export default rota(['GET'], async (req, res) => {
  const { dados } = await lerConteudo();
  const fresco = consulta(req).has('fresco');
  enviar(res, 200, dados, {
    // O painel pede "fresco" para ver sempre o dado mais novo; o site público usa cache curto.
    'Cache-Control': fresco ? 'no-store' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=300'
  });
});
