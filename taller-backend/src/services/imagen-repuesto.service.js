const sharp = require('sharp');
const { randomUUID } = require('node:crypto');

async function guardarImagen(buffer, db) {
  let contenido;
  try {
    const foto = sharp(buffer, { limitInputPixels: 25000000 });
    const metadata = await foto.metadata();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format)) throw new Error('Formato no permitido');
    contenido = await foto.rotate().resize(900, 900, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 }).toBuffer();
  } catch {
    throw Object.assign(new Error('La imagen no es válida. Usa una foto JPG, PNG o WEBP de hasta 25 megapíxeles.'), { status: 400 });
  }
  const bucket = db.storage.from('fotos-repuestos');
  const archivo = `productos/${randomUUID()}.webp`;
  const { error } = await bucket.upload(archivo, contenido, { contentType: 'image/webp', upsert: false });
  if (error) throw Object.assign(new Error('No se pudo guardar la foto. Intenta nuevamente.'), { status: 503 });
  const { data } = bucket.getPublicUrl(archivo);
  return { url: data.publicUrl, archivo };
}

// Solo se limpia la foto nueva si no pudo asociarse al producto. Las fotos anteriores
// pueden estar compartidas por productos importados y se conservan.
async function descartarImagen(imagen, db) {
  if (!imagen) return;
  try {
    const { error } = await db.storage.from('fotos-repuestos').remove([imagen.archivo]);
    if (error) console.error('No se pudo limpiar una foto sin asociar');
  } catch { console.error('No se pudo limpiar una foto sin asociar'); }
}

module.exports = { guardarImagen, descartarImagen };
