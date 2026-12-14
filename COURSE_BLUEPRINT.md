# Node.js + Express.js Interview Accelerator

## Beginner-to-senior interview preparation blueprint for a React/Angular frontend developer

**Purpose:** Build a simple, practical, interview-focused learning
website with Claude.\
**Target:** A learner with strong frontend experience (Angular/React),
limited Node.js experience, preparing for a Node.js + React interview at
approximately 6+ years' experience.\
**Completion target:** 7 days maximum; an emergency 2-day route is
included.\
**Learning style:** Concept → visual explanation → runnable code →
guided practice → interview questions → assessment.

------------------------------------------------------------------------

# 1. How to use this blueprint

This file is the **master specification and generation plan**, not the
complete tutorial itself. Give the Master Prompt in Section 12 to Claude
first. Then generate the website in the phases in Section 13, one phase
per Claude session.

Do not ask Claude to generate the entire website in one response. That
usually causes shallow explanations, missing exercises, inconsistent
navigation, and broken examples. Generate one phase at a time and ask
Claude to preserve the same design system, terminology, progress model,
and project architecture.

The website should teach Node.js and Express from first principles, but
prioritize what a 6+ year full-stack interview is likely to test:
runtime understanding, asynchronous JavaScript, API design, middleware,
validation, database interaction, authentication, security, testing,
performance, production readiness, and explaining trade-offs.

**Important honesty rule:** This is an accelerated interview-preparation
course, not a substitute for years of production backend ownership. The
learner must be able to explain what they have actually built and must
not claim experience they do not have.

------------------------------------------------------------------------

# 2. Learning outcomes

By the end, the learner should be able to:

1.  Explain what Node.js is, what it is not, and how it differs from
    browser JavaScript.
2.  Explain V8, libuv, the event loop, non-blocking I/O, the worker
    pool, and why CPU-heavy work can hurt a server.
3.  Write Node.js programs using modules, npm, environment variables,
    file APIs, events, buffers, and streams.
4.  Explain callbacks, promises, async/await, the event loop,
    microtasks, error propagation, and common async bugs.
5.  Build an Express REST API with routing, middleware, controllers,
    services, validation, and centralized error handling.
6.  Design practical HTTP APIs with correct methods, status codes,
    pagination, filtering, sorting, and consistent responses.
7.  Connect an API to a relational database and explain CRUD, indexes,
    joins, transactions, constraints, and connection pooling.
8.  Explain authentication vs authorization; implement a safe
    introductory JWT/session flow and role-based access checks.
9.  Recognize common API security risks and explain practical
    mitigations.
10. Write unit and integration tests for Node.js/Express applications.
11. Explain caching, rate limiting, queues, retries, idempotency,
    logging, monitoring, graceful shutdown, and deployment basics.
12. Build and explain a small full-stack React + Express project.
13. Answer foundational, intermediate, and senior-scenario interview
    questions with clear reasoning and trade-offs.

## What "expert" means in this short course

Use three labels throughout the website:

-   **Must know:** Required for a credible Node.js interview.
-   **Should know:** Common in mid/senior interviews and real projects.
-   **Advanced awareness:** Know the problem, trade-offs, and
    vocabulary; do not spend hours implementing it.

Do not label someone an expert just because they completed the lessons.

------------------------------------------------------------------------

# 3. Prerequisites and setup

## Required knowledge

The learner already knows frontend JavaScript and React/Angular. Briefly
revise, rather than reteach from scratch:

-   `let`, `const`, scope, hoisting, closures
-   objects, arrays, destructuring, spread/rest
-   `this`, prototypes, classes
-   callbacks, promises, async/await
-   ES modules
-   HTTP, JSON, browser devtools, REST basics
-   Git and terminal basics

If a learner struggles with promises, closures, or JavaScript execution
order, provide a short JavaScript bridge lesson before Node internals.

## Recommended tooling

Use a currently supported Node.js LTS release and npm. Do not hard-code
an old version in the course. The generated website should tell learners
to check the official Node.js download page for the current LTS release.

Install:

-   Node.js (LTS) and npm
-   VS Code or another editor
-   Git
-   Postman, Insomnia, or VS Code REST Client
-   A browser
-   SQLite for the smallest local database demo, with PostgreSQL as the
    production-style SQL extension
-   React with Vite for the frontend project

For the first API lessons, avoid adding TypeScript, Docker, Redis,
MongoDB, ORM libraries, and authentication packages all at once.
Introduce them only when the underlying concept is clear.

## First terminal checks

``` bash
node --version
npm --version
node
```

Create a project:

``` bash
mkdir node-interview-lab
cd node-interview-lab
npm init -y
```

Explain what `package.json`, `package-lock.json`, `node_modules`,
scripts, and semantic version ranges mean.

------------------------------------------------------------------------

# 4. Accelerated schedule

## Recommended seven-day plan

  ----------------------------------------------------------------------------
  Day              Focus              Main output               Suggested time
  ---------------- ------------------ ------------------ ---------------------
  1                Node foundations + Small Node                        2--3 h
                   JavaScript async   scripts; explain   
                   revision           runtime and event  
                                      loop               

  2                Node core APIs +   Running Express                   2--3 h
                   Express            server with routes 
                   foundations        and middleware     

  3                REST API design +  CRUD API with                     2--3 h
                   validation +       clean structure    
                   errors                                

  4                Database +         Persisted API with                2--3 h
                   authentication +   protected routes   
                   security                              

  5                Testing +          Tests, logs, rate                 2--3 h
                   performance +      limits, graceful   
                   production         shutdown           
                   practices                             

  6                Full-stack React + Working                           3--4 h
                   Express project    frontend/backend   
                                      integration        

  7                Senior questions + Spoken answers,                   2--3 h
                   mock interview +   coding drills,     
                   revision           weak-area review   
  ----------------------------------------------------------------------------

**Total:** Roughly 15--20 focused hours. If only one hour per day is
available, prioritize the Must know sections and extend the schedule.

## Emergency two-day route

This is a triage plan, not mastery.

### Day 1 --- Runtime and API building

1.  JavaScript async revision: promises, async/await, error handling.
2.  Node architecture: V8, libuv, event loop, non-blocking I/O.
3.  CommonJS vs ES modules, npm, process/env.
4.  Express: server, routes, middleware, request lifecycle.
5.  Build CRUD endpoints with validation and centralized error handling.
6.  Explain the complete request flow without notes.

### Day 2 --- Production thinking and interview practice

1.  Database basics: CRUD, joins, indexes, transactions, connection
    pool.
2.  Authentication vs authorization; JWT and cookies at a
    conceptual/practical level.
3.  Security: input validation, SQL injection, XSS/CSRF context, CORS,
    secrets, rate limiting.
4.  Testing: unit vs integration tests; test one route.
5.  Performance: event-loop blocking, streams, caching, pagination,
    worker threads.
6.  Production: logs, health checks, graceful shutdown, environment
    config.
7.  Build or review the mini project.
8.  Complete a timed mock interview.

**If the interview is tomorrow:** Do not spend time on Kubernetes, deep
Kafka internals, GraphQL implementation, or advanced framework
comparisons. Know what they solve and focus on the core API and runtime
topics.

