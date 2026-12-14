# La Navaja · App de reservas para barbería

Web app instalable en el móvil (PWA). HTML, CSS y JavaScript puros: no hay que compilar nada.

## Qué incluye
- Reserva en 5 pasos: servicio → barbero → día y hora → datos → confirmación
- Huecos ocupados bloqueados automáticamente (por barbero y duración del servicio)
- Opción "Cualquiera" que asigna el primer barbero libre
- Pestaña "Mis citas" con cancelación
- Pestaña "Info" con dirección, teléfono y horario
- Instalable en Android e iPhone y funciona sin conexión

## Archivos
| Archivo | Para qué sirve |
|---|---|
| index.html | Estructura de la app |
| styles.css | Diseño (colores en `:root`) |
| app.js | Lógica. **Edita el bloque `CONFIG`** para poner tu nombre, servicios, precios, barberos y horario |
| manifest.json | Nombre e iconos al instalarla |
| sw.js | Funcionamiento sin conexión |
| icons/ | Iconos de la app |

## Cómo probarla
1. En el ordenador: dentro de la carpeta, ejecuta `python3 -m http.server 8000` y abre `http://localhost:8000`.
   (Usa las herramientas de desarrollador en modo móvil para verla como en el teléfono.)
2. En el móvil: súbela a un hosting gratuito con HTTPS (GitHub Pages, Netlify o Vercel: basta con arrastrar la carpeta).
   Abre la URL y elige "Instalar aplicación" (Android) o "Añadir a pantalla de inicio" (iPhone).

## Importante
Las citas se guardan **en el propio móvil** (localStorage). Sirve como prototipo o para un solo dispositivo.
Para que la barbería vea las reservas de todos los clientes hace falta un backend:
sustituye `loadBookings()` y `saveBookings()` en `app.js` por llamadas a Firebase, Supabase o una API propia.

## Publicarla en Google Play (opcional)
Con la PWA ya alojada, puedes empaquetarla como app Android con PWABuilder (pwabuilder.com) o Bubblewrap.
