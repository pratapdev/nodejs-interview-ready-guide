// Unit tests for business rules: the service gets a fake repo (a hand-written in-memory stand-in) plus one spy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createTaskService } from "../src/tasks/service.js";
import { createInMemoryTaskRepo } from "../src/tasks/repository.js";
import { NotFoundError, ConflictError } from "../src/errors.js";

const alice = { id: 1, role: "member" };
const bob = { id: 2, role: "member" };

test("owner comes from the user, never from the DTO", async () => {
  const service = createTaskService(createInMemoryTaskRepo());
  const task = await service.create(alice, { title: "Write tests", status: "todo", ownerId: 2 });
  assert.equal(task.ownerId, 1);
});

test("another member's task is NotFound (404), not Forbidden", async () => {
  const service = createTaskService(createInMemoryTaskRepo());
  const task = await service.create(alice, { title: "Private", status: "todo" });
  await assert.rejects(service.get(bob, task.id), NotFoundError); // await it, or a failure is missed
});

test("a done task can't be renamed without reopening it", async () => {
  const service = createTaskService(createInMemoryTaskRepo());
  const task = await service.create(alice, { title: "Ship", status: "done" });
  await assert.rejects(service.update(alice, task.id, { title: "Ship v2" }), ConflictError);
  const reopened = await service.update(alice, task.id, { title: "Ship v2", status: "doing" });
  assert.equal(reopened.title, "Ship v2");
});

test("list asks the repo for limit + 1 rows to detect the next page", async (t) => {
  const repo = createInMemoryTaskRepo();
  const service = createTaskService(repo);
  for (const title of ["a", "b", "c"]) await service.create(alice, { title, status: "todo" });
  const spy = t.mock.method(repo, "list"); // wraps the real method; restored automatically after this test
  const page = await service.list(alice, { limit: 2 });
  assert.equal(spy.mock.callCount(), 1);
  assert.deepEqual(spy.mock.calls[0].arguments[0], { ownerId: 1, status: undefined, afterId: 0, limit: 3 });
  assert.deepEqual(page.data.map((t) => t.title), ["a", "b"]);
  assert.ok(page.page.nextCursor);
});
