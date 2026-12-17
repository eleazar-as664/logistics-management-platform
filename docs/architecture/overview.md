# Arquitectura

```mermaid
flowchart LR
    subgraph Client
        WEB["apps/web<br/>Next.js"]
    end

    subgraph API["apps/api · NestJS (monolito modular)"]
        direction TB
        HTTP["REST controllers<br/>guards · ValidationPipe"]
        WS["Socket.IO gateway"]
        MOD["auth · users · branches · deliveries<br/>tracking · audit · outbox · reports · notifications"]
        WORK["BullMQ workers<br/>outbox publisher · notifications · reports"]
        HTTP --> MOD
        WS --> MOD
        WORK --> MOD
    end

    PG[("PostgreSQL<br/>fuente de verdad")]
    RD[("Redis<br/>colas · rate limit · adaptador Socket.IO")]

    WEB -- "HTTPS + JWT" --> HTTP
    WEB -- "WebSocket + JWT" --> WS
    MOD -- "Prisma (logistics_app)" --> PG
    MOD --> RD
    WORK --> RD
```

## Capas dentro de cada módulo

```
controller  →  application service (casos de uso)  →  domain (entidades, reglas, máquina de estados)
                         │                                         ▲
                         └──────────→  repository (interfaz en domain, implementación Prisma en infrastructure)
```

## Flujo de un cambio de estado

1. El controller valida el DTO y el guard verifica rol y pertenencia.
2. El caso de uso abre una unidad de trabajo ([ADR 0001](../adr/0001-modular-monolith.md)).
3. El dominio valida la transición; el repositorio ejecuta el `UPDATE` condicional con `version` ([ADR 0003](../adr/0003-optimistic-locking.md)).
4. En la misma transacción: evento en `delivery_events`, registro en `audit_log`, mensaje en `outbox`.
5. Commit. El worker del outbox publica hacia BullMQ y Socket.IO ([ADR 0004](../adr/0004-transactional-outbox.md)).

Más detalle: [modelo de datos](er-diagram.md) y [máquina de estados](delivery-state-machine.md).
