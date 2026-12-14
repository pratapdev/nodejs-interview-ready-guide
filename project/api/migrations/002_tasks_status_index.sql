-- GET /v1/tasks?status=…&cursor=… filters by status and pages by id
CREATE INDEX idx_tasks_status_id ON tasks (status, id);
