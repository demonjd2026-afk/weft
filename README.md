<p align="center">
  <a href="https://youtu.be/cZA019kHpRE"><img src="docs/demo.jpg" alt="Watch the Weft demo on YouTube" width="100%"></a>
</p>

<h1 align="center">Weft</h1>

<p align="center"><b>Save a note. Ask about it seconds later. See exactly where the answer came from.</b></p>

<p align="center">
  <a href="https://youtu.be/cZA019kHpRE"><img src="https://img.shields.io/badge/Watch_the_demo-3:50-ff3d6e?style=for-the-badge&logo=youtube&logoColor=white&labelColor=0a0e24" alt="Watch the demo, 3 minutes 50 seconds"></a>
  <a href="https://appquest-todo-7474654640109575.aws.databricksapps.com"><img src="https://img.shields.io/badge/Open_the_app-live-3fe0b4?style=for-the-badge&logo=databricks&logoColor=white&labelColor=0a0e24" alt="Open the live app"></a>
  <a href="#quickstart"><img src="https://img.shields.io/badge/Deploy_your_own-3_steps-7d95ff?style=for-the-badge&logo=rocket&logoColor=white&labelColor=0a0e24" alt="Deploy your own in 3 steps"></a>
</p>

<p align="center">
  <a href="https://github.com/demonjd2026-afk/weft/actions/workflows/ci.yml"><img src="https://github.com/demonjd2026-afk/weft/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-6b5cff" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Databricks-Apps-ff3621?logo=databricks&logoColor=white" alt="Databricks Apps">
  <img src="https://img.shields.io/badge/Lakebase-Postgres_%2B_pgvector-0d8a99?logo=postgresql&logoColor=white" alt="Lakebase Postgres with pgvector">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/three.js-3D_graph-1b2468?logo=threedotjs&logoColor=white" alt="three.js">
</p>

<p align="center">Built by <a href="https://www.linkedin.com/in/jayanth-dolai-7b115213a/">Jayanth Dolai</a> for Databricks AppQuest 2026, Quest 5.</p>

<p align="center">
  <a href="#see-it-work">See it work</a> ·
  <a href="#how-a-question-is-answered">How it answers</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#engineering-choices">Engineering</a> ·
  <a href="#security">Security</a> ·
  <a href="#quickstart">Quickstart</a>
</p>

<img src="docs/thread.svg" alt="" width="100%">

Last month you made a decision and wrote it down. Today your team needs it, and nobody can find it.

Weft treats your notes as one woven cloth. Every tag and every `[[link]]` is a thread, and an assistant reads across all of them. There is nothing to import and nothing to sync: the note you just saved is already part of the answer.

## See it work

These are recordings of the real app.

### Ask, then open the source

The question is about a note written seconds earlier. The small number in the answer opens the note it came from.

![Asking a question on the home page, then opening the source note from the answer](docs/ask.webp)

### Turn your notes around in 3D

Bright threads are links you wrote. Dotted ones join notes that mean similar things, found by Weft.

![Rotating the 3D graph of notes and selecting one to see its connections](docs/weave.webp)

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Search by meaning</h3>
      <p>"Why is the release delayed" finds a note that uses neither word.</p>
      <img src="docs/search.webp" alt="Searching for a delayed release and finding the launch call note">
    </td>
    <td width="50%" valign="top">
      <h3>Find the work inside a note</h3>
      <p>The AI proposes tasks. Nothing enters the note until you accept.</p>
      <img src="docs/tasks.webp" alt="The app proposing tasks from a note, then adding them">
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Start the day on one page</h3>
      <p>Open tasks from every note, recent notes, your week, and an AI briefing.</p>
      <img src="docs/home.jpg" alt="The home page">
    </td>
    <td width="50%" valign="top">
      <h3>See where the time went</h3>
      <p>One running timer, added up by day, by note and by tag.</p>
      <img src="docs/time.jpg" alt="The weekly time report">
    </td>
  </tr>
</table>

<details>
<summary><b>Everything else it does</b></summary>
<br>

![The Markdown editor with its live preview, tags and links](docs/notes.jpg)

