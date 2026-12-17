# 0001. Monolito modular con transacciones propagadas por Unit of Work

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

Un solo desarrollador, un solo dominio (entregas de una paquetería) y una carga modesta (~3,000 entregas/día, ver supuestos en el agente). Las operaciones centrales (asignar, cambiar estado) deben escribir en la misma transacción el cambio de la entrega, el evento de tracking, la auditoría y el mensaje del outbox. Aun así, queremos límites claros entre módulos para poder razonar sobre cada uno y, si algún día hace falta, extraerlos.

## Opciones consideradas

1. **Microservicios.** Despliegue independiente, pero obliga a consistencia eventual o sagas para operaciones que hoy son una transacción ACID. El costo operativo (varios despliegues, red, observabilidad distribuida) no se justifica con un desarrollador y esta carga.
2. **Monolito sin módulos.** Lo más rápido al inicio, pero cualquier servicio puede tocar cualquier tabla y los límites se erosionan.
3. **Monolito modular.** Una sola app NestJS con módulos (`auth`, `users`, `branches`, `deliveries`, `tracking`, `notifications`, `audit`, `outbox`, `reports`). Cada tabla tiene un módulo dueño; los demás la usan solo a través de su servicio público.

## Decisión

Monolito modular. Cuando un caso de uso necesita escribir en tablas de varios módulos, abre una unidad de trabajo y llama a los servicios públicos de esos módulos (`AuditService.record`, `OutboxService.enqueue`, `TrackingService.appendEvent`). La transacción se propaga con AsyncLocalStorage mediante `@nestjs-cls/transactional` y su adaptador de Prisma, de modo que ningún módulo recibe el cliente de Prisma de otro.

## Consecuencias

- Transacciones ACID sin sagas; un solo despliegue.
- Los límites se mantienen por convención y revisión, no por la red. Se puede reforzar después con reglas de lint de imports entre módulos.
- Si un módulo se extrae, sus llamadas síncronas pasan a ser eventos del outbox, que ya existe.
- Dependencia nueva cuando se implemente: `@nestjs-cls/transactional` (alternativa descartada: pasar `tx` como parámetro explícito en cada repositorio, más verboso y fácil de olvidar).
