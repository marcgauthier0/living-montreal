# Montréal vivant

[English](README.md)

Remontez le temps dans les rues de Montréal, puis explorez les réseaux d’eau, d’électricité et de télécommunication à partir des données publiques. Choisissez un des **19 arrondissements ou 15 villes liées** pour commencer.

Par [marcgauthier0](https://github.com/marcgauthier0). Basé sur [Living Boston](https://github.com/RealMithrandir/living-boston), de Philip Anderson. Montréal vivant figure dans le répertoire de [Living World](https://github.com/RealMithrandir/living-world/blob/main/cities/montreal.json).

![Le centre-ville et le Vieux-Port sur ordinateur, avec les lignes de métro en couleur, la barre d’outils et le fil Activité en ville](docs/media/montreal-interface-desktop.png)

## Lancer la carte

Avec Node.js 22.12 ou plus récent, exécutez les commandes suivantes.

```sh
git clone https://github.com/marcgauthier0/living-montreal.git
cd living-montreal
npm ci
npm run build
npm start
```

Ouvrez [Montréal vivant](http://localhost:8787). Le dépôt inclut le fond de carte et les tuiles vectorielles. Les photos historiques se chargent depuis la publication GitHub à mesure que vous explorez. Les observations récentes nécessitent une connexion aux fournisseurs. Sur téléphone, le bouton **Couches** ouvre le panneau.

## Regarder Montréal bouger

<img src="docs/media/montreal-interface-mobile.png" width="300" alt="Montréal vivant sur téléphone avec l’heure locale, la météo et le fil Activité en ville ouvert sur la carte">

[Ouvrir le Vieux-Port en plein écran](http://localhost:8787/?lang=fr&cinema=1#vue=harbour,-73.55030,45.50750,14.85,66,-46). L’heure de Montréal, la date et la dernière température disponible apparaissent en haut à gauche. **Couches** ouvre les filtres par-dessus la carte. **Secteurs et caméras** ouvre les lieux, les visites et les caméras enregistrées. La lune règle la lumière selon le soleil à Montréal, avec des aperçus de jour, du crépuscule et de nuit. L’icône d’historique ouvre les relevés photographiques.

Le fil **Activité en ville** affiche les fermetures de rue prévues, les entraves, les chantiers de Québec 511, les avis municipaux, les alertes météo et les relevés récents de qualité de l’air, en plus des observations BIXI et maritimes. Sélectionnez une entrée pour consulter sa source et son emplacement lorsqu’il est publié.

Sélectionnez une fermeture pour voir son tracé en rouge. Pour les permis, la carte retrouve la rue et les deux intersections dans la géobase municipale, puis vérifie la longueur publiée. Un point indique les fermetures dont le tronçon demeure incertain.

![La portion fermée de la rue Mousseau en rouge entre la rue Sherbrooke Est et la rue De Forbin-Janson, avec la fiche du permis municipal](docs/media/montreal-rue-mousseau.png)

Le relief utilise les altitudes Terrarium à l’échelle réelle. Les arbres occupent les positions de l’inventaire municipal. Leur taille et les matériaux des bâtiments sont illustratifs. Les ombres sont estimées à partir des hauteurs et de la position du soleil. Les vues photographiques historiques conservent leur référence de niveau. [Sources du relief](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) · [Arbres publics de Montréal](https://donnees.montreal.ca/dataset/arbres) · [Géobase municipale](https://donnees.montreal.ca/dataset/geobase)

Cliquez sur **Voir un navire** pour visiter un bateau commercial. La carte consulte Open Waters AIS chaque minute et retire les positions après dix minutes. Un cargo à quai peut rester sur place. La couche des navettes ARTM montre les deux directions de six lignes saisonnières et neuf points d’accostage pour 2026. La vue du Vieux-Port affiche aussi le dernier niveau disponible à la Jetée nº 1. [Open Waters AIS](https://openwaters.io/ais/) · [Réseau fluvial de l’ARTM](https://donnees.artm.quebec/catalogue/dataset/reseaux-de-transport-en-commun-artm)

En vue **Living**, la lumière suit le soleil de Montréal. Essayez **Crépuscule**, **Montréal de nuit** ou **Neige** dans les options de caméra. À l’échelle de la rue, vous pouvez activer les façades photographiées dans les secteurs couverts en 2020. Les filtres de mouvement permettent aussi d’afficher les traces observées ou d’ajouter des voitures simulées. [Comparaison avec Living Boston](docs/living-boston-montreal.md)

La carte s’ouvre en vue **Living** au-dessus du centre-ville. Les rames suivent les parcours, les arrêts et les horaires STM du jour à Montréal, incluant les exceptions de service. Les avions commerciaux et les autobus STM avec une clé utilisent les positions observées. Les points roses signalent une variation du nombre de vélos disponibles à une station BIXI.

Les positions d’avion sont relevées toutes les 210 secondes et expirent après quatre minutes. Cliquez sur une icône pour voir sa source. Quand l’horaire de métro arrive à échéance, la carte retire les rames estimées et continue d’afficher les observations disponibles. [Source des observations aériennes](https://www.adsb.lol/docs/open-data/api/) · [Horaires de la STM](https://donnees.artm.quebec/catalogue/dataset/stm-horaires-planifies-et-trajets-des-bus-et-du-metro)

## Explorer les données

[Voir la signalisation sur le Plateau](http://localhost:8787/?lang=fr#vue=living,-73.57920,45.52260,16.4,45,0). Les feux et les panneaux d’arrêt sont activés à l’ouverture. Zoomez au niveau 15 pour les octogones rouges. Les trois pastilles du pictogramme de feu indiquent un carrefour équipé. La Ville publie les emplacements et ne fournit pas la couleur du feu en direct. [Feux](https://donnees.montreal.ca/dataset/feux-tous) · [Panneaux](https://donnees.montreal.ca/dataset/panneaux-de-signalisation)

Dans **Couches → Signalisation et mobilier de rue**, activez les feux piétons ou sonores, les bornes de paiement sur rue, les arceaux à vélos ou le mobilier des grands parcs. Les inventaires historiques portent leur millésime ou la mention « archive ». Sous **Voirie et circulation**, la couche des collisions de 2021 colore les mailles de 500 m selon leur nombre. Cliquez sur une maille pour lire le total. [Bornes de paiement, Agence de mobilité durable](https://donnees.montreal.ca/dataset/stationnements-municipaux-tarifes-sur-rue-et-hors-rue) · [Collisions, Ville de Montréal](https://donnees.montreal.ca/dataset/collisions-routieres)

| Sur la carte | Ce que représente la couche |
|---|---|
| Bâtiments et rues | Les 904 tuiles OpenStreetMap couvrent l’agglomération. Les bâtiments apparaissent au zoom de quartier. Le bouton **Centre-ville en 3D** incline la carte autour de la Place Ville Marie. |
| Géométrie municipale | 237 810 empreintes de toits du relevé 2016 et 48 057 tronçons de la géobase. Pour Ville-Marie, Outremont et Côte-des-Neiges–Notre-Dame-de-Grâce, 29 390 volumes simplifiés reprennent les hauteurs des 42 tuiles CityGML de 2020. |
| Mobilité | BIXI indique les vélos et les bornes disponibles. Les permis municipaux indiquent la période autorisée. Les chantiers du Québec et les conditions hivernales se chargent sur demande. Les autobus STM nécessitent une clé serveur. |
| Environnement | Température et station ECCC, radar des précipitations, mesures de qualité de l’air, niveau du fleuve à la Jetée nº 1, hydrométrie et séismes récents. Un flux peut renvoyer zéro observation locale. |
| Archives et inventaires | Les pistes cyclables, les comptages, les temps de parcours, les arbres, la canopée, les parcs, l’art public et les installations sont consultables par emplacement. Les appels 311 et les interventions historiques sont regroupés par maille. |

Les compteurs du panneau indiquent les éléments disponibles dans chaque couche. Pour repérer un bâtiment, rapprochez-vous avec la molette ou le bouton **+**. Sur ordinateur, glissez pour déplacer la carte et utilisez le clic droit en glissant pour l’incliner. Cliquez sur un groupe de stations pour le déplier.

## Voir le métro et le sous-sol

Dans **Vue de la carte**, choisissez **Métro en rayons X**. Les quatre lignes de la STM restent visibles quand vous diminuez l’opacité des rues et des bâtiments. Cliquez sur une des 68 stations pour lire les lignes qui la desservent. Le fichier de service planifié couvre le 24 août 2026 au 3 janvier 2027. [Parcours et stations de la STM](https://donnees.artm.quebec/catalogue/dataset/stm-horaires-planifies-et-trajets-des-bus-et-du-metro)

Dans **Sous les rues · aqueduc et égouts**, trois filtres distinguent l’eau potable, les eaux usées et les eaux pluviales. Les pointillés suivent les 21 666 tronçons de rue du plan municipal. Les traits pleins suivent 55 tronçons de drains ou ponceaux et 165 tronçons de cours d’eau couverts cartographiés dans OpenStreetMap. Les sources intégrées ne donnent ni la profondeur ni les axes précis du réseau municipal d’aqueduc ou d’égout sanitaire. [Plan d’intervention municipal](https://donnees.montreal.ca/dataset/resultats-plan-intervention-actifs-eau-voirie-2023) · [OpenStreetMap](https://www.openstreetmap.org/copyright)

Vous pouvez aussi passer en vue filaire, de nuit ou au crépuscule. **Caméras et visites** offre sept points de vue, une visite automatique, le plein écran et des commandes pour enregistrer ou partager votre cadrage.

La vue **Projets de transport** situe les cinq futures stations de la ligne bleue par secteur. **Trajets enregistrés** permet de consulter les positions de véhicules archivées par le serveur local quand elles sont disponibles. La fiche d’un autobus STM permet aussi de suivre ses déplacements avec un flux actif. [Projet de la STM](https://www.stm.info/projets)

## Voyage dans le temps

Ouvrez **Voyage dans le temps**, choisissez un secteur et glissez le curseur pour comparer les façades et les toits au même endroit. Les quatre crans correspondent aux dates des prises de vue. La caméra garde son angle et son zoom. En vue d’ensemble, les zones ambrées indiquent où des photos sont disponibles. Cliquez dans une zone pour voir les bâtiments.

![Le curseur des relevés et les façades photographiées de Montréal](docs/media/voyage-temps.png)

| Relevé municipal | Tuiles | Secteurs photographiés |
|---|---:|---|
| [2009](https://donnees.montreal.ca/dataset/maquette-numerique-batiments-citygml-lod2-avec-textures) | 22 | Ville-Marie et quatre tuiles du Sud-Ouest |
| [2013](https://donnees.montreal.ca/dataset/maquette-numerique-plateau-mont-royal-batiments-lod2-avec-textures) | 43 | Ville-Marie, Le Sud-Ouest, Le Plateau-Mont-Royal et Outremont |
| [2016](https://donnees.montreal.ca/dataset/batiment-3d-2016-maquette-citygml-lod2-avec-textures2) | 73 | Ville-Marie, Le Sud-Ouest, Le Plateau-Mont-Royal, Outremont, Verdun et Côte-des-Neiges–Notre-Dame-de-Grâce |
| [2020](https://donnees.montreal.ca/dataset/batiments-3d-2020-maquette-lod2-avec-textures) | 42 | Ville-Marie, Outremont et Côte-des-Neiges–Notre-Dame-de-Grâce |

Les 80 archives de la Ville donnent **180 tuiles distinctes** après dédoublonnage. La carte utilise **148 445 textures** redimensionnées pour le Web et charge en priorité les bâtiments au centre de la vue. La couverture varie à l’intérieur des arrondissements. Dans une rue sans relevé pour l’année choisie, la carte l’indique et garde le fond actuel. La météo, les transports et les autres couches conservent leurs propres dates. [Archives des photos pour la carte](https://github.com/marcgauthier0/living-montreal/releases/tag/photos-montreal-v1)

## Réseaux et services publics

Ouvrez cette rubrique dans **Couches de données**, puis cliquez sur la carte pour lire le relevé et sa source.

![Desserte en fibre par rue et sites Wi-Fi municipaux dans la carte de Montréal](docs/media/reseaux-montreal.jpg)

| Couche | Ce que vous verrez |
|---|---|
| Internet par rue | 45 704 tronçons où la fibre ou le câble coaxial sont déclarés. Le filtre permet de choisir la technologie. Le tracé suit la rue. La disponibilité réelle dépend de l’adresse. [Carte nationale d’ISDE](https://ised-isde.canada.ca/app/scr/sittibc/web/bbmap?lang=fra) |
| Électricité | Grandes lignes aériennes, consommation électrique déclarée en 2023 pour les bâtiments municipaux de 18 arrondissements et utilisation des bornes de recharge en 2025. [Relevé énergétique municipal](https://donnees.montreal.ca/dataset/consommation-emissions-batiments-municipaux) |
| Eau potable | Réseaux associés aux rues, réparations d’aqueduc de 1972 à 2017, fontaines à boire et décompte des bornes d’incendie par maille de 250 m. [Réparations d’aqueduc](https://donnees.montreal.ca/dataset/reparation-reseau-eau-potable) |
| Égouts et drainage | Regards et puisards par maille de 250 m, émissaires de surverse, cours d’eau et fossés. Les émissaires indiquent où un rejet peut survenir. [Ouvrages de surverse](https://donnees.montreal.ca/dataset/ouvrage-surverse) |
| Wi-Fi municipal | Sites de desserte MTLWiFi en extérieur et dans des bâtiments publics. [Inventaire MTLWiFi](https://donnees.montreal.ca/dataset/couverture-du-reseau-wifi-mtlwifi) |

La desserte Internet et les conduites associées aux rues décrivent les services du secteur. Les plans détaillés des conduits souterrains d’énergie et de télécommunications relèvent de la CSEM. [Services de la CSEM](https://csem.qc.ca/commission-des-services-electriques-de-montreal/services-aux-utilisateurs/)

<!-- sources:start -->
**90 sources recensées**, dont **81 intégrées ou disponibles sur demande**. Le [catalogue de Montréal](cities/montreal/DATA_SOURCES.md) précise le fournisseur, les droits et la couverture de chaque source.
<!-- sources:end -->

## Développement

- `npm run dev` lance la vue sur [localhost:5173](http://localhost:5173) et son serveur de données sur le port 8787.
- `npm test` vérifie notamment les limites administratives, les tuiles de bâtiments et le décodage des autobus. `npm run build` vérifie les types puis compile la carte.
- Pour activer la STM, copiez `.env.example` vers `.env`, renseignez `STM_API_KEY` et redémarrez le serveur. [Accès développeurs STM](https://donnees.artm.quebec/catalogue/dataset/stm-bus-temps-reel-gtfs-realtime)
- `npm run registry` régénère le catalogue. La reconstruction des archives géographiques est décrite dans [l’architecture](ARCHITECTURE.md).

Ce projet est un fork de [Living Boston](https://github.com/RealMithrandir/living-boston). [Déploiement](docs/DEPLOY.md) · [Attribution des données](DATA_LICENSES.md) · [Licence du code](LICENSE)
