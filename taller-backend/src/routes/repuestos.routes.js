const router  = require('express').Router();
const multer  = require('multer');
const upload  = require('../config/storage');
const uploadExcel = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024 } });
const {
  getRepuestos, getStockBajo, createRepuesto, updateRepuesto, actualizarDescripcionRepuesto,
  eliminarRepuesto, eliminarGrupal, previewEliminar, importarExcel
} = require('../controllers/repuestos.controller');
const { verificarToken, soloAdmin, soloPersonal } = require('../middlewares/auth.middleware');
const { crearBusquedaWeb } = require('../services/busqueda-web.service');
const { guardarUbicaciones } = require('../controllers/ubicaciones-repuestos.controller');

router.get('/',                  verificarToken, getRepuestos);
router.get('/sugerencias-web', verificarToken, soloPersonal, crearBusquedaWeb());
router.get('/tipo-cambio', verificarToken, async (req, res) => {
  try {
    const { obtenerTipoCambio } = require('../services/tipo-cambio.service');
    res.json(await obtenerTipoCambio());
  } catch {
    res.status(503).json({ mensaje: 'Tipo de cambio no disponible.' });
  }
});
router.get('/stock-bajo',        verificarToken, getStockBajo);
router.patch('/:id/descripcion', verificarToken, soloAdmin, actualizarDescripcionRepuesto);
router.put('/:id/ubicaciones', verificarToken, soloAdmin, guardarUbicaciones);
router.post('/',                 verificarToken, soloAdmin, upload.single('imagen'), createRepuesto);
router.put('/:id',               verificarToken, soloAdmin, upload.single('imagen'), updateRepuesto);
router.delete('/:id',            verificarToken, soloAdmin, eliminarRepuesto);
router.post('/eliminar-grupal',  verificarToken, soloAdmin, eliminarGrupal);
router.post('/preview-eliminar', verificarToken, soloAdmin, previewEliminar);
router.post('/importar',         verificarToken, soloAdmin, uploadExcel.single('archivo'), importarExcel);

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      mensaje: err.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera el máximo de 3 MB.' : 'No se pudo recibir el archivo. Selecciónalo nuevamente.'
    });
  }
  if (err.status === 400) return res.status(400).json({ mensaje: err.message });
  next(err);
});

module.exports = router;
