# Attribution des données

Les bornes de paiement sur rue proviennent de l’**Agence de mobilité durable**. La carte reprend les emplacements des bornes actives situées dans le secteur de l’atlas. Les panneaux, les feux, les rues piétonnes, les arceaux, le mobilier de parc et le jeu historique des collisions proviennent des données ouvertes de la Ville de Montréal. Les collisions géolocalisées de 2021 sont regroupées par maille de 500 m. [Agence de mobilité durable](https://donnees.montreal.ca/dataset/stationnements-municipaux-tarifes-sur-rue-et-hors-rue) · [Fiches et ressources municipales](cities/montreal/DATA_SOURCES.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr)

Les observations de navires proviennent d’Open Waters AIS. Le serveur interroge le secteur montréalais du Saint-Laurent toutes les minutes et conserve à l’affichage les relevés commerciaux de moins de dix minutes. L’accès personnel est offert pour les projets admissibles selon les conditions du fournisseur. [Open Waters AIS](https://openwaters.io/ais/) · [Conditions d’utilisation des forfaits](https://openwaters.io/ais/pricing/)

Les parcours directionnels et les points d’accostage des navettes 2026 proviennent de l’Autorité régionale de transport métropolitain. La couche réunit les deux GeoJSON, abrège les attributs pour la carte et écarte une géométrie vide. [ARTM, réseaux de transport en commun](https://donnees.artm.quebec/catalogue/dataset/reseaux-de-transport-en-commun-artm) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Les observations de vols commerciaux proviennent du réseau adsb.lol. Le serveur filtre les indicatifs de compagnies aériennes, les positions périmées et les appareils privés. Cette couche dérivée reste offerte sous ODbL. [Attribution, licence et quota](https://www.adsb.lol/docs/open-data/api/)

Les parcours et les stations de métro sont extraits du GTFS de la Société de transport de Montréal. Le projet conserve les variantes des parcours et rassemble les quais d’une station. [Fiche STM et licence CC BY 4.0](https://donnees.artm.quebec/catalogue/dataset/stm-horaires-planifies-et-trajets-des-bus-et-du-metro)

Les lignes hydrographiques couvertes dans `cities/montreal/static/views/hydro.geojson` proviennent des contributeurs OpenStreetMap. Cet extrait ODbL est découpé aux limites municipales et simplifié. [Extrait régional BBBike](https://download.bbbike.org/osm/bbbike/Montreal/) · [Licence ODbL et attribution](https://www.openstreetmap.org/copyright)

Les photos des façades et des toits ainsi que leur géométrie proviennent des quatre relevés CityGML texturés de la **Ville de Montréal**. Le projet triangule et reprojette les surfaces, redimensionne les images et les découpe pour l’affichage. Les liens vers chaque ZIP original figurent dans `atlas/photo-surveys.json`. [2009](https://donnees.montreal.ca/dataset/maquette-numerique-batiments-citygml-lod2-avec-textures) · [2013](https://donnees.montreal.ca/dataset/maquette-numerique-plateau-mont-royal-batiments-lod2-avec-textures) · [2016](https://donnees.montreal.ca/dataset/batiment-3d-2016-maquette-citygml-lod2-avec-textures2) · [2020](https://donnees.montreal.ca/dataset/batiments-3d-2020-maquette-lod2-avec-textures) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr)

La couverture Internet provient des Données nationales sur les services à large bande d’ISDE. La carte regroupe les technologies filaires par hexagone et découpe les tronçons routiers de la Carte nationale aux limites de l’agglomération. Elle conserve la desserte fibre et câble déclarée pour ces tronçons. [Fiche fédérale](https://open.canada.ca/data/fr/dataset/00a331db-121b-445d-b119-35dbbe3eedd9) · [Licence du gouvernement ouvert – Canada](https://ouvert.canada.ca/fr/licence-du-gouvernement-ouvert-canada)

Le fond local de l’agglomération dans `atlas/base/` provient des contributeurs OpenStreetMap, via OpenFreeMap et OpenMapTiles. L’extrait garde la licence ODbL et son attribution dans la carte. Les glyphes Noto Sans sont distribués sous la SIL Open Font License. [OpenStreetMap](https://www.openstreetmap.org/copyright) · [OpenFreeMap](https://openfreemap.org/) · [OpenMapTiles](https://openmaptiles.org/) · [Licence des glyphes](cities/montreal/static/glyphs/OFL.txt)

Les couches vectorielles de l’atlas comprennent des données de la Ville de Montréal, du gouvernement du Québec et du gouvernement du Canada. Les transformations comprennent la reprojection en WGS84, la simplification, le découpage en tuiles et, pour certaines archives, l’agrégation géographique ou temporelle. Les volumes municipaux dérivent des altitudes et surfaces du CityGML 2020. Chaque fiche précise le fournisseur, la licence et la ressource d’origine. [Catalogue et attributions par jeu](cities/montreal/DATA_SOURCES.md)

Les observations régionales proviennent notamment d’Environnement et Changement climatique Canada et de ses partenaires, de Pêches et Océans Canada, de Ressources naturelles Canada et du Réseau de surveillance de la qualité de l’air de Montréal. Les fournisseurs conservent leurs droits sur leurs données.

| Données | Attribution et transformations | Licence |
|---|---|---|
| Extrait de Ville-Marie | © les contributeurs OpenStreetMap. Sélection des empreintes, parties de bâtiments, voies et espaces verts, estimation de hauteurs et conversion JSON par Montréal vivant. Le fichier dérivé `cities/montreal/static/ville-marie.json` est redistribué sous ODbL. | [ODbL 1.0](https://www.openstreetmap.org/copyright) |
| Stations et disponibilités | BIXI Montréal. Sélection des stations du secteur et jointure des flux d’emplacement et d’état. | [Fiche du jeu de données](https://www.donneesquebec.ca/recherche/dataset/vmtl-bixi-etat-des-stations) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr) |
| Entraves et travaux en cours | Ville de Montréal. Filtrage géographique et temporel des permis d’occupation. | [Fiche municipale](https://www.donneesquebec.ca/recherche/dataset/vmtl-info-travaux) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr) |
| Positions des autobus | Société de transport de Montréal. Décodage des positions GTFS-RT et sélection des relevés récents dans le secteur. | [Fiche STM](https://donnees.artm.quebec/catalogue/dataset/stm-bus-temps-reel-gtfs-realtime) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.fr) |

Les observations météorologiques proviennent d’Environnement et Changement climatique Canada. [Licence des services de données ECCC](https://eccc-msc.github.io/open-data/licence/readme_en/)

Le code dérivé de Living Boston conserve sa [licence MIT](LICENSE).
