# Architecture de Montréal vivant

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

Pour reconstruire la vue photo, ouvrez l’archive municipale **Ville-Marie GML 01–06** et conservez le fichier intérieur `VM04_2020_GML.zip`. Lancez `python tools/bake/photo-block.py chemin/VM04_2020_GML.zip`. Le script triangule les surfaces CityGML avec leurs coordonnées UV et intègre les JPEG redimensionnés au modèle glTF local. La carte charge ce modèle quand on active le bouton photo. [Archive source de Ville-Marie](https://donnees.montreal.ca/dataset/79029901-8e40-4f7b-8aca-a2f10abde023/resource/7bff216d-bf3f-4c90-8677-2aceca08a360/download/vm_2020_gml_01_06.zip)
