# Validación de la mejora de Barrio Ice

Fecha: 10 de diciembre de 2026. Rama: `analisis-ux-barrio-ice`. La tienda sigue siendo HTML/CSS/JavaScript vanilla, sin dependencias nuevas en producción.

Corrección solicitada por el dueño: se restauran el tamaño, la composición y las animaciones originales del logo en el hero. Se eliminan los dos vasos decorativos de debajo. El archivo original `logo-dark.webp` se usa sin modificar y se conserva en la caché offline. Los vasos renovados siguen en catálogo y carrito.

## Recorrido y límites

El recorrido probado es catálogo → tamaño/mezcla → carrito → entrega manual o GPS → validación → objeto de pedido → seguimiento → mensaje de WhatsApp. Se utilizó Chromium con JavaScript y un servicio Firebase simulado; las aperturas de WhatsApp se interceptaron. **No se crearon ventas reales ni se enviaron mensajes.**

Las pruebas inspeccionan el objeto exacto que recibe la frontera `createOrder`, la respuesta simulada y el resultado mostrado. Esto verifica la integración de la interfaz y la compatibilidad del esquema; no demuestra una escritura real con las reglas desplegadas. Las reglas de Firestore y los motores de precios/estadísticas no se modificaron.

## Resultados reproducibles

Los comandos se ejecutan desde `tests/`, con las dependencias de desarrollo ya existentes.

| Comando | Resultado / alcance |
| --- | --- |
| `node build-check.cjs` | Comando real `scripts/stamp-version.mjs` en una copia aislada, sintaxis JS, recursos HTML y rutas precargadas de ambos workers. La copia de trabajo conserva los marcadores de build. |
| `node pricing.test.cjs` | 8 casos aprobados, incluyendo 2x1 seleccionable y entradas inválidas. |
| `node ../scripts/test-pricing.mjs` | 9 comprobaciones: precios/tamaños por día, Mostrador, compatibilidad, pedidos históricos y medianoche en Bogotá con dispositivo en Tokio. |
| `node promotions.browser.cjs` | 11 casos de promociones por día en Chromium aprobados. |
| `node stats.test.cjs` | 6 casos del núcleo de estadísticas aprobados. |
| `node emoji-link-check.cjs` | URL codificada una vez, emojis preservados, round-trip idéntico y UTF-8 sin BOM. |
| `node delivery-location.test.cjs` | Permiso solo por gesto, éxito, errores 1/2/3, falta de soporte/HTTPS, respuestas tardías, cambio de entrega, borrar/repetir y coordenadas válidas sin almacenamiento. |
| `node campaigns.test.cjs` | Vigencia inclusiva, campañas inactivas, fechas pendientes, promoción sincronizada y ausencia de eventos inventados. |
| `node visual-check.cjs` | Tienda en ocho tamaños y panel autenticado simulado: temporada, +18, mitad y mitad, promos, carrito, controles, Mostrador, ventas y Excel cubiertos por la regresión existente. Incluye 45 productos, nombres/precios extremos y 48 líneas de pedido. |
| `node storefront-upgrade.browser.cjs` | Siete viewports, buscador con tildes, categorías, recomendación sin agregado automático, cantidades, total/CTA visibles, quitar/vaciar, recogida, fallo/reintento y doble envío. También gate de menor/adulto, disponibilidad en tiempo real, movimiento reducido, promo dinámica, GPS solo o combinado y privacidad. |

La prueba nueva cubre 360 × 640, 390 × 844, 768 × 1024, 1366 × 768, 1440 × 900, 1920 × 1080 y 844 × 390. Su reporte JSON y capturas de datos de prueba se guardan en `tests/test-results/storefront-upgrade/`, excluido de Git y Vercel.

La PWA se comprobó con service worker real y red bloqueada: HTML y logo desde caché, sin descarga de las variantes grandes antiguas como requisito de la intro. Para probar el bloqueo de envío se simuló por separado `navigator.onLine = false`: esta versión de Chromium mantiene la señal en `true` tras ciertas navegaciones servidas por el worker aunque Playwright bloquee la red.

