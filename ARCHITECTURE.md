# Architecture — Hexa Dominion

## Intention

Jeu de stratégie au tour par tour conçu d'abord pour un écran mobile en mode portrait. Une partie dure environ cinq à dix minutes et reste entièrement locale, sans compte ni serveur.

## Boucle de jeu

1. Sélectionner un territoire bleu.
2. Attaquer une case voisine, recruter ou fortifier.
3. Dépenser les points de commandement disponibles.
4. Terminer le tour et laisser agir les deux factions adverses.
5. Gagner en faisant tomber les deux capitales ennemies; perdre si la capitale bleue est capturée.

## Modules

- `src/core/Game.js` : état de partie, règles, économie et orchestration des tours.
- `src/data/map.js` : carte axiale, biomes, factions et configuration initiale.
- `src/systems/combat.js` : estimation et résolution des combats.
- `src/systems/ai.js` : décisions des factions adverses.
- `src/render/Renderer.js` : rendu Canvas, assets, hit-testing et VFX.
- `src/ui/UI.js` : HUD, panneau d'actions, tutoriel et fenêtres de fin.
- `src/utils/assets.js` : chargeur centralisé sans fallback final.
- `src/utils/random.js` : générateur pseudo-aléatoire reproductible.

Le Canvas ne dessine que les surcouches tactiques, les particules et les badges. Les terrains, unités, bâtiments et éléments d'interface reconnaissables proviennent des packs documentés dans `asset-manifest.json`.
