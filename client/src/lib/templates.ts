/** Starting points for a new note. */
export const TEMPLATES = [
  {
    name: 'Meeting',
    about: 'What was agreed and who does what next',
    body: '## Purpose\n\n\n## What we agreed\n\n- \n\n## Next actions\n\n- [ ] ',
  },
  {
    name: 'Decision',
    about: 'The choice, the reason, and what you ruled out',
    body: '## Decision\n\n\n## Why\n\n\n## What we ruled out\n\n- \n\n## Revisit when\n\n',
  },
  {
    name: 'Project',
    about: 'The goal, what done means, and the risks',
    body: '## Goal\n\n\n## Done means\n\n- [ ] \n\n## Risks\n\n- ',
  },
  {
    name: 'Learning',
    about: 'One idea in your own words, linked to others',
    body: '## In one sentence\n\n\n## Example\n\n\n## Links to\n\n- [[]]',
  },
];
