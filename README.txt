STAB Lab · v004
Décompresser à la racine d’un dépôt GitHub Pages et servir sous HTTPS.
Importer un seul plan court et texturé. Ajuster Début et Fin, puis toucher Analyser. Si aucune image ne se charge après 8 secondes, toucher Relancer la lecture.
Smooth conserve la trajectoire. Temporel à 100 % ajuste une parabole par axe sur tout le plan, à cadence supposée régulière. Spatial règle le mélange.
Lock prend la première image pour référence. Zoom à 0 % conserve la variation de taille filmée, à 100 % la corrige comme les autres axes.
Le crop automatique est un grossissement fixe distinct du zoom filmé. Si le centre sort du cadre, réduire la correction. Désactiver le crop peut laisser des bords noirs.
Original permet de comparer. Exporter utilise toujours les réglages corrigés. Télécharger avant de changer les paramètres.
Le navigateur mémorise les réglages si possible. La vidéo et le suivi restent en mémoire jusqu’au rechargement.
Requiert WebCodecs et OffscreenCanvas dans un worker. MP4 H.264 privilégié, WebM VP9 selon les codecs disponibles. Audio conservé ou transcodé selon compatibilité. Export en mémoire, éviter les plans longs et la 4K pour les premiers essais. HDR non garanti.
Les images sans suivi reprennent la dernière position estimée. Un grand sujet mobile, le flou, les textures répétitives et la parallaxe peuvent provoquer une dérive. Pas de sélection de sujet ni de gestion des coupes.
Tests Chromium sur clips synthétiques. Safari iPhone, orientation MOV et clips réels restent à vérifier.
Moteur embarqué localement. Pour le reconstruire depuis source/, npm ci puis npx esbuild worker.js --bundle --minify --outfile=../engine.js

v004 — Essai conseillé
Après analyse, choisir Lock 70 %, Temporel 50 %, Spatial 60 %, Zoom 0 %. Réduire Spatial à zéro pour garder le mouvement résiduel brut. Lock 0 % reproduit Smooth et Lock 100 % retrouve le verrouillage v002 sur les axes corrigés.
Essayer Motion 30 % et Netteté 10 %. Comparer en repassant les deux à zéro sur une image en pause. Le bouton Original retire aussi la stabilisation.
Le filtre estime la direction du flou de caméra. Le temps d’exposition, les mouvements propres du sujet et les détails perdus restent inconnus. Surveiller halos, bruit et scintillement. L’interpolation ×2 ne recrée pas de détail et demande davantage de mémoire. Préférer ×1 sur iPhone pour un premier essai.

v004 — La vidéo principale sert à juger le mouvement. Après analyse, mettre en pause en mode corrigé et toucher un détail. La loupe dans Correction Motion utilise les pixels de la vidéo source. Glisser pour explorer, toucher le facteur de zoom pour changer de taille. Avant et Après isolent le filtrage sur le même cadrage.
Le mode de secours peut être forcé avant export. Il relit chaque image dans le lecteur du navigateur puis applique les mêmes corrections. Il peut être plus lent. Garder la page au premier plan. Tester sur un passage court en ×1. La précision de la recherche temporelle dépend du navigateur.
