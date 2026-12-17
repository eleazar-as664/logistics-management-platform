# 0004. Patrón outbox transaccional para eventos y notificaciones

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

Cuando cambia el estado de una entrega hay que notificar (WebSocket, colas de BullMQ). Si se publica directamente desde el caso de uso hay dos fallos posibles: se publica y luego la transacción hace rollback (evento fantasma), o se confirma la transacción y el proceso muere antes de publicar (evento perdido).

## Opciones consideradas

1. **Publicar después del commit.** Simple, pero pierde eventos si el proceso cae entre commit y publicación.
2. **Transacciones distribuidas (2PC) entre Postgres y Redis.** Redis no participa en 2PC; no es viable.
3. **Outbox transaccional.** El mensaje se escribe en la tabla `outbox` en la misma transacción que el cambio de estado; un worker lo publica después.
4. **CDC (Debezium / replicación lógica).** Robusto, pero agrega infraestructura desproporcionada para este proyecto.

## Decisión

Outbox transaccional. Un job repetible de BullMQ cada pocos segundos lee lotes con `SELECT ... WHERE published_at IS NULL ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED`, publica hacia las colas y el gateway de Socket.IO, y marca `published_at`. Cada mensaje lleva `event_id` y el `request_id` de origen.

## Consecuencias

- Entrega al menos una vez (at-least-once): los consumidores deduplican por `event_id`.
- Latencia de publicación de unos segundos, aceptable para notificaciones.
- BullMQ no tiene dead-letter nativa: los jobs que agotan reintentos se mueven a `<cola>-dead` desde el listener `failed` y se mide su tamaño.
- La tabla `outbox` necesita limpieza periódica de mensajes publicados.
