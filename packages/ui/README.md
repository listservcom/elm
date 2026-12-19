# @elm/ui

**Is:** elm's look, shared by every app: the tokens (colours, palettes, light and dark, indents,
heights, icon sizes), the shell (top bar, rails, workspace, headers, sub-bars), the controls (icon
buttons, tabs, chips, popups, rows) and the behaviours (tooltips, remembered state, narrow layouts).

**Is not:** a home for a feature's components. A queue, a kind tree or a things table belongs to its
own view package. A component joins ui only once two packages or apps use it.

```tsx
import "@elm/ui/styles.css";
import { Shell, TopBar, Rail, Workspace, Header, Tabs, LookControls } from "@elm/ui";
```

Apps import the TypeScript source directly; there is no build step. `tokens.css` can also be used on
its own, by anything that is not React.

The rules every component follows are in [GUIDE.md](GUIDE.md).

Not yet ported from the studio: swipe on rows (archive, restore), sashes between panes. They come
over when a view needs them.
