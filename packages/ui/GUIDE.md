# The look: a guide to elm's UI

What makes elm feel like elm, and the rules every component follows. Read it before adding or
changing UI anywhere in the repo. Words (shell, rail, workspace, header, sub-bar, mode) are defined
in [docs/names.md](../../docs/names.md).

## One job per region

| Region | Its job | Never holds |
| --- | --- | --- |
| Top bar | Where am I: the views, and the global tools (palette, theme) | content |
| Left rail | Pick: a list, tree or filter that chooses what the workspace shows | details of the selection |
| Workspace header | What is open, its modes (ways to look at it), its actions | navigation to other things |
| Workspace | The thing picked, in the mode picked | settings |
| Right rail | Inspect what is picked: evidence, history, settings, actions on that one item | navigation |

When a new piece of UI does not fit a region's job, it is in the wrong region.

## Sizes and edges

All sizes come from `src/styles/tokens.css`. Never type a size in a component when a token exists.

- **Flush.** A rail or a workspace has no outer padding. Its content takes its edges from the
  indents: `--indent-l` (14px) on the left of every bar, header and row, `--indent-r` (8px) on the
  right, `--in` (18px) for a list row.
- **Shared heights.** `--bar-h` (42px) is the top bar. `--hdr-h` (36px) is every header and every
  sub-bar, so the rails and the workspace line up in one band.
- **Controls.** `--hdr-ctl` (28px) is a button in a header or sub-bar, 4px clear above and below.
  `--icon-s`, `--icon-m`, `--icon-l` are buttons in cards, toolbars and round actions.
- **Rails.** `--rail-w` (290px) open, `--rail-closed` (52px) closed. A closed rail shows only its
  toggle (and its icons, if it has them). The toggle never moves when a rail opens or closes. An open
  rail's inner edge is a sash: drag it (220 to 640px), double-click to put it back; the width is
  remembered.
- **Filters.** In the workspace a row of chips is a sub-bar and scrolls sideways. In a rail, chips go in
  `Filters`, which wraps them onto as many lines as they need.
- **Title slot.** `--hdr-title` (170px): a long title is cut short so the controls after it keep their
  place.

## Colours and theme

Every colour is a token. There are three palettes, **charcoal** (the default), **cobalt atelier**
and **indigo and mustard**, each in light and dark: six blocks in `tokens.css`. `data-palette` and
`data-theme` on the root pick them (`theme.ts`).

- `--paper` the page, `--card` raised surfaces and the workspace, `--side` the rails, `--hover` a soft
  hover.
- `--ink` main text, `--soft` secondary text, `--line` borders, `--glyph` icons at rest.
- `--accent` what is selected or on; `--accent-soft` behind a selected row or chip.
- `--green`, `--yellow`, `--red`, `--blue` are the primaries, the same in every palette: agree or met,
  half, disagree or missed, running.

A new colour is a new token, added to all six blocks; a test fails otherwise. No pure white and no
pure black.

## Rules for every component

- **Tokens only.** Colours and sizes from tokens.
- **Every icon is a labelled button.** `IconButton` takes a `label`: it is the tooltip and the screen
  reader's name.
- **Empty states show nothing.** No placeholder text, no "nothing here yet". An empty list is an empty
  area.
- **No dropdowns.** Chips for a choice among a few; a popup only for a list of items.
- **No confirmations on archive.** Archiving can be undone. Deleting for good asks once.
- **Scrollbars are hidden.** Scrolling still works.
- **Narrow shells.** Below 720px an open rail covers the workspace instead of narrowing it.
