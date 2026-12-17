# Máquina de estados de la entrega

```mermaid
stateDiagram-v2
    [*] --> PENDING: crear (COORDINATOR)
    PENDING --> ASSIGNED: asignar (COORDINATOR)
    ASSIGNED --> ASSIGNED: reasignar (COORDINATOR)
    ASSIGNED --> PENDING: desasignar (COORDINATOR)
    ASSIGNED --> IN_TRANSIT: iniciar ruta (DRIVER asignado)
    IN_TRANSIT --> DELIVERED: entregar (DRIVER asignado)
    IN_TRANSIT --> FAILED: fallar + motivo (DRIVER asignado)
    FAILED --> PENDING: reintentar (COORDINATOR)
    PENDING --> CANCELLED: cancelar + motivo (COORDINATOR)
    ASSIGNED --> CANCELLED: cancelar + motivo (COORDINATOR)
    IN_TRANSIT --> CANCELLED: cancelar + motivo (COORDINATOR)
    DELIVERED --> [*]
    CANCELLED --> [*]
```

## Tabla de transiciones

| Desde                         | Hacia      | Quién           | Requisito                               | Efectos en la misma transacción                        |
| ----------------------------- | ---------- | --------------- | --------------------------------------- | ------------------------------------------------------ |
| —                             | PENDING    | COORDINATOR     | sucursal de origen dentro de su alcance | evento `CREATED`, auditoría, outbox                    |
| PENDING                       | ASSIGNED   | COORDINATOR     | chofer activo de la misma sucursal      | abre `delivery_assignments`; `assigned_at`             |
| ASSIGNED                      | ASSIGNED   | COORDINATOR     | otro chofer activo de la misma sucursal | cierra la asignación previa (`ended_at`) y abre otra   |
| ASSIGNED                      | PENDING    | COORDINATOR     | —                                       | cierra la asignación activa                            |
| ASSIGNED                      | IN_TRANSIT | DRIVER asignado | —                                       | `in_transit_at`                                        |
| IN_TRANSIT                    | DELIVERED  | DRIVER asignado | —                                       | `delivered_at`; cierra la asignación                   |
| IN_TRANSIT                    | FAILED     | DRIVER asignado | `failure_reason` obligatorio            | `failed_at`; cierra la asignación                      |
| FAILED                        | PENDING    | COORDINATOR     | —                                       | `attempt_count + 1`                                    |
| PENDING, ASSIGNED, IN_TRANSIT | CANCELLED  | COORDINATOR     | `cancel_reason` obligatorio             | `cancelled_at`; cierra la asignación activa, si existe |

Todas las transiciones escriben, en la misma transacción, un evento en `delivery_events`, un registro en `audit_log` y un mensaje en `outbox`.

`DELIVERED` y `CANCELLED` son estados finales.

## Dónde se garantiza

1. **Dominio:** la entidad `Delivery` expone un método por transición y rechaza las no permitidas. Es la fuente de las reglas y donde se prueban todas las combinaciones (permitidas y prohibidas).
2. **Base de datos:**
   - `CHECK` restringe los valores posibles de `status` y exige los motivos. Un `CHECK` no puede comparar el estado anterior con el nuevo.
   - Cada transición es un `UPDATE` condicional `WHERE status = ANY($origenes) AND version = $version`. Con 0 filas afectadas se responde `409 Conflict` ([ADR 0003](../adr/0003-optimistic-locking.md)).
   - Opcional: un trigger `BEFORE UPDATE` con la tabla de transiciones, como tercera barrera.
