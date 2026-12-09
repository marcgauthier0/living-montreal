# Living Montréal

[Français](README.fr.md)

Explore Montréal above and below the street in an interactive 3D atlas. See where the Orange line crosses the river, compare Plateau rooftops across photo surveys, or select a street to find out which water services the city lists there. The map covers all **19 boroughs and 15 linked municipalities**.

By [marcgauthier0](https://github.com/marcgauthier0), based on Philip Anderson’s [Living Boston](https://github.com/RealMithrandir/living-boston). Montréal is part of [Living World](https://github.com/RealMithrandir/living-world/blob/main/cities/montreal.json).

![Downtown Montréal and the Old Port on desktop, with colour-coded metro lines, the toolbar and the city activity feed](docs/media/montreal-interface-desktop.png)

## Run the map

With Node.js 22.12 or newer, run the following commands.

```sh
git clone https://github.com/marcgauthier0/living-montreal.git
cd living-montreal
npm ci
npm run build
npm start
```

Open the [English map](http://localhost:8787/?lang=en) or the [French map](http://localhost:8787/?lang=fr). Switch languages in the header. On a phone, tap **Layers** to open the controls. Localhost runs on your own computer.

## Watch Montréal move

<img src="docs/media/montreal-interface-mobile.png" width="300" alt="Living Montréal on a phone with local time, weather and the city activity feed open over the map">

[Open the Old Port in full screen](http://localhost:8787/?lang=en&cinema=1#vue=harbour,-73.55030,45.50750,14.85,66,-46). The upper left shows Montréal time, date and the latest available temperature. Open **Layers** to filter the map while keeping the waterfront in view. **Places and cameras** opens the area selector, tours and saved cameras. The moon controls lighting using Montréal’s current sunlight or a day, dusk or night preview. The history icon opens the photographic surveys.

**City activity** lists scheduled street closures and lane restrictions, Québec 511 roadworks, municipal notices, regional weather alerts and recent air-quality readings alongside BIXI and marine observations. Select an entry to see its source and location when available.

Selecting a road closure highlights its published alignment in red. For city permits, the app matches the named street and both cross streets to the municipal Géobase and checks the published length. An unresolved closure has a point marker.

![The closed section of rue Mousseau highlighted in red between rue Sherbrooke Est and rue De Forbin-Janson, with the municipal permit open](docs/media/montreal-rue-mousseau.png)

The 3D surface uses locally bundled Terrarium elevations at their actual scale, municipal tree locations, illustrative crowns and building materials, and shadows estimated from building heights and sunlight. The historical photo views retain their original level reference. [Terrain Tiles and attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) · [Montréal public trees](https://donnees.montreal.ca/dataset/arbres) · [Municipal street network](https://donnees.montreal.ca/dataset/geobase)

Choose **Find a vessel** to visit a commercial vessel. Open Waters supplies AIS positions once a minute. Reports expire after ten minutes, and a ship tied up at the quay can stay in the same spot. The ARTM ferry layer shows both directions of six seasonal routes and nine dock records for 2026. The Old Port camera also shows the latest available water level at Pier No. 1. [Open Waters AIS](https://openwaters.io/ais/) · [ARTM ferry network](https://donnees.artm.quebec/catalogue/dataset/reseaux-de-transport-en-commun-artm)

In **Living**, the light follows the sun over Montréal. Try **Dusk**, **Night** or the snow preview under the camera controls. At street scale you can turn on photographed 2020 façades within the city survey footprint. Movement filters include recent observed tracks and optional simulated street traffic. [Comparison with Living Boston](docs/living-boston-montreal.md)

The map opens in **Living** above downtown. Metro cars follow the STM timetable for the current Montréal service day. Buses with an active STM key and commercial aircraft use observed positions. Select a marker for its source. Pink markers show changes in bike availability at a BIXI station. ECCC supplies the weather shown in the header.

Commercial aircraft are sampled every 210 seconds, subject to local receiver coverage. Their icons transition between received positions and expire after four minutes. The metro interpolates stops along published route shapes and pauses at stations. Service calendars and holiday exceptions are included. Outside the bundled timetable period, scheduled trains disappear and the observed feeds continue. [Live aircraft data and licence](https://www.adsb.lol/docs/open-data/api/) · [STM schedules](https://donnees.artm.quebec/catalogue/dataset/stm-horaires-planifies-et-trajets-des-bus-et-du-metro)

## Explore the views

| Map view | What you can see |
|---|---|
| Metro X-ray | All four STM lines and 68 stations, including the Laval and Longueuil terminals. Adjust surface opacity or select a station to see its connections. The lines follow scheduled routes from the August 24, 2026–January 3, 2027 feed. Train positions and tunnel depths are unknown. [STM schedules and routes](https://donnees.artm.quebec/catalogue/dataset/stm-horaires-planifies-et-trajets-des-bus-et-du-metro) |
| Underground | Dashed lines follow 21,666 street segments associated with drinking water, wastewater or stormwater in the municipal plan. Each service has its own filter. Solid lines follow 55 mapped drain or culvert segments and 165 covered watercourse segments. These sources give no exact municipal water-main or sanitary sewer alignments or depths. [City water plan](https://donnees.montreal.ca/dataset/resultats-plan-intervention-actifs-eau-voirie-2023) · [OpenStreetMap](https://www.openstreetmap.org/copyright) |
| Surface and wireframe | Explore street and building geometry across the island. Zoom to a neighbourhood for footprints, tilt the camera for building heights, or switch to night or dusk colours. Surface appearance offers seasonal and weather palettes. |
| Cameras and tours | Visit seven landmarks, including Mount Royal, the Old Port and the Olympic Stadium. Start the automatic tour, enter full screen, save a view on your device or copy its link. A shared link includes the view, position, zoom, bearing and pitch. |
| Recorded trips and planned transit | Explore vehicle positions archived by your local server, when available. Follow a live STM bus from its detail card with a configured feed. The planning view marks the approximate areas of the five future Blue line stations. [STM project announcement](https://www.stm.info/en/press-room/press-releases-and-news/les-femmes-et-les-communautes-seront-honorees-sur-le-futur-troncon-de-la-ligne-bleue) |
| Travel through time | Compare buildings photographed in 2009, 2013, 2016 and 2020. Amber areas show survey coverage for the selected year. Use the slider or play the survey years in sequence with the camera in place. Weather and transit retain their own observation dates. |

## Where the building textures come from

The City of Montréal photographed building roofs and façades. Its four textured CityGML surveys supply 180 distinct tiles and 148,445 web-sized textures. Coverage varies by year and within each borough. The app streams individual buildings from the [photo release](https://github.com/marcgauthier0/living-montreal/releases/tag/photos-montreal-v1).

| Survey | Tiles | Surveyed areas |
|---|---:|---|
| [2009](https://donnees.montreal.ca/dataset/maquette-numerique-batiments-citygml-lod2-avec-textures) | 22 | Ville-Marie and part of Le Sud-Ouest |
| [2013](https://donnees.montreal.ca/dataset/maquette-numerique-plateau-mont-royal-batiments-lod2-avec-textures) | 43 | Ville-Marie, Le Sud-Ouest, Le Plateau-Mont-Royal and Outremont |
| [2016](https://donnees.montreal.ca/dataset/batiment-3d-2016-maquette-citygml-lod2-avec-textures2) | 73 | Ville-Marie, Le Sud-Ouest, Le Plateau-Mont-Royal, Outremont, Verdun and Côte-des-Neiges–Notre-Dame-de-Grâce |
| [2020](https://donnees.montreal.ca/dataset/batiments-3d-2020-maquette-lod2-avec-textures) | 42 | Ville-Marie, Outremont and Côte-des-Neiges–Notre-Dame-de-Grâce |

## Data layers

[Explore street signs on the Plateau](http://localhost:8787/?lang=en#vue=living,-73.57920,45.52260,16.4,45,0). Traffic signals and stop signs are enabled by default. Zoom to level 15 to see the red octagons. The traffic-light pictogram marks a signalised intersection. The inventory provides locations only. [Traffic signals](https://donnees.montreal.ca/dataset/feux-tous) · [Road signs](https://donnees.montreal.ca/dataset/panneaux-de-signalisation)

In **Layers → Street signs and furniture**, select pedestrian or audible signals, on-street parking pay stations, bicycle racks or park furniture. Older inventories are labelled with their year or as archives. Under **Roads and traffic**, the 2021 collision layer shades 500 m cells by the number of reported collisions. Click a cell for its count. [Parking pay stations, Agence de mobilité durable](https://donnees.montreal.ca/dataset/stationnements-municipaux-tarifes-sur-rue-et-hors-rue) · [Collisions, Ville de Montréal](https://donnees.montreal.ca/dataset/collisions-routieres)

- **Mobility and weather.** Check BIXI bike availability, STM buses with a server API key, roadwork permits, ECCC weather and radar, air quality and water levels at Pier No. 1.
- **Buildings and streets.** The local atlas includes 904 basemap tiles, 237,810 municipal roof footprints, 48,057 street segments and 29,390 simplified 2020 building volumes.
- **Electricity and telecom.** Explore overhead transmission lines, municipal building electricity use, public charging and municipal Wi-Fi. The national broadband map reports fibre or coax service along 45,704 street segments. Cable and conduit locations are unavailable in this layer. [Federal broadband map](https://ised-isde.canada.ca/app/scr/sittibc/web/bbmap?lang=eng)
- **Water and drainage.** Explore historical water-main repairs, water fountains, sewer overflow outlets and grid counts of hydrants, manholes and catch basins. [City water-main repair records](https://donnees.montreal.ca/dataset/reparation-reseau-eau-potable)

<!-- sources:start -->
**90 catalogued sources**, including **81 integrated or available on demand**. The [source catalogue](cities/montreal/DATA_SOURCES.en.md) lists the publisher, licence and coverage of each dataset.
<!-- sources:end -->

## Development

- `npm run dev` starts the [development map](http://localhost:5173/?lang=en) and the API on port 8787.
- `npm test` runs the test suite. `npm run build` checks TypeScript and builds the production site.
- For live bus positions, copy `.env.example` to `.env`, set `STM_API_KEY` and restart the server. Metro X-ray works without a key. [STM developer access](https://donnees.artm.quebec/catalogue/dataset/stm-bus-temps-reel-gtfs-realtime)
- `npm run registry` refreshes the source catalogue and the source counts in both READMEs. [Architecture](ARCHITECTURE.md) · [Deployment](docs/DEPLOY.md) · [Data credits](DATA_LICENSES.md) · [Code licence](LICENSE)
