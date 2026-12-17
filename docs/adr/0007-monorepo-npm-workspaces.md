# 0007. Monorepo con npm workspaces

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El proyecto tiene una API (NestJS) y un frontend (Next.js) que evolucionan juntos: un cambio de contrato suele tocar ambos. Queremos un solo PR, un solo CI y un solo `docker compose up`.

## Opciones consideradas

1. **Dos repositorios.** Independencia total, pero cambios coordinados en dos PRs y CI duplicado.
2. **Monorepo con Nx o Turborepo.** Caché de tareas y grafo de dependencias; agrega una herramienta y su configuración, innecesaria con dos apps.
3. **Monorepo con npm workspaces.** Viene con npm, sin dependencias extra; scripts raíz que delegan en cada workspace.
4. **pnpm workspaces.** Más rápido y estricto con dependencias fantasma, pero obliga a instalar otra herramienta.

## Decisión

npm workspaces: `apps/api`, `apps/web` y, cuando haga falta compartir tipos o contratos, `packages/*`.

## Consecuencias

- Un solo `package-lock.json` y `npm ci` en CI.
- Sin caché de tareas: si el CI se vuelve lento, se evalúa Turborepo con un nuevo ADR.
