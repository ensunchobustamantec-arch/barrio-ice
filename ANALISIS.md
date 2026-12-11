# Barrio Ice frente a El Coctelazo

Análisis del 10 de diciembre de 2026. Fase 1 completada; este documento no modifica la tienda.

## Alcance y evidencia

Se visitaron [Barrio Ice](https://barrio-ice.vercel.app/) y [El Coctelazo](https://elcoctelazo.com/) con Chromium y JavaScript ejecutándose, mediante Playwright: **390 × 844 con interacción táctil emulada y 1440 × 900**. Se usaron sesiones independientes. La base del repositorio es `origin/main`, commit `c8a747a`, en la rama nueva `analisis-ux-barrio-ice`.

Se aceptó el control de edad como adulto de prueba, se agregaron productos a los carritos, se cambiaron cantidades y se abrieron formularios y modales. También se probaron búsqueda, producto aleatorio, categorías, idioma, navegación y ubicación de la referencia. No se enviaron mensajes ni se registraron pedidos reales. Para comprobar el mensaje de la referencia se interceptó la apertura de WhatsApp; en Barrio Ice se invocó únicamente el constructor del mensaje con datos ficticios.

Las conclusiones distinguen **observación en navegador**, **lectura del código de Barrio Ice** y **propuesta**. «No observado» en la referencia significa que no apareció en los recorridos probados, no que se haya auditado todo su negocio o su sistema privado. No se probaron teléfonos físicos, instalación real en iOS/Android, lectores de pantalla ni una venta completa en Firebase.

| Evidencia | Barrio Ice | El Coctelazo |
| --- | --- | --- |
| Entrada móvil | [Control de edad](docs/comparativa-2026-12-10/barrio-movil-entrada.jpg) | [Modal promocional](docs/comparativa-2026-12-10/coctelazo-movil-entrada.jpg) |
| Inicio móvil | [Inicio](docs/comparativa-2026-12-10/barrio-movil-inicio.jpg) | [Inicio](docs/comparativa-2026-12-10/coctelazo-movil-inicio.jpg) |
| Catálogo móvil | [Sabores](docs/comparativa-2026-12-10/barrio-movil-catalogo.jpg) | [Búsqueda con resultados](docs/comparativa-2026-12-10/coctelazo-movil-busqueda.jpg) |
| Carrito móvil | [Formulario](docs/comparativa-2026-12-10/barrio-movil-carrito.jpg) | [Formulario](docs/comparativa-2026-12-10/coctelazo-movil-carrito.jpg) |
| Inicio escritorio | [Inicio](docs/comparativa-2026-12-10/barrio-escritorio-inicio.jpg) | [Inicio](docs/comparativa-2026-12-10/coctelazo-escritorio-inicio.jpg) |
| Catálogo escritorio | [Sabores](docs/comparativa-2026-12-10/barrio-escritorio-catalogo.jpg) | [Carta](docs/comparativa-2026-12-10/coctelazo-escritorio-catalogo.jpg) |
| Carrito escritorio | [Pedido](docs/comparativa-2026-12-10/barrio-escritorio-carrito.jpg) | [Pedido](docs/comparativa-2026-12-10/coctelazo-escritorio-carrito.jpg) |
| Flujos adicionales | [Mitad y mitad](docs/comparativa-2026-12-10/barrio-movil-mitad.jpg) | [Ubicación fallida](docs/comparativa-2026-12-10/coctelazo-movil-ubicacion-denegada.jpg), [sedes](docs/comparativa-2026-12-10/coctelazo-escritorio-sedes.jpg), [eventos](docs/comparativa-2026-12-10/coctelazo-escritorio-eventos.jpg) |

Las capturas de la referencia documentan la comparación; no son recursos para incorporar a la web de Barrio Ice. Son capturas del estado actual, sin versiones «después» porque todavía no se implementó el rediseño.

## 1. Diseño visual

**Barrio Ice:** identidad reconocible de hielo y barrio: azul marino, cian, blanco y amarillo en la acción principal. Inter en textos y Saira Stencil One en títulos. El logo oficial tiene presencia, el header conserva una altura cómoda y el escritorio distribuye texto y logo en dos columnas sin solapamiento en 1440 px. Solo se observó tema oscuro.

En móvil el bloque de lanzamiento y el logo ocupan prácticamente la primera pantalla; «Pedir algo frío» queda más abajo. En escritorio hay bastante espacio entre el estado de apertura y el título. El catálogo emplea vasos SVG coloreados; son útiles para mantener el color configurable, pero comunican menos textura, tamaño y apetito que fotografías propias. La pieza lateral destacada del catálogo de escritorio consume espacio adicional junto a las tarjetas.

**El Coctelazo:** fondo casi negro con iluminación cian/rosa, títulos Bebas Neue, texto Inter, fotos recortadas grandes y tarjetas con plataformas luminosas. La mayor diferencia de impacto está en **mostrar el producto**, no únicamente en tener más efectos. El hero móvil también es amplio, pero deja visibles sus llamadas principales en la primera pantalla una vez cerrado el anuncio inicial. En el catálogo se ven dos columnas en móvil y cuatro en escritorio; esto responde a un menú mucho más extenso.

**Dirección recomendada:** conservar la identidad de Barrio Ice y acercar la acción de compra al primer viewport. Mejorar escala y composición de las ilustraciones actuales; habilitar fotografías propias cuando existan. No trasladar la paleta rosa, la tipografía de marca ni las imágenes de la referencia. Revisar el contraste del indicador amarillo sobre la franja clara «En tu pedido», poco legible en la captura móvil.

## 2. Estructura y navegación

Barrio Ice funciona como una página de anclas: lanzamiento, hero, sabores por día, combos, acompañantes, recomendado, ubicación, FAQ y footer. Tiene pedido en el header, acceso flotante al pedido con productos, WhatsApp y control de sonido. «Mis pedidos» y «Repetir mi pedido» ya resuelven visitas recurrentes. En la visita, combos y acompañantes no tenían productos y aun así conservaban título y espacio: conviene ocultar una sección realmente vacía después de cargar, sin confundirla con un error de conexión.

La referencia separa Home, Carta, Sedes y Eventos; además diferencia punto de venta y domicilio. Sus categorías y estados activos ayudan con un catálogo largo. Se comprobó la navegación hasta `#domicilios/micheladas`. Barrio Ice necesita acceso rápido a sus categorías existentes, no reproducir categorías que el negocio no vende ni duplicar el catálogo en dos sistemas.

## 3. Animaciones y microinteracciones

Barrio Ice ya tiene logo flotante, hielo, cinta promocional en movimiento, entradas de tarjetas, confirmación al agregar, rebote del contador, panel del carrito y sonido opcional. El control de edad y el carrito usan overlay. Existen reglas de movimiento reducido en las hojas de estilo y comprobaciones en JavaScript. El código de la intro omite el loading en equipos con puntero fino y hover: es coherente con la instrucción previa de quitarlo en computador, no una función perdida que haya que restaurar.

La referencia combina fotos flotantes, brillo, inclinación con puntero, transiciones de pestañas, notificaciones al agregar y contador animado. «Sorpréndeme» abrió un producto y mostró una confirmación. Su modal promocional inicial captura atención, pero obliga a cerrarlo antes de comprar; su notificación de ubicación fallida ocupa bastante espacio en 390 px. No conviene reproducir esas interrupciones.

La mejora debe reforzar el feedback existente y mantener duraciones cortas, movimiento reducido y contenido comprable aunque falle una animación. No hace falta otra pantalla de espera ni una nueva librería.

## 4. Catálogo y selección

En Barrio Ice se cargaron tres sabores del día, todos marcados +18 durante esta visita. Cada tarjeta permite pequeño, mediano o grande, con precios procedentes de la configuración; las ilustraciones cambian de color. Se añadió Maracuyá pequeño y se armó Maracuyá/Coco mediante el modal de mitad y mitad. La semana muestra siete días con su precio/promoción. Estos datos son una fotografía del día de la revisión, no valores para fijar en el código.

No se encontró buscador ni selección aleatoria en la tienda actual. Granizados, combos y bebidas ya son grupos del modelo, pero no tienen un filtro rápido común. El catálogo de la referencia sí tiene buscador, categorías, subgrupos, etiquetas de novedad y modal con variantes y cantidad. Buscar «mango» devolvió cuatro resultados; «Sorpréndeme» abrió un producto; cambiar a domicilio habilitó agregar al pedido. Algunas opciones y precios dependen del modo elegido en esa referencia.

Propuesta: búsqueda tolerante a tildes, filtros generados desde grupos disponibles y «Sorpréndeme» entre productos realmente disponibles. El resultado aleatorio debe ofrecer elegir, no agregar ni escoger un tamaño sin consentimiento. Conservar disponibilidad por día, +18, tamaños, combos y cálculo existente.

## 5. Carrito, checkout y WhatsApp

**Barrio Ice:** agregar tamaño → abrir pedido → modificar cantidades → nombre y celular → domicilio o recoger → dirección/barrio y referencia → pago → efectivo recibido si corresponde → confirmación +18 → guardar pedido y abrir WhatsApp. Se comprobó que pasar de una a dos unidades actualiza el total y que «Recoger» oculta la dirección. El carrito ya tiene controles −/+; no hay que rehacerlos. No se observó botón «Vaciar pedido» ni quitar una línea directamente; bajar a cero sí elimina el producto.

El formulario es largo en móvil: el total y el botón final están dentro del contenido desplazable; `#send` tiene posición estática. Conviene una zona de acción persistente, con espacio reservado, sin cubrir campos ni botones del sistema. Los inputs de texto comprobados tienen 16 px.

El código de [checkout.js](checkout.js) guarda en Firebase antes de abrir WhatsApp; por eso no se pulsó enviar con un pedido real de prueba. El constructor actual incluye cantidades, tamaño, mezclas, cortesías, +18, cliente, entrega, pago, total y enlace de seguimiento. La prueba del constructor en producción devolvió emojis reales y una URL cuyo texto decodificado era idéntico al mensaje. También pasó `node emoji-link-check.cjs`, desde `tests`: codificación única y UTF-8 sin BOM. Se conserva el helper de [shared/whatsapp.js](shared/whatsapp.js), que actualmente utiliza la página directa `api.whatsapp.com/send/`.

**Referencia:** modal de producto con cantidad → carrito con −/+, quitar y vaciar → nombre y dirección o GPS → WhatsApp. Hay aviso de pedido mínimo y sugerencia para completarlo. Se verificó 2 → 3 → 2 unidades y vaciar. El mensaje interceptado contenía líneas de productos, total, domicilio, dirección, enlace de ubicación y nombre. Usa `wa.me` con el texto codificado y no mostró selección de pagos locales ni seguimiento en el recorrido. No se debe importar su pedido mínimo ni sus restricciones de reparto a Barrio Ice.

## 6. Ubicación y domicilio: brecha prioritaria

Barrio Ice tiene dirección/barrio en un campo y referencia en otro, además del enlace a Maps del local. **Eso no captura la ubicación del cliente.** No hay botón GPS ni coordenadas/enlace de entrega en el mensaje.

Hay dos condicionantes de código importantes:

- [vercel.json](vercel.json) envía `Permissions-Policy` con `geolocation=()`. El navegador confirmó que la función está bloqueada por política. Añadir solamente un botón produciría un fallo de permisos; debe permitirse para el propio origen.
- [firestore.rules](firestore.rules) solo admite `tipo`, `direccion` y `referencia` en `entrega`. Añadir `lat`, `lng` o `barrio` al objeto guardado rompería la validación. Además, [storefront.js](storefront.js) conserva datos del cliente y el último pedido en almacenamiento local: las coordenadas nuevas deben mantenerse fuera de esos objetos.

La referencia ofrece «Usar mi ubicación», dirección manual, vista del mapa y búsqueda de sedes cercanas. Al solicitar ubicación en el contexto sin permiso apareció un aviso que permitía seguir escribiendo. El formulario no desapareció. La inspección del mensaje manual también mostró un enlace de Waze; no debe suponerse que todos sus enlaces son de Google Maps.

Para Barrio Ice: permiso únicamente al tocar; dirección, barrio y referencia siempre disponibles; GPS opcional, corregible y eliminable; enlace Google Maps en WhatsApp. Mantener coordenadas solo en memoria. Un fallo de ubicación no puede bloquear un pedido con dirección manual. El navegador no siempre distingue «GPS apagado» de ubicación no disponible: el texto debe orientar sin afirmar una causa que no se conoce.

## 7. Promociones y marketing

Barrio Ice ya comunica sabores de hoy/mañana, apertura, recomendado y 2x1 en días seleccionados. Durante la visita del jueves no ofreció 2x1 activo; la semana indicaba otro día configurado. Se debe respetar esa decisión del panel y los precios por día. El contador antiguo de lanzamiento ya no aparece; no hay motivo para restaurarlo.

La referencia usa promociones ilustradas, modal de campaña, novedades, recomendaciones por ocasión, sorteo, fecha y enlaces a Instagram. Hay más contenido comercial y más motivos para explorar. Eso no demuestra conversión ni autoriza inventar sorteos para Barrio Ice. Una configuración reutilizable debe mostrar solo campañas reales vigentes, con CTA claro, sin crear una segunda fuente de precios/promociones. No se observaron reseñas verificadas de clientes que justifiquen copiar una supuesta prueba social.

## 8. Contenido, sedes e idioma

El tono de Barrio Ice ya es propio: «Cold Flow», «del barrio», calor de Montería y mitad y mitad. El footer, Instagram, WhatsApp, ubicación y FAQ aportan información útil. Falta desarrollar una historia breve y mostrar de forma más explícita la dirección y los horarios confirmados, aunque ya existe un estado dinámico de apertura y un enlace configurado al mapa.

La referencia aporta identidad cultural, antigüedad, sedes con dirección/horarios/rutas y una sección real de eventos. Se abrieron Sedes y Eventos. El selector ES/EN cambió navegación, descripciones y `html.lang` a inglés; algunos nombres comerciales permanecieron iguales. No se observó selector de idioma en Barrio Ice.

Recomendación: priorizar información local y compra en español. ES/EN queda por detrás de domicilio y catálogo hasta confirmar una necesidad del negocio; si se adopta, usar un único catálogo y diccionario de interfaz, con texto español de respaldo. No inventar sedes, antigüedad, historia, testimonios ni eventos.

## 9. Rendimiento, SEO, accesibilidad y PWA

**Rendimiento:** ambos usan WebP. El logo principal de Barrio Ice transfiere aproximadamente 265 KiB y el isotipo unos 86 KiB, aunque este último se ve a unos 46 × 40 px en el header móvil. La visita móvil descargó la variante grande y la móvil; el service worker también precarga ambas. Hay margen para optimizar dimensiones/selección y revisar la precarga sin perder funcionamiento sin conexión. Los vasos SVG actuales evitan cargar una fotografía distinta por cada sabor.

Como referencia orientativa, la primera navegación móvil de esta sesión registró `loadEventEnd` de 6,39 s en Barrio Ice y 1,77 s en El Coctelazo; en escritorio fueron 2,32 s y 1,74 s. No son LCP, puntuaciones Lighthouse ni una comparación controlada: cambian red, caché, fuentes y Firebase. No permiten concluir que una web sea siempre más rápida. La referencia además carga muchas imágenes; su aspecto no exige adoptar ese mismo coste.

**SEO:** Barrio Ice ya tiene descripción, canonical, Open Graph y Twitter con imagen absoluta, dimensiones y contenido coherente sin promos fijas. También tiene robots y sitemap en el repo. En el DOM revisado de la referencia se observaron título/descripción/theme-color, pero no `og:image` ni canonical. Mantener la ventaja existente; confirmar los datos antes de añadir marcado de negocio local.

**Accesibilidad:** Barrio Ice ofrece labels explícitos, alertas de errores, foco visible, control de edad y carrito modal con fondo inerte. Se comprobó teclado en escritorio: al abrir, foco en cerrar; Tab permanece dentro; Escape cierra y devuelve foco a Pedido. La referencia aporta nombres accesibles en tarjetas y controles, pero varios campos dependen visualmente del placeholder. No trasladar esa limitación. Revisar contraste en chips/avisos y conservar objetivos táctiles cómodos; esta revisión no equivale a certificación WCAG ni prueba con lector de pantalla.

**PWA y carga:** Barrio Ice tiene manifest standalone, iconos normales/maskable y service worker activo; el admin usa su propio worker. La referencia declara manifest, pero no tenía registros de service worker en la sesión probada: no se confirmó instalación ni uso sin conexión. No confundir tener manifest con una PWA plenamente verificada. Los estados de carga/esqueletos existentes deben distinguirse de un catálogo vacío o un fallo de Firebase.

No aparecieron excepciones JavaScript de página en las capturas de estado. En sesiones largas de Barrio Ice hubo peticiones `Firestore/Listen` abortadas: no se observó pérdida del menú, pero tampoco se verificó una reconexión completa ni escritura real. La futura regresión debe incluir ese caso. No se afirma rendimiento de 60 fps ni compatibilidad física iOS/Android sin medirlos.

## 10. Ventajas que se conservan

| Función de Barrio Ice | Evidencia y condición de conservación |
| --- | --- |
| Mayoría de edad | Gate inicial, etiquetas +18 y confirmación en checkout. La referencia mostró aviso legal, no un gate equivalente en la visita. |
| Seguimiento y «Mis pedidos» | Interfaz de historial y enlace con ID en el mensaje; no se generó un pedido nuevo para probar estados reales. No observado en la referencia. |
| Repetir pedido | Acción existente y recuperación del último pedido en código. No se simuló una compra real previa. |
| Mitad y mitad | Modal y combinación Maracuyá/Coco agregada al carrito; no observado equivalente en la referencia. |
| Pagos locales | Efectivo, Nequi, Llaves Bre-B y Bancolombia en el formulario, con campos de efectivo y nota de pago digital. |
| Promos y precios editables por día | Configuración de siete días, tamaños y motor compartido; no reemplazar por mensajes fijos. |
| Catálogo diario, combos y recomendado | Disponibilidad desde Firebase; conservar aunque en esta visita algunos grupos estén vacíos. |
| FAQ | Tres acordeones; se abrió y leyó la explicación de promociones. |
| PWA y funciones del dueño | Mantener rutas separadas, admin, ventas, Excel y estadísticas. No se auditó ni cambió el panel privado en esta fase. |

## Cambios visuales propuestos sobre lo observado

| Before | After | Why |
| --- | --- | --- |
| El logo y lanzamiento desplazan la compra por debajo de la primera pantalla móvil. | Hero más compacto con producto y CTA visible antes. | Llegar al pedido con menos desplazamiento. |
| Ilustraciones pequeñas y espacio lateral amplio en catálogo de escritorio. | Producto con mayor presencia y tarjetas de proporción coherente. | Mejor reconocimiento y aprovechamiento del ancho. |
| Indicador amarillo sobre superficie muy clara. | Indicador con contraste suficiente dentro de la paleta. | Leer con claridad qué ya está en el pedido. |
| Secciones de combos/acompañantes sin productos visibles. | Mostrar grupos con contenido; diferenciar carga, vacío y error. | Evitar sensación de página incompleta. |
| Acción final al fondo de un formulario largo. | Total y acción persistentes con espacio reservado. | Completar sin perder el importe ni tapar campos. |

## Tabla de brechas

Impacto: efecto esperado sobre encontrar productos, completar el pedido y confianza; no es una medición de ventas. Esfuerzo: estimación relativa, incluyendo regresión. «Parcial» exige ampliar algo existente.

| Función / elemento de diseño | ¿Lo tiene El Coctelazo? | ¿Lo tiene Barrio Ice? | Impacto para el cliente | Esfuerzo | Recomendación |
| --- | --- | --- | --- | --- | --- |
| GPS para entrega | Sí, botón probado; fallo con alternativa manual | No; además bloqueado por cabecera | Alto | Medio | Prioridad 1: permiso por gesto, estado en memoria y enlace Maps en WhatsApp. |
| Dirección, barrio y referencia | Campo combinado | Dirección/barrio combinados y referencia | Alto | Medio | Separar visualmente barrio sin romper el esquema de persistencia. |
| Confirmar, corregir y quitar ubicación | Parcial observado: botón y mapa; éxito GPS no verificado | No | Alto | Medio | Confirmación accesible y controles explícitos. |
| Total y acción persistentes | Resumen compacto; no se verificó con teclado físico | No de forma persistente | Alto | Medio | Barra de checkout accesible con safe areas. |
| Quitar línea y vaciar carrito | Sí; vaciar probado | Parcial: − hasta cero | Alto | Bajo | Añadir acciones claras al carrito existente. |
| Buscador | Sí; cuatro resultados para «mango» | No | Medio | Bajo | Filtrar sin alterar datos ni precios. |
| Categorías rápidas | Sí; cambio probado | Grupos sin navegación común | Medio | Bajo | Mostrar solo grupos disponibles. |
| Producto aleatorio | Sí; modal probado | No | Medio | Bajo | Mostrar una opción disponible sin agregar automáticamente. |
| Presencia visual del producto | Fotos propias grandes | Vasos SVG por color | Alto | Medio | Mejorar composición ahora; fotos propias cuando se suministren. |
| Hero con compra visible pronto | Sí tras cerrar promo | Parcial, CTA muy abajo en móvil | Alto | Medio | Compactar y conservar logo/identidad. |
| Campañas reutilizables | Varias campañas visibles; gestión interna no revisada | 2x1 y recomendado dinámicos | Medio | Medio | Configuración de contenido adicional, sin duplicar motor de promos. |
| Eventos y storytelling | Sí, sección abierta | Storytelling breve; sin eventos observados | Medio | Medio | Solo contenido real; ocultar bloques sin datos. |
| Dirección/horarios de sede claros | Sí, varias sedes | Parcial: mapa y apertura | Alto | Bajo | Presentar datos confirmados de la sede actual. |
| ES/EN | Sí, cambio probado | No | Bajo | Medio | Posponer hasta confirmar demanda y mantenimiento. |
| Control de edad y mitad/mitad | Aviso legal; mezcla no observada | Sí, ambos probados en interfaz | Alto | Medio | Conservar y cubrir en regresión. |
| Historial, repetición y seguimiento | No observados | Sí, interfaz/código | Alto | Medio | Conservar; verificar estados con entorno de prueba. |
| Pagos locales explícitos | No observados en checkout | Sí | Alto | Bajo | Mantener todas las opciones. |
| Open Graph y PWA operativa | OG no observado; manifest sin worker registrado | OG completo y worker activo | Alto | Medio | Mantener y optimizar, no sustituir. |
| Optimización de logo/precarga | WebP; coste distinto de catálogo | WebP, variantes descargadas y precargadas | Medio | Bajo | Reducir peso sin degradar marca ni caché offline. |
