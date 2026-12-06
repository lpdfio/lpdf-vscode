# Contributing to Lpdf for VS Code

## Reporting issues

Lpdf is not open contribution: we don't accept pull requests. The most valuable
contribution is a bug report with the smallest Lpdf XML that reproduces it. We
fix it and credit you in the release notes.

Report bugs and request features at
[github.com/lpdfio/lpdf/issues](https://github.com/lpdfio/lpdf/issues), the one
tracker for the engine, the SDKs and this extension.

### Attach a trace

For a preview that is slow or a view that stays blank, a trace helps. Quit
VS Code, then start it from a terminal with `LPDF_TRACE` set:

```bash
LPDF_TRACE=1 code .
```

In PowerShell: `$env:LPDF_TRACE = '1'; code .`

The extension then writes what it does to an **Lpdf** channel in the Output
panel (**View > Output**): each render and how long it took, and the
messages between the extension and its views. Repeat the problem, then copy
the channel's text into the issue. It holds file names and paths, not the
content of your documents; check it before you post it.

## Building it yourself

The extension code is MIT licensed, so you can build and modify your own copy.
The Lpdf engine is not in this repository, and neither are the schema the
editor checks documents against and the agent skill Copilot reads. Take all
three from the same Lpdf release, the engine into `wasm/`, the schema into
`schema/` and the skill into `skills/lpdf/`, then build:

```bash
TAG=$(gh release view --repo lpdfio/lpdf --json tagName -q .tagName)
gh release download "$TAG" --repo lpdfio/lpdf --pattern lpdf.js --pattern lpdf_bg.wasm --pattern THIRD_PARTY_LICENSES_ENGINE.txt --dir wasm
mkdir -p schema
gh api -H "Accept: application/vnd.github.raw+json" "repos/lpdfio/lpdf/contents/schema/lpdf.xsd?ref=$TAG" > schema/lpdf.xsd
git clone --quiet --depth 1 --branch "$TAG" --filter=blob:none --sparse https://github.com/lpdfio/lpdf.git /tmp/lpdf-core
git -C /tmp/lpdf-core sparse-checkout set skills/lpdf
rm -rf skills && mkdir -p skills && cp -R /tmp/lpdf-core/skills/lpdf skills/
npm install
npm run build
```

`npm test` reads the schema too.

`npx vsce package` builds `lpdf.vsix`, which you can install with
**Extensions: Install from VSIX...**.

The engine files are not MIT licensed. See Part 2 of [LICENSE](LICENSE).

The tests, the templates and the README pictures are described in
[DEVELOPMENT.md](DEVELOPMENT.md).
