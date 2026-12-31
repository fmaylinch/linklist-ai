import test from "node:test";
import assert from "node:assert/strict";
import { postgresConnectionString } from "../lib/server.ts";

test("postgres URLs with deprecated sslmode aliases become verify-full", () => {
  for (const mode of ["prefer", "require", "verify-ca"]) {
    const next = new URL(
      postgresConnectionString(
        `postgres://u:p@ep-example.neon.tech/db?sslmode=${mode}`,
      ),
    );
    assert.equal(next.searchParams.get("sslmode"), "verify-full");
  }
});

test("postgres URLs already on verify-full or without sslmode stay unchanged", () => {
  assert.equal(
    postgresConnectionString(
      "postgres://u:p@ep-example.neon.tech/db?sslmode=verify-full",
    ),
    "postgres://u:p@ep-example.neon.tech/db?sslmode=verify-full",
  );
  assert.equal(
    postgresConnectionString("postgres://u:p@localhost/linklist_test"),
    "postgres://u:p@localhost/linklist_test",
  );
  assert.equal(
    postgresConnectionString(
      "postgres://u:p@localhost/linklist_test?sslmode=disable",
    ),
    "postgres://u:p@localhost/linklist_test?sslmode=disable",
  );
});
