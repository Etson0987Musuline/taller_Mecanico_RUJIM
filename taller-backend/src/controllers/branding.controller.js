const sharp = require('sharp');
const supabase = require('../config/supabase');

const BUCKET = 'fotos-repuestos';
const LOGO_PATH = 'branding/logo-principal.webp';
const DEFAULT_LOGO = '/img/logo-white.png';

function urlVersionada(url, version) {
  return `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(version)}`;
}

const obtenerLogo = async (req, res) => {
  try {
    const bucket = supabase.storage.from(BUCKET);
    const { data: archivos, error } = await bucket.list('branding', { limit: 100 });
    if (error) throw error;
    const logo = (archivos || []).find(archivo => archivo.name === 'logo-principal.webp');
    if (!logo) return res.json({ url: DEFAULT_LOGO });

    const { data } = bucket.getPublicUrl(LOGO_PATH);
    const version = Date.parse(logo.updated_at || logo.created_at || '') || Date.now();
    return res.json({ url: urlVersionada(data.publicUrl, version) });
  } catch (error) {
    console.error('No se pudo consultar el logo principal');
    return res.json({ url: DEFAULT_LOGO });
  }
};

const actualizarLogo = async (req, res) => {
  if (!req.file) return res.status(400).json({ mensaje: 'Selecciona una imagen JPG, PNG o WEBP.' });
  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(req.file.mimetype))
    return res.status(400).json({ mensaje: 'El logo debe ser JPG, PNG o WEBP.' });

  let contenido;
  try {
    const imagen = sharp(req.file.buffer, { limitInputPixels: 25000000 });
    const metadata = await imagen.metadata();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format))
      return res.status(400).json({ mensaje: 'El archivo no contiene una imagen compatible.' });
    contenido = await imagen.rotate().resize(1200, 600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88, alphaQuality: 92 }).toBuffer();
  } catch {
    return res.status(400).json({ mensaje: 'No se pudo leer la imagen. Prueba con un archivo JPG, PNG o WEBP válido.' });
  }

  try {
    const bucket = supabase.storage.from(BUCKET);
    const { error } = await bucket.upload(LOGO_PATH, contenido, {
      contentType: 'image/webp',
      cacheControl: '0',
      upsert: true,
    });
    if (error) throw error;
    const { data } = bucket.getPublicUrl(LOGO_PATH);
    return res.json({ url: urlVersionada(data.publicUrl, Date.now()) });
  } catch {
    return res.status(503).json({ mensaje: 'No se pudo guardar el logo en el almacenamiento. Inténtalo nuevamente.' });
  }
};

const restaurarLogo = async (req, res) => {
  try {
    const { error } = await supabase.storage.from(BUCKET).remove([LOGO_PATH]);
    if (error) throw error;
    return res.json({ url: DEFAULT_LOGO });
  } catch {
    return res.status(503).json({ mensaje: 'No se pudo restaurar el logo predeterminado.' });
  }
};

module.exports = { obtenerLogo, actualizarLogo, restaurarLogo };
