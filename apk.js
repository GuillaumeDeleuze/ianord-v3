// Vérification d'un APK selon « APK Signature Scheme v2 »
// (https://source.android.com/docs/security/features/apksigning/v2).
// Même contrôle qu'Android à l'installation : signature du signataire + empreinte de
// tout le contenu du fichier. Renvoie le SHA-256 du certificat de signature.
import { constants, createHash, verify, X509Certificate } from 'node:crypto'
import { open } from 'node:fs/promises'

const V2_BLOCK_ID = 0x7109871a
const V3_BLOCK_IDS = [0xf05368c0, 0x1b93ad61]
const SIGNING_BLOCK_MAGIC = 'APK Sig Block 42'
const MAX_SIGNING_BLOCK = 16 * 1024 * 1024
const EOCD_SIGNATURE = 0x06054b50
const EOCD_MIN_SIZE = 22
const CHUNK = 1024 * 1024

const PSS = constants.RSA_PKCS1_PSS_PADDING
const ALGORITHMS = {
  0x0101: { hash: 'sha256', padding: PSS, saltLength: 32 },
  0x0102: { hash: 'sha512', padding: PSS, saltLength: 64 },
  0x0103: { hash: 'sha256' }, // RSA PKCS#1 v1.5
  0x0104: { hash: 'sha512' },
  0x0201: { hash: 'sha256' }, // ECDSA
  0x0202: { hash: 'sha512' },
  0x0301: { hash: 'sha256' }, // DSA
}

export class ApkError extends Error {}

const fail = (message) => {
  throw new ApkError(message)
}

/** Découpe une suite d'éléments préfixés par leur longueur (uint32 LE). */
function* prefixed(buf) {
  for (let offset = 0; offset < buf.length; ) {
    const end = offset + 4 + buf.readUInt32LE(offset)
    if (end > buf.length) fail('APK corrompu')
    yield buf.subarray(offset + 4, end)
    offset = end
  }
}

/** Lit une suite de couples (identifiant d'algorithme, valeur). */
const algorithmValues = (buf) =>
  [...prefixed(buf)].map((item) => ({
    id: item.readUInt32LE(0),
    value: prefixed(item.subarray(4)).next().value,
  }))

/**
 * @param {string} path chemin de l'APK
 * @returns {Promise<string>} SHA-256 (hex) du certificat de signature
 * @throws {ApkError} si l'APK n'est pas intègre et signé en v2 par un signataire unique
 */
export async function verifyApk(path) {
  const file = await open(path, 'r')
  try {
    return await verifyFile(file)
  } catch (err) {
    throw err instanceof ApkError ? err : new ApkError('APK illisible ou corrompu')
  } finally {
    await file.close()
  }
}

