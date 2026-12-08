const router = require('express').Router();
const multer = require('multer');
const { verificarToken, soloAdmin } = require('../middlewares/auth.middleware');
const { obtenerLogo, actualizarLogo, restaurarLogo } = require('../controllers/branding.controller');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, done) => {
    const permitidos = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (permitidos.includes(file.mimetype)) return done(null, true);
    return done(Object.assign(new Error('El logo debe ser JPG, PNG o WEBP.'), { status: 400 }));
  }
});

router.get('/logo', obtenerLogo);
router.post('/logo', verificarToken, soloAdmin, upload.single('logo'), actualizarLogo);
router.delete('/logo', verificarToken, soloAdmin, restaurarLogo);

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      mensaje: error.code === 'LIMIT_FILE_SIZE' ? 'El logo no puede superar 3 MB.' : 'No se pudo recibir el archivo.'
    });
  }
  if (error.status === 400) return res.status(400).json({ mensaje: error.message });
  return next(error);
});

module.exports = router;
