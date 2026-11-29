# Guía de Uso del Lector de Códigos de Barras - KioscoFlow

## ¿Qué es el Lector de Códigos de Barras?

El lector de códigos de barras es una funcionalidad que permite escanear productos directamente desde la pantalla de caja (POS) para agregarlos al carrito de compra de forma instantánea. Esto agiliza enormemente el proceso de venta, especialmente en momentos de alta demanda.

## Compatibilidad

KioscoFlow es compatible con:
- ✅ Lectores de código de barras USB (plug and play)
- ✅ Lectores de código de barras Bluetooth
- ✅ Lectores láser de mano
- ✅ Lectores tipo pistola
- ✅ Cualquier lector que funcione como teclado (HID)

## Configuración Inicial

### 1. Conectar el Lector de Códigos de Barras

**Para lectores USB:**
1. Conecta el lector al puerto USB de tu computadora
2. Espera a que Windows lo reconozca automáticamente
3. El lector está listo para usar (no requiere instalación de drivers en la mayoría de los casos)

**Para lectores Bluetooth:**
1. Enciende el lector
2. Activa el modo de emparejamiento (consulta el manual de tu lector)
3. En Windows, ve a Configuración > Dispositivos > Bluetooth
4. Selecciona tu lector de la lista y empareja
5. Una vez conectado, está listo para usar

### 2. Asignar Códigos de Barras a los Productos

1. Ve a la sección **"Inventario"** en el menú lateral
2. Haz clic en el botón **"Nuevo Producto"** o edita un producto existente
3. Completa los datos del producto:
   - Nombre
   - Categoría
   - Precio
   - Stock
   - **Código de Barras** (campo nuevo)
   - Emoji/Icono (opcional)
4. En el campo "Código de Barras", puedes:
   - Escribir el código manualmente
   - Escanear el código del producto directamente con el lector
5. Guarda el producto

**Ejemplo de códigos de barras:**
- Coca Cola 500ml: 7790895001017
- Agua Mineral: 7790315001011
- Papas Fritas: 7790310001012

## Uso en el Punto de Venta (POS)

### Método 1: Escaneo Directo (Recomendado)

1. Ve a la sección **"Caja"** en el menú lateral
2. Localiza el campo **"Escanear código de barras..."** (tiene un ícono de código de barras morado)
3. Haz clic en el campo o simplemente comienza a escanear
4. Escanea el producto con el lector
5. El producto se agregará automáticamente al carrito
6. Escucha el "beep" del lector confirmando la lectura
7. El campo se limpiará automáticamente para el siguiente escaneo

**Feedback visual:**
- ✅ Borde verde: Producto encontrado y agregado al carrito
- ❌ Borde rojo: Producto no encontrado en el inventario

### Método 2: Búsqueda Manual (Alternativa)

Si no tienes lector o prefieres buscar manualmente:
1. Usa el campo de búsqueda (ícono de lupa)
2. Escribe el nombre del producto
3. Haz clic en el producto deseado

## Consejos y Mejores Prácticas

### Para una Venta Rápida:
1. Mantén el cursor en el campo de escaneo de códigos de barras
2. Escanea todos los productos del cliente
3. Verifica las cantidades en el carrito
4. Selecciona el método de pago (Cobrar o Fiar)
5. Confirma la venta

### Solución de Problemas:

**El lector no funciona:**
- Verifica que esté conectado correctamente
- Prueba el lector en un bloc de notas para confirmar que funciona
- Asegúrate de que el cursor esté en el campo de escaneo

**El producto no se encuentra:**
- Verifica que el código de barras esté correctamente asignado en el inventario
- Revisa que no haya espacios extra al inicio o final del código
- Confirma que el producto existe en tu inventario

**El lector agrega caracteres extra:**
- Algunos lectores agregan Enter automáticamente (esto es correcto)
- Si agrega otros caracteres, revisa la configuración del lector

### Ventajas del Lector de Códigos de Barras:

✅ **Velocidad:** Reduce el tiempo de venta de minutos a segundos
✅ **Precisión:** Elimina errores de tipeo o selección incorrecta
✅ **Profesionalismo:** Mejora la imagen de tu negocio
✅ **Eficiencia:** Atiende más clientes en menos tiempo
✅ **Comodidad:** No necesitas buscar productos manualmente

## Recomendaciones de Lectores

Para kioscos pequeños y medianos, recomendamos:
- **Lectores USB básicos:** Económicos y confiables (desde $3000-$5000 ARS)
- **Lectores Bluetooth:** Mayor movilidad, ideales para tablets ($8000-$12000 ARS)
- **Marcas recomendadas:** Honeywell, Zebra, Datalogic, o alternativas económicas compatibles

## Preguntas Frecuentes

**¿Necesito internet para usar el lector?**
No, el lector funciona completamente offline.

**¿Puedo usar el lector en mi celular?**
Sí, si tienes un lector Bluetooth compatible con tu dispositivo móvil.

**¿Qué hago si un producto no tiene código de barras?**
Puedes crear códigos de barras personalizados o usar el método de búsqueda manual.

**¿Puedo cambiar el código de barras de un producto?**
Sí, simplemente edita el producto desde la sección Inventario.

---

**Soporte:** Si tienes dudas o problemas, contáctanos a través de Mercado Libre.
