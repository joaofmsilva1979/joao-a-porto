// Réseau d'abord : chaque mise en ligne arrive tout de suite ; le cache ne sert que hors connexion
const CACHE = 'jeu-joao-v31';
const FILES = ['./', './index.html', './manifest.webmanifest', './assets/joao.png', './assets/decor-porto.jpg',
  './assets/sardinha.png',
  './assets/voix/alho.m4a', './assets/voix/bacalhau.m4a', './assets/voix/bifana.m4a', './assets/voix/francesinha.m4a',
  './assets/voix/gaivota.m4a', './assets/voix/galo.m4a', './assets/voix/homem-sardinha.m4a', './assets/voix/leitao.m4a',
  './assets/voix/mort.m4a', './assets/voix/sardinha.m4a', './assets/voix/touro.m4a',
  './assets/foule/applaudit_01.png',
  './assets/foule/baille_01.png',
  './assets/foule/baille_02.png',
  './assets/foule/baille_03.png',
  './assets/foule/baille_04.png',
  './assets/foule/baille_05.png',
  './assets/foule/baille_06.png',
  './assets/foule/bras_ouverts_01.png',
  './assets/foule/cafe_01.png',
  './assets/foule/cafe_02.png',
  './assets/foule/cafe_03.png',
  './assets/foule/cafe_04.png',
  './assets/foule/cafe_05.png',
  './assets/foule/cafe_06.png',
  './assets/foule/court_01.png',
  './assets/foule/eureka_01.png',
  './assets/foule/facepalm_01.png',
  './assets/foule/guitare_01.png',
  './assets/foule/guitare_02.png',
  './assets/foule/guitare_03.png',
  './assets/foule/guitare_04.png',
  './assets/foule/guitare_05.png',
  './assets/foule/guitare_06.png',
  './assets/foule/hausse_epaules_01.png',
  './assets/foule/marche_01.png',
  './assets/foule/marche_02.png',
  './assets/foule/marche_03.png',
  './assets/foule/marche_04.png',
  './assets/foule/marche_05.png',
  './assets/foule/marche_06.png',
  './assets/foule/marche_dos_01.png',
  './assets/foule/marche_dos_02.png',
  './assets/foule/marche_face_01.png',
  './assets/foule/marche_face_02.png',
  './assets/foule/micro_01.png',
  './assets/foule/micro_02.png',
  './assets/foule/micro_03.png',
  './assets/foule/micro_04.png',
  './assets/foule/micro_05.png',
  './assets/foule/micro_06.png',
  './assets/foule/montre_droite_01.png',
  './assets/foule/pancarte_01.png',
  './assets/foule/pouce_01.png',
  './assets/foule/presente_01.png',
  './assets/foule/rit_01.png',
  './assets/foule/rit_02.png',
  './assets/foule/saute_surpris_01.png',
  './assets/foule/selfie_01.png',
  './assets/foule/selfie_02.png',
  './assets/foule/selfie_03.png',
  './assets/foule/selfie_04.png',
  './assets/foule/selfie_05.png',
  './assets/foule/selfie_06.png',
  './assets/foule/telephone_lit_01.png',
  './assets/foule/telephone_regarde_01.png',
  './assets/foule/tete_01.png',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  // seul le jeu lui-même est mis en cache : le classement (autre site) doit toujours être relu en ligne
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
