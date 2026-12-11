# Arqueo de turno

PWA en español para registrar el arqueo de una gasolinera. Los datos se guardan automáticamente en el `localStorage` del dispositivo; no hay servidor ni sincronización entre dispositivos.
Cada turno pide el rango de facturas y valida que no haya números fuera de rango o repetidos. Los descuentos también usan número de factura. El cuadre admite conteo por denominaciones y genera reportes PDF con jsPDF incluido en la app, sin CDN.

Los datos existentes se conservan al actualizar: los turnos antiguos sin factura inicial la pedirán al volver a abrir la app. Las lecturas y los registros guardados no se eliminan durante la migración local.

## Probar en desarrollo

Requiere Node.js 22.12 o posterior.

```bash
npm install
npm run dev
```

Abre la dirección local que muestra Vite. La prueba automática de cálculo se ejecuta con:

```bash
npm test
```

Para validar la versión de producción y probar el service worker:

```bash
npm run build
npm run preview
```

Abre la dirección de `preview` una vez con conexión para que el navegador descargue los recursos; después puedes desconectarte y volver a abrir la aplicación. En Android/Chrome, usa **Instalar aplicación** o **Agregar a pantalla principal** desde el menú del navegador. La instalación y el service worker requieren HTTPS en producción; `localhost` es válido para probar.

## Publicar

Conecta este proyecto a un repositorio Git y selecciónalo en la plataforma. No requiere variables de entorno ni configuración de backend.

**Vercel**

- Framework preset: **Vite**
- Build command: `npm run build`
- Output directory: `dist`

**Netlify**

- Build command: `npm run build`
- Publish directory: `dist`

Ambas plataformas sirven el sitio por HTTPS y permiten instalar la PWA. Después de abrir el sitio publicado una vez, los archivos de la aplicación quedan disponibles sin conexión. El historial y los reportes permanecen solamente en el almacenamiento local de ese navegador; exporta o comparte tus reportes antes de borrar los datos del navegador o cambiar de dispositivo.
