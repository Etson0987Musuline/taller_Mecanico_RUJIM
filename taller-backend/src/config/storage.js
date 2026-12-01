const multer = require('multer');
// Vercel no ofrece un disco persistente para las fotos.
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const permitidos = ['image/jpeg','image/jpg','image/png','image/webp'];
  if (permitidos.includes(file.mimetype)) cb(null, true);
  else cb(Object.assign(new Error('Solo se permiten imágenes JPG, PNG o WEBP'), { status: 400 }), false);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 3 * 1024 * 1024 } // 3MB máximo
});

module.exports = upload;
