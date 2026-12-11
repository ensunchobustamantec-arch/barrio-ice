# Plan priorizado de mejora de Barrio Ice

Plan del 10 de diciembre de 2026, basado en [ANALISIS.md](ANALISIS.md). El usuario autorizó su implementación después de revisar el análisis. Los bloques se implementaron en `analisis-ux-barrio-ice`, creada desde `origin/main` (`c8a747a`). La validación y los límites están en [docs/VERIFICACION.md](docs/VERIFICACION.md).

Estado: ubicación opcional y privada, carrito con acción persistente, búsqueda/filtros/recomendación, vasos renovados en catálogo/carrito, recursos optimizados y campañas configurables implementados. Por indicación del dueño, el hero conserva el logo original grande y sus animaciones de hielo; se retiraron los dos granizados decorativos. ES/EN permanece pospuesto; las fotografías y datos pendientes no se inventaron. Las campañas adicionales empiezan vacías.

## Límites y decisiones

- Mantener HTML, CSS y JavaScript vanilla, Firebase y despliegue estático en Vercel. No introducir framework ni dependencias pesadas.
- Conservar logo, colores editables, tema oscuro, rutas de cliente/admin, política actual de intro y animaciones útiles. No añadir esperas para poder pedir.
- Reutilizar el catálogo, carrito y motores actuales de precios/promos. No cambiar importes, días activos, tamaños, +18, reglas de combos ni estadísticas.
- No copiar recursos de El Coctelazo. Sus capturas solo documentan la referencia.
- Empezar por domicilio, claridad del carrito y acceso al catálogo. ES/EN y campañas complejas no desplazan esas prioridades.
- Commit pequeño por mejora; cada uno debe poder revisarse y revertirse sin perder las otras funciones. Ningún merge automático.

## Orden de implementación

| Orden | Mejora / commit propuesto | Impacto | Esfuerzo | Dependencia |
| --- | --- | --- | --- | --- |
| 1 | `feat: add optional delivery location with manual fallback` | Alto | Medio | Ajustar Permissions-Policy y validar sin nuevas claves Firestore. |
| 2 | `feat: keep checkout total visible and add cart actions` | Alto | Medio | Carrito actual; conservar cálculo único. |
| 3 | `feat: add catalog search categories and surprise selection` | Medio | Bajo/medio | Disponibilidad real del menú. |
| 4 | `style: strengthen product presentation and mobile hero` | Alto | Medio | Ilustraciones existentes; fotografías opcionales. |
| 5 | `perf: optimize brand images and offline asset loading` | Medio | Bajo/medio | Verificar service workers y primer acceso. |
| 6 | `feat: add configurable campaign and business information sections` | Medio | Medio | Contenido confirmado; estado inicial vacío. |
| 7 | `test: cover delivery and ordering regressions` | Alto | Medio | Completar flujos anteriores en entorno controlado. |

Las comprobaciones específicas acompañan cada commit; el último integra el recorrido y las capturas comparativas. La revisión del panel privado, su Excel o sus estadísticas se limita a detectar regresiones de las funciones compartidas, no a rediseñarlos sin necesidad.

## 1. Ubicación de entrega y formulario manual

**Archivos previstos:** `vercel.json`, `index.html`, `checkout.js`, `storefront.js`, estilos del carrito y un módulo pequeño de ubicación si simplifica el código. Registrar el módulo en la caché de `sw.js` cuando corresponda.