Las coordenadas se comprobaron ausentes del objeto persistido y de `localStorage`/estado de almacenamiento, tanto en el pedido combinado como con GPS solo. El mensaje sí incluye Google Maps. Quitar ubicación, cambiar a recoger o repetir invalida las coordenadas; los resultados tardíos no las restauran. Los pedidos simulados conservan únicamente `tipo`, `direccion` y `referencia` en `entrega`.

## Cambios de recursos

- Isotipo: antes 87.976 bytes; variantes de 96/192/320 px: 7.274 / 18.694 / 39.404 bytes. Se seleccionan según tamaño y densidad.
- Logo del hero: se restaura el original de 625 × 970 y 270.974 bytes, sin alterar sus colores, imagen ni proporción. La versión ligera de la intro conserva 94.932 bytes.
- La precarga incluye ahora el logo original del hero además de la variante de intro y el isotipo básico. El ahorro anterior del 73 % para la pareja de recursos deja de aplicar al restablecer el logo original.
- La iteración anterior al restablecimiento del logo registró 407.301 bytes de transferencia inicial sin fuentes externas/Firebase, con sus datos de prueba. Esa cifra no describe el peso posterior de restaurar el recurso original y no es una medición de LCP.

## Pendiente externo

La emulación no sustituye un iPhone o Android físico. Teclado, instalación standalone, permisos GPS reales, precisión y sensación de movimiento deben confirmarse en esos dispositivos. No se afirma rendimiento de 60 fps sin medirlo.

Las fotos propias, dirección escrita confirmada y campañas futuras están pendientes según [CONTENIDO.md](CONTENIDO.md). No se publicaron datos ficticios para rellenar esas secciones. ES/EN se pospone según el plan.

El despliegue de esta rama es una vista previa. La publicación en el dominio principal depende de fusionar el PR; no se realiza merge automático.

## Vista previa y capturas con el menú real

[Abrir la vista previa](https://barrio-ice-git-analisis-ux-barrio-ice-ensuncho-projects.vercel.app/) · [PR #25](https://github.com/ensunchobustamantec-arch/barrio-ice/pull/25).

Vercel confirmó `READY` para el código `8798051`. Se comprobó HTTP 200 y `Permissions-Policy: geolocation=(self)` con las demás restricciones conservadas. Chromium verificó esa política, ausencia de desbordamiento y de excepciones de página, carga del logo optimizado, menú real y acción final visible en 390 × 844 y 1440 × 900. Solo se agregó al carrito local para las capturas; no se pulsó enviar ni se guardaron pedidos.

| Vista | Antes | Después |
| --- | --- | --- |
| Inicio móvil | [Antes](comparativa-2026-12-10/barrio-movil-inicio.jpg) | [Después](implementacion-2026-12-10/movil-inicio.jpg) |
| Catálogo móvil | [Antes](comparativa-2026-12-10/barrio-movil-catalogo.jpg) | [Después](implementacion-2026-12-10/movil-catalogo.jpg) |
| Pedido móvil | [Antes](comparativa-2026-12-10/barrio-movil-carrito.jpg) | [Después](implementacion-2026-12-10/movil-pedido.jpg) |
| Inicio escritorio | [Antes](comparativa-2026-12-10/barrio-escritorio-inicio.jpg) | [Después](implementacion-2026-12-10/escritorio-inicio.jpg) |
| Catálogo escritorio | [Antes](comparativa-2026-12-10/barrio-escritorio-catalogo.jpg) | [Después](implementacion-2026-12-10/escritorio-catalogo.jpg) |
| Pedido escritorio | [Antes](comparativa-2026-12-10/barrio-escritorio-carrito.jpg) | [Después](implementacion-2026-12-10/escritorio-pedido.jpg) |

Las capturas son estados de interfaces animadas tomados en momentos distintos, no una medición de conversión ni de velocidad. Los precios y sabores proceden del menú del negocio en el momento de cada captura.
