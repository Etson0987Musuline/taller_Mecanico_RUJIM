# Repuestos: códigos, etiquetas y cantidades por ubicación

## Uso

1. En **Repuestos → Nuevo/Editar**, escribe el nombre y la descripción real del producto. Si no trae código de barras, deja el campo vacío: al guardar se asigna un código interno `RJM-…`. Un código existente se conserva. Estos identificadores son internos del taller, no códigos GS1 del fabricante.
2. Abre **Ubicaciones** en la fila o tarjeta. Distribuye las cantidades entre **Tienda**, **Almacén** y **Sin ubicar**. Cada ubicación física requiere estante y posición: estante `A` + posición `1` se muestra como `A1`.
3. Ejemplo: filtro de aire original para Toyota Yaris, tienda A1 = 3 unidades y almacén B2 = 8 unidades. El total es 11. La compatibilidad y condición de original deben verificarse al escribir la descripción.
4. Para trasladar dos unidades, resta dos en el origen y suma dos en el destino. Para corregir un conteo, modifica las cantidades físicas: el diálogo muestra el total anterior y el nuevo antes de guardar. Solo el administrador puede hacerlo. Si hubo una venta mientras el diálogo estaba abierto, cierra y vuelve a abrir antes de guardar.
5. Pulsa **Etiqueta** para ver dentro del panel el nombre, la descripción, el código Code 128 y la ubicación. Desde esa vista puedes imprimir o descargar un archivo HTML autónomo para abrirlo en otro navegador; no requiere ventanas emergentes. Se crea una etiqueta por ubicación con existencias. No incluye precios. Imprime a escala 100 % y comprueba el escaneo con tu lector real.
6. En ventas, órdenes de administrador/mecánico y conversión de cotizaciones aprobadas, elige **Retirar de**. Una misma venta puede tener varias filas del mismo repuesto para tomar unidades de distintos lugares. La base de datos valida existencias por ubicación y revierte toda la venta/conversión si alguna línea falla.
7. Quitar un repuesto de una orden repone su cantidad en la ubicación de origen. Los detalles antiguos que no registraron origen regresan a **Sin ubicar**.

Los artículos históricos empiezan como **Sin ubicar**; no se interpreta el antiguo campo `codigo` como un estante ni se inventa la localización. Las entradas por Excel se agregan a Sin ubicar. Una importación que intente reducir existencias ya asignadas se rechaza para que el administrador revise las ubicaciones. El importador informa el fallo por fila; no cuenta una actualización fallida como exitosa.

El exportador incluye una hoja **Ubicaciones** además del catálogo. Esa hoja es informativa; la importación sigue usando la primera hoja y no reasigna ubicaciones automáticamente. Los buscadores compartidos también encuentran `tienda`, `almacén` y posiciones como `A1`.

## Publicación

1. Respaldar el catálogo. Se guardó una copia local en `.tmp/backups/repuestos_antes_ubicaciones_20261130.json` (fuera de Git).
2. Ejecutar `supabase_ubicaciones_repuestos.sql` en el proyecto Supabase usado por el backend. Crea un respaldo privado del catálogo, añade cantidades por ubicación, asigna códigos faltantes, instala validaciones y funciones transaccionales. La migración es repetible sin sobrescribir ubicaciones ya asignadas.
3. Verificar que `public.repuestos.ubicaciones_stock` exista, que todas sus cantidades sumen `stock` y que no falten códigos.
4. Publicar frontend y backend juntos. Durante la transición, no registrar salidas con pestañas antiguas: deben actualizarse para elegir ubicación.

Funciones nuevas de escritura están restringidas a `service_role`; las operaciones validan el rol del usuario autenticado. La distribución manual guarda antes/después y usuario en `repuesto_ubicaciones_historial`. Las salidas conservan su origen en `orden_repuestos` y `detalle_ventas`.

## Verificación

- Backend: `npm run test:ubicaciones` (PostgreSQL local con PGlite) y `node --test test/acceso.test.js test/cotizaciones.test.js`.
- Frontend: `npx vitest run src/app/core/utils/etiqueta-repuesto.spec.ts src/app/core/utils/busqueda-repuestos.spec.ts src/app/pages/repuestos/repuestos.spec.ts` y `npm run build`.
- La compilación conserva optimización de scripts y estilos. Las fuentes de Google se cargan por su enlace existente en el navegador; se desactivó su descarga durante el build porque el servidor externo cerraba la conexión.

Generación de barras: [JsBarcode](https://github.com/lindell/JsBarcode), instalada localmente; los datos del catálogo no se envían a un generador externo.
