# Architecture de Montréal vivant

Le dossier `cities/montreal/` rassemble la fiche de présentation, les adaptateurs, le registre, le catalogue généré et la recette de construction locale. Le chargeur et le validateur de `shared/city.ts` proviennent de [Living Boston, révision 6fc969f](https://github.com/RealMithrandir/living-boston/commit/6fc969f). Cette édition utilise la carte MapLibre et les archives CityGML de Montréal. Vite reprend le titre, la description et le crédit de la fiche dans le HTML initial pour les aperçus de liens.

Les segments Internet proviennent du service de la Carte nationale d’ISDE. La recette récupère les vues régionales, subdivise les vues trop denses, dédoublonne les identifiants et découpe les lignes aux limites municipales. Les codes de technologie de détail 10 et 2 désignent respectivement la fibre et le câble. Les menus filtrent les deux propriétés conservées dans les tuiles. [Description des données d’ISDE](https://ised-isde.canada.ca/site/acces-internet-haute-vitesse-canada/fr/internet-haute-vitesse-pour-tous-les-canadiens/fonds-pour-la-large-bande-universelle/information-sur-les-donnees-nationales-de-linternet-haute-vitesse)

MapLibre GL JS affiche le fond OpenStreetMap, les bâtiments extrudés et les couches superposables. Les limites administratives de la Ville fournissent le sélecteur de territoires et le masque géographique pour BIXI, les permis et la STM. Le panneau associe chaque couche au registre, à son fournisseur et à sa fiche.

| Route | Fonction |
|---|---|
| `/atlas/{source}/{z}/{x}/{y}.pbf` | Tuiles vectorielles compressées, lues dans les archives SQLite de `atlas/`. Une tuile sans objet renvoie HTTP 204. |
| `/api/atlas` | Identifiants des archives, niveaux de zoom, dates d’extraction et décomptes. |
| `/api/sources` | Registre des sources et état des adaptateurs. |
| `/api/snapshot` et `/api/stream` | État courant et mises à jour de BIXI, des permis, de la STM et de la météo. |
| `/api/layers/{id}` | Couche GeoJSON régionale chargée à la demande. Le serveur mutualise les requêtes pendant cinq minutes. |

Le navigateur demande les images radar directement au WMS GeoMet d’ECCC. Il charge les tuiles vectorielles et les caractères cartographiques sur le serveur local. Les hauteurs OpenStreetMap sont des hauteurs de rendu. La couche municipale emploie la différence entre les altitudes extrêmes du bâtiment CityGML et extrude une empreinte simplifiée.

## Reconstruire les tuiles

Les archives livrées permettent un démarrage immédiat. Pour refaire une extraction, installez les dépendances npm et Python et prévoyez plusieurs gigaoctets pour les ressources brutes. Depuis la racine du projet, dans un environnement Python 3.11 ou ultérieur, lancez les commandes dans cet ordre.

```sh
python -m pip install -r tools/bake/requirements-atlas.txt
npm run bake
```

Le script télécharge les ressources décrites dans le registre, normalise les géométries en WGS84, extrait les bâtiments CityGML, écrit les tuiles et prépare le fond OpenFreeMap. Les fichiers sources utilisés pour ce calcul restent dans `.geo/atlas/`. Pour renouveler un jeu déjà en cache, utilisez un nouveau répertoire de travail. La commande `node tools/bake/basemap.mjs` reprend la version OpenFreeMap consignée dans `atlas/base/source.json`. Une reconstruction avec une nouvelle édition du fond se fait dans un répertoire `atlas/base` vierge.

Les millésimes et les agrégations sont propres aux jeux de données. Le manifeste compte des objets rendus, parmi lesquels des points, des polygones, des tronçons et des mailles. [Catalogue des sources](DATA_SOURCES.md)

## Archives photographiques

Le curseur sélectionne un relevé municipal et affiche sa couverture en vue d’ensemble. À partir du zoom 15,5, le navigateur charge les fragments proches du centre de la vue. Il libère les modèles sortis de la vue et masque les volumes de fond situés dans l’emprise des surfaces chargées.

`/api/photo-surveys` fournit les années, les sources, les emprises et les plages d’octets. Chaque fichier .pack contient une suite de modèles GLB compressés individuellement en gzip. Le serveur extrait le fragment demandé depuis le disque ou par requête HTTP Range à la publication GitHub, puis vérifie son empreinte avant de le servir. Pour une installation hors ligne, téléchargez les fichiers .pack de la publication dans un dossier et définissez `PHOTO_PACK_DIR` sur ce dossier avant de lancer le serveur.

Pour reconstruire les archives, installez les dépendances Python ci-dessus et choisissez un dossier de cache assez grand pour les ZIP municipaux et les fichiers temporaires. Les commandes suivantes partent de la racine du dépôt.

```sh
node tools/bake/survey-download.mjs .geo/photo-atlas/raw
python tools/bake/survey-tiles.py .geo/photo-atlas/raw --workers 4
python tools/bake/survey-index.py .geo/photo-atlas/raw
```

Le convertisseur conserve les associations entre images et coordonnées UV, triangule les surfaces et redimensionne les images pour le navigateur. Certaines faces des fichiers sources contiennent des coordonnées de texture indéfinies et sont ignorées. Les modèles sont regroupés en cellules de 160 m et découpés en fragments. Les fichiers .pack locaux se trouvent dans `.geo/photo-atlas/packs/`. L’index vérifie chaque GLB et consigne les empreintes SHA-256 des fragments et des archives. Le mainteneur peut publier les fichiers dans la version GitHub préparée à cet effet avec `node tools/bake/survey-upload.mjs`.

[Relevés municipaux et droits de réutilisation](DATA_LICENSES.md)

## Reconstruction des vues souterraines

Depuis la racine, lancez `python cities/montreal/bake/city_views.py gtfs_stm.zip Montreal.osm.pbf territoires.geojson` dans un environnement Python avec `osmium` et `shapely`. Les entrées sont le [GTFS de la STM](https://www.stm.info/sites/default/files/gtfs/gtfs_stm.zip), l’[extrait OpenStreetMap de Montréal](https://download.bbbike.org/osm/bbbike/Montreal/) et les [limites administratives](https://donnees.montreal.ca/dataset/polygones-arrondissements). Le programme écrit les deux GeoJSON servis localement dans `cities/montreal/static/views/`. Les axes de rue municipaux proviennent séparément de l’atlas `eau-voirie`.

Le métro animé utilise les arrêts, les variantes de parcours, les calendriers et les exceptions du GTFS. Pour renouveler le métro et son horaire, exécutez `python cities/montreal/bake/city_views.py gtfs_stm.zip` (bibliothèque standard), puis `npm run build` et redémarrez le serveur.