async function verifyFile(file) {
  const { size } = await file.stat()
  const read = async (position, length) => {
    const buf = Buffer.alloc(length)
    const { bytesRead } = await file.read(buf, 0, length, position)
    if (bytesRead !== length) fail('APK corrompu')
    return buf
  }

  // Fin de l'archive ZIP : on prend, comme Android, le dernier enregistrement
  // « End of Central Directory » dont le commentaire va jusqu'à la fin du fichier.
  const tail = await read(Math.max(0, size - EOCD_MIN_SIZE - 0xffff), Math.min(size, EOCD_MIN_SIZE + 0xffff))
  let eocdStart = tail.length - EOCD_MIN_SIZE
  while (
    eocdStart >= 0 &&
    !(
      tail.readUInt32LE(eocdStart) === EOCD_SIGNATURE &&
      eocdStart + EOCD_MIN_SIZE + tail.readUInt16LE(eocdStart + 20) === tail.length
    )
  )
    eocdStart--
  if (eocdStart < 0) fail("Ce fichier n'est pas un APK")
  const eocd = tail.subarray(eocdStart)
  const eocdPosition = size - eocd.length
  const centralDirPosition = eocd.readUInt32LE(16)
  if (centralDirPosition + eocd.readUInt32LE(12) !== eocdPosition) fail('APK corrompu')

  // Bloc de signature, placé juste avant le répertoire central.
  if (centralDirPosition < 32) fail('APK non signé')
  const footer = await read(centralDirPosition - 24, 24)
  if (footer.toString('latin1', 8) !== SIGNING_BLOCK_MAGIC) fail('APK non signé')
  const blockSize = Number(footer.readBigUInt64LE(0))
  const blockPosition = centralDirPosition - blockSize - 8
  if (blockSize < 24 || blockSize > MAX_SIGNING_BLOCK || blockPosition < 0) fail('APK corrompu')
  const block = await read(blockPosition, blockSize + 8)
  if (Number(block.readBigUInt64LE(0)) !== blockSize) fail('APK corrompu')

  const entries = []
  for (let offset = 8; offset < block.length - 24; ) {
    const length = Number(block.readBigUInt64LE(offset))
    const end = offset + 8 + length
    if (length < 4 || end > block.length - 24) fail('APK corrompu')
    entries.push({ id: block.readUInt32LE(offset + 8), value: block.subarray(offset + 12, end) })
    offset = end
  }

  // Android ≥ 9 préfère une signature v3 à la v2 : on ne valide donc pas un APK qui en porte une,
  // sinon l'identité réellement installée pourrait différer de celle contrôlée ici.
  if (entries.some(({ id }) => V3_BLOCK_IDS.includes(id))) fail('Signature v3 non prise en charge')
  const v2 = entries.filter(({ id }) => id === V2_BLOCK_ID)
  if (v2.length !== 1) fail('APK sans signature v2')

  const signers = [...prefixed(v2[0].value)].flatMap((sequence) => [...prefixed(sequence)])
  if (signers.length !== 1) fail('Un seul signataire est attendu')
  const [signedData, signaturesData, publicKey] = prefixed(signers[0])
  const [digestsData, certificatesData] = prefixed(signedData)
  const [certificate] = prefixed(certificatesData)
  const signatures = algorithmValues(signaturesData)
  const digests = algorithmValues(digestsData)

  const key = new X509Certificate(certificate).publicKey
  if (!key.export({ type: 'spki', format: 'der' }).equals(publicKey)) fail('Signature invalide')
  if (!signatures.length || signatures.map((s) => s.id).join() !== digests.map((d) => d.id).join())
    fail('Signature invalide')
  for (const { id, value } of signatures) {
    const { hash, ...options } = ALGORITHMS[id] ?? fail('Algorithme de signature non pris en charge')
    if (!verify(hash, signedData, { key, ...options }, value)) fail('Signature invalide')
  }

  // Empreinte du contenu : tout le fichier sauf le bloc de signature, par tranches de 1 Mo.
  // Dans l'EOCD, la position du répertoire central est remplacée par celle du bloc de signature.
  const signedEocd = Buffer.from(eocd)
  signedEocd.writeUInt32LE(blockPosition, 16)
  const prefix = (marker, count) => {
    const buf = Buffer.alloc(5, marker)
    buf.writeUInt32LE(count, 1)
    return buf
  }
  const contentDigest = async (hash) => {
    const chunks = []
    const add = (data) =>
      chunks.push(createHash(hash).update(prefix(0xa5, data.length)).update(data).digest())
    for (const [start, end] of [
      [0, blockPosition],
      [centralDirPosition, eocdPosition],
    ])
      for (let position = start; position < end; position += CHUNK)
        add(await read(position, Math.min(CHUNK, end - position)))
    add(signedEocd)
    return createHash(hash).update(prefix(0x5a, chunks.length)).update(Buffer.concat(chunks)).digest()
  }
  for (const { id, value } of digests)
    if (!(await contentDigest(ALGORITHMS[id].hash)).equals(value))
      fail('Le contenu de l’APK ne correspond pas à sa signature')

  return createHash('sha256').update(certificate).digest('hex')
}