------------------------------------------------------------------------

# 5. Curriculum map --- modules and detailed subtopics

## Module 0 --- JavaScript bridge for backend development

**Priority:** Must know

### Topics

-   Browser JavaScript vs Node.js JavaScript
-   Runtime vs language vs framework
-   Execution context, call stack, lexical scope, closures
-   `this`, arrow functions, prototypes and classes (interview revision)
-   Value vs reference; shallow vs deep copy
-   Destructuring, spread/rest, optional chaining, nullish coalescing
-   CommonJS and ES module syntax preview
-   Callback functions
-   Promise states and chaining
-   `async`/`await`
-   `try/catch` and rejected promises
-   `Promise.all`, `Promise.allSettled`, `Promise.race`, `Promise.any`
-   Sequential vs parallel async operations
-   Race conditions and shared mutable state

### Explain with small code examples

``` js
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function loadDashboard() {
  const [profile, orders] = await Promise.all([
    getProfile(),
    getOrders()
  ]);

  return { profile, orders };
}
```

Explain when parallel work is safe, what happens if one promise rejects,
and when sequential execution is required.

### Practice

1.  Convert a callback function to a promise.
2.  Convert promise chaining to async/await.
3.  Run three async operations sequentially and then in parallel.
4.  Handle one failed operation without losing successful results.
5.  Predict output for closure, promise, timer, and microtask examples.

### Interview questions

-   What is a closure? Give a practical backend example.
-   What is the difference between `==` and `===`?
-   What is the difference between `null` and `undefined`?
-   What happens when an async function throws?
-   `Promise.all` vs `Promise.allSettled`?
-   How can unhandled promise rejections happen?
-   How do you avoid race conditions?

------------------------------------------------------------------------

## Module 1 --- Node.js foundations and architecture

**Priority:** Must know

### Topics

1.  What Node.js is: JavaScript runtime built around V8 and platform
    capabilities.
2.  What Node.js is not: not a language, not Express, not automatically
    multi-threaded application code.
3.  V8: executes JavaScript.
4.  libuv: event loop and asynchronous I/O support; worker pool for
    selected operations.
5.  Single JavaScript execution thread in the usual application model vs
    multiple threads inside the runtime/process.
6.  Synchronous vs asynchronous operations.
7.  Blocking vs non-blocking I/O.
8.  Event-driven architecture and callbacks.
9.  Event loop: timers, poll, check, close callbacks; explain at an
    interview-appropriate level and note version-sensitive details.
10. Microtasks: promise callbacks and `queueMicrotask`;
    `process.nextTick` behavior and why excessive use can starve other
    work.
11. Why CPU-heavy JavaScript can block request handling.
12. Worker pool vs worker threads vs child processes vs cluster.
13. When Node.js is a good fit and when it is not.

### Required diagrams

-   Browser JavaScript runtime vs Node.js runtime.
-   Node request lifecycle: request arrives → JS callback → async I/O
    delegated → event loop continues → completion callback → response.
-   Event loop simplified cycle.
-   Main thread vs worker pool vs worker threads.
-   Blocking vs non-blocking timeline.

### Example: blocking work

``` js
const start = Date.now();
while (Date.now() - start < 3000) {
  // Deliberately blocks JavaScript execution. Never do this in a request handler.
}
console.log("Finished");
```

Contrast with asynchronous I/O using `fs/promises`.

### Practice

-   Predict output of event-loop examples.
-   Identify which snippets block the event loop.
-   Explain why one slow CPU-heavy endpoint can affect unrelated
    requests.
-   Design a strategy for processing a large CPU-heavy task.

### Interview questions

-   Is Node.js single-threaded?
-   What is the event loop?
-   What are V8 and libuv?
-   What is the difference between concurrency and parallelism?
-   Does `async` make CPU-heavy code non-blocking?
-   What is the worker pool?
-   Worker threads vs cluster vs child processes?
-   When would you not choose Node.js?

------------------------------------------------------------------------

## Module 2 --- Node.js core modules and runtime APIs

**Priority:** Must know / Should know

### Topics

-   `node:fs` and `node:fs/promises`
-   `node:path`
-   `node:http` and `node:https`
-   `node:url`
-   `node:os`
-   `node:events` and EventEmitter
-   `node:crypto` basics
-   `Buffer`
-   `process`, `process.env`, `process.argv`, exit codes and signals
-   `__dirname` / `__filename` in CommonJS vs `import.meta.url` in ES
    modules
-   Timers: `setTimeout`, `setInterval`, `setImmediate`
-   Error-first callbacks
-   File permissions and safe path handling
-   Basic file upload/download concepts

### Modules

Teach CommonJS:

``` js
const path = require("node:path");
module.exports = { someFunction };
```

Teach ES modules:

``` js
import path from "node:path";
export function someFunction() {}
```

Compare `require/module.exports` with `import/export`, package `"type"`,
file extensions, and interoperability at a practical level.

### Buffers and streams

-   Why binary data needs buffers
-   Readable, writable, duplex, transform streams
-   `pipe()` and `pipeline()`
-   Backpressure and why it matters
-   Streaming a large file vs reading the entire file into memory

### Practice

1.  Read and write a JSON file.
2.  Build a command-line script that accepts an argument.
3.  Create an EventEmitter and subscribe to an event.
4.  Copy a large file using streams.
5.  Explain what can go wrong if a 2 GB file is read fully into memory.

### Interview questions

-   What is a Buffer?
-   What is a stream?
-   What is backpressure?
-   `readFile` vs `createReadStream`?
-   CommonJS vs ES modules?
-   What is EventEmitter?
-   How should secrets be loaded?
-   What is the difference between `process.exit()` and graceful
    shutdown?

------------------------------------------------------------------------

## Module 3 --- npm, package management and project structure

**Priority:** Must know

### Topics

-   npm and package manager purpose
-   `package.json` and lock files
-   dependencies vs devDependencies
-   scripts
-   semantic versioning: major/minor/patch
-   `^` and `~` at a conceptual level
-   `npm install`, `npm ci`, `npm uninstall`, `npm audit`
-   Environment configuration
-   `.gitignore`
-   Why secrets must not be committed
-   Basic dependency hygiene and supply-chain risk
-   Monorepo awareness (advanced awareness)

### Practice

Create scripts for development, tests, and production startup. Explain
why a lock file is committed and why CI often uses `npm ci`.

------------------------------------------------------------------------

## Module 4 --- HTTP and REST API fundamentals

**Priority:** Must know

### Topics

-   Client-server model
-   DNS/TCP/TLS/HTTP at a high level
-   Request and response structure
-   Methods: GET, POST, PUT, PATCH, DELETE
-   Safe and idempotent methods
-   Status codes: 2xx, 3xx, 4xx, 5xx
-   Headers, body, query params, path params
-   JSON and content types
-   REST resource naming
-   API versioning
-   Pagination: offset vs cursor
-   Filtering, sorting and search
-   CORS and preflight requests
-   Cookies vs local storage (security trade-offs)
-   File upload API design
-   Consistent error response shape
-   Rate limiting and request size limits

### Example API contract

