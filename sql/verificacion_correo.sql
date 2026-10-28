-- =============================================================================
-- Verificación del correo en el primer ingreso (backend-login, 28/10/2026).
--
-- Al entrar por primera vez con la contraseña temporal (la cédula), el usuario
-- recibe un código de 6 dígitos en su correo y debe escribirlo para definir su
-- contraseña. Así se comprueba que el correo es de quien está entrando.
--
-- Idempotente y en una sola transacción. Los usuarios existentes quedan con
-- correo_verificado_at NULL (sin verificar): no se les bloquea nada.
-- =============================================================================
BEGIN;

-- Cuándo se comprobó que el correo es del usuario (código del primer ingreso
-- o enlace de recuperación). NULL = sin verificar. Si el correo cambia, vuelve
-- a NULL (lo hace backend-estudiantes al editar el usuario).
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS correo_verificado_at timestamptz;

-- Código vigente de cada usuario (uno a la vez). Solo se guarda el hash.
CREATE TABLE IF NOT EXISTS public.codigos_verificacion (
  id           serial PRIMARY KEY,
  usuario_id   integer NOT NULL UNIQUE REFERENCES public.usuarios(id) ON DELETE CASCADE,
  correo       varchar(150) NOT NULL,          -- al que se envió; si el correo cambia, el código no sirve
  codigo_hash  varchar(64) NOT NULL,
  expira_en    timestamptz NOT NULL,
  intentos     integer NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  creado_at    timestamptz NOT NULL DEFAULT now()
);

COMMIT;
