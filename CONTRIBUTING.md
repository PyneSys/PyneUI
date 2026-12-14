# Contributing to PyneUI

Bug reports, reproducible issues and pull requests are all welcome.

## Licensing — please read before opening a pull request

PyneUI is GPL-3.0-only and stays that way. Contributions additionally require a
signed [Contributor License Agreement](CLA.md), which lets PYNESYS LLC use
contributed code in the PyneSys web app as well, which is not released under the
GPL. The CLA explains why, and signing is a single comment on your first pull
request.

If you would rather not sign, open an issue with the description or a patch
instead, and the change can be reimplemented independently.

Never paste in code whose license is incompatible with GPL-3.0-only. In
particular, TradingView Pine Script community scripts are not a usable source.

## Before you open a pull request

```bash
npm test
```

A component must keep working in all of its embedders: a VS Code webview, an
iframe of the web app, and, where it supports one, a direct mount. If you change
a component's messages, raise its `protocol` number.

## Code style

Match the surrounding code. TypeScript with `strict` on, no framework in the
components, and sparse comments that explain *why*, not *what*.

## Naming

- Never write "Pyne Script" in user-facing text. It is **Pyne code**. `.pine`
  files keep "Pine Script", which is TradingView's actual product name.
- Pine Script is a trademark of TradingView, Inc., and PyneUI is not affiliated
  with or endorsed by TradingView. Do not write anything that implies otherwise.
