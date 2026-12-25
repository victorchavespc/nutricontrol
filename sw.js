// Guarda o aplicativo inteiro no aparelho para abrir sem internet.
//
// IMPORTANTE: mudou qualquer arquivo do aplicativo? Aumente a VERSAO aqui e em
// js/versao.js. Sem isso, quem já instalou continua com os arquivos antigos.
// Arquivo novo precisa entrar na lista ARQUIVOS.

const VERSAO = '1.0.0';
const PREFIXO = 'nutricontrol-';
const CACHE = PREFIXO + VERSAO;

const ARQUIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/estilo.css',
  './icones/apple-touch-icon.png',
  './icones/icone-192.png',
  './icones/icone-512.png',
  './icones/icone-mascara-512.png',
  './js/app.js',
  './js/backup.js',
  './js/calculo.js',
  './js/constantes.js',
  './js/dados.js',
  './js/exemplo.js',
  './js/formatos.js',
  './js/grafico.js',
  './js/resumo.js',
  './js/ui.js',
  './js/versao.js',
  './js/telas/cadastros.js',
  './js/telas/comum.js',
  './js/telas/inicio.js',
  './js/telas/lancamento.js',
  './js/telas/mais.js',
  './js/telas/movimentacao.js',
  './js/telas/painel.js',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE).then((cache) =>
      // "reload" ignora o cache do navegador, que poderia devolver arquivo velho.
      cache.addAll(ARQUIVOS.map((arquivo) => new Request(arquivo, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      // O endereço github.io é dividido com outros projetos: só apaga os caches deste.
      const nomes = await caches.keys();
      await Promise.all(nomes.filter((n) => n.startsWith(PREFIXO) && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (evento) => {
  if (evento.data === 'ATIVAR_VERSAO_NOVA') self.skipWaiting();
});

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  evento.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const guardado = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
      return guardado ?? fetch(request);
    })(),
  );
});
