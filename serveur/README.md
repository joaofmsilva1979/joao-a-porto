# Classement commun — service Cloudflare

Adresse : https://porto-classement.joaofmsilva1979.workers.dev/scores
Compte : Cloudflare de João (offre gratuite), le même que Super Colette Bros., mais un Worker et une base à part.
Base D1 `porto-classement`, région Europe de l'Ouest. Les scores de Colette (`colette-classement`) ne s'y mélangent jamais.

## Ce qui est gardé
Pseudo, score, sardines géantes battues, durée de la partie, date, et une empreinte de l'adresse IP (SHA-256 salé, 24 caractères) qui sert seulement à limiter les envois. Jamais l'adresse IP elle-même, ni e-mail, ni compte.

## Règles (worker.js)
- Envoi accepté seulement depuis le jeu (joaofmsilva1979.github.io, ou localhost:8137 en test).
- Au plus 5 points par seconde de jeu en moyenne. Mesure du 2026-12-13 avec un robot parfait : 2,79 au plus sur 10 min, 3,48 sur 1 h.
- Au plus 1 + (durée − 55 s) / 85 sardines géantes battues. Mesure : la 1re à 65 s au plus tôt, puis une toutes les 94 s.
- Au moins 5 s de jeu. Mode « Boss direct » jamais envoyé.
- Un envoi toutes les 20 s par appareil.
- Pseudo : 2 à 12 lettres, chiffres, espaces, tirets ; liste de mots refusés (français, portugais, anglais).

## Secret
Le sel des empreintes est un secret Cloudflare propre à ce Worker, jamais dans le dépôt :

    openssl rand -hex 32 | npx wrangler secret put SEL

## Commandes (depuis ce dossier, après `npx wrangler login`)
Déployer après une modification :

    npx wrangler deploy

Voir les 20 meilleurs scores :

    npx wrangler d1 execute porto-classement --remote --command "SELECT id, pseudo, score, bosses, duree_s, cree_le FROM scores ORDER BY score DESC LIMIT 20"

Effacer un score (remplacer 12 par son id) :

    npx wrangler d1 execute porto-classement --remote --command "DELETE FROM scores WHERE id = 12"

Effacer tous les scores d'un pseudo :

    npx wrangler d1 execute porto-classement --remote --command "DELETE FROM scores WHERE pseudo = 'Pseudo'"

## Tester en local
    printf 'SEL=sel-de-test-local\n' > .dev.vars
    npx wrangler d1 execute porto-classement --local --file schema.sql
    npx wrangler dev --local --port 8787 --ip 127.0.0.1

puis ouvrir le jeu avec `?classement=http://127.0.0.1:8787/scores`.