``` http
GET /api/v1/products?page=1&limit=20&sort=price
GET /api/v1/products/:id
POST /api/v1/products
PATCH /api/v1/products/:id
DELETE /api/v1/products/:id
```

Teach the learner to justify method, status code, validation,
authorization, and response format.

### Practice

Design endpoints for users, products, orders, and comments. For each
endpoint, specify method, path, input, output, status codes, and
possible errors.

### Interview questions

-   PUT vs PATCH?
-   POST vs PUT?
-   What makes an operation idempotent?
-   401 vs 403?
-   400 vs 422?
-   Offset vs cursor pagination?
-   What is CORS? Is it authentication?
-   How do you version an API?

------------------------------------------------------------------------

## Module 5 --- Express.js fundamentals

**Priority:** Must know

### Topics

1.  What Express is and what it adds over Node's built-in HTTP module.
2.  Create an Express app and start a server.
3.  Request and response objects.
4.  Routing and route parameters.
5.  Query strings and request bodies.
6.  Built-in middleware such as JSON parsing.
7.  Application-level and router-level middleware.
8.  Third-party middleware.
9.  Middleware order and `next()`.
10. Route handlers and controllers.
11. Error-handling middleware.
12. Express Router and modular routes.
13. Express 4 vs Express 5: explain the relevant async error-handling
    difference; use current supported documentation and do not teach
    outdated patterns as universal.
14. Static assets and file handling awareness.

### Core example

``` js
import express from "express";

const app = express();

app.use(express.json());

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.listen(3000, () => {
  console.log("API listening on port 3000");
});
```

### Middleware example

``` js
function requestLogger(req, res, next) {
  console.log(`${req.method} ${req.originalUrl}`);
  next();
}

app.use(requestLogger);
```

Explain that middleware runs in registration order and can modify
request/response, end the response, or pass control onward.

### Required diagram

`Incoming request → global middleware → router → route middleware → controller → service → repository/database → response`

Show the error path separately:

`throw/rejected promise → error middleware → formatted error response`

### Practice

-   Build a logger middleware.
-   Build an API key middleware for a toy endpoint.
-   Add a router for `/api/v1/tasks`.
-   Add a not-found handler.
-   Add centralized error middleware.
-   Deliberately register middleware in the wrong order and observe the
    failure.

### Interview questions

-   What is middleware?
-   What does `next()` do?
-   What is the difference between `next()` and `next(err)`?
-   Why does middleware order matter?
-   How do you write error-handling middleware?
-   How do you organize a large Express application?
-   How does Express 5 handle rejected route-handler promises?

------------------------------------------------------------------------

## Module 6 --- Build a clean REST API

**Priority:** Must know

### Architecture

Teach a small layered structure:

``` text
src/
  app.js
  server.js
  config/
  routes/
  controllers/
  services/
  repositories/
  middleware/
  validators/
  utils/
  errors/
  tests/
```

Explain the responsibility of each layer. Do not create unnecessary
abstractions for a tiny app.

### Topics

-   Separation of concerns
-   Route → controller → service → repository
-   Request validation and sanitization
-   DTOs and response shaping
-   Centralized error classes
-   Async error propagation
-   Not-found handling
-   Configuration validation at startup
-   Avoiding business logic inside routes
-   Avoiding direct database calls in controllers
-   Dependency injection conceptually
-   Avoiding overengineering

### Build: Task Manager API

Features:

-   Create task
-   List tasks
-   Get one task
-   Update task
-   Delete task
-   Filter by status
-   Pagination
-   Input validation
-   Centralized errors
-   Request logging
-   Tests

### Example error response

``` json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request is invalid",
    "details": [
      { "field": "title", "message": "Title is required" }
    ]
  }
}
```

### Practice

Give the learner incomplete code and ask them to add validation, service
logic, error handling, and tests.

### Interview questions

-   Why separate controller and service?
-   What belongs in a repository?
-   How do you avoid duplicated validation?
-   How do you handle unknown errors?
-   How do you prevent leaking stack traces?
-   How would you structure a growing codebase?

------------------------------------------------------------------------

## Module 7 --- Databases and persistence

**Priority:** Must know for backend roles

Start with SQL and relational concepts. Introduce MongoDB only as a
comparison/awareness section unless the job description explicitly
requires it.

### Topics

-   Database vs database driver vs ORM
-   SQL vs NoSQL: selection trade-offs
-   Tables, rows, columns, primary keys, foreign keys
-   CRUD
-   Joins: INNER, LEFT, RIGHT (conceptual)
-   Constraints and normalization
-   Indexes and query plans
-   Transactions and ACID
-   Isolation levels and concurrency anomalies at a high level
-   Connection pooling
-   Prepared statements / parameterized queries
-   N+1 query problem
-   Migrations and seed data
-   Repository/data-access layer
-   ORM vs query builder vs raw SQL
-   MongoDB documents, collections, indexes, embedding vs referencing
    (awareness)

### Practical database exercise

Create `users` and `tasks` tables. A user can own many tasks. Write
queries to:

1.  Insert a user and task.
2.  List tasks for a user.
3.  Join task data with user data.
4.  Filter incomplete tasks.
5.  Add an index and explain why it helps.
6.  Update related records in a transaction.
7.  Prevent SQL injection using parameterized queries.

### Interview questions

-   SQL vs NoSQL?
-   What is an index? What is its cost?
-   What is a transaction?
-   Explain ACID.
-   What is connection pooling?
-   What is an N+1 query?
-   How do you investigate a slow query?
-   What is a migration?
-   When would you choose MongoDB?

------------------------------------------------------------------------

## Module 8 --- Authentication and authorization

**Priority:** Must know

### Topics

-   Authentication vs authorization
-   Sessions vs JWT
-   Access token vs refresh token
-   JWT structure: header, payload, signature
-   Signing vs encryption
-   Token expiry and rotation
-   Secure cookie attributes: HttpOnly, Secure, SameSite
-   Password hashing vs encryption
-   bcrypt/Argon2 awareness; never store plain-text passwords
-   Role-based access control (RBAC)
-   Resource ownership checks
-   Authentication middleware
-   Refresh-token revocation and logout
-   OAuth 2.0 / OpenID Connect awareness
-   CSRF context for cookie-based auth
-   XSS impact on browser token storage

### Flow diagram

`Login credentials → validate user → compare password hash → issue session/token → client stores credential safely → protected request → authentication middleware → authorization check → controller`

### Practical exercise

Implement a deliberately small local demo:

-   Register a user with a password hash.
-   Login and issue a short-lived access token.
-   Protect `/profile`.
-   Add a role-protected admin route.
-   Explain token expiry and logout limitations.

The course must distinguish a learning demo from a production-ready
identity system. Do not invent a secure refresh-token system in a few
lines of code.

### Interview questions

-   Authentication vs authorization?
-   JWT vs session?
-   Is JWT encrypted?
-   Where should a browser store tokens?
-   What is refresh-token rotation?
-   How do you implement RBAC?
-   How do you prevent users from accessing another user's record?
-   What is CSRF? What is XSS?

------------------------------------------------------------------------

## Module 9 --- Node.js and Express security

**Priority:** Must know

