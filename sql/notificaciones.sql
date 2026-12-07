-- =============================================================================
-- Notificaciones del sistema (campanita del panel en frontend-login).
-- Cualquier módulo puede insertar avisos para un usuario; backend-login los
-- lista y los marca como leídos. Idempotente: se puede ejecutar varias veces.
-- =============================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS public.notificaciones (
  id          SERIAL PRIMARY KEY,
  usuario_id  INTEGER      NOT NULL REFERENCES public.usuarios (id) ON DELETE CASCADE,
  -- Módulo que la generó (ej. «Postcosecha»), para mostrarlo en la campanita.
  modulo      VARCHAR(40)  NOT NULL,
  titulo      VARCHAR(120) NOT NULL,
  mensaje     TEXT         NOT NULL,
  -- Ruta del panel a la que lleva el aviso (siempre /dashboard/...).
  enlace      VARCHAR(200),
  leida_at    TIMESTAMPTZ,
  creado_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT chk_notificaciones_enlace CHECK (enlace IS NULL OR enlace LIKE '/dashboard%')
);

COMMENT ON TABLE public.notificaciones IS 'Avisos para un usuario (campanita del panel); los genera cualquier módulo';

CREATE INDEX IF NOT EXISTS idx_notificaciones_usuario
  ON public.notificaciones (usuario_id, creado_at DESC);
CREATE INDEX IF NOT EXISTS idx_notificaciones_no_leidas
  ON public.notificaciones (usuario_id) WHERE leida_at IS NULL;

COMMIT;
