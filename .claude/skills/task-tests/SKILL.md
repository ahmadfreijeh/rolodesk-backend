---
name: task-tests
description: Write and run tests for one task in docs/tasks/ (e.g. /task-tests TASK-004), based on the task itself: its Done when checks, its business rules and the error and role cases it describes. Follows T006 (Vitest service unit tests with repositories mocked, Supertest API tests). Reports results; never changes app code. Used by the task-tester agent after implement-task.
disable-model-invocation: true
---

# Task tests

Write tests that prove one task does what it says, then run them.

The input is a task ID, such as `TASK-004`, and optionally the list of files that were changed for it.

## Rules

- **The task is the spec.** Every test comes from the task (Done when, How, Decisions) or the PRD and TDR rules it links. Don't test behaviour the task doesn't describe, and don't assume behaviour it leaves open.
- **Never change app code.** If a test fails because the code is wrong, report it. Only test files are written.
- **Follow T006.** Vitest for everything. Service unit tests with repositories mocked, for the business rules. Supertest API tests, through routes, auth, the role check and Zod. Read `docs/engineering/tdr/T006-testing-vitest.md` for the current rules.
- **Follow the existing tests.** Match their folder layout, naming, helpers and mocks. Reuse existing helpers instead of writing new ones.

## Steps

1. **Read** the task, its Sources, `docs/engineering/architecture.md`, the code it changed (from the list given, or the task's QA section and How), and the existing tests.

2. **List the cases** before writing code. One line each:
   - every **Done when** item
   - every business rule in the How (one passing case and one breaking case)
   - every error the task names, with its status code
   - every role allowed and refused
   - Zod validation: one valid input and the invalid ones the task describes

   If the task doesn't say what should happen in a case, don't invent the expected result. List it as a gap in the report.

3. **Write the tests.** Service unit tests for the rules, API tests for the endpoints. Name each test after the behaviour it checks, such as `returns 403 when a PM who doesn't own the project edits it`.

4. **Run them**, using the project's test script from `package.json`, and then the full suite once, to catch anything broken elsewhere.

5. **Report:**
   - test files written
   - passed / failed counts
   - each failure: the test, what it expected, what happened, and whether the test or the app code looks wrong (with file and line)
   - gaps: cases the task doesn't settle

   Don't change the task's status; whoever called this decides.
