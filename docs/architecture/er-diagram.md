# Modelo de datos (diagrama ER)

Diseño objetivo. Las tablas se crean de forma incremental en las migraciones de los pasos 2 a 6.
Dueño de cada tabla entre paréntesis (ver [ADR 0001](../adr/0001-modular-monolith.md)).

```mermaid
erDiagram
    users ||--o{ user_branches : "pertenece a"
    branches ||--o{ user_branches : "tiene"
    branches ||--o{ deliveries : "origen de"
    deliveries ||--o{ delivery_assignments : "tiene"
    users ||--o{ delivery_assignments : "chofer de"
    deliveries ||--o{ delivery_events : "historial"
    users ||--o{ refresh_tokens : "posee"
    users ||--o{ password_reset_tokens : "posee"
    users ||--o{ idempotency_keys : "envía"
    users ||--o{ audit_log : "actor de"

    users {
        uuid id PK
        text email UK
        text password_hash
        text full_name
        user_role role "ADMIN | COORDINATOR | DRIVER"
        int token_version
        timestamptz created_at
        timestamptz deactivated_at "null = activo"
    }
    branches {
        uuid id PK
        text code UK
        text name
        text address
        timestamptz created_at
        timestamptz deactivated_at
    }
    user_branches {
        uuid user_id PK,FK
        uuid branch_id PK,FK
        timestamptz assigned_at
        timestamptz ended_at "DRIVER: 1 fila activa (índice único parcial)"
    }
    deliveries {
        uuid id PK
        text tracking_code UK
        uuid origin_branch_id FK
        delivery_status status "enum de Postgres"
        int version "bloqueo optimista"
        text recipient_name
        text destination_address
        timestamptz promised_at
        timestamptz created_at
        timestamptz assigned_at
        timestamptz in_transit_at
        timestamptz delivered_at
        timestamptz failed_at
        timestamptz cancelled_at
        text failure_reason
        text cancel_reason
        int attempt_count
        uuid created_by FK
    }
    delivery_assignments {
        uuid id PK
        uuid delivery_id FK "UNIQUE WHERE ended_at IS NULL"
        uuid driver_id FK
        uuid assigned_by FK
        timestamptz started_at
        timestamptz ended_at
    }
    delivery_events {
        uuid id PK
        uuid delivery_id FK
        text type
        uuid actor_id FK
        jsonb payload
        timestamptz occurred_at "hora del dispositivo"
        timestamptz received_at "hora del servidor"
        uuid client_event_id "UNIQUE (delivery_id, client_event_id)"
    }
    audit_log {
        bigint id PK
        uuid actor_id FK
        text action
        text entity
        uuid entity_id
        jsonb before "campos sensibles ocultos"
        jsonb after
        text request_id
        timestamptz created_at
    }
    outbox {
        uuid id PK "event_id para deduplicar"
        text topic
        jsonb payload "solo IDs, sin PII"
        text request_id
        timestamptz created_at
        timestamptz published_at "null = pendiente"
        int attempts
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        uuid family_id
        text token_hash UK
        uuid replaced_by
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }
    password_reset_tokens {
        uuid id PK
        uuid user_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz used_at
    }
    idempotency_keys {
        uuid user_id PK,FK
        text method PK
        text route PK
        text key PK
        text request_hash
        text status "IN_PROGRESS | COMPLETED"
        int response_code
        jsonb response_body
        timestamptz expires_at
    }
```

## Dueños de las tablas

| Módulo       | Tablas                                                        |
| ------------ | ------------------------------------------------------------- |
| `users`      | `users`                                                       |
| `branches`   | `branches`, `user_branches`                                   |
| `deliveries` | `deliveries`, `delivery_assignments`                          |
| `tracking`   | `delivery_events`                                             |
| `audit`      | `audit_log`                                                   |
| `outbox`     | `outbox`                                                      |
| `auth`       | `refresh_tokens`, `password_reset_tokens`, `idempotency_keys` |
| `reports`    | tablas agregadas y vistas materializadas                      |

## Restricciones e índices que Prisma no expresa

Se escriben a mano en el SQL de la migración ([ADR 0002](../adr/0002-prisma-orm.md)):

- Valores de `status`: los restringe el enum `delivery_status` (no hace falta un `CHECK`).
- `CHECK` de timestamps: cada estado exige el timestamp de cuando se alcanzó (`deliveries_status_timestamps_chk`).
- `CHECK (email = lower(email))` en `users`, y periodos válidos (`ended_at >= started_at`) en `delivery_assignments` y `user_branches`.
- `CHECK (status <> 'FAILED' OR failure_reason IS NOT NULL)` y `CHECK (status <> 'CANCELLED' OR cancel_reason IS NOT NULL)`.
- `UNIQUE (delivery_id) WHERE ended_at IS NULL` en `delivery_assignments` (declarado en `schema.prisma` con el preview `partialIndexes`, no a mano).
- `UNIQUE (user_id) WHERE ended_at IS NULL` en `user_branches`, aplicado solo a choferes (vía trigger o índice sobre una columna de rol denormalizada; se decide en el paso 3).
- `UNIQUE (delivery_id, client_event_id)` en `delivery_events`.
- `REVOKE UPDATE, DELETE` a `logistics_app` y trigger que rechaza cambios en `audit_log` y `delivery_events` ([ADR 0008](../adr/0008-database-roles.md)).

## Índices mínimos

| Índice                                                    | Para qué                                                 |
| --------------------------------------------------------- | -------------------------------------------------------- |
| `deliveries (origin_branch_id, status)`                   | Listados del coordinador filtrados por sucursal y estado |
| `deliveries (promised_at)`                                | Métrica "% a tiempo" y entregas próximas a vencer        |
| `delivery_assignments (driver_id) WHERE ended_at IS NULL` | Entregas activas del chofer                              |
| `delivery_events (delivery_id, occurred_at)`              | Historial de una entrega                                 |
| `outbox (created_at) WHERE published_at IS NULL`          | Lectura de lotes pendientes por el worker                |
| `audit_log (entity, entity_id)`                           | Historial de auditoría de un registro                    |
| `refresh_tokens (family_id)`                              | Revocar una familia completa                             |
