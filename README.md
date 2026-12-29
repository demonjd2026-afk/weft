<p align="center">
  <a href="https://appquest-todo-7474654640109575.aws.databricksapps.com"><img src="docs/thumbnail.png" alt="Weft: notes that answer back" width="860"></a>
</p>

<h1 align="center">Weft</h1>

<p align="center"><b>Notes that answer back: a Markdown knowledge base that links your notes and answers questions with the note it came from.</b></p>

<p align="center">
  <a href="https://appquest-todo-7474654640109575.aws.databricksapps.com">Live app</a> ·
  <a href="#quickstart">Quickstart</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#security">Security</a>
</p>

<p align="center">
  <a href="https://github.com/demonjd2026-afk/weft/actions/workflows/ci.yml"><img src="https://github.com/demonjd2026-afk/weft/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-6b5cff" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Databricks-Apps-ff3621?logo=databricks&logoColor=white" alt="Databricks Apps">
  <img src="https://img.shields.io/badge/Lakebase-Postgres%20%2B%20pgvector-0d8a99?logo=postgresql&logoColor=white" alt="Lakebase Postgres with pgvector">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" alt="React 19">
</p>

<p align="center">Built by <a href="https://www.linkedin.com/in/jayanth-dolai-7b115213a/">Jayanth Dolai</a> for Databricks AppQuest 2026, Quest 5.</p>

## Contents

- [The idea](#the-idea)
- [At a glance](#at-a-glance)
- [What it does](#what-it-does)
- [Architecture](#architecture)
- [How a question is answered](#how-a-question-is-answered)
- [Quickstart](#quickstart)
- [Security](#security)
- [Project layout](#project-layout)
- [Tests](#tests)
- [Limitations](#limitations)

## The idea

Notes are easy to write and hard to use again. Weft treats them as one woven cloth: every tag and every `[[link]]` is a thread, and an assistant reads across all of them. Save a note, ask about it seconds later, and the answer carries a small number that opens the note it came from.

## At a glance

| | |
|---|---|
| **Runs on** | Databricks Apps, Lakebase Postgres and Model Serving. No other service is needed |
| **Search** | By meaning (pgvector) and by words (Postgres full text), merged into one ranking |
| **Answers** | Written only from your notes, with sources, and it says so when they don't cover the question |
| **Up to date** | A question waits for any new passage to be embedded, so there is no import or sync step |
| **Private** | Every query is filtered to the signed-in person |
| **Checked by** | 26 tests, type checks, lint, and `npm audit` with 0 vulnerabilities on 29 December 2026 |

## What it does

**Home** brings open tasks from every note, recent notes, the week, and a briefing onto one page.

![Home page](docs/home.jpg)

**Notes** is a Markdown editor with live preview, tags, priorities, pins, templates and `[[links]]`. The writing tools improve, shorten, continue, or find tasks, and each result is a proposal that changes nothing until you accept it.

![Markdown editor with preview](docs/notes.jpg)

**Ask** answers from your notes and opens the source beside the answer. A good answer can be kept as a note.

![An answer with its source](docs/ask.jpg)

**Search** (Cmd+K) finds a note even when you don't remember its words.

![Search by meaning](docs/search.jpg)

**Weave** draws the notes as a 3D graph. Bright threads are links you wrote, and dotted ones are links Weft found by meaning.

![The 3D graph of notes](docs/weave.jpg)

**Time** runs one timer at a time and adds up the week by day, note and tag.

![The weekly time report](docs/time.jpg)

## Architecture

![Weft architecture](docs/architecture.png)

The browser talks only to the app. The app checks who is asking, works in one Lakebase schema that it creates itself, and calls two Model Serving endpoints through its own service principal. Text, tags, time and vectors live in the same database, so there is no second store to keep in step.

The reasoning behind each part is in [`plans/`](plans/): [data and retrieval](plans/01-data-and-retrieval.md), [assistant](plans/02-assistant.md), [interface](plans/03-interface.md) and [security](plans/04-security.md).

## How a question is answered

1. Any passage saved but not yet embedded is embedded first, then the question.
2. Passages are ranked by cosine distance and by full text. Reciprocal rank fusion merges the two lists.
3. The top 8 passages, an index of recent notes and the last 6 messages go to the model.
4. The answer streams back. Only the sources it used are kept.

If the embedding model is unavailable, search carries on with words.

## Quickstart

You need Node.js 22 or later, the [Databricks CLI](https://docs.databricks.com/dev-tools/cli/install.html), and a workspace with Databricks Apps, Lakebase and Model Serving.

### Deploy

1. Sign in and create a Lakebase project if you don't have one.

   ```bash
   databricks auth login --host https://YOUR-WORKSPACE.cloud.databricks.com --profile weft
   ```

2. In `databricks.yml`, replace `YOUR-WORKSPACE` and `YOUR-PROJECT`. These commands list the exact names:

   ```bash
   databricks postgres list-branches projects/YOUR-PROJECT --profile weft
   databricks postgres list-databases projects/YOUR-PROJECT/branches/production --profile weft
   databricks serving-endpoints list --profile weft
   ```

3. Deploy.

   ```bash
   npm ci
   databricks apps deploy --profile weft
   ```

The app creates its tables on first start.

### Run it locally

```bash
cp .env.example .env     # fill in your own values
npm ci
npm run dev
```

`.env` is ignored by git. `KB_SCHEMA=kb_dev` keeps local data apart from the deployed app.

## Security

- **Identity** comes from the headers that the Databricks Apps proxy sets. In production, a request without them gets a 401.
- **Isolation:** every query filters on the owner, and tests try each route as a second person.
- **Input** is checked by Zod, and SQL values are always parameters.
- **Browser:** a strict Content Security Policy, no raw HTML from Markdown, and no images in model answers.
- **Prompt injection:** note text is escaped and marked as data, and the model has no tools to misuse.
- **Limits:** 30 assistant calls, 90 searches and 600 requests a minute for each person.
- **Secrets:** none in this repository. Databricks supplies the app's credentials at run time.

## Project layout

```text
client/src/pages        front page, Home, Notes, Weave, Time
client/src/components   editor, assistant panel, command palette, 3D graph
client/src/lib          API client, drafts, streaming, graph layout
server/kb               notes, retrieval, assistant, schema, security, tests
shared                  types used by both sides
plans                   the design decisions, one page each
docs                    images for this page
databricks.yml          the app and the resources it may use
```

## Tests

```bash
npm test
npm run typecheck
npm run lint
```

The tests run the real SQL on an in-process Postgres with pgvector, so they need no workspace. The same checks run on every push.

## Limitations

- The live app is on a personal Databricks workspace, so opening it needs a sign-in with access to that workspace.
- **Continue** can add details that your notes don't contain. It is always shown as a proposal, so read it before you accept it.
- Search by meaning compares every passage of one person, which suits a personal library. A very large one would need an index.

## License

[MIT](LICENSE)
