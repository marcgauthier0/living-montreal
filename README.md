# Montréal vivant

Explorez en 3D le centre-ville de Montréal autour de la Place Ville Marie, du square Dorchester et de la gare Centrale. Sélectionnez une station BIXI pour connaître les disponibilités, ou un permis municipal pour consulter son emplacement et sa période autorisée.

Le [catalogue de 57 sources publiques](DATA_SOURCES.md) indique les couches affichées, les ressources à intégrer, les conditions d’accès et les vérifications réalisées.

![Vue du secteur de la Place Ville Marie avec stations BIXI et permis de travaux](docs/media/ville-marie.png)

## Lancer la maquette

Avec Node.js 22.12 ou plus récent et npm, depuis un terminal PowerShell, macOS ou Linux :

```sh
git clone https://github.com/marcgauthier0/living-montreal.git
cd living-montreal
npm ci
npm run build
npm start
```

Ouvrez [la maquette locale](http://localhost:8787). La géométrie est livrée avec le dépôt. Au premier démarrage, le serveur interroge BIXI et la Ville. Dans le navigateur, glissez pour tourner, faites un clic droit et glissez pour déplacer la vue, ou utilisez la molette pour zoomer. Les repères sont aussi accessibles dans la liste.

## Données affichées

| Couche | Ce que vous voyez |
|---|---|
| Bâtiments, rues et parcs | Extrait OpenStreetMap d’environ 1 km² dans Ville-Marie. Un bâtiment peut comprendre plusieurs volumes. Les hauteurs manquantes sont estimées à partir des étages ou fixées à 10 m. Le terrain est plat. |
| Météo régionale | Température observée par ECCC pour Montréal. Survolez-la pour consulter la station, les conditions et l’heure de mesure. |
| BIXI Montréal | Stations installées, vélos disponibles, bornes libres et heure du dernier relevé. Le serveur lit le flux chaque minute. |
| Permis de travaux | Emplacement, statut et période autorisée du permis. Les travaux peuvent suivre un horaire plus restreint à l’intérieur de cette période. |
| Autobus STM | Positions GPS et heure du relevé avec une clé développeur. Seuls les véhicules récemment signalés dans le secteur figurent sur la carte. |

Pour activer la STM, copiez `.env.example` vers `.env`, renseignez `STM_API_KEY` puis redémarrez le serveur. La clé reste côté serveur. [Accès développeurs STM](https://donnees.artm.quebec/catalogue/dataset/stm-bus-temps-reel-gtfs-realtime)

## Développement

- `npm run dev` lance le serveur et la vue avec rechargement automatique sur [localhost:5173](http://localhost:5173).
- `npm test` exécute les tests. `npm run build` vérifie les types et compile la vue.
- `npm run probe -- bixi` interroge un fournisseur et imprime des exemples. Remplacez `bixi` par `travaux` ou `stm` selon le flux.
- `npm run registry` régénère le [catalogue des données](DATA_SOURCES.md) depuis le [registre montréalais](registry/montreal.json).
- Avec Python 3, `python tools/bake/montreal.py` renouvelle l’extrait OSM. Un fichier local `.osm` peut aussi être fourni en argument.

Le serveur, le stockage SQLite, le décodeur GTFS-RT et le flux d’événements proviennent du projet [Living Boston](https://github.com/RealMithrandir/living-boston). Le pilote utilise Three.js dans le navigateur. Les tuiles municipales détaillées, Unreal Engine et les études de circulation font partie des [prochaines étapes](ROADMAP.md).

[Architecture](ARCHITECTURE.md) · [Déploiement](docs/DEPLOY.md) · [Attribution des données](DATA_LICENSES.md) · [Licence du code](LICENSE)