### Topics

-   Validate all untrusted input
-   SQL injection and parameterized queries
-   NoSQL injection awareness
-   XSS and output encoding context
-   CSRF and cookie-based authentication
-   CORS configuration (not an auth mechanism)
-   Secure headers and Helmet
-   Rate limiting and brute-force protection
-   Request body size limits
-   File upload validation and safe storage
-   Path traversal
-   Secrets management
-   Password hashing
-   TLS/HTTPS
-   Dependency vulnerability management
-   Avoid leaking stack traces and secrets in logs
-   Least privilege
-   SSRF awareness
-   Denial-of-service and expensive endpoints
-   Security logging and audit trails

### Practice

Review an intentionally insecure API and identify at least ten issues.
Fix them one at a time and explain the threat.

### Interview questions

-   How do you secure an Express API?
-   What does CORS protect against, and what does it not protect
    against?
-   How do you prevent SQL injection?
-   How do you protect login endpoints?
-   How do you validate uploads?
-   Why should secrets not be stored in source control?
-   What is the principle of least privilege?

------------------------------------------------------------------------

## Module 10 --- Testing and debugging

**Priority:** Must know

### Topics

-   Unit vs integration vs end-to-end tests
-   Node.js built-in test runner awareness
-   Jest/Vitest awareness
-   Supertest for HTTP-level Express tests
-   Mocking dependencies and when not to mock
-   Testing success, validation, auth, not-found, and server-error paths
-   Async test pitfalls
-   Test data setup and cleanup
-   Debugger and breakpoints
-   Structured logs
-   Reproducing bugs
-   Reading stack traces
-   Coverage vs quality

### Practice

Write tests for:

1.  `GET /health`
2.  Create task success
3.  Invalid task body
4.  Missing task
5.  Unauthenticated request
6.  Forbidden role
7.  Service/database failure

### Interview questions

-   Unit vs integration test?
-   What would you mock?
-   How do you test Express routes?
-   How do you test rejected promises?
-   Is 100% code coverage necessary?
-   How do you debug an issue that happens only in production?

------------------------------------------------------------------------

## Module 11 --- Performance, scalability and reliability

**Priority:** Must know concepts; implementation depth varies

### Topics

-   Event-loop blocking
-   CPU-bound vs I/O-bound work
-   Profiling and identifying bottlenecks
-   Memory leaks and common causes
-   Streams and backpressure
-   Pagination and payload size
-   Caching and cache invalidation
-   Redis use cases
-   Cache-aside pattern
-   TTL and stale data
-   Cache stampede awareness
-   Rate limiting
-   Queues and background jobs
-   Retry with exponential backoff and jitter
-   Idempotency
-   Circuit breaker concept
-   Timeouts and cancellation
-   Concurrency limits
-   Horizontal scaling and stateless services
-   Load balancing
-   Graceful shutdown
-   Health checks: liveness vs readiness
-   Database pool sizing
-   Worker threads and child processes
-   Cluster awareness

### Required diagrams

-   Cache-aside read/write flow.
-   Queue producer → broker → consumer → retry/DLQ.
-   Horizontal scaling behind a load balancer.
-   Graceful shutdown sequence.
-   Retry/circuit-breaker timeline.

### Interview questions

-   How do you improve a slow Node API?
-   What causes memory leaks?
-   How do you process a large file?
-   Why use Redis?
-   What is cache invalidation?
-   What is idempotency?
-   How do you avoid duplicate payment/order processing?
-   What is a dead-letter queue?
-   What happens when a downstream service is slow?
-   How do you scale a Node service?
-   How do you shut down without dropping in-flight requests?

------------------------------------------------------------------------

## Module 12 --- Production readiness and deployment

**Priority:** Should know

### Topics

-   Development vs production configuration
-   Environment variables and schema validation
-   Structured logging and correlation/request IDs
-   Metrics: request count, latency, error rate, saturation
-   Distributed tracing awareness
-   Health and readiness endpoints
-   Graceful shutdown on SIGTERM/SIGINT
-   Docker fundamentals: image, container, port, environment
-   CI pipeline: install, lint, test, build, deploy
-   Reverse proxy and TLS awareness
-   Process managers/container orchestration awareness
-   Database migrations during deployment
-   Rollback and backward-compatible API changes
-   Secrets in deployment environments
-   Basic cloud deployment concepts

### Interview questions

-   What happens when your Node process crashes?
-   How do you deploy an Express API?
-   How do you configure different environments?
-   What should a health endpoint check?
-   How do you monitor API performance?
-   How do you handle graceful shutdown?

------------------------------------------------------------------------

## Module 13 --- React + Node integration

**Priority:** Must know for full-stack role

The learner already knows React. Keep this module focused on integration
and architecture, not React fundamentals.

### Topics

-   React frontend calling Express APIs
-   API base URL configuration
-   Loading, success, empty, and error states
-   CORS in local development
-   Authentication flow and credential handling
-   Form validation: frontend vs backend
-   API contract consistency
-   BFF (Backend for Frontend) concept
-   Avoid trusting frontend validation
-   Avoid exposing secrets in frontend environment variables
-   Handling pagination and server-side filtering
-   Optimistic updates and rollback awareness
-   Uploading files from React to an API

### Practice

Build a React task list that uses the Task Manager API. Include loading,
empty, error, create, update, delete, and filter states.

### Interview questions

-   How does React communicate with Node?
-   Why validate on both frontend and backend?
-   What is CORS?
-   What belongs in a BFF?
-   How do you handle expired authentication?
-   How do you prevent API secrets from being exposed in React?

------------------------------------------------------------------------

# 6. Required projects

Build projects progressively. Do not create unrelated sample apps for
every topic.

## Project A --- Node fundamentals lab

**Time:** 45--60 minutes

-   CLI input
-   Read/write JSON file
-   Events
-   Async functions
-   Error handling
-   Streams demo

**Goal:** Understand Node APIs without Express.

## Project B --- Express Task Manager REST API

**Time:** 3--4 hours

Features:

-   CRUD endpoints
-   Router/controller/service/repository layers
-   Validation
-   Centralized errors
-   Filtering and pagination
-   Request logging
-   Unit/integration tests
-   SQLite persistence (or an in-memory repository first)

**Goal:** Demonstrate a complete API request lifecycle.

## Project C --- Full-stack React + Express task manager

**Time:** 2--4 hours after Project B

-   React frontend
-   Express backend
-   CRUD integration
-   Loading/error states
-   CORS configuration
-   Environment configuration

**Goal:** Connect existing frontend knowledge to backend implementation.

## Project D --- Senior extension challenge

**Time:** 1--2 hours; implement only selected items

Choose at least three:

-   Authentication and role checks
-   Rate limiting
-   Redis cache-aside (concept or optional implementation)
-   File streaming
-   Idempotent create endpoint
-   Graceful shutdown
-   Request ID and structured logging
-   Integration tests

**Goal:** Explain production trade-offs and failure handling.

## Project architecture

