# Interface

The idea is light travelling through glass fibre. Surfaces stay dark and quiet, and only threads glow. A thread always means a tag or a link.

- **The front page** introduces Weft with small demos on example notes, and saves nothing
- **Home** is a grid that always fills the window: the live weave and ask bar, open tasks, recent notes, briefing, week
- **Notes** has the thread list, the editor with preview, and AI proposals that change nothing until accepted
- **Weave** is drawn with three.js. It settles into the same shape every time, and falls back to a flat drawing without WebGL
- **Time** shows the running clock, the week, and the split by note and tag
- Saves happen 0.7 seconds after typing stops, one at a time, and on leaving the note
- Type is Mona Sans, using its width axis for headings
- Motion respects the reduced motion setting, and every control works from the keyboard

Patterns studied: nested frames (Linear), a single light source (Reflect), light on the main control (Raycast), graph beside the text (Obsidian), notes as objects (Craft), satisfying completion (Things).
