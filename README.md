# ianord-v3

Page de téléchargement de la version 3.0 de l'application Android ianord : <https://guillaumedeleuze.github.io/ianord-v3/>

La page est statique (GitHub Pages). Le fichier `.apk` est celui de la dernière release de ce dépôt.

## Mettre en ligne une nouvelle version

Créer une release avec le fichier `.apk` en pièce jointe, depuis l'interface GitHub ou en ligne de commande :

```bash
gh release create v3.0.18 chemin/vers/ianord-3.0.18.apk --repo GuillaumeDeleuze/ianord-v3 --title "3.0.18" --notes ""
```

Le workflow `Publier la page` se lance alors tout seul :

1. il vérifie que l'APK est intègre et signé par le certificat de l'application (même contrôle qu'Android à l'installation) ;
2. si c'est le cas, il régénère la page avec le lien, la taille et la date de cette release ;
3. sinon, il **supprime la release** et échoue : la page continue de pointer vers la version précédente.

Compter une à deux minutes entre la création de la release et la mise à jour de la page.

## Revenir à la version précédente

Supprimer la dernière release, puis relancer le workflow à la main (onglet Actions, `Publier la page`, « Run workflow »). La page pointe alors vers la release précédente.

## Modifier la page

Le contenu est dans `views.js`, le style dans `public/styles.css`. Un push sur `main` régénère la page.

```bash
npm install
PUBLIC_URL=https://guillaumedeleuze.github.io/ianord-v3 node build.js   # génère _site/
```