``` text
React UI
   |
   | HTTP / JSON
   v
Express API
   |
   +--> Middleware: request ID, logging, CORS, auth, validation
   |
   +--> Routes
          |
          v
       Controllers
          |
          v
        Services
          |
          v
      Repositories
          |
          v
      SQLite / PostgreSQL

Cross-cutting:
- centralized errors
- tests
- configuration
- logging
- health checks
```

------------------------------------------------------------------------

# 7. Senior interview preparation --- question bank blueprint

The generated website must create a question bank with concise answers
and deeper explanations. Each question should have: - Difficulty:
Beginner / Intermediate / Senior - Priority: Must know / Should know /
Advanced awareness - Short answer (30--60 seconds) - Detailed
explanation - Code or scenario where useful - Common wrong answer -
Follow-up question - "Explain in your own words" prompt

## Core Node.js

1.  What is Node.js?
2.  Is Node.js single-threaded?
3.  Explain V8 and libuv.
4.  Explain the event loop.
5.  What are event-loop phases?
6.  What is the difference between `setTimeout`, `setImmediate`, and
    `process.nextTick`?
7.  What are microtasks?
8.  What is non-blocking I/O?
9.  What blocks the event loop?
10. How do worker threads work?
11. Worker threads vs cluster vs child process?
12. What are streams and backpressure?
13. What is a Buffer?
14. CommonJS vs ES modules?
15. How do you handle uncaught errors and rejected promises?
16. How do you debug memory leaks?
17. What are common causes of high CPU?
18. How do you handle large files?

## Express and API design

19. What is Express?
20. Explain middleware.
21. What is the request lifecycle?
22. Why does middleware order matter?
23. How do you handle async errors?
24. How do you structure an Express app?
25. Controller vs service vs repository?
26. PUT vs PATCH?
27. What is idempotency?
28. How do you design pagination?
29. How do you version APIs?
30. How do you validate input?
31. How do you standardize error responses?
32. How do you upload files safely?

## Database

33. SQL vs NoSQL?
34. What is an index?
35. Explain ACID.
36. What are transactions?
37. What is connection pooling?
38. What is an N+1 query?
39. How do you optimize a slow query?
40. How do you prevent SQL injection?
41. How do you handle concurrent updates?
42. What are migrations?

## Security

43. Authentication vs authorization?
44. JWT vs session?
45. Is JWT encrypted?
46. Where should tokens be stored in a browser?
47. What are refresh tokens?
48. What are XSS and CSRF?
49. What is CORS?
50. How do you secure an Express API?
51. How do you protect against brute force?
52. How do you store passwords?

## Testing and operations

53. Unit vs integration vs E2E?
54. How do you test an Express route?
55. What should you mock?
56. How do you debug production errors?
57. What is structured logging?
58. What are liveness and readiness?
59. Explain graceful shutdown.
60. How do you deploy a Node API?

## Senior scenario questions

61. One endpoint is slow. How do you investigate?
62. API latency increased after a release. What do you do?
63. CPU is high but memory is normal. How do you debug?
64. Memory usage grows continuously. What do you inspect?
65. A downstream API is unreliable. How do you protect your service?
66. A client retries a payment request. How do you prevent duplicate
    payment?
67. A CSV upload contains millions of rows. How do you process it?
68. How would you design a notification service?
69. How would you scale a Node API to multiple instances?
70. How do you avoid losing jobs when a process restarts?
71. How would you design a multi-tenant API?
72. How would you introduce a breaking API change?
73. How do you handle database schema changes with zero/low downtime?
74. A user can access another user's record by changing an ID. How do
    you fix it?
75. How do you decide between a monolith and microservices?

## JavaScript coding questions

Include runnable exercises for:

-   Reverse a string
-   Find first non-repeating character
-   Remove duplicates
-   Frequency counter
-   Flatten an array
-   Group objects by property
-   Deep clone limitations
-   Implement debounce/throttle
-   Promise sequencing
-   Run tasks with a concurrency limit
-   Retry an async function
-   Implement a simple event emitter
-   Find a memory/performance issue in a snippet

Do not make the course a DSA marathon. Focus on practical JavaScript and
async coding.

------------------------------------------------------------------------

# 8. Interactive learning requirements

The website should be useful, not merely decorative. Build these
interactions progressively.

## Essential

1.  **Code playground:** Editable code area with Run and Reset. If
    browser execution is unavailable, use prewritten input/output
    simulations and label them honestly.
2.  **Predict the output:** Show code, let learner choose or type
    output, then reveal explanation.
3.  **Event loop visualizer:** Step through synchronous code, timers,
    promise microtasks, and `process.nextTick` at a simplified
    conceptual level. Clearly label simplifications and Node-version
    caveats.
4.  **Request lifecycle visualizer:** Click Next to move from request →
    middleware → route → controller → service → database → response.
5.  **Middleware ordering exercise:** Reorder middleware blocks and see
    which handlers run.
6.  **HTTP status code quiz:** Match scenario to status code.
7.  **API design exercise:** Choose method, route, status code, and
    validation for a scenario.
8.  **Knowledge checks:** 3--6 questions after each lesson.
9.  **Progress tracker:** Mark lessons complete; persist progress
    locally if the implementation environment supports it.
10. **Flashcards:** Question on front, answer and example on reveal.

## Useful advanced interactions

-   Promise concurrency visualizer
-   Stream/backpressure simulator
-   JWT anatomy explorer (never use a real secret or real token)
-   SQL join visualizer
-   Cache-aside simulator
-   Retry/backoff timeline
-   Authentication request-flow diagram
-   Mock interview timer with question reveal
-   "Explain this code" exercises
-   Senior scenario decision trees

## Accessibility and usability

-   Responsive desktop/mobile layout
-   Clear typography and short paragraphs
-   Keyboard-accessible controls
-   Visible focus states
-   No tiny text
-   Light/dark theme if feasible
-   Avoid excessive animation
-   Diagrams must have text explanations
-   Code blocks must be copyable
-   Every interactive example must also have a static explanation

------------------------------------------------------------------------

# 9. Teaching format for every lesson

Every lesson page must follow this template:

1.  **Why this matters** --- relate the topic to backend
    work/interviews.
2.  **Prerequisite** --- what the learner should already know.
3.  **Simple explanation** --- plain English, no unexplained jargon.
4.  **Frontend analogy** --- connect to Angular/React only when it
    genuinely helps; explain where the analogy breaks.
5.  **Diagram** --- Mermaid flowchart/sequence diagram or clear SVG.
6.  **Code walkthrough** --- complete runnable code, expected output,
    and line-by-line explanation.
7.  **Real-world use** --- where this appears in a production API.
8.  **Common mistakes** --- at least three where appropriate.
9.  **Interview answer** --- concise spoken answer.
10. **Follow-up questions** --- what an interviewer may ask next.
11. **Hands-on practice** --- at least two tasks, one guided and one
    independent.
12. **Knowledge check** --- 3--6 questions with explanations.
13. **Quick revision** --- five key takeaways.
14. **Completion checklist** --- observable skills, not just "read the
    page".

Do not overload one page. Split a large subject into multiple short
lessons.

------------------------------------------------------------------------

# 10. Accuracy and content rules

Claude must follow these rules throughout content generation:

1.  Use current official Node.js and Express documentation as the
    primary technical source.
