# backend-login

API de autenticación (login, cierre de sesión, recuperación de contraseña
y cambio de clave) construida con **NestJS + Sequelize** (`sequelize-typescript`)
sobre la base de datos PostgreSQL **guanabana3**. El esquema lo crean las
migraciones del proyecto `../database`; este backend nunca sincroniza tablas.

Esta API es el backend que consume el proyecto `frontend-login`.

## Requisitos

- Node.js 18+
- Yarn
- PostgreSQL con la base `guanabana3` creada desde el proyecto `../database`

## Instalación

```bash
yarn install
cp .env.example .env
# Completa .env con tus credenciales de PostgreSQL, JWT y correo (SMTP)
```

### 1. Crear la base de datos

El esquema ya no se importa con archivos `.sql`: vive en las migraciones de
TypeORM del proyecto compartido `../database` (ver su README).

```bash
cd ../database
yarn install
cp .env.example .env   # misma contraseña de PostgreSQL
yarn setup             # crea la base, aplica migraciones y carga datos de ejemplo
```

Los usuarios de ejemplo tienen como contraseña su propia cédula y deben
cambiarla en el primer ingreso.

### 2. Levantar el servidor

```bash
yarn start:dev
```

Por defecto corre en `http://localhost:3001`.

## Endpoints

| Método | Ruta                          | Descripción                                   | Auth |
|--------|-------------------------------|------------------------------------------------|------|
| POST   | `/auth/login`                 | Inicia sesión con RUC/cédula + contraseña       | No   |
| GET    | `/auth/me`                    | Perfil codificado en el token (para reconstruir sesión desde otro proyecto) | Sí |
| POST   | `/auth/logout`                | Cierra la sesión activa                         | Sí   |
| POST   | `/auth/refresh`               | Renueva la sesión móvil con el `refresh_token`  | No   |
| POST   | `/auth/recuperar`             | Envía el correo de recuperación de contraseña   | No   |
| GET    | `/auth/verificar-token/:token`| Valida que un token de recuperación sea válido  | No   |
| POST   | `/auth/reset-password`        | Establece una nueva contraseña con el token     | No   |
| POST   | `/auth/cambiar-clave`         | Cambia la contraseña estando autenticado        | Sí   |

`POST /auth/login` — body:
```json
{ "ruc": "1311111111", "password": "1311111111" }
```

`POST /auth/recuperar` — body:
```json
{ "correo": "admin@guanabana.com" }
```

`POST /auth/reset-password` — body:
```json
{ "token": "…", "newPassword": "NuevaClave123!" }
```

## Web y apps móviles (un solo backend)

Este mismo backend atiende a `frontend-login` **y** a las apps móviles del
grupo. La diferencia es el campo `cliente` al iniciar sesión:

| | Web (`cliente` omitido o `"web"`) | Móvil (`cliente: "movil"`) |
|---|---|---|
| `access_token` | 24 h (`JWT_EXPIRES_IN`) | 1 h (`JWT_MOVIL_EXPIRES_IN`) |
| `refresh_token` | — | 30 días (`REFRESH_MOVIL_DIAS`), se renueva en cada uso |
| Sesiones | 1 activa por usuario | 1 activa por usuario |

Cada usuario puede tener **una sesión web y una móvil a la vez**: entrar
desde el celular no cierra la web. Un segundo login del mismo tipo sí
reemplaza al anterior.

El token sirve en **todos** los backends del proyecto (ej.
`backend-estudiantes`), que lo validan contra la misma tabla `token_session`.

### Flujo en la app móvil

