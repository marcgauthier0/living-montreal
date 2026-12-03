# Démarrer avec Docker

Depuis la racine du dépôt, lancer `docker compose up -d --build`. L’image inclut les archives de tuiles de l’agglomération et les caractères cartographiques. Le volume nommé `data` conserve l’historique entre deux démarrages.

Ouvrir [Montréal vivant](http://localhost:8787) et consulter [l’état des sources](http://localhost:8787/api/sources). Pour les autobus, ajouter `STM_API_KEY` au fichier `.env` avant le démarrage ou recréer le conteneur après modification.

Le port de l’hôte écoute sur la boucle locale. Pour un accès public, configurer un nom de domaine et un proxy HTTPS. Les performances de cette édition restent à mesurer selon le nombre de visiteurs et la taille de la maquette.