2.  Use the current supported Node.js LTS release in examples. State the
    version tested or intended.
3.  Use a current stable Express release and clearly distinguish Express
    4 and Express 5 behavior when relevant.
4.  Prefer modern JavaScript and ES modules for new examples, while
    teaching CommonJS because it appears in existing projects and
    interviews.
5.  Do not present old callback-only patterns as the recommended
    default.
6.  Explain that Node.js has one main JavaScript execution thread in the
    common model, but the runtime/process uses other threads and
    mechanisms.
7.  Explain event-loop details accurately; do not teach a misleading
    "all async work runs on another thread" model.
8.  Do not claim `async/await` makes CPU-heavy code non-blocking.
9.  Do not claim JWT is encrypted by default.
10. Do not claim CORS is an API authentication/security boundary.
11. Do not store passwords in plain text.
12. Do not place real secrets in frontend code or committed files.
13. Use parameterized database queries.
14. Avoid deprecated packages and insecure examples.
15. Every code sample should be complete enough to run, or explicitly
    marked as pseudocode.
16. Include expected output for runnable examples.
17. Keep the simplest path dependency-light.
18. Explain trade-offs, not just definitions.
19. Never fabricate benchmark numbers, production experience, or
    interview guarantees.
20. Add source links at the end of each lesson or in a references panel.

------------------------------------------------------------------------

# 11. Suggested website navigation

``` text
Node.js Interview Accelerator
│
├── Dashboard
│   ├── 7-day plan
│   ├── 2-day crash plan
│   ├── Progress
│   └── Weak topics
│
├── Start Here
│   ├── How to use this course
│   ├── Setup
│   └── JavaScript bridge
│
├── Learn
│   ├── Node.js foundations
│   ├── Node.js core APIs
│   ├── npm and modules
│   ├── HTTP and REST
│   ├── Express fundamentals
│   ├── Clean API architecture
│   ├── Databases
│   ├── Authentication
│   ├── Security
│   ├── Testing
│   ├── Performance and scaling
│   ├── Production and deployment
│   └── React integration
│
├── Labs
│   ├── Node fundamentals
│   ├── Express CRUD API
│   ├── Database lab
│   ├── Auth lab
│   └── Performance lab
│
├── Projects
│   ├── Task Manager API
│   ├── Full-stack Task Manager
│   └── Senior extension challenges
│
├── Interview
│   ├── Question bank
│   ├── Coding questions
│   ├── Senior scenarios
│   ├── Mock interview
│   └── Final revision
│
└── Reference
    ├── Glossary
    ├── Cheat sheets
    └── Official documentation
```

------------------------------------------------------------------------

# 12. Master prompt for Claude

Copy the complete prompt below into Claude as the first message. Attach
this Markdown blueprint if Claude supports file attachments. If not,
paste the blueprint in sections or place it in the project root as
`COURSE_BLUEPRINT.md`.

------------------------------------------------------------------------

## MASTER PROMPT --- Build the Node.js + Express Interview Accelerator

You are an expert Node.js backend engineer, senior full-stack
interviewer, technical educator, curriculum designer, and frontend
learning-product developer.

I want you to build a polished, interactive, beginner-to-senior
**Node.js + Express.js Interview Accelerator website** using the
attached `COURSE_BLUEPRINT.md`.

### Learner profile

-   6+ years of frontend development experience.
-   Strong practical knowledge of Angular and React.
-   Basic/intermediate JavaScript knowledge.
-   Very limited Node.js and Express.js experience.
-   Preparing for a Node.js + React interview targeting a 6+ years
    experience position.
-   Wants to learn as quickly as possible: ideally two days, maximum one
    week.
-   Needs simple English, practical examples, diagrams, interview
    answers, hands-on coding, and projects.
-   Must understand backend fundamentals rather than memorize
    definitions.

### Primary objective

Build a course website that teaches Node.js and Express from zero to the
level needed to discuss and implement common mid/senior backend tasks in
an interview.

The course must be technically accurate and honest about what can be
learned in a short time. Do not claim that course completion equals
years of production experience.

### Product and teaching principles

1.  Teach in a logical dependency order.
2.  Use simple English and explain every new technical term.
3.  Start with the mental model before showing code.
4.  Connect concepts to Angular/React when useful, but do not force
    analogies.
5.  Explain where frontend analogies stop being accurate.
6.  Use small, complete, runnable examples.
7.  Show expected output and explain code line by line.
8.  Include practical exercises and interview questions in every module.
9.  Prioritize the Must know content.
10. Separate Must know, Should know, and Advanced awareness.
11. Include both a 2-day emergency route and a 7-day recommended route.
12. Use diagrams, flowcharts, sequence diagrams, and interactive
    visualizations.
13. Keep lesson pages short and navigable.
14. Include progress tracking and revision.
15. Do not dump a huge wall of text on one page.

### Technical accuracy

-   Consult current official Node.js and Express documentation.
-   Use a currently supported Node.js LTS release and current stable
    Express version.
-   Use modern JavaScript and ES modules for new code; explain CommonJS
    too.
-   Explain Node.js, V8, libuv, event loop, worker pool, worker threads,
    and non-blocking I/O accurately.
-   Explain Express middleware order and error handling correctly.
-   Distinguish Express 4 and Express 5 async error behavior where
    relevant.
-   Never say that all asynchronous operations run on another thread.
-   Never say that `async/await` makes CPU-heavy JavaScript
    non-blocking.
-   Teach secure password hashing, parameterized SQL, validation, safe
    cookie practices, and secret management.
-   Explain JWT is signed, not encrypted by default.
-   Explain CORS is not authentication.
-   Do not use deprecated APIs or insecure patterns as recommended
    examples.
-   Include source links for important lessons.
-   State assumptions and version-specific behavior.

### Required course modules

Follow the module sequence and scope in `COURSE_BLUEPRINT.md`:

1.  JavaScript bridge for backend
2.  Node.js foundations and architecture
3.  Node.js core modules and runtime APIs
4.  npm, modules, and project structure
5.  HTTP and REST
6.  Express fundamentals
7.  Clean REST API architecture
8.  Databases and persistence
9.  Authentication and authorization
10. Node.js/Express security
11. Testing and debugging
12. Performance, scalability, and reliability
13. Production readiness and deployment
14. React + Node integration
15. Senior interview question bank and mock interviews

Do not skip a module silently. If a module is too large, split it into
clearly named lessons.

### Required lesson template

Every lesson should contain:

-   Why this matters
-   Learning objectives
-   Prerequisites
-   Simple explanation
-   Frontend analogy (when useful)
-   Diagram
-   Code example
-   Expected output
-   Line-by-line walkthrough
-   Real-world backend use
-   Common mistakes
-   Interview answer
-   Follow-up questions
-   Guided exercise
-   Independent exercise
-   Quiz with answer explanations
-   Quick revision
-   Completion checklist
-   Official references

### Required interactive features

Implement as many as the stack supports:

-   Editable code examples with Run/Reset where safe and technically
    feasible.
