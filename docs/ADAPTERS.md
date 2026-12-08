# Ajouter une source montréalaise

1. Décrire le fournisseur, l’accès, la licence et les limites dans `cities/montreal/registry/montreal.json`.
2. Créer un adaptateur dans `cities/montreal/adapters`. Les adaptateurs BIXI et STM illustrent un accès public et un accès par clé.
3. Conserver l’identifiant du fournisseur, l’horodatage et la nature de la donnée. Pour les repères municipaux, utiliser `inMontreal` afin de respecter les limites de l’agglomération. Pour un flux complet, appeler `ctx.setEntities` afin que les éléments retirés du flux disparaissent également de la carte.
4. Tester le flux avec `npm run probe -- identifiant`, régénérer le catalogue avec `npm run registry`, puis ajouter sa représentation dans la vue.
