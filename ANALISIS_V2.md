# Barrio Ice · Auditoría V2 (Fase 0)

11 de diciembre de 2026, hora de Colombia. Base auditada: `origin/main` en `9b05810`, que incluye la restauración del logo del PR #26. Rama de trabajo: `auditoria-v2-barrio-ice`. El objetivo de esta fase es decidir el modelo y el alcance antes de cambiar la tienda.

## Evidencia y alcance

Visité [Barrio Ice](https://barrio-ice.vercel.app/) y [El Coctelazo](https://elcoctelazo.com/) con Chromium mediante Playwright, con JavaScript activo. Usé 390 × 844 con toque emulado y 1440 × 900 con puntero, en cuatro sesiones separadas. Ambos sitios respondieron con HTTP 200 y ninguno mostró desbordamiento horizontal ni excepciones JavaScript de página durante los recorridos. No se enviaron mensajes, no se crearon pedidos y el panel privado se auditó por código. Para ubicación simulé permiso denegado en ambos sitios y confirmé que la dirección manual seguía disponible. No se midieron 60 fps ni se usó un teléfono físico.

En Barrio Ice se verificaron el acceso +18, el **logo original grande con hielo y órbitas**, la búsqueda sin resultados, el producto sugerido y el carrito con importe visible. En El Coctelazo se cerró el modal promocional inicial, se recorrieron Home, Carta, Sedes y Eventos, se buscó «mango», se abrió «Sorpréndeme», se cambió la categoría a Micheladas, se pasó de carta en tienda a domicilio, se eligió una presentación, se agregaron dos unidades y se abrió el carrito. El cambio ES → EN → ES actualizó el atributo de idioma del documento. Sedes mostró siete enlaces de indicaciones en ambas vistas. El modo «Punto de venta» se observó como carta para consumo en sede, sin evidencia de un flujo QR por mesa que registre pedidos.

| Pantalla o interacción | Móvil | Escritorio |
| --- | --- | --- |
| Barrio Ice · acceso +18 | [Captura](docs/auditoria-v2/barrio-movil-entrada.jpg) | [Captura](docs/auditoria-v2/barrio-escritorio-entrada.jpg) |
| Barrio Ice · inicio | [Captura](docs/auditoria-v2/barrio-movil-inicio.jpg) | [Captura](docs/auditoria-v2/barrio-escritorio-inicio.jpg) |
| Barrio Ice · carta | [Captura](docs/auditoria-v2/barrio-movil-carta.jpg) | [Captura](docs/auditoria-v2/barrio-escritorio-carta.jpg) |
| Barrio Ice · recomendación | [Captura](docs/auditoria-v2/barrio-movil-recomendacion.jpg) | [Captura](docs/auditoria-v2/barrio-escritorio-recomendacion.jpg) |
| Barrio Ice · carrito | [Captura](docs/auditoria-v2/barrio-movil-pedido.jpg) | [Captura](docs/auditoria-v2/barrio-escritorio-pedido.jpg) |
| El Coctelazo · modal de promoción | [Captura](docs/auditoria-v2/coctelazo-movil-promo.jpg) | [Captura](docs/auditoria-v2/coctelazo-escritorio-promo.jpg) |
| El Coctelazo · inicio | [Captura](docs/auditoria-v2/coctelazo-movil-inicio.jpg) | [Captura](docs/auditoria-v2/coctelazo-escritorio-inicio.jpg) |
| El Coctelazo · carta y búsqueda | [Captura](docs/auditoria-v2/coctelazo-movil-busqueda.jpg) | [Captura](docs/auditoria-v2/coctelazo-escritorio-busqueda.jpg) |
| El Coctelazo · recomendación | [Captura](docs/auditoria-v2/coctelazo-movil-recomendacion.jpg) | [Captura](docs/auditoria-v2/coctelazo-escritorio-recomendacion.jpg) |
| El Coctelazo · carrito | [Captura](docs/auditoria-v2/coctelazo-movil-pedido.jpg) | [Captura](docs/auditoria-v2/coctelazo-escritorio-pedido.jpg) |
| El Coctelazo · ubicación denegada | [Captura](docs/auditoria-v2/coctelazo-movil-ubicacion.jpg) | [Captura](docs/auditoria-v2/coctelazo-escritorio-ubicacion.jpg) |
| El Coctelazo · inglés | [Captura](docs/auditoria-v2/coctelazo-movil-ingles.jpg) | [Captura](docs/auditoria-v2/coctelazo-escritorio-ingles.jpg) |
| El Coctelazo · sedes | [Captura](docs/auditoria-v2/coctelazo-movil-sedes.jpg) | [Captura](docs/auditoria-v2/coctelazo-escritorio-sedes.jpg) |
| El Coctelazo · eventos | [Captura](docs/auditoria-v2/coctelazo-movil-eventos.jpg) | [Captura](docs/auditoria-v2/coctelazo-escritorio-eventos.jpg) |

## A. Auditoría técnica del repositorio

| Área | Estado encontrado |
| --- | --- |
| Stack y despliegue | HTML, CSS y JavaScript sin framework. Vercel sirve una web estática y ejecuta `scripts/stamp-version.mjs` para versionar los dos service workers. La tienda y el panel tienen manifiestos distintos. Hay pruebas Node y Playwright y un emulador Firestore configurado. [Configuración](vercel.json) · [Pruebas](tests/package.json) |
| Base y almacenamiento | Cloud Firestore. El documento público `tienda/menu` incluye horarios, días, catálogo por sabor, bebidas, combos, precios y 2x1, pagos y ajustes. Reactualiza por `onSnapshot`. El catálogo usa valores por defecto conocidos del sistema y su normalizador conserva compatibilidad. Las imágenes de marca están en el repo, hay soporte de referencias de imagen y no hallé un flujo de carga de fotos, reglas de Storage ni almacenamiento privado para soportes. [Normalización](shared/menu-schema.js) · [Cliente Firestore](store-firebase.js) |
| API y fuente de precios | No hay API de negocio propia en el repo. La tienda calcula precio, disponibilidad, 2x1 y total en el navegador. Mostrador reutiliza lógica de precios en su propio cliente. Firestore valida campos, rangos y coherencia del total. Las reglas versionadas no cruzan las presentaciones del pedido con el catálogo vigente para recalcular precio o disponibilidad. La V2 necesita un servicio que resuelva esa operación antes de eliminar el camino legado. [Precios](shared/daily-pricing.js) · [Pedido](checkout.js) · [Reglas](firestore.rules) · [Reglas de transición](firestore.rules.transition) |
| Autenticación y permisos | Firebase Auth por correo y contraseña. El dueño se identifica por UID y el empleado por `staff/{uid}` activo con rol `empleado`. El empleado tiene su flujo de Mostrador, ventas propias y acciones de cierre y anulación según las reglas. El dueño consulta y gestiona pedidos online. La página de login es visible y el permiso sobre datos se aplica en Firestore. El cabezal `noindex` controla indexación. App Check se activa si Vercel proporciona la clave de sitio al build. No se verificaron en consola los permisos ni App Check activos en producción. [Admin](admin/admin.js#L2224) · [Reglas](firestore.rules#L1) |
| Pedido online | `pedidos/{id}` guarda líneas con nombre, tamaño, sabores, unidad, cantidad y regalo, más cliente, entrega, pago, efectivo, notas, subtotal, descuento, total, promo, edad, estado, fecha y fecha de creación. El checkout guarda antes de abrir WhatsApp. Un lote crea el documento privado y su proyección `seguimiento/{id}`. El canal se deduce de `entrega.tipo` en online y hoy se distingue domicilio de recoger. El flujo público no admite mesas. [Checkout](checkout.js) · [Persistencia](store-firebase.js#L44) |
| «Mis pedidos» | Guarda hasta ocho IDs durante 24 h en ese navegador. El enlace `?pedido=…` escucha `seguimiento/{id}` sin sesión. La proyección permite lectura por ID y no lista, y lleva estado, tipo, fecha y primer nombre abreviado. El último pedido y datos del formulario se conservan en el navegador para repetir. El cambio de estado escribe pedido y seguimiento en dos pasos, con posibilidad de desincronización si falla el segundo. [Historial](storefront.js#L164) · [Repetir y seguimiento](storefront.js#L773) · [Cambios de estado](admin/admin.js#L2261) |
| Domicilio | GPS se pide al tocar, permite quitar y actualizar, conserva dirección manual y agrega Maps al mensaje de WhatsApp. Verifiqué el caso de permiso denegado. La coordenada permanece en memoria en la implementación. El pedido online registra costo de domicilio igual a cero y el cobro se avisa aparte. La fase 4 puede ampliar este flujo con tarifa confirmada del panel. [Ubicación](delivery-location.js) · [Mensaje](storefront.js#L691) · [Checkout](checkout.js) |
| Panel y edición | Menú, tamaños/precios por día, promos, disponibilidad, pagos, horario, QR general/PWA, ajustes de funciones y tema ya cuentan con controles en distintos módulos. Los sabores, bebidas y combos son listas diferentes y el modelo no tiene categorías CRUD, variantes por producto, sedes CRUD, eventos ni frases rotativas editables. La lista adicional de campañas se configura en archivo. [Panel](admin/index.html) · [Ajustes](admin/admin.js) · [Campañas](shared/campaigns.js) |

### Informes, caja y trazabilidad

| Vista o dato | Qué existe y de dónde sale | Qué falta para la V2 |
| --- | --- | --- |
| Hoy, Pedidos y Ventas | Pedidos escucha los últimos 300 documentos por fecha de creación. Ventas agrega esos pedidos y las ventas de Mostrador cargadas en el panel, hasta 150 ventas por consulta de ese canal. Hay hoy, últimos siete días, mes y rango con comparación anterior. [Consultas](admin/admin.js#L2318) · [Ventas](admin/admin.js#L735) | Consultas paginadas por fecha y canal, sin dar por completo un rango truncado. Filtro de pago común, conteo y ticket con criterio explícito de pedido creado, entregado o pagado. |
| Indicadores y gráficas | Ventas, pedidos, ticket promedio, ahorro, efectivo esperado, granizados pagados y regalo, domicilio y recoger. Desglose por sabores, tamaños, pagos, día y hora. El agregador excluye cancelados/anulados y cuenta regalos de formatos antiguos. Incluye ventas no canceladas aunque no conste cobro, la clasificación residual puede sumar Mostrador a recoger y la hora usa la zona del navegador. [Agregador](admin/stats-core.js) | Separar pedidos operativos y cobros, clasificar legado sin inventar canal y calcular horas en `America/Bogota`. Ranking de todos los productos por ID con tratamiento explícito de regalos y combos. |
| Mostrador y cierres | `ventas_local` guarda ventas de operador con canal legado `mostrador`, método, cantidades e importes. Permite anular con registro en `auditoria`. Ya existe `cierres`: efectivo esperado de las ventas vigentes del operador, efectivo contado, diferencia y notas. [Caja](admin/pos.js#L155) · [Reglas](firestore.rules#L39) | Extender ese cierre por método, sede y turno. Integrar ventas de mesa cobradas una vez, registrar ajustes y evitar duplicados con Mostrador. |
| Excel, gastos, costos e inventario | El XLSX consulta el historial paginado de `pedidos` y genera Pedidos, Detalle y Resumen. El exportador actual no integra `ventas_local` en esa lectura. No encontré módulos de gastos/compras, recetas/margen o existencias automáticas. [Excel](admin/admin.js#L1366) · [Hojas](admin/admin.js#L1638) | Extender la exportación para ventas por canal, gastos y cierres. Mantener el historial y mostrar datos no disponibles como tales. Conservar facturación electrónica fuera de alcance. |
| Roles y auditoría | Roles básicos y trazabilidad de anulaciones ya existen. Falta un rol de cocina limitado a operación y un registro estructurado de cambios de catálogo/precios. [Roles](admin/admin.js#L2374) · [Reglas](firestore.rules#L24) | Autorizar acciones en servidor por rol y sede. Entregar a cocina solo la vista de operación con datos mínimos. Auditar quién, qué cambió y cuándo. |

## B. El Coctelazo · Diseño y movimiento medidos

Se midieron estilos aplicados, reglas CSS públicas, tiempos CSS/JS y estados en los recorridos. Los nombres siguientes identifican efectos observados. `E` equivale a `cubic-bezier(.2,.8,.2,1)`, la curva declarada en el sitio. Los efectos expresados en segundos son ciclos decorativos salvo que se diga lo contrario. En hover y foco las propiedades sin curva declarada usan `ease`. La referencia habilita una versión ligera de algunos efectos promocionales y simplifica profundidad y flotación en iOS. [Sitio observado](https://elcoctelazo.com/)

| Familia | Colores o valores medidos |
| --- | --- |
| Fondo y superficies | `#08080C` base, `#111117` superficie, blanco al 4 % para vidrio y 9 % en la línea general. Barra con fondo base al 80 %. Tarjetas con gradiente de blanco tenue y fondo degradado rosa → cian muy diluido. Carrito aproximadamente `#16141E` → `#09090D`; modal `#181620` → `#0A0A0F`, ambos casi opacos. |
| Paleta y textos | Rosa `#FF2F7E`, cian `#29D8FF`, dorado `#FFB238`, tinta `#F6F3EE`, secundario `#A29DB0`. Verde WhatsApp `#25D366`, botón de envío `#1FD68F`, indicador de apertura `#38F5A0`. |
| Tipografía y forma | Inter 400 para cuerpo, Inter 700 en acciones principales y Bebas Neue en navegación, títulos, producto, sedes, eventos y total. Tarjeta con radio 22 px y acciones en cápsula de 999 px. |
| Sombras y glow | Tarjeta normal: sombra negra `0 22px 40px -26px` y brillo blanco interior tenue. Hover/foco: `0 26px 44px -22px` negra y luz de color `0 0 38px -10px`. Halo del producto: borde de 1 px y brillo interior/exterior de 14 px. CTA rosa: `0 8px 26px -8px`; modal: sombra negra y rosa extendida, carrito: sombra lateral. |
| Selección, hover y foco | Pestaña activa en blanco, brillo suave y línea de 3 px rosa/cian. Categoría activa con texto blanco, borde rosa y halo de 20 px. Modo en sede activo en cian y domicilio activo en rosa. La tarjeta al pasar cursor o enfocar enciende el borde cónico, aumenta la sombra y amplía la foto. Foco general de 2 px cian con separación de 3 px; búsqueda con borde y halo cian. La selección persistente en función del carrito es una propuesta para Barrio Ice. |

| Efecto | Disparador | Movimiento | Duración y curva | Técnica |
| --- | --- | --- | --- | --- |
| Aurora | Carga de la página | Tres manchas luminosas cruzan el fondo | 70 / 85 / 100 s, ease-in-out alternado | Keyframes CSS, transform |
| Partículas | Página visible | Puntos luminosos animados en el fondo | Continua por cuadro, sin easing global | Canvas y requestAnimationFrame; se pausa con visibilidad de pestaña |
| Foco ambiental de puntero | Movimiento puntero | Halo suave sigue la posición | 400 ms ease para opacidad; posición por cuadro | JS actualiza coordenadas CSS, gradiente radial |
| Logo de portada | Entrada, luego espera | Aparece con escala/opacidad y emite destellos | Entrada 900 ms E; parpadeo 9 s linear con demora de 1,2 s | Keyframes CSS |
| Halo y órbitas | Portada visible | Pulso de halo y flotación de puntos | 5 s y 7 s ease-in-out | CSS transform/opacidad |
| Inclinación del logo | Puntero sobre portada | Perspectiva responde a la posición y vuelve a cero | 80 ms linear en seguimiento; 500 ms E al volver | JS, transform y transición |
| Estado abierto, novedades y pestaña Eventos | Indicadores activos | Parpadeos de opacidad | 2 s, 2,4 s y 1,8 s ease-in-out | CSS keyframes |
| Navegación, idioma y modo | Pestaña, ES/EN y sede/domicilio | Cambio de vista, subrayado, indicador de idioma y cambio de chip | Vista 450 ms E; color pestaña 200 ms; idioma 250 ms y transform 300 ms E; modo 200–250 ms ease | JS cambia clases/atributos; CSS transiciones y keyframes |
| Catálogo al desplazar | Tarjeta intersecta viewport | Entrada de 26 px y opacidad en cascada | 600 ms E, retardo 55 ms por posición, hasta 165 ms por grupo | IntersectionObserver + CSS; la tarjeta se desobserva |
| Foto o icono | Tarjeta o detalle visible | Flotación con profundidad | Foto 5,5 s y glifo 6 s ease-in-out | Keyframes CSS; variante iOS sin flotación de foto |
| Borde y reflejo de tarjeta | Hover o foco | Halo enciende, borde gira y reflejo crece | Borde 6 s linear; sombra/borde 350 ms, reflejo 300 ms, disco/ring 400–500 ms | Pseudoelemento cónico, CSS y coordenadas del puntero |
| Inclinación de tarjeta y modal | Puntero sobre tarjeta o escena | Movimiento 3D y zoom/rotación de foto | 90 ms linear al seguir; 500–550 ms E al volver; filtro 400 ms ease | JS + rAF, perspectiva CSS |
| Controles | Hover, tap o foco | Respuesta de botón, chips, búsqueda, cantidad y añadir | Transform 120–150 ms; color/borde/sombra 200–250 ms; icono añadir 350 ms E | CSS transiciones |
| Añadir al pedido | Agregar producto | Rebote de contador y aviso que sube | 500 ms E ambos | Clases JS, keyframe de transform/sombra y transición del aviso |
| Modal de producto y «Sorpréndeme» | Abrir o cerrar | Fondo se oscurece, panel escala/desliza y aparece | Fondo 300 ms ease; opacidad 350 ms E y transform 450 ms E | JS cambia estado del modal y CSS transiciona |
| Carrito | Abrir, cerrar o añadir líneas | Panel desliza, líneas entran y avanza mínimo de domicilio | Panel 500 ms E, fondo 300 ms ease, línea 400 ms E, barra 400 ms E | CSS transform/visibilidad; mínimo anima ancho |
| Sedes y mapa | Hover, desplegar mapa o encontrar sede | Tarjeta se levanta, mapa se despliega, sede encontrada resalta | Tarjeta 300–400 ms (E al mover); mapa 500 ms E; resultado 500 ms E; énfasis 1,6 s ease-out | CSS y clases JS; el mapa anima altura |
| Ubicación | Disponible, solicitando o resultado | Pulso de botón/anillo y giro de espera | Pulso 3,2 s ease-in-out; ondas 2,6 s ease-out; carga 1,1 s y 0,9 s linear | CSS keyframes y estado JS |
| Ventana promocional | Campaña activa al entrar o abrir | Fondo funde, modal entra, cambia diapositiva y llena indicador | Fondo 500 ms ease; opacidad 500 ms E, transform 800 ms E; fundido 900 ms ease, rotación/indicador cada 4,5 s linear | CSS y temporizador JS; rotación omitida al pedir movimiento reducido |
| Decoración de la ventana promocional | Diapositiva visible | Producto aparece/flota, anillos, rayos, ondas y confeti | Entrada 1,1 s E; flota 4,6 s ease-in-out; anillo 4,8 s ease-out; rayos 46 s linear; ondas 9/14 s linear (20 s en modo ligero); confeti 4–8 s linear | CSS keyframes y JS define tiempos de confeti |
| Énfasis de la ventana promocional | Campaña visible | Regalo se balancea, título parpadea, etiqueta pulsa, CTA tiene barrido | 2,2 s ease-in-out; 5,5 s linear; 1,9 s ease-in-out; barrido 3 s ease-in-out | CSS keyframes; el barrido mueve `left` |
| Promos incrustadas | Bloque visible | Fondo de puntos deriva y precio destacado pulsa | 14 s linear y 1,8 s ease-in-out | CSS background-position y transform |
| Volver arriba y contacto flotante | Scroll/hover/acción | Aparece vuelta arriba, feedback de acceso de contacto | Vuelta arriba: 300 ms/E al mover; contacto: 200 ms E y sombra 250 ms | Clase JS y CSS transiciones |

### Evaluación de movimiento para Barrio Ice

| Before | After | Why |
| --- | --- | --- |
| Referencia: panel habitual de 500 ms y sombras/rotaciones simultáneas. Barrio Ice ya tiene transición de hoja de 280 ms. | Conservar el carrito de 280 ms y probar 180–240 ms para confirmaciones y cambios de pestaña. | El cliente ve respuesta inmediata mientras compra. La entrada promocional puede tener otro ritmo. [Movimiento de Barrio Ice](site.css#L117) |
| Referencia: arco de producto con ancho animado, barrido con `left` y fondo con `background-position`. | Usar capas de glow con opacidad y mover el destello precompuesto con transform. | Reduce trabajo por cuadro. |
| Referencia: flotar todo el tiempo y trabajar por cuadro con puntero. Barrio Ice ya tiene entradas por intersección. | Mantener la coreografía original del logo. Usar intersección y visibilidad para pausar decoración nueva y separar hover de tacto. | Conserva el inicio que el dueño pidió restaurar y reduce trabajo fuera de pantalla. [Escena](hero-scene.js) · [Entradas](motion.js#L321) |
| Marcado actual con clases de tarjeta y tamaño, más aviso al agregar. | Reflejar la cantidad real por ID de producto/presentación, con borde de color, check y texto señalando que está en el pedido. | La selección dura lo mismo que la línea y funciona al quitarla o vaciar el carrito. El color complementa la señal textual. |

Dictamen: conservar la identidad y los efectos del logo. Adoptar la respuesta visual al elegir producto y las transiciones breves de estados. Dejar el foco claramente visible, usar `prefers-reduced-motion` y medir en dispositivos de gama media. Las transiciones de selección deben poder interrumpirse si el cliente cambia de opción o quita el producto.

### Paleta propuesta para Barrio Ice

Tomar la jerarquía de luz de la referencia y mantener los colores de Barrio Ice. Base noche `#06121C`, superficie `#0B1B27`, elevada `#102635`, borde frío `#315162`, texto `#F2FBFF`, secundario `#AAC1CC`, hielo `#5BC0EB`, brillo `#C6EFFF` y CTA cálida `#FFD447`. Propuesta para éxito `#6CE6B2` y error `#FF929D`. Usar texto noche en acciones claras y verificar contraste en estados de foco y seleccionados. El campo de color afecta el glow, mientras el texto conserva contraste por token.

Mantener Saira Stencil One e Inter. Proponer 8/12/16/24/32/48 px de espacio, radios 12/18/24 px, cápsula para chips, sombra de panel `0 16px 40px rgba(0,0,0,.40)` y halo 18–30 px en una capa de poca opacidad. Presión 120 ms, entrada corta 200 ms, hoja 280 ms, curva de respuesta `cubic-bezier(.23,1,.32,1)`. El logo conserva imagen, tamaño y animaciones actuales.

## C. Tabla de brechas

«No observado» describe el recorrido público. El panel de El Coctelazo y su almacenamiento no fueron accesibles en esta fase.

| Elemento | El Coctelazo | Barrio Ice | Impacto | Esfuerzo | Recomendación |
| --- | --- | --- | --- | --- | --- |
| Identidad y hero | Logo, aurora y fondo con partículas | Logo original grande, entrada, hielo, glow y órbitas | Alto | Bajo | Preservar el hero restaurado. Invertir el esfuerzo visual en estados de compra. |
| Pestañas editables | Home/Carta/Sedes/Eventos visibles; edición interna no observada | Inicio y carta por anclas; no configura pestañas | Alto | Medio | Rutas estables, etiquetas editables, orden y desactivación con redirección. Inicio siempre disponible como respaldo. |
| Categorías y variantes | Categorías y elección con precio en modal | Grupos fijos; tamaños globales, catálogo actual administrable en parte | Alto | Alto | CRUD por ID, variantes propias con su precio, precio legado como respaldo durante la transición. |
| Buscar y descubrir | Búsqueda, chips y «Sorpréndeme» | Ya existen búsqueda, filtros y «Sorpréndeme» | Medio | Medio | Reutilizar y pasar los filtros a categorías reales, persistencia de selección por línea. |
| Selección y carrito | Hover de producto, rebote y líneas animadas | Selección parcial, contador, rebote, vuelo, total fijo, quitar/vaciar | Alto | Medio | Vincular halo, etiqueta y check a líneas vigentes sin duplicar el carrito. |
| QR por mesa y cola de cocina | Carta punto de venta, sin flujo QR de registro comprobado | Mostrador ya registra ventas de operador; sin pedido de mesa | Alto | Alto | Registrar en servidor, validar mesa y sede, escucha en tiempo real y transiciones permitidas por rol. |
| GPS y entrega | GPS, manual y enlace en checkout | Equivalente implementado, cobro aparte | Alto | Medio | Conservar el GPS existente y añadir tarifa autorizada del panel. |
| Sedes y eventos | Sedes con mapas, eventos y promo modal | Un bloque de ubicación; campañas mediante archivo | Alto | Medio | Editor, programación y publicación. Sin datos confirmados, sección opcional oculta. |
| Frases e idioma | ES/EN, estilo propio | Español y copys repartidos por código | Medio | Medio | Copy de marca editable en español. ES/EN observado como referencia; la V2 no lo pide como implementación. |
| Validación de importe | El checkout público muestra importes; servidor privado no observable | Totales del cliente con validación de estructura | Alto | Alto | Cotización y registro autoritativos por presentación. |
| Informes y cierre | No observable | Reportes y caja de efectivo ya existentes, exportación online | Alto | Alto | Ampliar filtros, cierre, gastos, margen e inventario sobre lo existente. |
| +18 y privacidad | Avisos en footer/carrito | Gate, etiquetas y confirmación de carrito; seguimiento por enlace | Alto | Medio | Mantener protección y flag por producto, limitar datos de seguimiento. |
| Roles y auditoría | No observable | Dueño/empleado, auditoría de anulaciones | Alto | Alto | Extender a cocina/caja, historial de precios y mínimo acceso por sede. |
| PWA, media y carga | Efectos con variantes reducidas | Dos PWA, skeletons y movimiento reducido | Alto | Medio | Probar QR de arranque, pesos de fotos y caché de versión. Medir Lighthouse en fase 8. |

## D. Modelo de datos propuesto

Los nombres son candidatos dentro de Firestore y pueden ajustarse al aprobar el plan. Mantener IDs estables para documentos y presentaciones. Dinero en COP entero, cantidades limitadas y fechas de servidor con clave de negocio en `America/Bogota`. Editar textos de marca, etiquetas y contenido desde el panel. Los identificadores del sistema, validaciones, nombres de estados y valores seguros ante fallos tienen respaldo de aplicación y no son contenido comercial fijo.

| Colección o documento | Campos y relaciones recomendados |
| --- | --- |
| `configuracion/tienda` | Versión de esquema, revisión publicada, marca, medios, tema, contacto, horarios, SEO, pagos permitidos por canal, opciones de entrega, pestañas con ID/etiqueta/orden/visible, QR activo, textos legales editables y zonas de entrega. Catálogo tiene un puntero a revisión publicada para leer cambios coordinados. |
| `categorias/{id}` | Nombre, slug, descripción, orden, activa, ícono, color. Desactivar oculta sus productos públicos conservando sus relaciones. Evitar borrado físico si hay referencias. |
| `productos/{id}` | Nombre, descripción, imagen, categoría, etiquetas, color opcional que hereda si falta, `restringido_18`, visible, agotado, orden y tipo. Presentaciones con ID estable, etiqueta, precio entero, estado y orden. Disponibilidad por día/sede/canal; combos referencian presentaciones y cantidades; mitad y mitad guarda dos IDs de sabor y la presentación común. |
| `promociones/{id}` | Tipo `2x1`, inicio/fin, días, sede/canal, elegibles y reglas de agrupación/igualdad; usa los precios vigentes ya configurados. Cualquier campaña comercial enlaza a la promoción sin repetir su condición de precio. |
| `sedes/{id}`, `sedes/{id}/mesas/{id}` | Nombre, dirección, horarios, contacto, mapa, foto, orden y activa; mesa/zona lleva etiqueta, activa y referencia QR revocable. El número visible etiqueta la mesa. El servidor valida sede y credencial del QR y aplica límites por mesa y origen. |
| `eventos/{id}` | Título, descripción, imagen, fecha inicio/fin, tipo, alcance, activa, acción y modo de exposición (banner/modal). La configuración de rifa queda desactivada. Reservar reglas y almacenamiento privado de participantes y boletas solo para una fase futura. |
| `frases/{id}` | Texto, superficie de uso (hero, cinta, vacío, carga, confirmación, footer), idioma, orden, activa y política de rotación. Controlar palabras/longitud desde el editor. |
| `pedidos/{id}` | Mantener ID actual; nueva versión con `canal` (`local_qr`, `domicilio`, `recoger`), sede/mesa, cliente mínimo según canal, solicitud idempotente, revisión de menú, snapshot de líneas, presentación/sabor, unidad o regalo, subtotal, descuentos, cargo entrega y total. Separar estado operativo de estado/método del pago. Conservar timestamps, edad declarada y cambios de estado. |
| `seguimiento/{id}` o proyección versionada | Estado operativo, canal, referencia corta y fecha. Usar enlace de alta entropía con datos mínimos, mantener rutas de IDs históricos. Escribir pedido y proyección de forma atómica. |
| `ventas_local/{id}`, `cierres/{id}` | Conservar Mostrador histórico como procedencia distinta a QR. Cierre por sede, fecha y turno: esperado/contado/diferencia por método, notas, actor y momento. Asociar cobros al pedido mediante referencia para que un QR pagado figure una vez. |
| `gastos/{id}`, `recetas/{id}`, `inventario/{id}` | Gasto: categoría, proveedor, valor, fecha, sede, método y referencia a soporte privado. Receta: cantidades, unidades, costo y versión por presentación. Inventario: stock por sede, umbral y movimientos correlacionados a venta/anulación para que cada ajuste se aplique una vez. |
| `staff/{uid}`, `auditoria/{id}` | Rol propietario/caja/operación, sede autorizada y activo. Auditoría de cambio con actor, entidad, revisión anterior/nueva, timestamp y motivo. Restringir exportaciones y soportes al dueño o al rol que se acuerde. |

### Fuente de verdad y transición recomendada

1. Conservar Vercel y Firebase. Proponer una función de servidor en Vercel con identidad de servicio y Firestore, con autenticación verificada para operaciones del equipo. Cargar el catálogo publicado al cotizar y recalcular al confirmar. El cliente envía IDs, cantidades, canal, campos de entrega y la referencia de mesa. El servidor resuelve disponibilidad, precios, regalos, tarifa y total. También valida horarios, edad declarada, límites y duplicados. Si cambia el precio, mostrar la nueva cotización y pedir confirmación antes del guardado.
2. Separar validación del QR de su interfaz. Regla de operación: Nuevo → Preparando → Listo → Entregado; domicilio puede incluir En camino. Cancelado y Pagado tienen transiciones explícitas por rol; proponer que la vista muestre Pagado con estado de pago separado para poder registrar un pago en caja al inicio. Al guardar el pedido por QR se actualiza la cola en tiempo real. WhatsApp de domicilio usa la respuesta confirmada del servidor. GPS se comparte como enlace transitorio igual que ahora salvo decisión específica de retención.
3. Antes de migrar, hacer exportación privada de Firestore y, si se usan fotos o soportes almacenados, respaldar los archivos relacionados. Incluir menú, pedidos, seguimiento, ventas, cierres, equipo y auditoría, y un inventario de cantidades, totales y documentos sin relación. Registrar reglas, índices y roles/configuración de Auth por separado. Probar restauración en entorno de prueba. La exportación administrada requiere facturación habilitada; acordar acceso o un respaldo lógico probado según el plan del proyecto. [Guía oficial de respaldo Firestore](https://firebase.google.com/docs/firestore/manage-data/export-import)
4. Ejecutar conversión en seco, con mapa determinista de IDs, conteos y conciliación por periodo. Normalizar `l/adulto` a `restringido_18`, replicar tamaño y precio efectivo por sabor sin redondeos y respetar días activos. Los precios por día y combos conservan sus reglas. Mantener pedidos históricos intactos. Inferir canal online solo con `entrega.tipo` conocido, conservar `mostrador` como legado y etiquetar datos ambiguos como «sin clasificar». Preservar enlaces de seguimiento y datos de repetir. No enviar WhatsApp para validar la migración.
5. Publicar el esquema nuevo en paralelo con adaptación de lectura y modo de ensayo. Comparar precios, +18, combos, importes, caja y pedidos antes de cambiar el puntero. Pasar los clientes y el panel al camino validado y luego cerrar la creación directa de pedidos legados una vez que se renueve la caché PWA y no haya versiones antiguas activas. Retener el respaldo y una reversión del catálogo por revisión. Si ya entraron pedidos V2, regresar interfaz y adaptar lectura sin restaurar una copia que borre los pedidos nuevos.

## E. Riesgos y decisiones del dueño

| Riesgo | Decisión o insumo que falta |
| --- | --- |
| Precios cliente y lanzamiento de QR pueden crear importes errados, pedidos repetidos o ventas dobles. | Confirmar tratamiento de 2x1 por canal/sede, compatibilidad con otros descuentos, límites por pedido y política ante cambios de precio. Acordar qué día/turno sirve para probar con datos de ensayo. |
| Mesa con QR reenviado o mal rotulado. | Entregar nombre de las sedes activas, lista de mesas/zonas y responsables de rotar QR. Acordar si pedidos locales pueden pagarse antes de servir. |
| Desactivación de pestañas y menú sin datos publicados. | Aprobar etiquetas y orden inicial, Inicio como ruta segura, categorías iniciales y quién publica. La ausencia de sede confirmada se identifica como pendiente en el panel. |
| Datos del local y tarifas sin validar. | Confirmar nombre, dirección, horarios por sede, mapas, fotos, WhatsApp y tarifa fija o zona/barrio. Definir cómo cotizar cuando solo hay GPS, sin asumir una tarifa errónea. |
| Denegación de GPS y exposición de datos. | Definir retención, acceso de cocina y atención a WhatsApp. Mantener coordenadas fuera del registro privado salvo necesidad confirmada y política aplicable. |
| Historial y reportes previos no equivalen necesariamente a caja recibida. | Acordar con el contador criterios de venta, cobro, anulación, devolución, efectivo de apertura y cierres por sede/turno. Confirmar si el domicilio entra a ingresos o es un cobro de tercero. |
| Inventario y margen sin datos. | Entregar costos, unidades, recetas, stocks iniciales y reglas de merma/devolución. Cuando falte un costo, mostrar «pendiente» en margen, sin asumir cero. |
| Roles y continuidad operativa. | Confirmar dueño, cajeros, operadores de cocina y permisos por sede, más quién puede anular, pagar y cerrar. Probar reglas en emulador y permisos desplegados con cuentas controladas antes de habilitar QR. |
| Migración y costos. | Autorizar y comprobar respaldo/ambiente de pruebas. Confirmar el plan Firebase, almacenamiento privado de soportes y presupuesto de lecturas/escrituras y fotos antes de activar. |
| Alcohol y requisitos de publicidad. | Conservar gate +18 y revisar `restringido_18` por producto. Propuesta de texto por confirmar: «Prohibida la venta de bebidas alcohólicas a menores de edad. El exceso de alcohol es perjudicial para la salud». El dueño, contador o asesor debe confirmar el texto exacto vigente y dónde exhibirlo en tienda, promos y QR. El editable debe seguir visible donde aplique. [Ley 124 de 1994, arts. 1 y 3](https://www.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=291#page=1) · [Decreto 780 de 2016](https://www.minsalud.gov.co/normatividad_nuevo/decreto%200780%20de%202016.pdf#page=491) · [Ley 30 de 1986, art. 16 sobre recipientes](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=2774) |
| Eventos y frases. | Aprobar fotos y copys propios y confirmar fechas y condiciones antes de publicar. Rifa queda como estructura futura. Si falta un dato, se mantiene pendiente en el editor y oculto al público. |
| Riesgo de perder el inicio aprobado o de degradar rendimiento. | Confirmar alcance visual con el principio ya acordado: logo grande original, hielo y animaciones conservados. Aceptación V2 incluye pruebas de móvil real, contraste y Lighthouse, además de Playwright. |

Fase 0 lista para revisión. La aprobación del encargo habilita la Fase 1. Los cambios de modelo, el respaldo y `GUIA_ADMIN.md` pertenecen a las fases de implementación.
