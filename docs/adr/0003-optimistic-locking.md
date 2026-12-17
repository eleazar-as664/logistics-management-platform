# 0003. Bloqueo optimista para cambios de estado de la entrega

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

Dos coordinadores pueden intentar asignar la misma entrega a la vez, o un coordinador cancelarla mientras el chofer la marca en tránsito. Exactamente una operación debe ganar; las demás deben recibir un error claro (`409 Conflict`) en lugar de sobrescribir en silencio.

## Opciones consideradas

1. **Bloqueo pesimista (`SELECT ... FOR UPDATE`).** Serializa a quienes compiten, pero mantiene el lock durante toda la transacción, puede producir esperas largas y deadlocks si el orden de locks no es consistente.
2. **Bloqueo optimista (columna `version`).** Sin locks largos: el `UPDATE` incluye la versión leída y el estado de origen; si otro ganó, afecta 0 filas. Escala bien cuando los conflictos son raros, que es nuestro caso.
3. **Lock distribuido en Redis.** Agrega un punto de falla y no reemplaza la garantía de la BD.

## Decisión

Bloqueo optimista: `UPDATE deliveries SET ..., version = version + 1 WHERE id = $1 AND status = ANY($origenes) AND version = $2`. Si `count === 0` se responde `409`. En la asignación, el índice único parcial `UNIQUE (delivery_id) WHERE ended_at IS NULL` en `delivery_assignments` es una segunda barrera (error Prisma `P2002` → `409`).

`SELECT ... FOR UPDATE SKIP LOCKED` se reserva para el worker del outbox, donde varios workers deben repartirse lotes sin esperarse.

## Consecuencias

- Sin deadlocks ni esperas en el camino caliente.
- El cliente debe manejar `409` (recargar y reintentar si aún aplica).
- Prueba obligatoria: N asignaciones concurrentes sobre la misma entrega → exactamente una exitosa.
