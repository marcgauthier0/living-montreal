# Montréal vivant

Une carte 3D de l’agglomération de Montréal, de Sainte-Anne-de-Bellevue à Pointe-aux-Trembles. Choisissez un des **19 arrondissements ou 15 villes liées**, activez une couche et cliquez sur un élément pour consulter sa fiche.

![Carte interactive de l’agglomération avec les stations BIXI regroupées](docs/media/montreal.png)

## Lancer la carte

Avec Node.js 22.12 ou plus récent, exécutez les commandes suivantes.

```sh
git clone https://github.com/marcgauthier0/living-montreal.git
cd living-montreal
npm ci
npm run build
npm start
```

Ouvrez [Montréal vivant](http://localhost:8787). Le fond, les bâtiments et les couches d’archives sont livrés dans le dépôt. Les observations récentes nécessitent une connexion aux fournisseurs. Sur téléphone, le bouton **Couches** ouvre le panneau.

## Explorer les données

| Sur la carte | Ce que représente la couche |
|---|---|
| Bâtiments et rues | Les 904 tuiles OpenStreetMap couvrent l’agglomération. Les bâtiments apparaissent au zoom de quartier. Le bouton **Centre-ville en 3D** incline la carte autour de la Place Ville Marie. |
| Géométrie municipale | 237 810 empreintes de toits du relevé 2016 et 48 057 tronçons de la géobase. Pour Ville-Marie, Outremont et Côte-des-Neiges–Notre-Dame-de-Grâce, 29 390 volumes simplifiés reprennent les hauteurs des 42 tuiles CityGML de 2020. |
| Mobilité | BIXI indique les vélos et les bornes disponibles. Les permis municipaux indiquent la période autorisée. Les chantiers du Québec et les conditions hivernales se chargent sur demande. Les autobus STM nécessitent une clé serveur. |
| Environnement | Température et station ECCC, radar des précipitations, mesures de qualité de l’air, niveau du fleuve à la Jetée nº 1, hydrométrie et séismes récents. Un flux peut renvoyer zéro observation locale. |
| Archives et inventaires | Les pistes cyclables, les comptages, les temps de parcours, les arbres, la canopée, les parcs, l’art public et les installations sont consultables par emplacement. Les appels 311 et les interventions historiques sont regroupés par maille. |

Les compteurs du panneau indiquent les éléments disponibles dans chaque couche. Pour repérer un bâtiment, rapprochez-vous avec la molette ou le bouton **+**. Sur ordinateur, glissez pour déplacer la carte et utilisez le clic droit en glissant pour l’incliner. Cliquez sur un groupe de stations pour le déplier.

Le bouton **Façades et toits en photo · Ville-Marie** ouvre un secteur du centre-ville où 91 textures municipales de 2020 habillent les surfaces 3D. La tuile VM04 contient les images JPEG et les coordonnées de chaque surface. [Source des photos et licence CC BY 4.0](https://www.donneesquebec.ca/recherche/dataset/vmtl-batiments-3d-2020-maquette-lod2-avec-textures)

![Façades et toits photographiés de Ville-Marie dans la carte 3D](docs/media/ville-marie-textures.png)

Dans **Réseaux et services publics**, explorez les grandes lignes électriques aériennes, les réseaux d’eau associés aux tronçons de rue et la couverture Internet par fibre, câble et DSL. Les polygones Internet décrivent les technologies déclarées dans le secteur. [Données nationales sur les services à large bande](https://open.canada.ca/data/fr/dataset/00a331db-121b-445d-b119-35dbbe3eedd9)

Le [catalogue des 61 sources](DATA_SOURCES.md) donne les liens officiels, les licences, les dates de vérification et la couverture propre à chaque jeu. Les flux à accès limité disposent d’une fiche dans le panneau.

## Développement

- `npm run dev` lance la vue sur [localhost:5173](http://localhost:5173) et son serveur de données sur le port 8787.
- `npm test` vérifie notamment les limites administratives, les tuiles de bâtiments et le décodage des autobus. `npm run build` vérifie les types puis compile la carte.
- Pour activer la STM, copiez `.env.example` vers `.env`, renseignez `STM_API_KEY` et redémarrez le serveur. [Accès développeurs STM](https://donnees.artm.quebec/catalogue/dataset/stm-bus-temps-reel-gtfs-realtime)
- `npm run registry` régénère le catalogue. La reconstruction des archives géographiques est décrite dans [l’architecture](ARCHITECTURE.md).

Ce projet est un fork de [Living Boston](https://github.com/RealMithrandir/living-boston). [Déploiement](docs/DEPLOY.md) · [Attribution des données](DATA_LICENSES.md) · [Licence du code](LICENSE)
