# TaskFlow API — scale-out design (TF-116)

## Requirements
- Functional: task CRUD, assignment, share links (`/s/:code`), assignment notifications (email + push), live updates (SSE).
- Non-functional: p95 < 200 ms, 99.9% availability, no lost assignments, notifications within ~1 min (eventual).

## Estimate
40,000 users × 5% active at peak × 1 req / 10 s ≈ **200 RPS**. Fits one Postgres (+ read replica) and 3 stateless API instances behind a load balancer.

## What changes from today (per-process state → shared)
| Today (`project/api`) | Multi-instance |
|---|---|
| SQLite (`node:sqlite`) | Postgres (same repo interface, D17/D18) |
| In-memory rate limit (D22) | Redis store |
| In-memory Idempotency-Key store (D25) | Redis or a Postgres table with unique key |
| In-process EventEmitter for SSE (D27) | Redis pub/sub (or Postgres LISTEN/NOTIFY); clients resync on reconnect |

## Share links
Random 8-char base62 code, `UNIQUE` column, retry on conflict. `GET /s/:code` → 302 to the task in the web app; the task route still checks auth/ownership. `expires_at`, `revoked_at`.

## Notifications
Outbox row in the same transaction as the assignment → relay → queue → worker (preferences, per-channel jobs, timeouts, backoff + jitter, DLQ after 5). Consumers dedupe by `event_id`. Monitor queue depth, oldest-message age, DLQ size.

## Monolith vs microservices
Stay a modular monolith (feature folders). First extraction candidate: notifications (already async, own failure modes). Prerequisites: tracing/correlation ids (have request ids), outbox.

## NestJS?
Not a rewrite. The layers map 1:1 (module/controller/service/repository, guard = `requireAuth`, pipe = validation, filter = `errorHandler`). Revisit if the team grows and Angular-style conventions pay for the extra dependencies.
