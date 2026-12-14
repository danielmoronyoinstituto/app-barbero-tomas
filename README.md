# La Navaja · App de reservas para barbería

Es una web app que se instala en el móvil (PWA). Está hecha con HTML, CSS y JavaScript puros, así que no hay que compilar nada.
Usa **Firebase** para las cuentas y para guardar las reservas.

## Funciones
**Clientes**
- Inicio de sesión con email obligatorio y validado. Opción "Recordarme".
- Registro con nombre, teléfono, email y contraseña repetida. Al registrarse se envía un email para verificar la cuenta.
- Recuperación de contraseña por email.
- Reserva en 5 pasos: servicio → barbero → día y hora → datos → confirmación.
- Horas ocupadas bloqueadas en tiempo real para todos los clientes. La opción "Cualquiera" da el primer barbero libre.
- Nunca hay dos reservas en el mismo hueco, aunque dos clientes reserven en el mismo segundo (se hace con una transacción).
- "Mis citas": citas próximas, con opción de cancelarlas, e historial.

**Barbería (cuenta admin)**
- Pestaña **Agenda** por días, con el nombre, el teléfono (se puede llamar con un toque), el servicio, el barbero y la nota de cada cita.
- Botones para marcar cada cita como atendida o "no vino", o para cancelarla. Muestra el número de citas y la caja prevista del día.

## Modo demo (sin configurar nada)
Mientras `firebase-config.js` tenga los valores de ejemplo, la app funciona en **modo demo**. En ese modo todo se guarda en el propio dispositivo.
- Cuenta de la barbería para probar la agenda: `admin@lanavaja.es` / `admin123` (se cambia en `CONFIG.adminDemo`).
- En modo demo no se envían emails.

Para probarla: dentro de la carpeta, ejecuta `python3 -m http.server 8000` y abre `http://localhost:8000`.

## Activar Firebase (cuentas reales y reservas compartidas)
1. Entra en https://console.firebase.google.com y crea un proyecto. El plan gratuito Spark es suficiente.
2. **Añade una app web** (icono `</>`) y copia el objeto `firebaseConfig` en `firebase-config.js`.
3. **Authentication → Método de inicio de sesión → Correo electrónico/contraseña → Habilitar.**
   - En *Plantillas*, pon el idioma de los emails en español.
   - En *Configuración → Dominios autorizados*, añade el dominio donde publiques la app (por ejemplo, `tubarberia.netlify.app`).
4. **Firestore Database → Crear base de datos** (en una ubicación europea, por ejemplo `eur3`).
5. **Firestore → Reglas**: pega el contenido de `firestore.rules` y pulsa *Publicar*.
6. **Crear la cuenta de la barbería**:
   - Regístrate en la app con el email de la barbería.
   - En *Authentication → Usuarios*, copia el **UID** de esa cuenta.
   - En *Firestore*, crea la colección `admins` con un documento cuyo ID sea ese UID. Puede tener cualquier campo, por ejemplo `rol: "barberia"`.
   - Cierra sesión y vuelve a entrar: aparecerá la pestaña **Agenda**.

## Publicarla
Súbela a un hosting con HTTPS: Netlify, GitHub Pages, Vercel o Firebase Hosting. En Netlify basta con arrastrar la carpeta.
Después, desde el móvil:
- En Android: menú ⋮ → "Instalar aplicación".
- En iPhone: Compartir → "Añadir a pantalla de inicio".

Cada vez que publiques cambios, sube el número de `CACHE` en `sw.js` (`la-navaja-v3` → `v4`...) para que los móviles descarguen la versión nueva.

## Archivos
| Archivo | Para qué sirve |
|---|---|
| index.html | Estructura |
| styles.css | Diseño (los colores están en `:root`) |
| app.js | Lógica. **El bloque `CONFIG`** contiene el nombre, los servicios, los precios, los barberos y el horario |
| firebase-config.js | Claves de tu proyecto Firebase |
| firestore.rules | Reglas de seguridad de la base de datos |
| manifest.json, sw.js, icons/ | Instalación y funcionamiento sin conexión |

## Datos en Firestore
- `usuarios/{uid}`: nombre, teléfono y email del cliente.
- `reservas/{id}`: servicio, barbero, fecha, hora, cliente y estado (`confirmada`, `completada`, `no-show` o `cancelada`).
- `huecos/{fecha_barbero_minuto}`: bloques de 30 minutos ocupados. Evitan las reservas dobles y no contienen datos personales.
- `admins/{uid}`: cuentas de la barbería.

La `apiKey` de Firebase no es secreta, porque identifica el proyecto. La seguridad la dan las reglas de `firestore.rules`.

## Publicarla en Google Play (opcional)
Con la app ya publicada, puedes empaquetarla como app de Android con PWABuilder (pwabuilder.com).
