# PyneUI

The UI components that [PyneIDE](https://github.com/PyneSys/PyneIDE) and the
PyneSys web app share: the chart, the live dashboard, the inputs and the editor.

The repository is open, and issues and pull requests are welcome. It is built for
those two products, though, not as a general-purpose library: it is not published
to the npm registry, and its API changes whenever they need it to.

## How a component works

A component has no framework. It mounts into a DOM element and talks to its
embedder only through messages, over a `Host` from `@pynesys/pyne-ui/host`:

| Embedder           | Component side  | Embedder side   |
|--------------------|-----------------|-----------------|
| VS Code webview    | `vscodeHost`    | the extension   |
| iframe in a page   | `frameHost`     | `connectFrame`  |
| mounted directly   | `directChannel` | `directChannel` |

Every component posts `{ type: 'ready', protocol }` first. `protocol` is the
version of that component's message contract.

Components style themselves with `--pc-*` theme tokens and read the light or
dark scheme from `data-pc-scheme` on the root element (`@pynesys/pyne-ui/theme`).
In VS Code the tokens map 1:1 to the `--vscode-*` variables; a web host sets
them from its own design tokens.

## What is in it

| Import                                   | What                                                         |
|------------------------------------------|--------------------------------------------------------------|
| `@pynesys/pyne-ui/host`                  | the message channel between a component and its embedder     |
| `@pynesys/pyne-ui/theme`                 | the theme tokens, the VS Code map, a web host's theme        |
| `@pynesys/pyne-ui/chart`                 | the chart's messages, run records and page template (no DOM) |
| `@pynesys/pyne-ui/chart/chart.js`        | the chart page bundle                                        |
| `@pynesys/pyne-ui/chart/chart.html`      | the chart page for a web app's iframe, next to `chart.js`    |
| `@pynesys/pyne-ui/chart/chart-cell.html` | the chart page in a web dashboard's cell                     |
| `@pynesys/pyne-ui/chart/internal`        | pure helpers of the chart page, for PyneIDE's tests          |
| `@pynesys/pyne-ui/data`                  | timeframes and provider strings                              |
| `@pynesys/pyne-ui/editor`                | Pine Script for CodeMirror 6                                 |
| `@pynesys/pyne-ui/inputs`                | a script's settings form: inputs, properties, plot styles    |
| `@pynesys/pyne-ui/dashboard`             | the live dashboard: layout, page, chart event stream         |
| `@pynesys/pyne-ui/tooltip`               | hover tooltips for a webview page                            |

A web app loads `chart.html` into an iframe and passes the theme in the URL
fragment: `chart.html#{"scheme":"dark","vars":{"editor-background":"#171E1B"}}`.

The editor module gives a web app's CodeMirror editor Pine Script: `pine()` for
the syntax and its colours, and `scriptHighlightStyle` for other languages in
the same colours. The colours come from `--pe-syntax-*` CSS variables
(`keyword`, `type`, `function`, `property`, `constant`, `string`, `comment`,
`meta`, `operator`) that the host sets for its light and dark scheme. The
CodeMirror packages are peer dependencies, so the app and the package share one
copy.

The inputs form renders a script's `InputSpec` list, a strategy's properties and
the style of the script's plots, each on a tab: `mountInputsForm(container,
host)` mounts it into a page, and the form posts `save` with the values when the
user saves. The Style tab needs the chart: the host passes the plots the chart
page reported (`styleTargets`) in the form's payload, keeps the saved
`ScriptStyle` with the script's other settings, and sends it to the chart page
(`styles`), which redraws without a new run. With the
`autoSave` option the form gets a checkbox, and while it is on, every edit is
saved by itself: a choice at once, a typed value after a pause. PyneIDE
fills it from the script's `.toml`; a web app fills it from a compiled module's
settings table. The form styles itself with the `--pc-*` theme tokens, scoped to
its own root, so it can sit straight in a host page.

The dashboard module holds what a live dashboard is made of in both products:
the layout model (charts in nested splits), the dashboard page
(`mountDashboard(container, host, { connectCell })`, the host loading each
cell's chart page), and a chart's event stream. A host turns its runner's
output into `ChartEvent`s; `ChartComposer` merges the candles and several
scripts into one chart, and `ChartStream` turns the events into chart page
messages and replays them to a page that reloads.

## Using it

Both products depend on a release tag through git:

```json
"@pynesys/pyne-ui": "github:PyneSys/PyneUI#semver:^0.1.0"
```

npm clones the tag, runs `prepare` (the build) and installs the result; the
lockfile pins the commit.

npm 12 refuses git dependencies by default, so the consumer's `.npmrc` needs:

```ini
allow-git=root
```

## Development

Use Node.js 22.18 or newer: the tests are TypeScript, run by Node directly.

```bash
npm install
npm run build   # dist/: ESM modules and type declarations
npm test        # build, then node --test
```

## License

GPL-3.0-only, see [COPYRIGHT](COPYRIGHT) and [LICENSE](LICENSE). Contributions
require the [Contributor License Agreement](CLA.md); [CONTRIBUTING](CONTRIBUTING.md)
explains why.
