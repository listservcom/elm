# Porting log

Every piece brought over from a v1 repo, one row each: where it came from, where it went, how it
changed and why. Pieces not listed here were not ported.

| From | To | How | Why |
| --- | --- | --- | --- |
| elm-play `src/play/studio/ui/tokens.css` | `packages/ui/src/styles/tokens.css` | copied; one rail width (290px) for both rails, plus `--rail-closed` | elm's palettes, theme and sizes, unchanged, so every app looks like elm |
| elm-play `src/play/studio/page.html` (its styles) and `ui/shell.css` | `packages/ui/src/styles/base.css`, `shell.css`, `controls.css` | rewritten as classes for the React shell; same sizes, edges and behaviour | the page's styles were tied to its ids; the shell is now components any app can use |
| elm-play `src/play/studio/page.html` (top bar, rails, headers, theme and palette picker) | `packages/ui/src/*.tsx` | rebuilt in React + TypeScript | one shell for play, onto, workbench and the app |
| elm-play `src/play/studio/ui/icons.js` | lucide-react | dropped the hand-copied paths; the same lucide icons, as components | the elm app already uses lucide-react |
| elm-play `docs/studio.md` | `packages/ui/GUIDE.md` | kept the rules, rewritten for components | the rules are elm's, not the studio's |
