# Análisis de navegación y uso de RUJIM

## Alcance

Se revisaron las pantallas públicas de consulta, el menú del panel, el inicio administrativo y el flujo hacia Órdenes. La revisión se basó en las rutas, plantillas y comportamiento del código. No se dispuso de estadísticas de uso ni de sesiones representativas de cada perfil, por lo que no se puede determinar qué módulos usan realmente las personas.

## Cambios realizados

| Hallazgo | Cambio | Cómo comprobarlo |
| --- | --- | --- |
| El menú lateral ocupaba espacio en pantallas pequeñas. | Se incorporó un menú desplegable con fondo, cierre y etiquetas accesibles. En escritorio se conserva la opción de contraerlo. | Abre el panel en un teléfono, pulsa Menú y selecciona una sección. |
| Inicio enviaba una placa a Órdenes sin aplicar el texto recibido. | Órdenes toma la búsqueda de la dirección y la muestra en su campo. | Busca una placa desde Inicio y comprueba el filtro en Órdenes. |
| Nueva orden abría la lista de órdenes. | El acceso de Inicio abre el formulario de nueva orden. | Pulsa Nueva orden desde Inicio. |
| Actualizar mostraba éxito después de una espera fija. | El aviso espera las respuestas e informa si alguna consulta falla. | Pulsa Actualizar y observa el resultado al terminar. |
| El distintivo «En Vivo» sugería una actualización continua. | Se retiró el distintivo del encabezado. | Revisa el encabezado de Inicio. |
| Al cambiar el tipo de consulta podían permanecer resultados anteriores. | Se limpian los resultados y se cancela la consulta pendiente al cambiar de opción. | Cambia entre placa, DNI y nombre después de una consulta. |
| Un fallo al cargar servicios se confundía con un catálogo vacío. | Se muestra un aviso con la opción Reintentar. Se añadió acceso directo a Servicios desde la cabecera pública. | Abre la página pública y utiliza el enlace Servicios. Si falla la carga, aparece Reintentar. |

## Decisiones sobre elementos sin uso

Se retiraron indicadores que no reflejaban el estado real. Se conservaron los módulos de trabajo existentes porque las referencias del código no permiten saber si el personal los utiliza. Para decidir si se retira un módulo conviene revisar registros de uso por perfil y conversar con quienes lo operan.

## Revisión posterior

Conviene observar a una persona de administración, una de mecánica y un cliente realizando tareas habituales. Registrar dónde dudan, qué nombres no reconocen y cuántos pasos necesitan. Con esa información se pueden priorizar cambios adicionales en los formularios y las listas.
