# Developing Lpdf for VS Code

How the extension is worked on: tracing, templates, README pictures, tests
and PDF.js. To set up a copy that builds, see
[Building it yourself](CONTRIBUTING.md#building-it-yourself).

## Tracing

The extension can write a trace of what it does (renders and their timings,
messages to and from the webviews) to an **Lpdf** channel in the Output
panel. It is off for users and has no setting. It is on when the extension
runs in an Extension Development Host (F5), and when VS Code was started
with `LPDF_TRACE` set, which also works for an installed `.vsix`: see
[Attach a trace](CONTRIBUTING.md#attach-a-trace).

The code writes to it with `trace()` from `src/trace.ts`; errors still go to
`console.error`.

## Templates

**Lpdf: New Document...** offers the templates in `templates/`, one folder
each:

```
templates/<id>/template.json   { "label": "...", "description": "...", "fileName": "...", "order": 1 }
templates/<id>/document.xml    the document, with an <lpdf> root and no schema location
templates/<id>/document.json   its data, optional; saved next to the new document under its name
templates/<id>/assets/...      the fonts and images it names, optional; saved next to the new document
                               under the same relative paths, which is where its `src` values look
templates/<id>/preview.png     a picture of it, optional; the extension does not show it
```

To add one, add a folder; nothing else lists them. `label` and
`description` are what the list shows, `fileName` is the name the save
dialog offers (letters, digits, `-` and `_`), and `order` sorts the list,
lowest first (100 when left out).

`npm test` reads every template and renders it with the engine, with its
fonts, images and data, and without the data, so a template that the engine
no longer accepts fails the build. Check a new template against the schema
in the editor too: the tests do not. The text inside each element is what
shows without data, so a template should render sensibly on its own.

**The seven that ship are the examples.** They are not written here:
`scripts/sync-examples.mjs` in the Lpdf repository copies each folder of
`examples/` to `templates/<id>/`, with a `.synced-from` file that marks it
as written by the script. Change an example there and run
`make sync-examples`, not the copy; a test fails when the two differ. A
template folder without that file is yours and the script leaves it alone.

## README pictures

The README's pictures are in `docs/images/`. They are not in the package:
`vsce` points the README at them on GitHub (`raw/HEAD/docs/images/...`), so
they must be on the default branch, in a public repository, before a
release is published.

The strip at the top, `features.png`, is drawn from a page,
`docs/images/source/features.html`: four panels, each with a screenshot from
`docs/images/source/`. An `<img>`'s `data-crop` gives the part of its
screenshot that the panel shows. The page is laid out 900 pixels wide and
saved at twice that, for sharp text; the README shows it at 900. After
changing the page or one of its screenshots:

```bash
npm run docs:features
```

Every other picture is made from a raw screenshot in `docs/images/source/`,
taken in VS Code in the Dark Modern theme, cropped, and given numbered
labels. `docs/images/labels.json` says how to crop each and where the
labels go, in pixels of the raw screenshot. After replacing a raw
screenshot or moving a label:

```bash
npm run docs:images            # all of them, or: npm run docs:images -- diff editor
```

Save a full-window screenshot 1288 pixels wide, as the others are (on a
Mac, `sips --resampleWidth 1288 <file>`). A label is 40 pixels across in the
screenshot's own pixels, so on a wider screenshot it shows smaller in the
README than on the others.

The numbers on a picture must match the list under it in the README,
because text in an image is not read out or searched. A full-window
screenshot goes the full width of the README; a tight crop is readable at
half the width, and can sit next to its list in a `<table>` row, as
`diff-info.png` does.

Both scripts save palette PNGs (up to 256 colors) with `sharp`: a third of
the size of the browser's own PNG, with no difference to the eye. The
Marketplace page loads every picture from GitHub each time it opens. A test
fails on a picture saved another way.

## Tests

```bash
npm test                 # unit tests (Vitest): fast, no browser
npm run test:browser     # the viewer and the diff view in a real browser
npm run test:vsix        # the packaged lpdf.vsix: run npx vsce package --out lpdf.vsix first
```

The browser tests are in `test/browser/`. They serve the pages the way a
VS Code webview gets them, open the fixture PDFs in
`test/browser/fixtures/`, and check what a user would see: the header, zoom
(buttons, keys, wheel, pinch, the 1000% limit), scrolling and memory in the
diff view, the properties dialogs, the page shadow. They need
`npm run build` first, and a Chromium-based browser: Edge or Chrome is found
on the usual paths, or set `BROWSER_EXE` to one. Screenshots go to
`test/browser/.out/`. A run takes about three minutes.

To run one suite, `node test/browser/diff.mjs dark`. The suites for the
themes take `dark` or `light`; those for display scaling take `2` or `3`.

The smoke test, `test/vsix/smoke.mjs`, checks the package rather than the
source tree. It unpacks the `.vsix` into a temporary folder, checks that
the files the extension loads are in it (the engine and its worker, the
schema, every file git has under `media/` and `templates/`, and the agent
skill under `skills/lpdf/`, which `make build-vscode` in core copies), and
renders each template through the packaged `dist/engine.js`, opening the
PDF with the packaged PDF.js. It catches a `.vscodeignore` rule that leaves
out something the extension needs, and a path that works only in the
repository. It takes a `.vsix` path, `lpdf.vsix` when none is given.

CI runs the unit and browser tests on every push and pull request, and
before a release package is built. CI and the release candidate run also
smoke-test the package they build. None of these runs VS Code itself, so
before a release the release candidate's `.vsix` is installed and its
preview and export are checked by hand.

## Upgrading PDF.js

The PDF viewer and the diff view both run on one vendored copy of PDF.js in
`media/viewer/`. Do not edit its files by hand: `npm test` checks them
against `media/viewer/vendored.json`. To bring in a new release, run
`scripts/vendor-pdfjs.mjs`, which keeps only what the extension uses; the
steps, and what to test afterwards, are in
[media/viewer/README.md](media/viewer/README.md). It must be PDF.js's legacy
build, which is what lets the viewer run in the oldest VS Code the
extension supports, 1.95.
