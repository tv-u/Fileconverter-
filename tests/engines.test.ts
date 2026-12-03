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

    // First build a minimal TAR from scratch via gzip? Easier: use JSZip directly and pass into zip-to-tar
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    zip.file('hello.txt', 'Hello Archive World!');
    const zipBytes = await zip.generateAsync({ type: 'arraybuffer' });
    const zipFile = new File([zipBytes], 'sample.zip', { type: 'application/zip' });

    const tarRes = await executeToolConversion(zipTool ? tarTool : tarTool, zipFile, { compressionLevel: 6 }, () => {});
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
