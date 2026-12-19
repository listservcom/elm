# @elm/onto-view

**Is:** the views for building the shared ontology, as React components any host can mount in the
`@elm/ui` shell: the proposal queue (filters, batch accept, keys), the proposal inspector (rivals and
evidence), the kind tree (perspectives and counts), the kind card (accept node), the things table and
the decision history, the kind graph (a subtree with rival parents dashed) and the thing card (its
words marked in the sample, its rival kinds).

**Is not:** the data (that is `onto-curate`, reached through an `OntoApi`), or a host. It never opens a
database or calls a model.

```tsx
import "@elm/onto-view/styles.css";
import { OntoProvider, httpOnto, ProposalQueue, KindTree } from "@elm/onto-view";

<OntoProvider api={httpOnto("/api/onto")}>
  <ProposalQueue round="2026-12-19-1532" selected={id} onSelect={setId} />
</OntoProvider>
```

Every view reloads after any decision made through the provider. Types come from `onto-curate` as
type-only imports, so nothing of the engine reaches the browser.
