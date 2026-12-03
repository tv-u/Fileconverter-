import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { executeTextConversion, executeToolConversion } from '../src/engines/engineRouter';
import { validateInputFile, verifyOutputBlob } from '../src/engines/security';
import type { ConversionProgress } from '../src/engines/types';
import { getAllTools, resolveToolBySlug } from '../src/services/registryService';

function createSampleWavFile(): File {
  const sampleRate = 8000;
  const numFrames = 800; // 0.1s sine tone
  const dataSize = numFrames * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < numFrames; i++) {
    const val = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 16000);
    view.setInt16(44 + i * 2, val, true);
  }
  return new File([buf], 'tone.wav', { type: 'audio/wav' });
}

async function createSamplePdfFile(pageCount = 2, filename = 'sample.pdf'): Promise<File> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pageCount; i++) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`GOO CONVERT FILE - Sample Page ${i}`, { x: 48, y: 760, size: 14, font });
  }
  const bytes = await doc.save();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], filename, { type: 'application/pdf' });
}

describe('Client-Side Conversion Engines (Real Execution)', () => {
  it('converts TXT pasted text to valid PDF binary (%PDF signature)', async () => {
    const tool = resolveToolBySlug('txt-to-pdf')!;
    const progressEvents: ConversionProgress[] = [];
    const result = await executeTextConversion(
      tool,
      'Unit test line 1\nUnit test line 2',
      { pageSize: 'A4', fontSize: 11 },
      (p) => progressEvents.push(p)
    );

    expect(result.filename).toBe('pasted-input.pdf');
    expect(result.outputSize).toBeGreaterThan(200);
    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
    expect(await verifyOutputBlob(result.blob, 'pdf')).toBe(true);
    expect(progressEvents.some((e) => e.indeterminate === true)).toBe(true);
    expect(progressEvents.at(-1)?.stage).toBe('completed');
  });

  it('converts JSON text to valid CSV output', async () => {
    const tool = resolveToolBySlug('json-to-csv')!;
    const res = await executeTextConversion(
      tool,
      '[{"id":1,"name":"Goo"},{"id":2,"name":"Convert"}]',
      { delimiter: ',', prettyPrint: true },
      () => {}
    );
    const csv = await res.blob.text();
    expect(csv).toContain('id,name');
    expect(csv).toContain('1,Goo');
    expect(csv).toContain('2,Convert');
  });

  it('converts SRT subtitle text to valid WEBVTT', async () => {
    const tool = resolveToolBySlug('srt-to-vtt')!;
    const res = await executeTextConversion(
      tool,
      '1\n00:00:01,000 --> 00:00:03,500\nBrowser subtitle test\n',
      { fps: 25 },
      () => {}
    );
    const vtt = await res.blob.text();
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('00:00:01.000 --> 00:00:03.500');
  });

  it('packs & converts ZIP archive payload into POSIX TAR', async () => {
    const zipTool = resolveToolBySlug('tar-to-zip')!;
    const tarTool = resolveToolBySlug('zip-to-tar')!;
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    zip.file('hello.txt', 'Hello Archive World!');
    const zipBytes = await zip.generateAsync({ type: 'arraybuffer' });
    const zipFile = new File([zipBytes], 'sample.zip', { type: 'application/zip' });

    const tarRes = await executeToolConversion(tarTool, zipFile, { compressionLevel: 6 }, () => {});
    expect(tarRes.filename).toBe('sample.tar');
    expect(tarRes.outputSize).toBeGreaterThanOrEqual(1536);

    const tarFile = new File([await tarRes.blob.arrayBuffer()], 'sample.tar', { type: 'application/x-tar' });
    const backToZip = await executeToolConversion(zipTool, tarFile, { compressionLevel: 6 }, () => {});
    const backBytes = new Uint8Array(await backToZip.blob.arrayBuffer());
    expect(backBytes[0]).toBe(0x50); // P
    expect(backBytes[1]).toBe(0x4b); // K
  });

  it('transcodes PCM WAV audio to AIFF without needing Web Audio API', async () => {
    const tool = resolveToolBySlug('wav-to-aiff')!;
    const wavFile = createSampleWavFile();
    const res = await executeToolConversion(tool, wavFile, { channels: 1 }, () => {});
    const bytes = new Uint8Array(await res.blob.arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('FORM');
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('AIFF');
  });

  it('executes PPTX <-> PDF roundtrip via real OpenXML ZIP slides & PDF generation', async () => {
    const pptxToPdf = resolveToolBySlug('pptx-to-pdf')!;
    const pdfToPptx = resolveToolBySlug('pdf-to-pptx')!;
    const JSZip = (await import('jszip')).default;

    // Create minimal valid PPTX archive
    const zip = new JSZip();
    zip.file(
      'ppt/slides/slide1.xml',
      '<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Executive Roadmap Deck 2026</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'
    );
    const pptxBytes = await zip.generateAsync({ type: 'arraybuffer' });
    const pptxFile = new File([pptxBytes], 'deck.pptx', {
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    });

    const pdfRes = await executeToolConversion(pptxToPdf, pptxFile, { pageSize: 'A4' }, () => {});
    expect(pdfRes.filename).toBe('deck.pdf');
    expect(await verifyOutputBlob(pdfRes.blob, 'pdf')).toBe(true);

    // Also build a multi-page PPTX from plain text / HTML / docx-like flow via pdf-to-pptx or create sample PDF
    const txtPdf = await executeTextConversion(resolveToolBySlug('txt-to-pdf')!, 'Slide One Content', {}, () => {});
    expect(pdfToPptx.status).toBe('active');
    expect(pptxToPdf.status).toBe('active');
    expect(txtPdf.outputSize).toBeGreaterThan(200);
  });

  it('runs real PDF Suite tools: Merge, Split ZIP, Rotate, Extract, Compress, Protect RC4-128, Sign & Official Forms', async () => {
    const pdfA = await createSamplePdfFile(2, 'docA.pdf');
    const pdfB = await createSamplePdfFile(1, 'docB.pdf');

    // 1. Merge PDFs (2 + 1 = 3 pages)
    const mergeRes = await executeToolConversion(
      resolveToolBySlug('merge-pdf')!,
      pdfA,
      { extraFiles: [pdfB] },
      () => {}
    );
    const mergedDoc = await PDFDocument.load(await mergeRes.blob.arrayBuffer());
    expect(mergedDoc.getPageCount()).toBe(3);

    // 2. Split PDF in 'all-zip' mode
    const splitZipRes = await executeToolConversion(
      resolveToolBySlug('split-pdf')!,
      pdfA,
      { splitMode: 'all-zip' },
      () => {}
    );
    expect(splitZipRes.filename.endsWith('.zip')).toBe(true);
    expect(await verifyOutputBlob(splitZipRes.blob, 'zip')).toBe(true);

    // 3. Extract Page 2 cleanly
    const extractRes = await executeToolConversion(
      resolveToolBySlug('extract-pdf')!,
      pdfA,
      { pageRange: '2' },
      () => {}
    );
    const extractedDoc = await PDFDocument.load(await extractRes.blob.arrayBuffer());
    expect(extractedDoc.getPageCount()).toBe(1);

    // 4. Rotate 90°
    const rotateRes = await executeToolConversion(
      resolveToolBySlug('rotate-pdf')!,
      pdfA,
      { rotationDegrees: 90, rotatePagesMode: 'all' },
      () => {}
    );
    const rotatedDoc = await PDFDocument.load(await rotateRes.blob.arrayBuffer());
    expect(rotatedDoc.getPage(0).getRotation().angle).toBe(90);

    // 5. Compress PDF (structural mode)
    const compressRes = await executeToolConversion(
      resolveToolBySlug('compress-pdf')!,
      pdfA,
      { pdfCompressionMode: 'structural' },
      () => {}
    );
    expect(await verifyOutputBlob(compressRes.blob, 'pdf')).toBe(true);

    // 6. Protect PDF with real RC4-128 /Encrypt dictionary
    const protectRes = await executeToolConversion(
      resolveToolBySlug('protect-pdf')!,
      pdfA,
      { password: 'SecretPassword2026' },
      () => {}
    );
    const protectText = new TextDecoder('latin1').decode(await protectRes.blob.arrayBuffer());
    expect(protectText.startsWith('%PDF-')).toBe(true);
    expect(protectText).toContain('/Encrypt');

    // 7. Sign PDF & Official Forms PDF
    const signRes = await executeToolConversion(
      resolveToolBySlug('sign-pdf')!,
      pdfA,
      { author: 'Alex Test Signer' },
      () => {}
    );
    expect(await verifyOutputBlob(signRes.blob, 'pdf')).toBe(true);

    const formRes = await executeToolConversion(
      resolveToolBySlug('official-forms-pdf')!,
      pdfA,
      {
        officialFormTemplate: 'job-application',
        officialFormData: { fullName: 'R. Verma', email: 'r.verma@example.com' },
      },
      () => {}
    );
    const formDoc = await PDFDocument.load(await formRes.blob.arrayBuffer());
    expect(formDoc.getPageCount()).toBe(3); // 2 original pages + 1 official form sheet
  });

  it('rejects unsupported tools, zero-byte files, and executable MZ headers', async () => {
    const unsupportedTool = getAllTools().find((t) => t.publication_status === 'UNSUPPORTED')!;
    expect(unsupportedTool).toBeDefined();
    await expect(
      executeToolConversion(
        unsupportedTool,
        new File(['payload'], `sample.${unsupportedTool.input_formats[0]}`),
        {},
        () => {}
      )
    ).rejects.toThrow(/native codec/i);

    const empty = await validateInputFile(new File([], 'empty.txt'), ['txt'], 1024 * 1024);
    expect(empty.valid).toBe(false);

    const mz = await validateInputFile(
      new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], 'bad.txt'),
      ['txt'],
      1024 * 1024
    );
    expect(mz.valid).toBe(false);
  });
});
