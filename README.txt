STAB Lab · v005
Décompresser à la racine d’un dépôt GitHub Pages et servir sous HTTPS.
Importer un seul plan court et texturé. Ajuster Début et Fin, puis toucher Analyser. Si aucune image ne se charge après 8 secondes, toucher Relancer la lecture.
Smooth conserve la trajectoire. Temporel à 100 % ajuste une parabole par axe sur tout le plan, à cadence supposée régulière. Smooth règle le lissage du mouvement qui reste après Lock.
Lock prend la première image pour référence. Zoom à 0 % conserve la variation de taille filmée, à 100 % la corrige comme les autres axes.
Le crop automatique est un grossissement fixe distinct du zoom filmé. Si le centre sort du cadre, réduire la correction. Désactiver le crop peut laisser des bords noirs.
Original permet de comparer. Exporter utilise toujours les réglages corrigés. Télécharger avant de changer les paramètres.
Le navigateur mémorise les réglages si possible. La vidéo et le suivi restent en mémoire jusqu’au rechargement.
Requiert WebCodecs et OffscreenCanvas dans un worker. MP4 H.264 privilégié, WebM VP9 selon les codecs disponibles. Audio conservé ou transcodé selon compatibilité. Export en mémoire, éviter les plans longs et la 4K pour les premiers essais. HDR non garanti.
Les images sans suivi reprennent la dernière position estimée. Un grand sujet mobile, le flou, les textures répétitives et la parallaxe peuvent provoquer une dérive. Pas de sélection de sujet ni de gestion des coupes.
Tests Chromium sur clips synthétiques. Safari iPhone, orientation MOV et clips réels restent à vérifier.
Moteur embarqué localement. Pour le reconstruire depuis source/, npm ci puis npx esbuild worker.js --bundle --minify --outfile=../engine.js
Plan — sélectionner le passage puis analyser. Les onglets restent accessibles sans réanalyse. Modifier le passage invalide le suivi.
Stab — Lock à 70 % et Smooth à 60 % lissent à 60 % les 30 % de mouvement restants sur les axes corrigés à fond. À 100 % de Lock, la trajectoire est fixe. Temporel définit la largeur du lissage. Réinitialiser rétablit les réglages de stabilisation et de détail.
Motion — mettre en pause. Toucher la vidéo pour choisir la zone, glisser dans la loupe pour la déplacer. Avant et Après isolent le filtrage sur le même cadre. L’image principale reste sans filtre de détail pendant la lecture. Le mode auto compare les variations de luminance à deux échelles dans le sens du déplacement et dans la direction perpendiculaire sur le proxy. Le curseur Motion fixe la limite supérieure. Estimation approximative, peu fiable sur un fond uniforme ou fortement orienté, un zoom ou une rotation sans translation. Ne mesure ni le temps de pose ni la déformation rolling shutter. La netteté est indépendante.
Export — choisir ×1 pour le premier essai. ×2 est une interpolation après filtrage, limitée à environ 8,85 mégapixels. En cas d’erreur de lecture, tentative de secours avec recherche temporelle et contrôle par miniatures. En cas de divergence nette persistante, le rendu s’arrête avec le numéro de l’image concernée. Les miniatures ne distinguent pas toujours les images très proches. Le secours peut être lent. Garder la page au premier plan.
