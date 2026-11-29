# Guía: Ofuscación de Código para "De la cocina al asador"

Esta guía explica el concepto de ofuscación y cómo aplicarlo para proteger el domain lock y la lógica de la app.

## 1. ¿Qué es Ofuscar?

Ofuscar es transformar código fuente legible en una "sopa de letras" incomprensible para humanos, pero que **el navegador sí entiende y ejecuta**. Las herramientas de ofuscación:

1. **Renombran variables:** `let clave = "123"` → `var _0xabc1 = '\x31\x32\x33'`
2. **Encriptan textos en hexadecimal**
3. **Desordenan la lógica** sin cambiar lo que hace el programa

### Antes:
```javascript
const dominio = 'estev1000.github.io';
if (host !== dominio) { bloquear(); }
```

### Después (Ofuscado):
```javascript
var _0x9b3a=['\x65\x73\x74\x65\x76\x31\x30\x30\x30\x2e\x67\x69\x74\x68\x75\x62\x2e\x69\x6f'];if(_0x1a2b!==_0x9b3a[0]){_0x4c2d();}
```

## 2. Archivo Original vs. Ofuscado

| Archivo | Uso |
|---------|-----|
| `app.js` | Original editable. **Solo vos lo tenés.** |
| `app.min.js` | Ofuscado. **Este es el que se sube a GitHub Pages.** |

En `index.html` debe enlazarse el ofuscado:
```html
<script src="app.min.js"></script>
```

## 3. Cómo ofuscar este proyecto

1. Andá a **[obfuscator.io](https://obfuscator.io/)**
2. Pegá todo el contenido de `app.js`
3. Hacé clic en **Obfuscate**
4. Descargá el resultado y renombrá a `app.min.js`
5. Reemplazá en `index.html` la referencia a `app.js` por `app.min.js`
6. Subí a GitHub Pages **solo** los archivos ofuscados (nunca subas `app.js` original)
