# Logistics Management Platform

Plataforma de gestión de entregas para una paquetería **ficticia** con varias sucursales: los coordinadores crean y asignan entregas, los choferes las ejecutan y reportan su avance, y la administración consulta métricas.

Es un proyecto de portafolio. Su objetivo no es ser grande, sino demostrar criterio de ingeniería: diseño de base de datos, consistencia bajo concurrencia, endpoints protegidos, separación de responsabilidades, pruebas automatizadas y decisiones documentadas.

## Stack

| Capa                | Tecnología                               |
| ------------------- | ---------------------------------------- |
| API                 | NestJS 12 (ESM) + TypeScript 6           |
| Web                 | Next.js 16 (App Router) + React 19       |
| Base de datos       | PostgreSQL 16 + Prisma (desde el paso 2) |
| Colas y tiempo real | Redis 7 + BullMQ + Socket.IO             |
| Pruebas             | Vitest + Supertest + Testcontainers      |
| Infraestructura     | Docker Compose · GitHub Actions          |

## Estructura

```
apps/
  api/        NestJS: módulos por dominio (monolito modular)
  web/        Next.js: panel del coordinador y vista del chofer
docs/
  adr/        decisiones de arquitectura
  architecture/  diagrama de arquitectura, modelo ER, máquina de estados
infra/
  postgres/init/  usuarios de BD (migrador y app)
.claude/agents/   agente de Claude Code del proyecto
```

## Cómo levantarlo

Requisitos: Node.js 24 (`nvm use`), Docker.

```bash
cp .env.example .env          # y reemplaza cada "change-me"
docker compose up -d          # Postgres y Redis, solo en localhost
npm ci                        # también genera el cliente de Prisma
npm run db:migrate -w apps/api
npm run db:seed -w apps/api   # datos ficticios
npm run dev -w apps/api       # http://localhost:3001/health
npm run dev -w apps/web       # http://localhost:3000
```

### Cuentas de prueba (seed)

Todas usan la contraseña de `SEED_USER_PASSWORD` en tu `.env`.

| Correo                    | Rol         | Sucursal |
| ------------------------- | ----------- | -------- |
| `admin@example.test`      | ADMIN       | —        |
| `coord.cdmx@example.test` | COORDINATOR | CDMX-CEN |
| `coord.gdl@example.test`  | COORDINATOR | GDL-NTE  |
| `driver1@example.test`    | DRIVER      | CDMX-CEN |
| `driver2@example.test`    | DRIVER      | CDMX-CEN |
| `driver3@example.test`    | DRIVER      | GDL-NTE  |

## API (paso 2)

| Método y ruta                  | Quién                    | Qué hace                                        |
| ------------------------------ | ------------------------ | ----------------------------------------------- |
| `POST /auth/login`             | público                  | Devuelve un access token (15 min)               |
| `GET /auth/me`                 | autenticado              | Usuario actual y sus sucursales                 |
| `GET /branches/:id/drivers`    | COORDINATOR de esa suc.  | Choferes activos de la sucursal                 |
| `GET /deliveries`              | autenticado              | Lista filtrada por alcance (sucursal o chofer)  |
| `GET /deliveries/:id`          | autenticado, con alcance | Detalle; fuera de alcance responde 404          |
| `POST /deliveries`             | COORDINATOR              | Crea una entrega en una de sus sucursales       |
| `POST /deliveries/:id/assign`  | COORDINATOR              | Asigna o reasigna; body `{ driverId, version }` |
| `POST /deliveries/:id/start`   | DRIVER asignado          | Inicia ruta; body `{ version }`                 |
| `POST /deliveries/:id/deliver` | DRIVER asignado          | Marca entregada; body `{ version }`             |

Todo cambio de estado lleva la `version` que leyó el cliente: si otro la cambió antes, responde `409`.

## Scripts

| Comando                          | Qué hace                                             |
| -------------------------------- | ---------------------------------------------------- |
| `npm run lint`                   | ESLint en todos los workspaces                       |
| `npm run typecheck`              | TypeScript sin emitir                                |
| `npm test`                       | Pruebas unitarias                                    |
| `npm run test:e2e`               | Pruebas e2e contra PostgreSQL real (necesita Docker) |
| `npm run build`                  | Build de producción                                  |
| `npm run format`                 | Prettier                                             |
| `npm run db:migrate -w apps/api` | Crea y aplica migraciones (desarrollo)               |
| `npm run db:deploy -w apps/api`  | Aplica migraciones pendientes (otros entornos)       |
| `npm run db:seed -w apps/api`    | Datos ficticios de desarrollo                        |

## Documentación

- [Arquitectura](docs/architecture/overview.md)
- [Modelo de datos](docs/architecture/er-diagram.md)
- [Máquina de estados de la entrega](docs/architecture/delivery-state-machine.md)
- Decisiones (ADR):
  - [0001 Monolito modular](docs/adr/0001-modular-monolith.md)
  - [0002 Prisma](docs/adr/0002-prisma-orm.md)
  - [0003 Bloqueo optimista](docs/adr/0003-optimistic-locking.md)
  - [0004 Outbox transaccional](docs/adr/0004-transactional-outbox.md)
  - [0005 JWT y almacenamiento de tokens](docs/adr/0005-jwt-and-token-storage.md)
  - [0006 Roles como enum](docs/adr/0006-roles-as-enum.md)
  - [0007 Monorepo con npm workspaces](docs/adr/0007-monorepo-npm-workspaces.md)
  - [0008 Usuarios de base de datos](docs/adr/0008-database-roles.md)
  - [0009 NestJS 12, Vitest y TypeScript 6](docs/adr/0009-nestjs-12-esm-vitest.md)
  - [0010 Node 24 y scripts de instalación](docs/adr/0010-node-24-and-install-scripts.md)

## Hoja de ruta

1. ~~Diseño, Docker Compose, CI~~ ✔
2. ~~Rebanada vertical: login → crear entrega → asignar → entregar → verla en la web~~ ✔
3. Auth completo, usuarios y sucursales, matriz e2e de permisos
4. Entregas y asignación con concurrencia e idempotencia
5. Tracking, outbox, BullMQ y WebSockets
6. Auditoría y reportes
7. Frontend completo

Todos los datos son ficticios y se generan con seeds.
