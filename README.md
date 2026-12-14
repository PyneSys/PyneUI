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

## Using it

Both products depend on a release tag through git:

```json
"@pynesys/pyne-ui": "github:PyneSys/PyneUI#semver:^0.1.0"
```

npm clones the tag, runs `prepare` (the build) and installs the result; the
lockfile pins the commit.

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
