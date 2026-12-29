# Security

- **Identity** comes from the headers the Databricks Apps proxy sets. Without them, production requests get a 401.
- **Isolation**: every query filters on the owner. Tests cover each route with a second person.
- **Input**: Zod checks every field and size. SQL values are always parameters.
- **Cross-site requests**: changes need a custom header, which another site cannot send without a CORS approval the app never gives.
- **Browser**: a strict Content Security Policy, no raw HTML from Markdown, and no images in model answers.
- **Prompt injection**: note text is escaped and marked as data, and the model has no tools.
- **Models**: endpoint names come from configuration, never from a request. Assistant calls are rate limited per person.
- **Errors**: details stay in the server log. The browser gets a reference number.
- **Dependencies**: `npm audit` reported 0 vulnerabilities on 29 December 2026.
