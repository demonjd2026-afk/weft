import type { Graph, Library } from '../../../shared/types';

const threads = ['Research', 'Launch', 'Writing', 'People'];
const titles: [string, number][] = [
  ['Interview notes', 0],
  ['What users asked for', 0],
  ['Pricing options', 1],
  ['Launch plan', 1],
  ['Announcement', 2],
  ['Style guide', 2],
  ['Team meeting', 3],
  ['Open questions', 0],
];
const link = (a: number, b: number) => ({ source: `x${a}`, target: `x${b}` });

/** Drawn on the Weave page until there are real notes. Nothing here is saved. */
export const EXAMPLE: { library: Library; graph: Graph } = {
  library: {
    timer: null,
    tags: threads.map((name, i) => ({ id: `t${i}`, name, color: i, count: 2 })),
    notes: titles.map(([title, t], i) => ({
      id: `x${i}`,
      title,
      excerpt: '',
      priority: 0,
      pinned: false,
      tagIds: [`t${t}`],
      trackedSeconds: 0,
      updatedAt: '2026-01-01T00:00:00.000Z',
    })),
  },
  graph: {
    edges: [link(0, 1), link(1, 3), link(2, 3), link(3, 4), link(4, 5), link(3, 6), link(6, 7)],
    meaning: [
      { ...link(1, 7), similarity: 0.8 },
      { ...link(0, 2), similarity: 0.8 },
    ],
  },
};

export const EXAMPLE_PASSAGES = [
  {
    title: 'Interview notes',
    color: 0,
    before: 'Eight people, half an hour each. ',
    passage: 'Most keep notes in three places, and nobody could find last month’s decision.',
    after: '',
  },
  {
    title: 'Pricing options',
    color: 1,
    before: 'We chose a free tier with a limit, ',
    passage: 'because teams try it alone before they ask for budget.',
    after: '',
  },
  {
    title: 'Launch plan',
    color: 2,
    before: 'Record the demo before Friday. ',
    passage: 'The announcement waits for the style guide.',
    after: '',
  },
];
export const EXAMPLE_ANSWERS = [
  {
    question: 'Why did we pick a free tier?',
    answer: 'Teams try it alone before they ask for budget, so you chose a free tier with a limit.',
    source: 1,
  },
  {
    question: 'What is holding up the announcement?',
    answer: 'The style guide. Your plan says the announcement waits for it.',
    source: 2,
  },
  {
    question: 'What did people struggle with?',
    answer: 'Finding things. Most keep notes in three places, and nobody could find last month’s decision.',
    source: 0,
  },
];

export const EXAMPLE_NOTE = `## Team meeting

We ship on **Thursday**. See [[Launch plan]] for the order.

- [x] Agree the headline
- [ ] Finish the [[Style guide]]
- [ ] Record the demo

> Say what the viewer is about to see before it happens.`;

/** Minutes per thread, in the order research, launch, writing, people. */
export const EXAMPLE_WEEK = [
  { day: 'Mon', minutes: [50, 20, 0, 30] },
  { day: 'Tue', minutes: [90, 0, 25, 0] },
  { day: 'Wed', minutes: [30, 60, 40, 0] },
  { day: 'Thu', minutes: [0, 95, 45, 30] },
  { day: 'Fri', minutes: [20, 40, 70, 0] },
  { day: 'Sat', minutes: [0, 0, 35, 0] },
  { day: 'Sun', minutes: [25, 0, 0, 0] },
];
