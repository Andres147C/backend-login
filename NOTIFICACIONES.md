# Notificaciones globales (campanita del panel)

El menú de AgroGestión (frontend-login) es compartido por todos los módulos, y
la campanita de la barra superior también. Los avisos viven en **backend-login**
(tabla `notificaciones`), así que **cualquier módulo** puede mandar los suyos:
gestión agronómica, producción, fitosanitario, monitoreo, postcosecha...

```
 backend de tu módulo ──POST /notificaciones/enviar──▶ backend-login ──▶ tabla notificaciones
                                                                              │
 frontend-login (campanita) ◀──GET /notificaciones (token del usuario)────────┘
```

## 1. Configuración (una vez)

En el `.env` de **backend-login** y en el `.env` del backend de tu módulo, la
misma clave (mínimo 24 caracteres; nunca se sube a GitHub):

```env
# backend-login/.env
NOTIFICACIONES_CLAVE_SERVICIO=<clave larga y aleatoria>

# .env de tu backend
LOGIN_URL=http://localhost:3001
NOTIFICACIONES_CLAVE_SERVICIO=<la misma clave>
```

Generar una clave:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Sin la clave configurada en backend-login, el envío responde `503`.

## 2. Mandar un aviso

`POST {LOGIN_URL}/notificaciones/enviar` con la cabecera `X-Clave-Servicio`.
Se llama **desde el backend** (servidor a servidor), nunca desde el navegador:
la clave no debe llegar al frontend.

```json
{
  "modulo": "Gestión agronómica",
  "titulo": "Nueva tarea asignada",
  "mensaje": "Poda del lote L-03 para el 12/12/2026",
  "enlace": "/dashboard/agronomia/seguimiento",
  "destinatarios": { "usuarios": [12, 15] }
}
```

Respuesta `201`: `{ "enviadas": 2 }` (cuántos usuarios lo recibieron).

| Campo | Obligatorio | Detalle |
|---|---|---|
| `modulo` | sí | Nombre visible del módulo (máx. 40). Sale como etiqueta en la campanita. |
| `titulo` | sí | Máx. 120 caracteres. |
| `mensaje` | sí | Máx. 1000 caracteres. |
| `enlace` | no | Pantalla del panel a la que lleva al hacer clic. Siempre `/dashboard/...`. |
| `destinatarios` | sí | A quién (ver abajo). Debe tener al menos un criterio. |
| `excluir` | no | A quién no, aunque entre en `destinatarios`. |

### Destinatarios y exclusiones

Los criterios de `destinatarios` **se suman** (basta con cumplir uno). Solo
reciben usuarios **activos**. `excluir` siempre gana.

| Criterio | Ejemplo | Quiénes |
|---|---|---|
| `usuarios` | `[12, 15]` | Esos ids de usuario. |
| `roles` | `["DOCENTE"]` | Todos los de ese rol (`ADMINISTRADOR`, `DOCENTE`, `ESTUDIANTE`). |
| `carreras` | `["ALIMENTOS"]` | Todos los de esa carrera (`AGROPECUARIA`, `ALIMENTOS`). |
| `permisos` | `["AGRO_ACTIVIDADES"]` | Quienes tienen ese permiso (ya sea por su rol o delegado). |
| `todos` | `true` | Todos los usuarios activos (solo `destinatarios`). |

Ejemplo: a quienes atienden despachos, menos los de Alimentos y menos quien hizo el pedido:

```json
{
  "modulo": "Postcosecha",
  "titulo": "Solicitud de 20 kg de guanábana",
  "mensaje": "Alimentos la necesita para el 15/12/2026",
  "enlace": "/dashboard/postcosecha/despacho",
  "destinatarios": { "permisos": ["POST_DESPACHO"] },
  "excluir": { "carreras": ["ALIMENTOS"], "usuarios": [7] }
}
```

### Ejemplo en NestJS

```ts
// Que un fallo del aviso no rompa la operación principal del módulo.
async function notificar(aviso: Record<string, unknown>) {
  try {
    const r = await fetch(`${process.env.LOGIN_URL}/notificaciones/enviar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Clave-Servicio': process.env.NOTIFICACIONES_CLAVE_SERVICIO ?? '',
      },
      body: JSON.stringify(aviso),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) console.warn('Aviso no enviado', r.status, await r.text());
  } catch (e) {
    console.warn('backend-login no responde; aviso no enviado', e);
  }
}
```

### Errores

| Código | Por qué |
|---|---|
| `400` | Falta un campo, texto muy largo, enlace que no empieza con `/dashboard`, o sin destinatarios. |
| `401` | Falta la cabecera `X-Clave-Servicio` o la clave no coincide. |
| `503` | backend-login no tiene `NOTIFICACIONES_CLAVE_SERVICIO` configurada. |

## 3. Lo que hace la campanita (frontend-login)

Ya está hecha; los módulos no tienen que programar nada en el frontend.

- `GET /notificaciones`: las 30 más recientes del usuario y cuántas no leyó.
  Se consulta cada 30 s y al volver a la pestaña.
- `PATCH /notificaciones/:id/leida` y `PATCH /notificaciones/leidas`.
- Cada usuario solo ve y marca **sus** avisos (usa el token de su sesión).
- Al hacer clic lleva a `enlace` dentro del panel.

## 4. Si tu módulo usa la misma base de datos

También se puede insertar directo en la tabla (así lo hace postcosecha dentro
de sus transacciones), pero la ruta HTTP es la forma recomendada: valida los
datos y no depende de conocer las tablas de usuarios, roles y permisos.

```sql
INSERT INTO notificaciones (usuario_id, modulo, titulo, mensaje, enlace)
VALUES ($1, 'Mi módulo', 'Título', 'Mensaje', '/dashboard/...');
```
