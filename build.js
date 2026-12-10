// Génère la page statique dans _site/.
// Usage : node build.js [chemin/app.apk]
// Si APK_CERT_SHA256 est défini, la page n'est générée que si l'APK est signé par ce certificat
// (code de sortie 2 sinon). Sans cette variable, l'APK n'est pas vérifié.
import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { ApkError, verifyApk } from './apk.js'
import { indexPage, qrSvg } from './views.js'

const { PUBLIC_URL, APK_CERT_SHA256, DOWNLOAD_URL, APK_DATE } = process.env
const [apkPath] = process.argv.slice(2)
const publicUrl = new URL(PUBLIC_URL)
const base = publicUrl.pathname.replace(/\/$/, '')

let apk = null
if (apkPath) {
  if (APK_CERT_SHA256) {
    try {
      if ((await verifyApk(apkPath)) !== APK_CERT_SHA256)
        throw new ApkError("Cet APK n'est pas signé avec le certificat de l'application.")
    } catch (err) {
      if (!(err instanceof ApkError)) throw err
      console.error(`APK refusé : ${err.message}`)
      process.exit(2)
    }
  }
  apk = { size: statSync(apkPath).size, mtime: new Date(APK_DATE) }
}

mkdirSync('_site', { recursive: true })
cpSync('public', '_site', { recursive: true })
const downloadUrl = DOWNLOAD_URL ?? `${base}/download`
if (apk) {
  const logo = readFileSync('public/webgerest-mobile.svg', 'utf8')
  writeFileSync('_site/qr.svg', qrSvg(new URL(downloadUrl, publicUrl).href, logo))
}
writeFileSync('_site/index.html', indexPage({ base, apk, publicUrl, downloadUrl }))
console.log(apk ? `Page générée avec l'APK (${apk.size} octets).` : 'Page générée sans APK.')