1. Permitir geolocalización únicamente al mismo origen con `geolocation=(self)`, manteniendo las demás restricciones. Comprobar la cabecera tanto en preview como tras publicar: un cambio local no corrige por sí solo la política del sitio desplegado.
2. Dirección, barrio y referencia siempre visibles para domicilio. Ofrecer GPS como alternativa opcional, sin solicitud al cargar. Recoger en el local no necesita ubicación.
3. Guardar coordenadas, precisión y estado de solicitud en un objeto de interfaz **solo en memoria**. No incluirlos en `customer`, `last`, local/sessionStorage, historial ni documentos Firebase. WhatsApp recibirá el enlace únicamente al preparar ese pedido, por la acción del cliente.
4. Estados claros: sin solicitar, buscando, capturada y error. Al capturar, mostrar confirmación, enlace Google Maps, «Actualizar ubicación» y «Quitar». Repetir la captura sirve para corregir; la dirección escrita puede corregirse independientemente. Si se informa precisión, presentarla como aproximada.
5. Manejar permiso denegado, ubicación no disponible, timeout, falta de soporte y contexto inseguro. Explicar cómo seguir con la dirección. No afirmar que el GPS está apagado si el navegador solo informa que no obtuvo una posición. Terminar siempre el estado de espera y permitir reintento.
6. Evitar carreras: desactivar únicamente el botón GPS mientras captura; ignorar una respuesta tardía si el cliente quitó la ubicación o cambió a recoger. Un error GPS no impide enviar con dirección válida.
7. Admitir dirección manual, GPS o ambos. Validar coordenadas finitas y dentro de rango antes de construir `https://www.google.com/maps?q=LAT,LNG`. Añadir el enlace al constructor del mensaje mediante un dato transitorio separado del pedido persistido. Codificar el mensaje completo una sola vez con el helper actual y mantener emojis/seguimiento.
8. Respetar `entrega = {tipo, direccion, referencia}`: combinar dirección y barrio para persistencia, con longitud validada y sin truncar silenciosamente. Para GPS sin dirección, usar una descripción neutra de entrega como «Ubicación compartida por WhatsApp» en el pedido; así el admin sabe dónde consultar y no se inventa una dirección. Las coordenadas no se añaden a ese texto. Las reglas actuales permiten este esquema; no ampliar permisos de Firebase.
9. Al quitar ubicación, retirar también el enlace del próximo mensaje. Al repetir un pedido, no recuperar coordenadas antiguas: se puede volver a solicitar GPS. No prometer cobertura ni calcular tarifa sin datos confirmados del negocio.

**Aceptación:** con permiso aceptado, el enlace representa las coordenadas de prueba; con permiso denegado/timeout/sin soporte, se puede completar manualmente. Dirección y GPS se pueden usar juntos o por separado. No hay coordenadas en solicitudes de escritura a Firebase ni en almacenamiento. +18, pagos y seguimiento siguen incluidos. Éxito GPS se verificará con geolocalización simulada y se distinguirá de una prueba física.

## 2. Carrito claro y finalización accesible

Reutilizar los controles −/+ y el acceso flotante existentes. Añadir «Quitar» por línea y «Vaciar pedido», con confirmación accesible para evitar borrar accidentalmente un pedido largo. Estas acciones afectan solo al carrito, nunca a ventas o pedidos guardados.

Mantener total y CTA en una zona sticky dentro del panel, con safe area, suficiente espacio al final del formulario y un único contenedor de scroll. No tapar campos, errores, confirmación +18 ni navegación. Conservar `100dvh`, respaldo `100vh`, inputs de 16 px, objetivos táctiles de al menos 44 px y zoom permitido. Ajustar foco con teclado móvil cuando haga falta.

Conservar bloqueo durante guardado, resumen de descuento/domicilio y el texto que aclara que el envío final se hace dentro de WhatsApp. No añadir una segunda fórmula de totales. Mantener foco atrapado, Escape, restauración del foco y fondo inerte.

**Aceptación:** total/CTA accesibles en 390 × 844 y 360 × 640, horizontal y con teclado; ningún campo oculto; quitar/vaciar recalculan usando el motor actual; tocar dos veces no crea dos pedidos.

## 3. Encontrar y elegir productos

Añadir buscador con label, limpiar búsqueda y estado sin resultados. Normalizar solo el índice de búsqueda para ignorar mayúsculas/tildes; nunca normalizar el mensaje de WhatsApp, los nombres guardados o los precios.

Generar filtros desde granizados, combos y bebidas realmente disponibles. Reutilizar los IDs/anclas actuales para enlaces existentes. Los filtros deben seguir funcionando tras una actualización de Firebase y respetar sabores por día, agotados y +18. Ocultar secciones vacías solo cuando terminó correctamente la carga; mantener error y reintento si no hay conexión.

«Sorpréndeme» elige entre opciones disponibles dentro del contexto del catálogo y muestra el producto para que el cliente elija tamaño. No agrega automáticamente, no modifica cantidades y no salta validaciones. Anunciar cantidad de resultados con `aria-live` sin interrumpir la escritura.