-   Predict-the-output exercises.
-   Event-loop visualizer.
-   Middleware execution visualizer.
-   HTTP request lifecycle visualizer.
-   REST method/status-code quiz.
-   SQL joins visualizer.
-   JWT anatomy explorer using dummy values only.
-   Cache-aside and retry/backoff simulators.
-   Flashcards.
-   Module quizzes.
-   Progress tracker.
-   Searchable question bank.
-   Mock interview mode with timer and reveal-answer controls.
-   Project checklists.

If actual Node.js execution cannot run in the browser, do not pretend it
can. Use a clearly labelled simulation or provide copyable examples that
learners can run locally.

### Project requirements

Build the projects progressively:

**Project 1:** Node fundamentals lab.\
**Project 2:** Express Task Manager REST API with clean layers,
validation, errors, pagination, and tests.\
**Project 3:** React frontend integrated with the Express API.\
**Project 4:** Senior extensions such as auth, rate limiting, caching,
idempotency, streams, logging, and graceful shutdown.

Use one consistent project domain so the learner sees how the system
evolves. Include file tree, setup commands, complete code, API examples,
test commands, expected behavior, and debugging instructions.

### Interview question requirements

For every question provide:

-   Short spoken answer
-   Detailed explanation
-   Code or scenario if useful
-   Common misconception
-   Follow-up question
-   Difficulty and priority

Include at least: - 50 Node.js/Express fundamentals and intermediate
questions. - 25 senior scenario questions. - 15 practical JavaScript
coding exercises. - 10 API/database/security/testing scenarios. - 2
complete mock interviews: one technical and one senior
scenario/behavioral.

Do not produce memorization-only answers. Teach how to reason.

### Website UX

Create a clean, modern technical learning interface:

-   Sidebar navigation on desktop.
-   Responsive mobile navigation.
-   Dashboard with 2-day and 7-day plans.
-   Lesson reading area with clear hierarchy.
-   Code blocks with copy controls.
-   Progress and completion states.
-   Search.
-   Light/dark theme if practical.
-   Accessible controls and keyboard navigation.
-   Diagrams that remain readable on mobile.
-   No excessive animations or decorative clutter.

### Implementation discipline

Before coding:

1.  Inspect the existing project and identify the framework, package
    manager, and current architecture.
2.  Do not overwrite existing work without understanding it.
3.  Propose the information architecture and component structure.
4.  Define a reusable design system.
5.  Define the lesson content schema and question schema.
6.  Decide how progress is stored.
7.  Explain how interactive code examples will execute safely or be
    simulated.
8.  Then implement in small, testable phases.

Keep content separate from UI components so new lessons can be added
without rewriting the application.

Use reusable components such as: - `LessonLayout` - `LessonSection` -
`CodeExample` - `Diagram` - `Quiz` - `Flashcard` - `InterviewQuestion` -
`ProgressTracker` - `ProjectChecklist` - `PriorityBadge` -
`ReferenceList`

### Quality gates after every phase

After each phase:

1.  Run the project/build checks available.
2.  Fix broken imports, routes, types, and runtime errors.
3.  Verify responsive layout.
4.  Verify navigation and progress behavior.
5.  Verify code examples and expected outputs.
6.  Check that no lesson contains placeholder text such as "content
    coming soon".
7.  Check source links.
8.  Summarize files created and remaining work.
9.  Do not claim a feature works unless it has been tested.

### Session management

We will build this over multiple Claude sessions. Maintain these files
in the project:

-   `COURSE_BLUEPRINT.md` --- the original course requirements; do not
    rewrite it casually.
-   `BUILD_STATUS.md` --- completed phases, current phase, files
    changed, tests run, known issues, and next steps.
-   `CONTENT_INDEX.md` --- all lessons and their completion status.
-   `DECISIONS.md` --- architecture and content decisions that must
    remain consistent.

At the end of every session, update `BUILD_STATUS.md` and
`CONTENT_INDEX.md`.

When I return in a new session, first inspect these files and the
existing codebase. Continue from the next incomplete phase. Do not
restart or regenerate completed work.

### First response expected from you

Do not immediately generate the whole website.

First: 1. Inspect the repository. 2. Summarize the proposed architecture
and design. 3. Create the navigation and content schema. 4. Create the
phase plan. 5. Identify risks or technical constraints. 6. Ask only for
genuinely blocking information. Otherwise choose sensible defaults and
begin Phase 1.

Your goal is to create a genuinely useful, technically correct learning
product---not just a visually attractive collection of static pages.

------------------------------------------------------------------------

# 13. Multi-session generation plan

Use these prompts one by one. Keep the same Claude project/workspace if
possible.

## Session 0 --- Repository inspection and architecture

**Prompt:**

> Read `COURSE_BLUEPRINT.md` and follow the Master Prompt. Inspect the
> existing repository before changing anything. Propose the app
> architecture, navigation, design system, lesson content schema,
> question schema, progress storage, and implementation phases. Create
> `BUILD_STATUS.md`, `CONTENT_INDEX.md`, and `DECISIONS.md`. Do not
> generate all lesson content yet. If the repository is empty, choose a
> simple maintainable stack and explain why. Implement only the minimal
> app shell and verify it runs.

**Acceptance criteria:**

-   Existing stack inspected.
-   Navigation agreed.
-   Content schema created.
-   App shell runs.
-   Status files exist.

## Session 1 --- Learning foundation and Node fundamentals

**Prompt:**

> Continue from `BUILD_STATUS.md`. Implement the Start Here section,
> JavaScript bridge, Node.js foundations, Node runtime architecture,
> V8/libuv, event loop, non-blocking I/O, worker pool, worker threads,
> and concurrency. Follow the complete lesson template. Add diagrams and
> the event-loop visualizer/predict-output exercises. Include runnable
> examples and interview questions. Verify every example and update the
> status files.

**Acceptance criteria:**

-   Lessons are complete, not placeholders.
-   Event-loop visualizer works or is clearly labelled as a simulation.
-   Beginner explanations and senior interview explanations both exist.
-   Quizzes include explanations.

## Session 2 --- Node core, modules, npm, HTTP and Express

**Prompt:**

> Continue from the status files. Build lessons for Node core modules,
> filesystem, path, events, buffers, streams, backpressure, npm, package
> management, CommonJS, ES modules, HTTP, REST, and Express
> fundamentals. Add a request lifecycle diagram, middleware ordering
> visualizer, and HTTP method/status quiz. Include complete code
> examples. Explain Express 4 vs Express 5 differences accurately.
> Verify the code and update status files.

**Acceptance criteria:**

-   A working Express server lesson.
-   Routing and middleware lessons.
-   Error-handling lesson.
-   Streams/backpressure lesson.
-   Interactive or simulated visualizations.

## Session 3 --- Clean API and database

**Prompt:**

> Continue from the status files. Build the Task Manager API course
> section. Teach layered architecture, routes, controllers, services,
> repositories, validation, response formatting, error handling,
> pagination, filtering, and testing preparation. Add SQL fundamentals,
> joins, indexes, transactions, ACID, connection pools, migrations, and
> parameterized queries. Implement the backend project in small steps.
> Include Postman/curl examples and expected responses. Verify all
> endpoints and update status files.

**Acceptance criteria:**

