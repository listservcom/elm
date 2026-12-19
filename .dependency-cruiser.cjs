// The boundaries. Dependencies point one way: apps -> views -> engines -> kernel and ui.
// `pnpm boundaries` fails when an import breaks a rule here. Add an engine to ENGINES when it lands.
const ENGINES = ["onto", "onto-curate", "loci", "acta", "extract"];
// views may import engines (type-only in the browser), never apps or other views
const VIEWS = ["onto-view"];
const engine = `^packages/(${ENGINES.join("|")})/`;

module.exports = {
  forbidden: [
    {
      name: "no-app-imports",
      comment: "Nothing imports from an app. Apps are hosts: they wire packages together.",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "no-app-to-app",
      comment: "An app never reaches into another app. Share through a package.",
      severity: "error",
      from: { path: "^apps/([^/]+)/" },
      to: { path: "^apps/", pathNot: "^apps/$1/" },
    },
    {
      name: "ui-stands-alone",
      comment: "ui is the bottom layer: it knows nothing about the other packages.",
      severity: "error",
      from: { path: "^packages/ui/" },
      to: { path: "^packages/", pathNot: "^packages/ui/" },
    },
    {
      name: "kernel-stands-alone",
      comment: "kernel holds shared types and ids: it imports no other package.",
      severity: "error",
      from: { path: "^packages/kernel/" },
      to: { path: "^packages/", pathNot: "^packages/kernel/" },
    },
    {
      name: "engines-dont-import-engines",
      comment: "Engines share ids and data formats, never code. Hosts do the wiring. onto-curate may use onto.",
      severity: "error",
      from: { path: engine, pathNot: "^packages/onto-curate/" },
      to: { path: engine, pathNot: "^packages/$1/" },
    },
    {
      name: "engines-dont-import-views",
      comment: "A view sits on top of an engine, never under it.",
      severity: "error",
      from: { path: engine },
      to: { path: `^packages/(${VIEWS.join("|")})/` },
    },
    {
      name: "engines-have-no-ui",
      comment: "Engines run in tests, scripts and servers: no React, no ui.",
      severity: "error",
      from: { path: engine },
      to: { path: ["^packages/ui/", "node_modules/react"] },
    },
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: ["node_modules", "dist"] },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "default"] },
  },
};