**Aceptación:** búsqueda con y sin tildes, cero resultados, cambio de categoría, menú sin combos, agotados y actualización en tiempo real. Selección aleatoria sin productos elegibles debe dar una respuesta útil.

## 4. Impacto visual con identidad propia

El hero conserva su composición anterior con el logo oficial grande, flotación, brillos, órbitas e hielo; no se añaden vasos debajo ni se sustituye su imagen. Mantener las columnas separadas en escritorio y la composición original en móvil. Las mejoras visuales se aplican al catálogo y al carrito, con Saira Stencil One/Inter y las variables actuales de marca.

Dar mayor presencia al vaso configurable, precio y nombre en tarjetas. Ajustar la pieza destacada lateral para que no reduzca innecesariamente el espacio de compra. Unificar radios, espaciado, superficies y foco mediante tokens existentes; mejorar el contraste del indicador «En tu pedido». Dos columnas móviles se adoptarán solo si tamaños, nombres y botones siguen siendo legibles y cómodos; no imponerlas por copiar la referencia.

Usar las ilustraciones actuales como respaldo. Si se habilita foto opcional por producto, conservar compatibilidad con el modelo existente y usar únicamente fotos propias autorizadas. Hasta recibirlas, documentar `[PENDIENTE: FOTO PROPIA DEL PRODUCTO]` en la configuración/editor; no publicar una imagen falsa como fotografía del negocio.

Mantener entradas, feedback al agregar y apertura de carrito. Afinar solo lo que ayude a orientar la acción, con transform/opacity, hover condicionado y versión estática con movimiento reducido. No repetir entradas al actualizar Firebase ni dejar productos invisibles si falla el observador.

**Aceptación:** capturas antes/después en los mismos viewports del análisis; logo original grande y animado, sin vasos decorativos, solapamientos ni scroll horizontal; marca reconocible; precio, +18 y estados legibles.

## 5. Imágenes, carga y PWA

Optimizar isotipo del header a sus dimensiones reales y ofrecer variantes del logo con selección responsive. Revisar también la precarga del worker, responsable de descargar ambas variantes aunque solo una se muestre. Mantener la caché necesaria para uso offline y no afirmar ahorro basándose únicamente en cambiar el `src`.

Reservar proporción de imágenes, dar prioridad solo al recurso visible principal y usar lazy loading debajo del primer viewport. Mantener textos alternativos útiles y decoración fuera del árbol accesible cuando repite el nombre. Conservar canonical, Open Graph, iconos oscuros, manifest y rutas de las dos PWA. Registrar assets nuevos y actualizar la versión mediante el mecanismo existente de Vercel.

**Aceptación:** primer acceso y recarga con worker, actualización de versión, navegación a admin sin salir de su alcance esperado y tienda offline con aviso al intentar guardar. Comparar bytes y métricas bajo condiciones iguales; no prometer 60 fps ni resultados de Lighthouse sin medición.

## 6. Campañas y contenido confirmado

Crear una configuración de presentación reutilizable, por ejemplo `shared/campaigns.js`, con título, descripción, imagen opcional, vigencia, CTA y estado activo. Empezar con lista vacía para campañas nuevas. La configuración de Firebase sigue siendo la única autoridad de 2x1, precios, sabores y recomendado: ninguna campaña puede prometer una promoción inactiva. Usar la fecha del negocio en America/Bogota, no el día UTC del dispositivo.

Presentar primero la promoción activa dentro de la página, con CTA al producto correspondiente; evitar un popup obligatorio. No agregar sorteos, contadores de urgencia o reseñas ficticias. Una sección de novedades sin datos se oculta. Añadir una historia breve y ficha de sede usando datos ya confirmados o placeholders de configuración; no interpretar que el negocio tiene varias sedes.

ES/EN se deja como mejora opcional posterior. Si la demanda lo justifica, un diccionario central de interfaz y campos traducidos opcionales sobre el mismo catálogo, con español de respaldo. No duplicar precios, disponibilidad ni contenido en dos páginas independientes.

**Aceptación:** campañas fuera de vigencia no aparecen; 2x1 cambia con el panel sin mensajes contradictorios; sede/horarios coinciden con la configuración; no hay contenido pendiente presentado como hecho.

