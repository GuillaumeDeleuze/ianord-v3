import qrcode from 'qrcode-generator'

const VERSION = '3.0'

const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const megabytes = (bytes) => `${Math.round(bytes / 1e6)} Mo`

const frenchDate = (date) =>
  date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' })

/**
 * QR code avec un logo au centre. La correction d'erreur maximale (H, 30 %) compense
 * les modules masqués par le logo.
 * @param {string} text
 * @param {string} logo document SVG sans attributs width/height
 */
export function qrSvg(text, logo) {
  const qr = qrcode(0, 'H')
  qr.addData(text)
  qr.make()
  const count = qr.getModuleCount()
  const hole = Math.round(count * 0.26) | 1
  const start = (count - hole) / 2
  const inHole = (n) => n >= start && n < start + hole
  let modules = ''
  for (let row = 0; row < count; row++)
    for (let column = 0; column < count; column++)
      if (qr.isDark(row, column) && !(inHole(row) && inHole(column))) modules += `M${column} ${row}h1v1h-1z`
  const margin = 3
  const pad = 0.6
  const badge = logo.replace(
    '<svg',
    `<svg x="${start + pad}" y="${start + pad}" width="${hole - 2 * pad}" height="${hole - 2 * pad}"`,
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-margin} ${-margin} ${count + 2 * margin} ${count + 2 * margin}"><rect x="${-margin}" y="${-margin}" width="${count + 2 * margin}" height="${count + 2 * margin}" fill="#fff"/><path fill="#35415A" shape-rendering="crispEdges" d="${modules}"/>${badge}</svg>`
}

const layout = ({ base, title, robots = '', body }) => `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${robots}<title>${esc(title)}</title>
<link rel="icon" href="${base}/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Montserrat:wght@700;800&amp;display=swap" rel="stylesheet">
<link rel="stylesheet" href="${base}/styles.css">
</head>
<body>
<header class="bar">
<div class="bar__inner">
<a class="logo" href="https://www.ianord.fr" aria-label="ianord — accueil"><img src="${base}/logo.svg" alt="ianord" width="125" height="36"></a>
</div>
</header>
${body}
</body>
</html>
`

const step = (number, title, text) => `<li class="step">
<div class="step__number">${number}</div>
<strong class="step__title">${title}</strong>
<span class="step__text">${text}</span>
</li>`

/**
 * @param {{ base: string, apk: { size: number, mtime: Date } | null, publicUrl: URL | null, downloadUrl?: string }} context
 */
export const indexPage = ({ base, apk, publicUrl, downloadUrl = `${base}/download` }) =>
  layout({
    base,
    title: `Télécharger la version ${VERSION} — ianord`,
    body: `<main class="page">

<section class="card hero">
<h1 class="hero__title">Passez à la version ${VERSION}</h1>
<p class="hero__lead">Bonjour, votre établissement peut dès maintenant basculer vers la nouvelle version de l'application. Téléchargez-la directement sur votre tablette, sans passer par le store.</p>
${
  apk
    ? `<a class="button" href="${esc(downloadUrl)}">
<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"></path><path d="M7 10l5 5 5-5"></path><path d="M5 20h14"></path></svg>
Télécharger l'application ${VERSION}
</a>
<div class="facts">
<span>Fichier .apk</span>
<span aria-hidden="true">·</span>
<span>Android</span>
<span aria-hidden="true">·</span>
<span>${megabytes(apk.size)}</span>
<span aria-hidden="true">·</span>
<span>Mis en ligne le ${frenchDate(apk.mtime)}</span>
</div>
<figure class="qr">
<img class="qr__code" src="${base}/qr.svg" alt="QR code de téléchargement de l'application" width="280" height="280">
<figcaption>Ou scannez ce QR code avec la tablette : le téléchargement démarre directement.</figcaption>
</figure>`
    : `<p class="button button--unavailable">Téléchargement bientôt disponible</p>`
}
</section>

<section class="card">
<h2 class="card__title">Installer en 3 étapes</h2>
<ol class="steps">
${step(1, 'Ouvrez cette page sur la tablette', 'Depuis le navigateur de la tablette (Chrome conseillé).')}
${step(2, 'Téléchargez puis ouvrez le fichier', 'Appuyez sur le bouton, puis sur la notification de téléchargement.')}
${step(3, "Autorisez l'installation", 'Si Android vous le demande, acceptez puis appuyez sur « Installer ».')}
</ol>
</section>

<section class="notice">
<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5"></path><path d="M12 16.5v.01"></path></svg>
<div class="notice__body">
<strong>L'installation est bloquée ?</strong>
<span>Dans les paramètres de la tablette, ouvrez « Sécurité » (ou « Applications ») et autorisez l'installation d'applications inconnues pour le navigateur utilisé. Relancez ensuite le fichier téléchargé.</span>
</div>
</section>
${
  publicUrl
    ? `
<section class="desktop">
<div class="desktop__body">
<strong>Vous êtes sur un ordinateur ?</strong>
<span>${apk ? 'Scannez le QR code ci-dessus avec la tablette, ou saisissez' : 'Saisissez'} l'adresse de cette page dans son navigateur : <strong>${esc(publicUrl.host + publicUrl.pathname.replace(/\/$/, ''))}</strong></span>
</div>
</section>
`
    : ''
}
</main>

<footer class="bar bar--footer">
<div class="bar__inner">
<a href="mailto:ianord@ianord.com">ianord@ianord.com</a>
<a href="tel:+33320050606">03 20 05 06 06</a>
</div>
</footer>`,
  })

/** @param {{ base: string }} context */
export const adminPage = ({ base }) =>
  layout({
    base,
    title: "Remplacer l'APK — ianord",
    robots: '<meta name="robots" content="noindex, nofollow">\n',
    body: `<main class="page">
<section class="card hero">
<h1 class="hero__title hero__title--small">Remplacer l'APK</h1>
<p class="hero__lead">Réservé à l'équipe ianord. Le fichier n'est mis en ligne que s'il est signé avec le certificat de l'application.</p>
<form class="form" id="upload" method="post" data-endpoint="${base}/admin/apk">
<label class="field">Jeton d'administration
<input type="password" name="token" autocomplete="off" required>
</label>
<label class="field">Fichier APK
<input type="file" name="apk" accept=".apk,application/vnd.android.package-archive" required>
</label>
<button class="button" type="submit">Mettre en ligne</button>
<progress max="1" value="0" hidden></progress>
<p class="form__status" id="status" role="status"></p>
</form>
</section>
</main>
<script src="${base}/admin.js"></script>`,
  })
