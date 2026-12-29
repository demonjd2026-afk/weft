import type { Priority } from '../../shared/types';
import { HttpError } from './errors';
import type { Notes } from './notes';

interface Sample {
  title: string;
  tags: string[];
  priority: Priority;
  body: string;
  /** [days ago, minutes] */
  sessions: [number, number][];
}

const samples: Sample[] = [
  {
    title: 'Retrieval checklist',
    tags: ['rag', 'reference'],
    priority: 2,
    sessions: [
      [3, 35],
      [1, 50],
    ],
    body: `Things to check before blaming the model.

## Chunking

- Split on headings first, then on blank lines
- Keep the title and heading with each passage, or short passages lose their meaning
- Keep passages under about 1,200 characters

## Ranking

Search by meaning misses exact names and error codes. Search by words misses paraphrases. Run both and merge the two rankings, as described in [[Hybrid search]].

## Evaluation

- [x] Write 20 real questions with known answers
- [ ] Measure how often the right passage is in the top 5
- [ ] Only then change the prompt`,
  },
  {
    title: 'Hybrid search',
    tags: ['rag', 'postgres'],
    priority: 1,
    sessions: [
      [4, 40],
      [2, 25],
    ],
    body: `One Lakebase table can serve both kinds of search.

| Search | Column | Good at |
| --- | --- | --- |
| Meaning | \`vector(1024)\` | Paraphrases, vague questions |
| Words | \`tsvector\` | Names, codes, exact terms |

## Merging the results

Use reciprocal rank fusion. A passage scores \`1 / (60 + rank)\` in each list and the scores are added. It needs no tuning, because it ignores the raw scores, which are not comparable.

## A trap with approximate indexes

An HNSW index finds neighbours first and applies the filter afterwards. With many people in one table, a filter on owner can leave too few results. An exact scan over one person's notes is fast enough.

Used by [[Launch plan]]. See also [[Lakebase setup]].`,
  },
  {
    title: 'Lakebase setup',
    tags: ['postgres', 'reference'],
    priority: 0,
    sessions: [[5, 30]],
    body: `## Who owns the tables

The deployed app connects as its own service principal. Whichever identity creates a schema owns it, so let the app create its own tables on first start. If a person creates them first from a laptop, the app gets "permission denied".

## Local development

Set \`KB_SCHEMA=kb_dev\` in \`.env\`. The laptop then owns a separate schema and never collides with the deployed app.

## Cold starts

Lakebase scales to zero when idle. The first query after a pause can take a few seconds, so retry on start instead of crashing.`,
  },
  {
    title: 'Launch plan',
    tags: ['launch'],
    priority: 3,
    sessions: [
      [2, 60],
      [0, 20],
    ],
    body: `The goal is one demo that shows a question answered from notes written a minute earlier.

## Before recording

- [x] Deploy the app
- [ ] Rehearse the live question from [[Demo script]]
- [ ] Work through the [[Retrieval checklist]]

## Decision

We ship with hybrid search and leave out file uploads. Uploads add a parsing step that can fail during the demo.

## Risk

The chat model is rate limited on the free tier. Ask three questions in the demo, not ten.`,
  },
  {
    title: 'Demo script',
    tags: ['launch', 'writing'],
    priority: 3,
    sessions: [[1, 45]],
    body: `1. Open on the thread view and explain what the colours mean
2. Write a new note and add a tag
3. Ask the assistant about that note straight away
4. Click a citation to land on the source
5. Finish on the graph

> Say what the viewer is about to see before it happens.

Timing comes from the [[Launch plan]].`,
  },
  {
    title: 'Writing notes worth finding',
    tags: ['writing'],
    priority: 0,
    sessions: [[6, 15]],
    body: `A note is a message to someone who has forgotten everything, usually you.

- Put the conclusion in the first line
- One idea per note, then link it: [[Retrieval checklist]] is easier to reuse than a page of everything
- Write down why, because the what is usually still visible`,
  },
];

export async function loadSamples(notes: Notes, owner: string): Promise<void> {
  if ((await notes.library(owner)).notes.length > 0)
    throw new HttpError(409, 'Samples can only be added to an empty notebook.');
  for (const sample of [...samples].reverse()) {
    const id = await notes.create(owner, sample);
    for (const [daysAgo, minutes] of sample.sessions) await notes.addSampleTime(owner, id, daysAgo, minutes);
  }
}
