# Dependency & Engine License Inventory

All client-side file conversion engines in **GOO CONVERT FILE** rely exclusively on open-source JavaScript, WebAssembly, and native Web Platform APIs running inside the user's browser with zero proprietary external APIs or remote file uploads.

## Core Open-Source Libraries

| Package | Version Range | License | Purpose |
| :--- | :--- | :--- | :--- |
| `pdf-lib` | `^1.17.1` | MIT | Pure-JS PDF document creation, merging, splitting, rotating, page extraction, AcroForms, text/image/shape overlays |
| `@pdfsmaller/pdf-encrypt-lite` | `^1.0.x` | MIT | Pure-JS client-side RC4-128 PDF password protection (`/Encrypt` standard handler) |
| `pdfjs-dist` | `^6.5.438` | Apache-2.0 | Mozilla PDF.js page rendering, previewing, and text extraction |
| `docx` | `^9.16.2` | MIT | OOXML `.docx` generation in browser memory |
| `mammoth` | `^1.13.0` | BSD-2-Clause | `.docx` to HTML and plain-text conversion |
| `xlsx` | `^0.18.5` | Apache-2.0 | Spreadsheet `.xlsx`, `.xls`, and `.ods` parsing & serialization |
| `js-yaml` | `^5.5.0` | MIT | YAML parsing and serialization |
| `jszip` | `^3.10.2` | MIT / GPLv3 | ZIP, PPTX OOXML slides, EPUB, ODT, HTMLZ, TXTZ, and CBZ archive packaging |
| `fflate` | `^0.8.3` | MIT | High-speed DEFLATE / GZIP / ZLIB compression & decompression |
| `gifenc` | `^1.0.3` | MIT | Fast palette quantization and GIF encoding |
| `opentype.js` | `^2.0.0` | MIT | TrueType/OpenType `.ttf`/`.otf`/`.woff` parsing & SVG glyph export |
| Native Web APIs | Browser Standard | Standard | Canvas 2D, `AudioContext`, `MediaRecorder`, `DOMParser`, `Blob`, `File`, WebCrypto SHA-256 |

## Pure-JS Custom Protocol Handlers (No Third-Party Copyleft Encoders)

- **PDF Suite (`pdfSuiteEngine.ts`)**: Compress, Merge, Split, Edit Online, Images to PDF, Sign PDF, Rotate, Extract Pages, Freehand Drawing, Shapes & Arrows, Add Images, Password Protect, and Official Forms / AcroForm filler in `src/engines/pdfSuiteEngine.ts`.
- **Presentation (`PPTX` ↔ `PDF`)**: Client-side OpenXML `ppt/slides/slide*.xml` parser and `.pptx` ZIP slide generator in `src/engines/documentEngine.ts`.
- **Audio (`WAV`, `AIFF`, `AU`/`SND`, `CAF`)**: 16-bit uncompressed PCM readers and writers implemented directly in `src/engines/audioEngine.ts` (Apache-2.0 compatible project code).
- **Archive (`TAR`)**: POSIX `ustar` 512-byte header parser and builder with strict entry-count and size caps in `src/engines/archiveEngine.ts`.
- **Image (`BMP`, `TGA`, `ICO`, Netpbm `PPM`/`PGM`/`PBM`/`PNM`)**: Lossless pixel buffer encoders/decoders in `src/engines/imageEngine.ts`.
- **Subtitles (`SRT`, `VTT`, `ASS`, `SSA`, `SBV`, `TTML`, `DFXP`, `LRC`, `SUB`, `STL`, `SAMI`)**: Cue-level parser and serializer in `src/engines/subtitleEngine.ts`.
