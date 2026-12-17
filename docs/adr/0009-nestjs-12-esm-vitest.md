# 0009. NestJS 12 en ESM, Vitest en lugar de Jest y TypeScript 6

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

NestJS 12 se publica solo como ESM (`"type": "module"`). El stack original indicaba Jest, cuyo soporte de ESM sigue siendo experimental (`--experimental-vm-modules`). Además, TypeScript 7 ya es `latest`, pero typescript-eslint (`<6.1`) y ts-jest (`<7`) todavía no lo soportan.

## Opciones consideradas

1. **NestJS 11 (CommonJS) + Jest.** Respeta el stack original y está mantenido, pero arranca el proyecto en la versión anterior.
2. **NestJS 12 + Jest en modo ESM.** Mantiene Jest, pero con configuración frágil (mocks de módulos ESM, flags experimentales).
3. **NestJS 12 + Vitest.** ESM nativo y API compatible con la de Jest. esbuild (el transformador de Vitest) no emite metadata de decoradores, que la inyección de dependencias de Nest necesita; se resuelve con `unplugin-swc`.

## Decisión

NestJS 12 con Vitest y `unplugin-swc` (+ `@swc/core`). Supertest y Testcontainers no cambian. TypeScript se fija en `~6.0` hasta que typescript-eslint soporte la 7.

## Consecuencias

- La API es ESM: los imports relativos llevan extensión `.js` (`module: nodenext`).
- Las pruebas importan `describe`, `it` y `expect` desde `vitest` (sin globals).
- Pruebas unitarias en `src/**/*.spec.ts` (`vitest.config.ts`); e2e en `test/**/*.e2e-spec.ts` (`vitest.config.e2e.ts`, archivos en serie).
- Revisar la fijación de TypeScript cuando typescript-eslint publique soporte para la 7.
