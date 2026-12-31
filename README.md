# Doc2MD

[Ελληνικά](README/README-el.md) · [English](README/README-en.md) · [Slovenščina](README/README-sl.md) · [Français](README/README-fr.md) · [Deutsch](README/README-de.md) · [Español](README/README-es.md) · [Italiano](README/README-it.md) · [Português](README/README-pt.md) · [Nederlands](README/README-nl.md) · [Polski](README/README-pl.md) · [Română](README/README-ro.md) · [Svenska](README/README-sv.md) · [Dansk](README/README-da.md) · [Suomi](README/README-fi.md) · [Čeština](README/README-cs.md) · [Magyar](README/README-hu.md) · [Slovenčina](README/README-sk.md) · [Български](README/README-bg.md) · [Hrvatski](README/README-hr.md) · [Lietuvių](README/README-lt.md) · [Latviešu](README/README-lv.md) · [Eesti](README/README-et.md) · [Malti](README/README-mt.md) · [Gaeilge](README/README-ga.md)

**Doc2MD** is a Windows program that converts documents into **Markdown (.md)** text, ready for use with AI applications.

- Files: PDF, scanned PDF, DOCX, ODT, JPG, PNG. It works offline.
- Scanned PDFs and images are read with text recognition (OCR), in Greek and English.
- Your file is never uploaded anywhere.

## Steps

1. Drag the file into the window or click **“Choose file”**.
2. Check the text and correct whatever is needed.
3. Click **“Copy”** or **“Save As...”**.

## Limits

Pictures in the document are not carried over. PDF tables without lines, mathematical formulas and OCR text need checking.

Requires Windows 10 or 11 (64-bit) with Microsoft Edge WebView2.

---

© [Christos Bitsis](https://www.linkedin.com/in/christos-bitsis/). MIT License. Third-party libraries have their own licenses. ([LICENSE](LICENSE), [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES.txt))

## Build

Needs Go 1.26+ and Node.js. The converter itself is plain JavaScript in `web/convert`, with no server part.

```
npm install --no-save resedit
node windows/build.mjs
```