-   CRUD API works.
-   Clean but not overengineered structure.
-   Validation and centralized errors work.
-   Persistence works.
-   API contract is documented.

## Session 4 --- Authentication, security and testing

**Prompt:**

> Continue from the status files. Implement authentication and
> authorization lessons, a safe learning demo for password hashing and
> access tokens, RBAC, secure cookie concepts, CORS, XSS, CSRF, SQL
> injection, rate limiting, secure headers, file upload risks, and
> secrets management. Add tests for success and failure paths.
> Distinguish learning demo from production-ready identity. Verify
> security examples and update status files.

**Acceptance criteria:**

-   Protected route and role-check demo.
-   Security review exercise.
-   Tests for authentication and validation.
-   No plain-text passwords or hard-coded real secrets.

## Session 5 --- Performance, reliability and production

**Prompt:**

> Continue from the status files. Create lessons and visualizations for
> event-loop blocking, CPU vs I/O work, profiling, memory leaks,
> streams, caching, Redis, queues, retries, exponential backoff,
> idempotency, circuit breakers, horizontal scaling, graceful shutdown,
> health checks, logging, metrics, Docker, CI/CD, and deployment.
> Separate must-know implementation from advanced awareness. Include
> senior production scenarios and trade-offs. Verify examples and update
> status files.

**Acceptance criteria:**

-   Performance troubleshooting playbook.
-   Cache/queue/retry diagrams.
-   Graceful shutdown example.
-   Production-readiness checklist.
-   Senior scenario questions.

## Session 6 --- React integration and complete project

**Prompt:**

> Continue from the status files. Build the React frontend for the Task
> Manager and integrate it with the Express API. Include loading, empty,
> success, and error states; CRUD; filtering; pagination; API
> configuration; and CORS. Add a full project walkthrough, setup
> instructions, file tree, API contract, and troubleshooting guide.
> Verify frontend/backend integration and update status files.

**Acceptance criteria:**

-   Frontend can use the backend.
-   All CRUD operations work.
-   Loading and error states are handled.
-   Setup instructions work from a clean environment.

## Session 7 --- Interview question bank and mock interviews

**Prompt:**

> Continue from the status files. Complete the searchable interview
> question bank. Include at least 50 foundational/intermediate
> questions, 25 senior scenario questions, 15 practical JavaScript
> coding tasks, 10 API/database/security/testing scenarios, and two mock
> interviews. Each answer needs a concise spoken version, detailed
> reasoning, common misconception, and follow-up question. Add
> flashcards, timed mock interview mode, final revision checklist, and
> weak-topic review. Ensure questions match the course content. Verify
> all navigation and update status files.

**Acceptance criteria:**

-   Questions are searchable/filterable.
-   Answers are not one-line memorization.
-   Mock interview mode works.
-   Final revision plans are present.

## Session 8 --- Final audit and interview readiness

**Prompt:**

> Perform a full audit against every requirement in
> `COURSE_BLUEPRINT.md`. Inspect all lessons, links, diagrams, code,
> exercises, quizzes, project instructions, responsive behavior,
> accessibility, navigation, and progress tracking. Identify incomplete
> or inaccurate content. Fix the highest-priority issues. Run
> build/tests. Create a final report listing completed modules, known
> limitations, and a realistic readiness assessment. Do not claim
> mastery or production expertise based only on course completion.

------------------------------------------------------------------------

# 14. Reusable continuation prompt for any future session

If Claude loses context or you start a new session, use:

> Continue the Node.js + Express Interview Accelerator project. First
> read `COURSE_BLUEPRINT.md`, `BUILD_STATUS.md`, `CONTENT_INDEX.md`, and
> `DECISIONS.md`. Inspect the existing repository and identify the next
> incomplete phase. Preserve completed work, existing architecture,
> design system, naming, and content schema. Do not regenerate completed
> lessons. Work only on the next phase, test it, update the status
> files, and report exactly what changed and what remains.

------------------------------------------------------------------------

# 15. Personal study method

Do not just read the website. Use this cycle for each Must know lesson:

1.  **Understand --- 10 minutes:** Read the simple explanation and
    inspect the diagram.
2.  **Run --- 10 minutes:** Execute the code locally and change one
    thing.
3.  **Explain --- 5 minutes:** Close the lesson and explain the concept
    aloud.
4.  **Practice --- 10 minutes:** Complete one exercise without copying.
5.  **Interview --- 5 minutes:** Answer two questions aloud.
6.  **Recall --- 2 minutes:** Write the key idea from memory.

For a short preparation window, spend approximately:

-   40% on Node.js runtime, async JavaScript, and Express.
-   20% on API design and databases.
-   15% on authentication and security.
-   15% on testing, performance, and production concepts.
-   10% on React integration and mock interviews.

Adjust this allocation if the actual job description emphasizes a
particular database, cloud, framework, or messaging system.

## Readiness checklist

You are reasonably prepared for a first technical discussion when you
can do all of the following without reading:

-   Explain the Node.js runtime and event loop in two minutes.
-   Explain why CPU-heavy code blocks the event loop.
-   Build a small Express API from an empty folder.
-   Explain middleware order and centralized error handling.
-   Design CRUD endpoints with sensible status codes and validation.
-   Explain how the API talks to a database and why indexes/transactions
    matter.
-   Explain authentication vs authorization and basic API security.
-   Write or describe tests for success and failure cases.
-   Explain how to investigate a slow endpoint.
-   Explain logs, health checks, graceful shutdown, and deployment
    basics.
-   Walk through the React-to-Express request lifecycle.
-   Be honest about what you have implemented versus what you have only
    studied.

------------------------------------------------------------------------

# 16. Official learning references

Use these as the source of truth when generating the lessons. Re-check
version-specific pages during generation.

-   Node.js Learn: https://nodejs.org/learn
-   Node.js API documentation: https://nodejs.org/api/
-   Node.js asynchronous work / event loop guidance:
    https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick
-   Node.js guidance on not blocking the event loop:
    https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop
-   Node.js streams: https://nodejs.org/api/stream.html
-   Node.js worker threads: https://nodejs.org/api/worker_threads.html
-   Node.js test runner: https://nodejs.org/api/test.html
-   Express documentation: https://expressjs.com/
-   Express routing: https://expressjs.com/en/guide/routing.html
-   Express middleware:
    https://expressjs.com/en/guide/using-middleware.html
-   Express error handling:
    https://expressjs.com/en/guide/error-handling.html
-   Express production security:
    https://expressjs.com/en/advanced/best-practice-security.html
-   MDN HTTP overview: https://developer.mozilla.org/en-US/docs/Web/HTTP
-   MDN CORS: https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
-   PostgreSQL documentation: https://www.postgresql.org/docs/
-   OWASP Cheat Sheet Series: https://cheatsheetseries.owasp.org/

Additional useful interview-practice inspiration (not a substitute for
official docs): - Senior Node.js interview topic overview:
https://www.greatfrontend.com/blog/senior-nodejs-developer-interview-questions-advanced-topics-and-answers

------------------------------------------------------------------------

# Final instruction

Start with Session 0. Build the course in phases. Prioritize technical
correctness, clarity, runnable examples, and interview reasoning over
the number of pages or visual effects.
