# Editar la Carta de Barrio Ice

Entra al panel como dueño y abre **Menú → Editar carta**. En **Categorías** puedes cambiar el nombre, el ícono y el color, reordenar las categorías con las flechas y decidir cuáles aparecen. Para quitar una categoría, primero mueve sus productos a otra.

En **Productos**, abre una ficha o crea una nueva. Puedes cambiar la descripción, agregar la URL de la foto, heredar el color de la categoría o elegir uno propio, marcar **Solo mayores de 18** y decidir si el producto está visible o agotado. Para los granizados, elige también los días en que se ofrecen. Cada presentación tiene su precio en pesos colombianos. En los granizados puedes usar un precio fijo o el de la lista de **Precios por día**. Las opciones de regalo y de mitad y mitad requieren una presentación compatible al mismo precio.

**Aplicar a la carta** guarda la ficha en el editor. **Guardar carta** publica los cambios juntos. Para editar varios productos, marca sus casillas y elige la presentación común antes de aplicar un precio. Puedes marcar varios como agotados o duplicarlos. Las copias quedan ocultas hasta que las habilites.

## Respaldo y reversión

El editor descarga una copia JSON de los datos de la carta antes de la primera publicación. Usa **Descargar respaldo** cuando quieras guardar una copia adicional. La publicación añade categorías e identificadores y amplía las listas de sabores, bebidas y combos del documento `tienda/menu`. Los pedidos y las ventas históricas permanecen en sus documentos originales.

Para revertir una primera publicación, restaura las listas `cat`, `bebidas`, `combos`, `dias` y `agotados` del respaldo en `tienda/menu`. Quita los campos `catalogRevision`, `categories` y `alcoholWarning` si estaban ausentes en el respaldo. Conserva los demás campos del documento. Tras revertir, recarga la tienda y comprueba que los tres grupos de productos y los precios por día vuelvan a mostrarse como antes.

El checkout de la Carta publicada carga el menú vigente en Vercel, recalcula el pedido y guarda el seguimiento en el mismo lote. Conserva las reglas actuales de Firebase. La advertencia de alcohol se edita al final del panel de Carta. Confirma el texto exacto vigente antes de publicar. [Marco normativo sobre bebidas alcohólicas](https://www.suin-juriscol.gov.co/biblioteca/DboRegistros/DetailsBasic/El%20contrato%20de%20consumo.pdf#page=56)