| Area | Features |
|---|---|
| **Writing** | Markdown with live preview, `[[links]]` with suggestions, templates, pins, priorities, download as Markdown |
| **AI tools** | Improve, shorten, continue, find tasks, suggest tags, one-line summary |
| **Assistant** | Streams its answer, remembers the last few messages, keeps a good answer as a note linked to its sources |
| **Getting around** | Cmd+K to search or act, Cmd+J to ask beside any page |
| **Comfort** | Light and dark themes, phone layout, keyboard access, reduced motion |

</details>

## How a question is answered

<img src="docs/answer-flow.svg" alt="A saved note and a question are embedded, searched by meaning and by words, merged into one ranking of 8 passages, and answered with a link to the source note" width="100%">

1. **Catch up.** Any passage saved but not yet embedded is embedded first, then the question.
2. **Search twice.** Passages are ranked by cosine distance and by Postgres full text. Reciprocal rank fusion merges the two lists.
3. **Read.** The top 8 passages, an index of recent notes and the last 6 messages go to the model.
4. **Answer.** The reply streams back with only the sources it used. When the notes don't cover the question, it says so.

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/architecture-dark.png">
  <img src="docs/architecture.png" alt="Weft architecture: a React interface, a Databricks App that checks, saves, retrieves and answers, Lakebase Postgres, and two Model Serving endpoints" width="100%">
</picture>

The browser talks only to the app. The app checks who is asking, works in one Lakebase schema that it creates itself, and calls two Model Serving endpoints through its own service principal. Text, tags, time and vectors live in the same database, so there is no second store to keep in step.

## Engineering choices

| Choice | Why |
|---|---|
| **Saving never waits for a model** | New text is searchable by words the moment it is saved. Vectors follow, and a question waits for them |
| **Only changed passages are embedded again** | Unchanged ones carry their vector over, so a small edit costs one small call |
| **Exact search, no approximate index** | An approximate index filters by owner after picking neighbours, which can lose results |
| **Paced embedding calls** | Five passages at a time, at about half the workspace's rate limit, with two retries |
| **Weak matches are dropped** | Something is always "closest". Notes under 0.5 similarity are never called similar |
| **Revisions on every note** | A stale edit gets a 409 instead of overwriting newer text |
| **It fails softly** | No embedding model means search by words. No WebGL means a flat graph |

Each part has a one-page write-up: [data and retrieval](plans/01-data-and-retrieval.md), [assistant](plans/02-assistant.md), [interface](plans/03-interface.md) and [security](plans/04-security.md).

## Security

- **Identity** comes from the headers that the Databricks Apps proxy sets. In production, a request without them gets a 401.
- **Isolation:** every query filters on the owner, and tests try each route as a second person.
- **Input** is checked by Zod, and SQL values are always parameters.
- **Browser:** a strict Content Security Policy, no raw HTML from Markdown, and no images in model answers.
- **Prompt injection:** note text is escaped and marked as data, and the model has no tools to misuse.
- **Limits:** 30 assistant calls, 90 searches and 600 requests a minute for each person.
- **Secrets:** none in this repository. Databricks supplies the app's credentials at run time.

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

> [!TIP]
> The app creates its own tables on first start, so there is no migration step to run.

### Run it locally

```bash
cp .env.example .env     # fill in your own values
npm ci
npm run dev
```

`.env` is ignored by git. `KB_SCHEMA=kb_dev` keeps local data apart from the deployed app.

## Tests

```bash
npm test
npm run typecheck
npm run lint
```

26 tests run the real SQL on an in-process Postgres with pgvector, so they need no workspace. The same checks run on every push, along with a dependency audit.

<details>
<summary><b>Project layout</b></summary>
<br>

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

</details>

## Limitations

- The live app is on a personal Databricks workspace, so opening it needs a sign-in with access to that workspace.
- **Continue** can add details that your notes don't contain. It is always shown as a proposal, so read it before you accept it.
- Search by meaning compares every passage of one person, which suits a personal library. A very large one would need an index.

## License

[MIT](LICENSE)

<img src="docs/thread.svg" alt="" width="100%">

<p align="center"><b>If your notes could answer you, what would you ask them first?</b></p>
