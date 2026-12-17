# 0005. JWT de vida corta y refresh token rotativo en cookie HttpOnly

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

La API la consumen el frontend Next.js y el gateway de Socket.IO. Necesitamos sesiones revocables (desactivar un usuario o cambiarle el rol debe surtir efecto rápido), resistencia a XSS y a CSRF, y detección de robo de tokens.

## Opciones consideradas

1. **Sesiones con estado en servidor (cookie + tabla/Redis).** Revocación inmediata, pero cada request consulta el store y complica el handshake de WebSocket entre instancias.
2. **JWT de larga duración en `localStorage`.** Simple, pero un XSS roba la sesión y no se puede revocar.
3. **Access JWT corto en memoria + refresh token rotativo en cookie HttpOnly.** El access token no persiste en el navegador; el refresh token no es legible desde JavaScript y se puede revocar.

## Decisión

Opción 3:

- Access token JWT ≤15 min, solo en memoria del frontend. Se fija `alg`, se validan `iss`, `aud` y `exp`, e incluye `tokenVersion`.
- Refresh token en cookie `HttpOnly; Secure; SameSite=Strict; Path=/auth/refresh`, guardado en BD como hash, agrupado por `family_id`.
- Rotación atómica (`UPDATE ... WHERE revoked_at IS NULL`). Reusar un token ya rotado fuera de una ventana de gracia de ≤10 s revoca toda la familia.
- Las rutas autenticadas por cookie validan `Origin` y usan token CSRF de doble envío.
- Desactivar a un usuario o cambiarle rol/sucursales incrementa `tokenVersion` y revoca sus familias.

## Consecuencias

- Un XSS no puede leer el refresh token; un token robado y reusado se detecta.
- La revocación del access token no es inmediata: tarda como máximo su vida útil, salvo que el guard compare `tokenVersion` contra la BD (decisión a medir en el paso 3).
- El frontend debe refrescar el access token al recargar la página.

## Actualización (2026-12-16, paso 2): el usuario se carga en cada request

El guard JWT no confía en el contenido del token más allá de `sub` y `tv`: en cada request carga el usuario y sus sucursales activas desde la BD y rechaza el token si el usuario está desactivado o si `token_version` cambió. Así la revocación es inmediata, no al expirar el access token.

- Costo: dos consultas indexadas por request. Con la carga estimada (decenas de requests por segundo en pico) es despreciable; si llegara a pesar, se cachea en Redis con invalidación al cambiar `token_version`.
- Alternativa descartada: meter rol y sucursales en el JWT. Ahorra las consultas, pero un cambio de sucursal no surtiría efecto hasta 15 minutos después.
- Paso 2 implementa solo el access token (en memoria en el frontend). Refresh token, cookie, CSRF y rate limiting llegan en el paso 3.
