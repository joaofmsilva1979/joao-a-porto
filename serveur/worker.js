// Classement commun de « João à Porto » (Cloudflare Worker + base D1 porto-classement)
// GET  /scores            → top 10, un meilleur score par pseudo
// GET  /scores?pseudo=X   → en plus, le meilleur score et le rang de ce pseudo
// POST /scores            → { pseudo, score, bosses, duree_s } ; contrôles anti-triche ci-dessous

const ORIGINES = ['https://joaofmsilva1979.github.io', 'http://127.0.0.1:8137', 'http://localhost:8137'];
// Robot parfait (tout attrapé, chaque bête chassée, chaque sardine géante battue dès son entrée), 2026-12-13 :
// 20 parties de 10 min → 2,79 points/s au plus ; 5 parties d'1 h → 3,48 points/s en moyenne, 4,07 au pic sur 60 s.
// Plafond = 3,8 (rythme à vitesse maximale) × 1,3 de marge, arrondi.
const MAX_POINTS_PAR_SECONDE = 5;
// Sardines géantes : la 1re battue à 65 s au plus tôt, puis une toutes les 94 s environ (39 en 1 h).
// Borne avec marge : 1 + (durée − 55) / 85.
const bossesMax = duree => (duree < 55 ? 0 : 1 + Math.floor((duree - 55) / 85));
const DUREE_MIN_S = 5;
const DUREE_MAX_S = 6 * 3600;
const ATTENTE_ENTRE_ENVOIS_S = 20;
const MOTS_REFUSES = [
  // français (liste de Super Colette Bros.)
  'con', 'conne', 'connard', 'connasse', 'pute', 'salope', 'encule', 'merde', 'bite', 'nique', 'fdp', 'pd', 'nazi', 'hitler', 'batard', 'couille',
  // portugais : le jeu dit « caralho » et « foda-se », mais pas dans un pseudo public
  'caralho', 'foda', 'fodase', 'puta', 'cona', 'merda', 'cabrao', 'paneleiro', 'piroca', 'porra',
  // anglais
  'fuck', 'shit', 'cunt', 'bitch', 'dick', 'nigger', 'nigga', 'whore', 'fag',
];

function entetes(origine) {
  const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'Origin' };
  if (ORIGINES.includes(origine)) {
    h['access-control-allow-origin'] = origine;
    h['access-control-allow-methods'] = 'GET, POST, OPTIONS';
    h['access-control-allow-headers'] = 'content-type';
  }
  return h;
}
const reponse = (corps, statut, origine) => new Response(JSON.stringify(corps), { status: statut, headers: entetes(origine) });

function pseudoValide(p) {
  if (typeof p !== 'string') return null;
  const propre = p.trim().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{N} _-]{2,12}$/u.test(propre)) return null;
  // comparaison sans accents ni séparateurs, pour attraper « m-e-r-d-a » ou « cabrão »
  const plat = propre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const mots = plat.split(/[ _-]+/), colle = plat.replace(/[ _-]+/g, '');
  for (const m of MOTS_REFUSES) {
    if (mots.includes(m)) return null;
    if (m.length >= 4 && colle.includes(m)) return null;
  }
  return propre;
}

async function empreinte(ip, sel) {
  const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sel + '|' + ip));
  return [...new Uint8Array(octets)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function top(env, pseudo) {
  const { results } = await env.DB.prepare(
    'SELECT pseudo, MAX(score) AS score, bosses, cree_le FROM scores GROUP BY pseudo ORDER BY score DESC, cree_le ASC LIMIT 10'
  ).all();
  const corps = { top: results };
  if (pseudo) {
    const moi = await env.DB.prepare('SELECT MAX(score) AS score FROM scores WHERE pseudo = ?').bind(pseudo).first();
    if (moi && moi.score !== null) {
      const devant = await env.DB.prepare(
        'SELECT COUNT(*) AS n FROM (SELECT pseudo, MAX(score) AS s FROM scores GROUP BY pseudo) WHERE s > ?'
      ).bind(moi.score).first();
      corps.moi = { pseudo, score: moi.score, rang: devant.n + 1 };
    }
  }
  return corps;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origine = req.headers.get('origin') || '';
    if (url.pathname !== '/scores') return reponse({ erreur: 'introuvable' }, 404, origine);
    if (origine && !ORIGINES.includes(origine)) return reponse({ erreur: 'origine refusée' }, 403, origine);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: entetes(origine) });

    if (req.method === 'GET') {
      const p = url.searchParams.get('pseudo');
      return reponse(await top(env, p ? pseudoValide(p) : null), 200, origine);
    }

    if (req.method === 'POST') {
      // l'envoi ne vient que du jeu : sans origine (script, curl), il est refusé
      if (!origine) return reponse({ erreur: 'origine manquante' }, 403, origine);
      let d;
      try { d = await req.json(); } catch { return reponse({ erreur: 'JSON invalide' }, 400, origine); }
      const pseudo = pseudoValide(d.pseudo);
      if (!pseudo) return reponse({ erreur: 'pseudo refusé' }, 400, origine);
      const { score, bosses, duree_s: duree } = d;
      if (!Number.isInteger(score) || score <= 0) return reponse({ erreur: 'score invalide' }, 400, origine);
      if (!Number.isInteger(bosses) || bosses < 0) return reponse({ erreur: 'boss invalides' }, 400, origine);
      if (!Number.isInteger(duree) || duree < DUREE_MIN_S || duree > DUREE_MAX_S) return reponse({ erreur: 'durée invalide' }, 400, origine);
      if (bosses > bossesMax(duree)) return reponse({ erreur: 'trop de boss pour cette durée' }, 400, origine);
      if (score / duree > MAX_POINTS_PAR_SECONDE) return reponse({ erreur: 'score trop rapide' }, 400, origine);
      if (!env.SEL) return reponse({ erreur: 'serveur mal configuré' }, 500, origine);

      const emp = await empreinte(req.headers.get('cf-connecting-ip') || 'inconnue', env.SEL);
      const recent = await env.DB.prepare(
        `SELECT COUNT(*) AS n FROM scores WHERE empreinte = ? AND cree_le > datetime('now', '-${ATTENTE_ENTRE_ENVOIS_S} seconds')`
      ).bind(emp).first();
      if (recent.n > 0) return reponse({ erreur: 'trop d\'envois, réessaie dans un instant' }, 429, origine);

      await env.DB.prepare('INSERT INTO scores (pseudo, score, bosses, duree_s, empreinte) VALUES (?, ?, ?, ?, ?)')
        .bind(pseudo, score, bosses, duree, emp).run();
      return reponse(await top(env, pseudo), 201, origine);
    }
    return reponse({ erreur: 'méthode refusée' }, 405, origine);
  },
};
