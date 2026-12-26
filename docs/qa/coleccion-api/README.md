# Colección de pruebas de API — Terrun (Bruno)

**Historia:** CTZ-28 (M1, M2 y humo S6) y CTZ-38 (M3 Actividades) · **Responsable:** Rangelis (QA)

## Cómo usar esta colección

1. Instala **Bruno** (https://www.usebruno.com/) y selecciona **Open Collection** apuntando a esta carpeta (`docs/qa/coleccion-api/`).
2. Elige el ambiente arriba a la derecha:
   - **`QA`**: `https://terrun-api-qa.onrender.com` (Render gratis: si lleva > 15 min sin tráfico, la primera llamada a `M13-sistema/01-health` tarda ~1 min en despertar).
   - **`Local`**: `http://localhost:5080` (Docker Compose).
3. Ejecuta las carpetas en orden:
   - `M13-sistema`: guarda automáticamente `termsDocId` y `privacyDocId` desde `GET /legal/current`.
   - `M1-identidad`: registra cuentas descartables `@example.test`, guarda `accessToken`, `refreshToken`, `accessTokenB`, `userIdA`, `userIdB` y valida errores de consentimiento, contraseña común, login, rotación/revocación de refresh y logout.
   - `M2-perfil`: valida `GET /me`, `PATCH /me/profile` (merge patch), `PUT /me/preferences` y `POST /me/photo/upload-url`.
   - `S6-humo`: cubre las verificaciones de barrios (`CTZ-94`, `#239`), rankings (`CTZ-42`), clubes (`CTZ-69`) y control de acceso `403` de administración (`CTZ-77a`, `#219`, `#217`, D-76/D-77).
   - `M3-actividades` (`CTZ-38`): subida idempotente (`MT-09`), solapamiento (`409`), recorte de 200 m (`MT-21`), permisos (`403`), historial y resumen.

## Reglas importantes

- **Sin contraseñas fijas en el repositorio:** los ambientes `QA.bru` y `Local.bru` declaran contraseñas y tokens en `vars:secret` sin valores guardados. Al ejecutar `M1-identidad/03-register-runner-a` y `05-register-runner-b`, el `script:pre-request` genera automáticamente en memoria un correo `@example.test`, un `@handle` y una contraseña aleatoria para esa corrida (igual que `scripts/qa/smoke-s6.sh`), salvo que configures tus propias variables secretas locales en Bruno.
- **Límite de tasa en `/auth/*`:** máximo **10 solicitudes/min por IP** (LLD §3.1). Si ejecutas varios casos negativos seguidos y aparece `429 RATE_LIMITED`, espera los segundos indicados en `Retry-After`.
- **Nunca** apuntes esta colección a producción (`terrun-api-prod.onrender.com`) para crear cuentas o actividades (`docs/06-PRODUCCION.md` §2.5).
- Todas las rutas GPS de prueba usan coordenadas sintéticas en el mar Caribe (`lat 10.0, lon -60.0`), nunca ubicaciones reales.
