# Living Boston features in Montréal

This comparison uses the [Living Boston revision checked on December 8, 2026](https://github.com/RealMithrandir/living-boston/tree/6fc969f0311c2255ae47eb99ddd7a726f25cdbc4). Its nine city registries contain 447 entries. The upstream README reports 182 sources in use. The [Montréal catalogue](../cities/montreal/DATA_SOURCES.en.md) gives the integration status for each local source.

| Boston catalogue | Entries | What you can explore in Montréal |
|---|---:|---|
| Air | 28 | Recent commercial aircraft observations, a Trudeau airport camera preset and observed tracks. Coverage depends on receivers. |
| City geometry | 33 | Island-wide vector map, roof footprints, municipal building heights and four dated surveys with photographed façades. The upstream LiDAR terrain, individual street lamps and tree canopy models are Boston datasets. |
| Civic | 63 | Roadwork permits, public infrastructure and aggregated historical 311 requests. The activity panel reports observed changes in mobility and weather. |
| Culture | 103 | Municipal public art, parks, facilities and a seven-stop camera tour. Boston’s event calendars and narrated National Park Service walks require local content to offer equivalent tours. |
| Environment | 58 | ECCC conditions, radar, air quality and water observations. Solar elevation drives live lighting. Snow can follow a recent weather report or be previewed. |
| Roads | 49 | Roadworks, Montréal streets, counts and seasonal road conditions. Optional simulated cars follow visible street segments. |
| Science | 55 | Regional earthquake and hydrometric observations. The local map concentrates on Montréal and the St. Lawrence. |
| Sea | 34 | Recent commercial ship positions, a close-up camera, ship models, recent tracks, a Pier No. 1 gauge and seasonal ARTM ferry routes. Water ripples are a visual effect. The gauge value appears as a reading in the harbour view. |
| Transit | 24 | Metro X-ray, timetable-based metro motion, observed buses with an STM key, BIXI station changes and a future Blue line view. Live underground train positions would require a local vehicle feed. |

## How the preview works

Boston’s road registry includes parking meters, Vision Zero collision records, intersection counts, EV charging and traffic cameras. Montréal now includes on-street payment terminals from Agence de mobilité durable and a historical grid of 2021 municipal-road collisions, alongside its existing counts, chargers and cameras. At street scale, Montréal also shows installed stop signs, signalised intersections and separate inventories of pedestrian and audible signals. [Boston road registry](https://github.com/RealMithrandir/living-boston/blob/6fc969f/cities/boston/registry/roads.json) · [Montréal source catalogue](../cities/montreal/DATA_SOURCES.en.md)

Boston builds boats and vehicles from small Three.js meshes. Its marine adapter supplies positions and vessel classes. Its water shader, sky and weather renderer supply much of the harbour’s appearance. Montréal reuses the vehicle models and solar calculations inside its existing MapLibre map. Observations update the position and heading. The river pattern, preview snowfall and illuminated windows are rendered locally. [Upstream marine adapter](https://github.com/RealMithrandir/living-boston/blob/6fc969f/server/src/adapters/sea/ais.ts) · [Vehicle models](https://github.com/RealMithrandir/living-boston/blob/6fc969f/web/src/live/models.ts) · [Water renderer](https://github.com/RealMithrandir/living-boston/blob/6fc969f/web/src/engine/water.ts) · [Weather renderer](https://github.com/RealMithrandir/living-boston/blob/6fc969f/web/src/engine/weather.ts)

The [Old Port full-screen view](http://localhost:8787/?lang=en&cinema=1#vue=harbour,-73.55030,45.50750,14.85,66,-46) opens with a clock, date and layer drawer. Choose **Find a vessel** for a close-up. You can open recent activity while keeping the current camera position. Use the layers drawer to switch to Metro X-ray, underground infrastructure or a night view.

Montréal’s historical slider compares four photographic surveys from 2009 through 2020. An equivalent of Boston’s historical atlas and building-by-building construction years would require other local records. The current Montréal renderer also leaves Boston’s wind-driven waves, reflected skyline and tide-driven water height as visual differences.
