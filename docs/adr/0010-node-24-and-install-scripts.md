# 0010. Node.js 24 LTS y control de scripts de instalación

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El proyecto empezó con Node 22 en `.nvmrc`. Al instalar Prisma 7 aparecieron dos límites: Prisma exige Node 20.19+, 22.12+ o 24+, y `@nestjs/schematics` exige 22.22.3+ o 24.15+. Además, npm 11 (incluido con Node 24) ya no ejecuta scripts de instalación de dependencias si no están aprobados.

## Opciones consideradas

1. **Node 22 LTS.** Funciona, pero su soporte termina en abril de 2027.
2. **Node 24 LTS.** LTS activa, soporte hasta abril de 2028, trae npm 11.

Para los scripts de instalación:

1. **Aprobarlos todos.** Cómodo, pero cualquier dependencia nueva podría ejecutar código al instalarse.
2. **Revisarlos uno por uno** con `npm install-scripts approve|deny`.

## Decisión

Node 24 LTS (`.nvmrc` = 24, `engines.node` >= 24). Los scripts se revisan uno por uno y la decisión queda en `allowScripts` del `package.json` raíz:

- Aprobados, porque los paquetes los necesitan para funcionar: `prisma` y `@prisma/engines` (descargan el motor), `@swc/core` y `esbuild` (verifican su binario nativo).
- Rechazados, porque no hacen falta: `ssh2` (compila una aceleración criptográfica opcional, solo útil con Docker remoto por SSH) y `protobufjs` (chequeo de versión), ambos traídos por Testcontainers.

## Consecuencias

- Las aprobaciones están fijadas a la versión exacta: cuando Dependabot suba uno de esos paquetes, `npm install` avisará y habrá que volver a revisarlo. Es el comportamiento buscado.
- Quien clone el repo necesita Node 24 (`nvm install 24 && nvm use 24`).
- Las pruebas e2e necesitan Docker (Testcontainers), también en CI: los runners `ubuntu-latest` lo traen.
