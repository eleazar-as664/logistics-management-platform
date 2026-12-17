# 0006. Rol único por usuario como enum

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El sistema tiene tres roles fijos (ADMIN, COORDINATOR, DRIVER) y no hay requisito de permisos configurables por el usuario.

## Opciones consideradas

1. **Tablas `roles`, `permissions` y relaciones N:M.** Flexible, pero agrega joins, seeds y pantallas de administración que ningún requisito pide.
2. **`users.role` como enum de Postgres.** Un valor por usuario, validado por la BD, sin joins.

## Decisión

`users.role` como enum `ADMIN | COORDINATOR | DRIVER`. La autorización se expresa con `@Roles()` más reglas de pertenencia por sucursal.

## Consecuencias

- Modelo y guards más simples.
- Si aparecen permisos configurables, se migra a tablas de roles/permisos con un nuevo ADR; el cambio queda acotado al módulo `auth`.