1. **Login**

   ```http
   POST /auth/login
   { "ruc": "1311111111", "password": "••••", "cliente": "movil", "dispositivo": "Samsung A54" }
   ```

   Respuesta:

   ```json
   {
     "access_token": "eyJ...", "token_type": "Bearer", "expires_in": 3599,
     "refresh_token": "k3J...", "refresh_expires_in": 2591999,
     "cliente": "movil", "debe_cambiar_clave": false,
     "usuario": {
       "id": 7, "cedula": "...", "nombres": "...", "rol": "ESTUDIANTE",
       "carrera": { "id": 2, "codigo": "ALIMENTOS", "nombre": "Alimentos" },
       "permisos": ["FITO_CONSULTAR", "POST_COMPRAS", "POST_PROCESAMIENTO"],
       "permisos_detalle": [{ "codigo": "POST_COMPRAS", "nombre": "Solicitar compra de fruta", "modulo": "Postcosecha" }]
     }
   }
   ```

   Si `debe_cambiar_clave` es `true`, lleva al usuario a una pantalla de
   cambio de clave y llama a `POST /auth/cambiar-clave` con `{ "nuevaClave" }`.

2. **Peticiones**: envía `Authorization: Bearer <access_token>`.

3. **Cuando una petición devuelva 401**, renueva y reintenta una vez:

   ```http
   POST /auth/refresh
   { "refresh_token": "k3J..." }
   ```

   Devuelve un `access_token` **y un `refresh_token` nuevos**: guarda ambos,
   porque el refresh anterior deja de servir. Si `/auth/refresh` también
   devuelve 401, la sesión terminó (expiró, se cerró o la cuenta fue
   desactivada): manda al usuario al login.

   Arma el menú de la app con `permisos` (roles, carreras y permisos se
   explican en `../database/README.md`).

4. **Al abrir la app**: si hay tokens guardados, llama a `GET /auth/me`
   (o directamente a `/auth/refresh`) para saber si la sesión sigue viva.

5. **Logout**: `POST /auth/logout` con el `access_token` y borra los tokens
   guardados.

Guarda los tokens en almacenamiento seguro: `flutter_secure_storage`
(Flutter), `expo-secure-store` (Expo/React Native) o `EncryptedSharedPreferences`
(Android nativo). Nunca en `SharedPreferences`/`AsyncStorage` sin cifrar.

Todos los errores tienen el formato
`{ "success": false, "statusCode": 401, "message": "..." }`; `message`
puede ser texto o una lista (errores de validación): muestra el primero.

### Conectar el celular en desarrollo

- El celular **no** puede usar `localhost` (sería el propio teléfono). Usa la
  IP de la PC en la red Wi-Fi, ej. `http://192.168.1.4:3001` (en Windows:
  `ipconfig` → "Dirección IPv4" del adaptador Wi-Fi). Ambos deben estar en
  la misma red.
- El emulador de Android puede usar `http://10.0.2.2:3001`.
- Android (9+) e iOS bloquean HTTP sin cifrar por defecto. Solo para
  desarrollo:
  - Android: `android:usesCleartextTraffic="true"` en `<application>` del
    `AndroidManifest.xml`.
  - iOS: `NSAppTransportSecurity` → `NSAllowsArbitraryLoads` en `Info.plist`.
  - En producción, el backend debe publicarse con **HTTPS**.
- Apps nativas (Flutter, React Native, Kotlin) no necesitan CORS. Si usan
  Expo Web o Ionic/Capacitor, agrega su origen en `CORS_ORIGINS` del `.env`.

## Notas de seguridad

- Las contraseñas se guardan con `bcrypt` (10 rounds).
- Los tokens de recuperación se guardan **hasheados** (SHA-256) y expiran
  a los 15 minutos.
- Después de 5 intentos fallidos de login, la cuenta se desactiva
  automáticamente (se reactiva al recuperar la contraseña).
- Una sesión activa por usuario y tipo de cliente (web / móvil): un nuevo
  login del mismo tipo invalida el anterior.
- Los refresh tokens móviles se guardan **hasheados** (SHA-256) y rotan en
  cada uso: un refresh token ya usado deja de servir.
- Rate limiting incluido vía `@nestjs/throttler` (login y recuperación
  tienen límites más estrictos).