## 7. Regresión y entrega de implementación

| Área | Comprobación necesaria |
| --- | --- |
| Edad | Primera visita adulta/menor, tarjeta +18 y bloqueo del envío sin confirmación. Búsqueda/azar/mezcla no evaden el control. |
| Catálogo | Día actual, cambio de día, sabor recomendado, agotados, bebidas, combos y actualización Firebase sin duplicados. |
| Precios/promos | Siete días, día con/sin 2x1, tamaños y precios configurados; mezclar sabores y cambiar cantidades conserva descuentos/cortesías. Ejecutar las pruebas de precios existentes. |
| Carrito | Agregar, −/+, quitar, vaciar, cerrar/reabrir, total, foco, Escape y errores del formulario. |
| Entrega | Recoger, manual, GPS, ambos, borrar GPS, permiso denegado, timeout, no disponible y sin soporte; validar con y sin almacenamiento disponible. |
| Privacidad | Coordenadas ausentes de documentos Firebase, datos del cliente e historial local; solo enlace transitorio en el mensaje solicitado. |
| WhatsApp | Mensaje con productos, mezcla, regalo, +18, pago, efectivo, total, referencia, Maps y seguimiento. URL codificada una vez; emojis reales y round-trip exacto. Interceptar la navegación para no enviar mensajes. |
| Pedidos | En entorno de prueba: creación y seguimiento, «Mis pedidos», repetir, fallo de escritura/reintento y prevención de duplicados. No generar ventas reales para probar. |
| Admin | Verificar compatibilidad del esquema del pedido con listado, comanda, Excel y estadísticas; no cambiar cálculos ni permisos. |
| Responsive/a11y | 390 × 844 y 1440 × 900 como comparación; ampliar a 360 × 640, 768 × 1024, horizontal y escritorio grande. Teclado, labels, foco, contraste y movimiento reducido. |
| PWA/deploy | Sintaxis, build estático y assets; preview Vercel; cabecera GPS, caché nueva y funcionamiento sin conexión. Instalación y teclado de Safari iOS/Chrome Android requieren verificación física o declararse pendientes. |

Entregar capturas después junto a las capturas base, lista de commits y límites de lo comprobado. No llamar «probado en iPhone/Android» a la emulación Chromium. Si no hay acceso a un entorno Firebase de prueba, dejar la escritura real y los estados del pedido expresamente pendientes en vez de afirmar una validación completa.

## Datos pendientes del dueño

Estos datos no impiden empezar por GPS, carrito, búsqueda y composición con recursos actuales. Los bloques que los requieren quedarán ocultos o con placeholders claramente identificados en configuración hasta confirmarlos.

| Dato | Placeholder / decisión |
| --- | --- |
| Fotografías propias de vasos, sabores y local | `[PENDIENTE: FOTOS PROPIAS AUTORIZADAS]`. No usar fotos de la referencia. |
| Dirección escrita y ubicación exacta de la sede | `[PENDIENTE: CONFIRMAR DIRECCIÓN DE SEDE]`. Ya existe un enlace Maps configurado; no deducir una dirección inventada. |
| Horarios públicos y excepciones | `[PENDIENTE: CONFIRMAR HORARIOS Y FESTIVOS]`. Reutilizar configuración actual hasta confirmación. |
| Cobertura y coste del domicilio | `[PENDIENTE: COBERTURA/TARIFA]`. Mantener «domicilio aparte»; no inventar radio o pedido mínimo. |
| Historia y fotografías del equipo | `[PENDIENTE: HISTORIA REAL DE BARRIO ICE]`, sin inventar antigüedad ni testimonios. |
| Promociones/eventos adicionales | `[PENDIENTE: CAMPAÑA REAL, VIGENCIA Y CONDICIONES]`. No alterar el 2x1 configurable existente. |
| Necesidad de inglés | `[PENDIENTE: DEMANDA ES/EN Y RESPONSABLE DE TRADUCCIONES]`. Español como versión principal. |
| Datos legales para contenido adicional | `[PENDIENTE: DATOS/POLÍTICA CONFIRMADOS POR EL NEGOCIO]`. No copiar identidad legal de otro comercio. |
