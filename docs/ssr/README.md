# Evidencia SSR

Capturas de cada funcionalidad SSR: el prototipo original, la implementacion en el navegador y el codigo fuente (Ver codigo fuente / Ctrl+U) donde se ven los datos generados en el servidor.

<a id="f1"></a>
## F1. Inicio y cierre de sesion

| Prototipo | Implementacion |
| --- | --- |
| ![Prototipo F1](F1-prototipo.png) | ![Implementacion F1](F1-implementacion.png) |

Codigo fuente:

![Codigo fuente F1](F1-codigo-fuente.png)

<a id="f2"></a>
## F2. Inicio y catalogo

| Prototipo | Implementacion |
| --- | --- |
| ![Prototipo F2](F2-prototipo.png) | ![Implementacion F2](F2-implementacion.png) |

Codigo fuente:

![Codigo fuente F2](F2-codigo-fuente.png)

<a id="f3"></a>
## F3. Detalle de producto

| Prototipo | Implementacion |
| --- | --- |
| ![Prototipo F3](F3-prototipo.png) | ![Implementacion F3](F3-implementacion.png) |

Codigo fuente:

![Codigo fuente F3](F3-codigo-fuente.png)

<a id="f7"></a>
## F7. Dashboard

Muestra 4 tarjetas de totales (Productos, Variantes, Unidades en stock, Pedidos) y la tabla de pedidos recientes, mas las acciones rapidas (Gestionar productos, Consultar inventario, Administrar pedidos) segun los permisos del usuario. Lee productos y variantes de PostgreSQL (Sequelize) y los pedidos recientes de MongoDB (Mongoose). Requiere los permisos `products:read:any` y `orders:read:any`.

| Prototipo | Implementacion |
| --- | --- |
| ![Prototipo F7](F7-prototipo.png) | ![Implementacion F7](F7-implementacion.png) |

Codigo fuente:

![Codigo fuente F7](F7-codigo-fuente.png)

<a id="f8"></a>
## F8. Administracion de productos

| Prototipo | Implementacion |
| --- | --- |
| ![Prototipo F8](F8-prototipo.png) | ![Implementacion F8](F8-implementacion.png) |

Codigo fuente:

![Codigo fuente F8](F8-codigo-fuente.png)

<a id="f9"></a>
## F9. Administracion de variantes

Escribe datos con formularios (crear, editar y eliminar, sin modal). Valida que el SKU sea unico (ignorando la propia variante al editar) y que el producto exista; al crear una variante genera tambien su registro de Inventory en cero (stock y reservado) dentro de la misma transaccion. No se puede eliminar una variante si tiene existencias, unidades reservadas o aparece en algun pedido de MongoDB; esta ultima validacion es por variante, no por producto (una variante sin pedidos se puede eliminar aunque otra variante del mismo producto si tenga pedidos).

| Prototipo | Implementacion |
| --- | --- |
| ![Prototipo F9](F9-prototipo.png) | ![Implementacion F9](F9-implementacion.png) |

Codigo fuente:

![Codigo fuente F9](F9-codigo-fuente.png)

<a id="f10"></a>
## F10. Inventario

| Prototipo | Implementacion |
| --- | --- |
| ![Prototipo F10](F10-prototipo.png) | ![Implementacion F10](F10-implementacion.png) |

Codigo fuente:

![Codigo fuente F10](F10-codigo-fuente.png)
