const router = require('express').Router();
const {
  getVehiculos, getVehiculosByCliente,
  createVehiculo, updateVehiculo, eliminarVehiculo,
  getHistorialByPlaca
} = require('../controllers/vehiculos.controller');
const { verificarToken } = require('../middlewares/auth.middleware');
const {alcanceVehiculo}=require('../middlewares/alcance.middleware');
const { consultarPlaca } = require('../controllers/consulta-placa.controller');
router.use(verificarToken);
router.use('/',alcanceVehiculo);

router.get('/consulta-placa/:placa', consultarPlaca);
router.get('/',                       verificarToken, getVehiculos);
router.get('/placa/:placa/historial', verificarToken, getHistorialByPlaca);
router.get('/cliente/:id',            verificarToken, getVehiculosByCliente);
router.post('/',                      verificarToken, createVehiculo);
router.put('/:id',                    verificarToken, updateVehiculo);
router.delete('/:id',                 verificarToken, eliminarVehiculo);

module.exports = router;
