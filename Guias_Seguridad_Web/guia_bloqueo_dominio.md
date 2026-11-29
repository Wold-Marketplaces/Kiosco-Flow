# Guía Rápida: Bloqueo por Dominio (Domain Lock)

Esta es una técnica fundamental para evitar que otras personas descarguen tus aplicaciones web (HTML, CSS y JS puro) y las alojen en sus propios servidores y dominios sin tu permiso.

## ¿Cómo funciona?
Mediante JavaScript, la aplicación lee en la barra de direcciones del navegador en qué página está siendo ejecutada. Si la página no coincide con tu dominio autorizado (por ejemplo, tu cuenta de GitHub Pages), la aplicación borra la pantalla y bloquea la ejecución.

## Implementación en "De la cocina al asador"

El dominio bloqueado configurado es: **`estev1000.github.io`**

El código ya está agregado al principio de `app.js`. Si necesitás cambiarlo, editá esta línea:

```javascript
const dominioPermitido = 'estev1000.github.io';
```

Permite ejecución local (`localhost`, `127.0.0.1`) para pruebas.

> [!WARNING]
> **LA OFUSCACIÓN ES OBLIGATORIA antes de distribuir**
> Si publicás este código en texto plano, cualquiera puede borrar el bloqueo. Pasá siempre `app.js` por [obfuscator.io](https://obfuscator.io/) y entregá solo `app.min.js`.

## Ciclo de Trabajo Correcto
1. Programá con normalidad en `app.js`
2. Probá en `localhost`
3. Ofuscá con obfuscator.io → obtené `app.min.js`
4. Cambiá en `index.html`: `<script src="app.min.js"></script>`
5. Subí **solo** los archivos ofuscados a GitHub Pages. Nunca subas `app.js` original.
