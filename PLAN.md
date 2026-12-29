# PLAN

Weft turns the Quest 4 Lakebase todo starter into a knowledge base you can question. Every tag is a coloured thread running through the note list, and every `[[link]]` is a thread between two notes.

## Required by Quest 5

- [x] Markdown editor with a rendered live preview
- [x] Tags: create, remove, filter, count
- [x] Assistant that answers from the notes with RAG, and knows about a note as soon as it is saved
- [x] Time tracking
- [x] Prioritization
- [x] Interconnected notes

## Beyond the brief

- [x] Home: ask bar, open tasks from every note, recent notes and an AI briefing
- [x] AI writing tools: improve, shorten, continue, find tasks, each shown as a proposal first
- [x] Keep an answer as a note, linked to its sources
- [x] Templates and Markdown download
- [x] Hybrid search: pgvector and PostgreSQL full text, merged by rank
- [x] Citations that open the source note
- [x] Weave: a real-time 3D graph of written links and links found by meaning, with a flat view
- [x] Suggested tags and a one-line summary
- [x] Notes similar in meaning, without a manual link
- [x] Weekly time report
- [x] Keyboard search (Cmd+K) and assistant (Cmd+J)
- [x] Light and dark themes, usable on a phone

## Plans

1. [Data and retrieval](plans/01-data-and-retrieval.md)
2. [Assistant](plans/02-assistant.md)
3. [Interface](plans/03-interface.md)
4. [Security](plans/04-security.md)

The assistant plan follows the approach of the DevHub RAG chat template: pgvector in Lakebase, `databricks-gte-large-en` embeddings, and chat history stored in Postgres.
