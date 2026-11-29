# Consulta de placas

El formulario consulta automáticamente al completar una placa y permite reintentar con el botón Consultar placa. La consulta no guarda el vehículo ni cambia el cliente o el kilometraje. Los campos editados a mano se conservan. Al cambiar la placa se eliminan solo los valores que completó automáticamente la consulta anterior y que el operador no modificó.

Primero se buscan datos técnicos en el registro del taller. Un vehículo encontrado se identifica como ya registrado para evitar duplicados. El mecánico solo accede a vehículos de clientes atendidos mediante órdenes o mantenimiento asignado. Puede crear vehículos para esos clientes, pero no modificar o eliminar las fichas ni registrar clientes ajenos a su asignación. El administrador sigue registrando clientes nuevos.

Para placas nuevas, configurar `CONSULTAS_PERU_TOKEN` como variable secreta del **backend** en Vercel y volver a desplegarlo. Se utiliza el contrato de https://docs.consultasperu.com/api-consultas/placa-de-vehiculo mediante POST a https://api.consultasperu.com/api/v1/query/vehicle-plate. No se reutilizan claves de otros proveedores. Esta integración no contrata un servicio ni compra créditos.

El proveedor documenta marca, modelo, placa, color, serie, VIN y motor. No se inventan año, tipo o propietario si no los devuelve. Sin token, el registro local sigue funcionando y las placas nuevas muestran un aviso para completarlas manualmente. No se automatiza ni se elude el CAPTCHA de SUNARP.

Validación: `node --test test/consulta-placa.test.js` en el backend y `npm run test:placas` en el frontend. Los tests usan respuestas simuladas y no consumen consultas pagadas.
