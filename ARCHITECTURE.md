# Architecture du pilote montréalais

La page principale charge une géométrie locale de Ville-Marie et s’abonne au serveur Node par Server-Sent Events. La géométrie reste consultable lors d’une panne des flux de mobilité.

- `tools/bake/montreal.py` extrait de la géométrie OSM les polygones fermés des bâtiments et des parcs ainsi que les tronçons de voies. Le fichier livré est `web/static/montreal/ville-marie.json`.
- `shared/model.ts` fixe l’emprise pilote et le centre de projection. `shared/geo.ts` convertit les coordonnées géographiques en mètres pour Three.js.
- `server/src/core/load.ts` enregistre explicitement les adaptateurs montréalais. Le planificateur gère les requêtes conditionnelles, les délais de reprise et les clés requises.
- `/api/sources` expose le catalogue et l’état des adaptateurs. `/api/snapshot` fournit les entités courantes. `/api/stream` livre un état initial puis les modifications. SQLite conserve notamment les relevés de véhicules et l’état des sources dans `data/montreal.db`.
- `web/src/montreal.ts` associe les entités aux filtres et à la fiche sélectionnée. `web/src/montreal-scene.ts` utilise les coordonnées des observations pour positionner les repères.

Pour agrandir le secteur, régénérer le fichier avec la nouvelle emprise et ajuster le centre et les limites partagés.
