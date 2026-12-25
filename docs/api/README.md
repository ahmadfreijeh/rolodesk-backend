# API

[openapi.json](openapi.json) is the full HTTP API of the backend (OpenAPI 3.1). The frontend builds against it.

- It covers **every** endpoint in `src/routes/`, not just the latest task.
- Errors all use the shared `Error` schema and the responses in `components.responses`.
- It is updated in the same change as the code. If the code and this file disagree, that's a bug.

View it by pasting the file into [editor.swagger.io](https://editor.swagger.io), or with any OpenAPI viewer.
