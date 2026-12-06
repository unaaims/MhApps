-- Base de datos del servicio de avisos (Cloudflare D1, que es SQLite).
-- Crear o actualizar:  npx wrangler d1 execute mhvida-avisos --remote --file schema.sql

-- Un espacio por persona (o por cuenta): su plan de recordatorios SIN títulos.
--   id          huella SHA-256 del código secreto que guarda la app (el código en sí nunca se guarda)
--   plan        {"zona":"Europe/Madrid","recordatorios":[{"id":"…","hora":"08:00"}],"hechos":{"2026-12-06":["…"]}}
--   enviado     último aviso: {"fecha":"…","minuto":480,"ids":[…]} (para repetir cada 30 min y no antes)
CREATE TABLE IF NOT EXISTS espacios (
  id TEXT PRIMARY KEY,
  plan TEXT NOT NULL,
  enviado TEXT,
  actualizado INTEGER NOT NULL
);

-- Un dispositivo que quiere avisos: la dirección de su servicio push (Apple, Google…) y sus claves de cifrado.
CREATE TABLE IF NOT EXISTS suscripciones (
  endpoint TEXT PRIMARY KEY,
  espacio TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  creada INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS suscripciones_espacio ON suscripciones (espacio);
