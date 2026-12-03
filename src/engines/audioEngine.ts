import { createSafeBlob, type ConversionResult, type EngineContext } from './types';

export interface DecodedPcmAudio {
  sampleRate: number;
  numberOfChannels: number;
  length: number;
  channelData: Float32Array[];
}

function readAscii(view: DataView, off: number, len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) out += String.fromCharCode(view.getUint8(off + i));
  return out;
}

function readExtended80(view: DataView, off: number): number {
  const exp = ((view.getUint16(off, false) & 0x7fff) - 16383);
  const hi = view.getUint32(off + 2, false);
  const lo = view.getUint32(off + 6, false);
  const mant = hi * Math.pow(2, -31) + lo * Math.pow(2, -63);
  return mant * Math.pow(2, exp);
}

/**
 * Pure-JS decoders for WAV, AIFF, AU/SND, and CAF uncompressed linear PCM
 * so browsers without native decodeAudioData codecs still convert accurately.
 */
export function tryDecodeNativePcm(rawBuffer: ArrayBuffer): DecodedPcmAudio | null {
  if (rawBuffer.byteLength < 12) return null;
  const view = new DataView(rawBuffer);
  const sig0 = readAscii(view, 0, 4);
  const sig8 = readAscii(view, 8, 4);

  // 1. RIFF / WAVE PCM
  if (sig0 === 'RIFF' && sig8 === 'WAVE') {
    let offset = 12;
    let audioFormat = 1;
    let numChannels = 1;
    let sampleRate = 44100;
    let bitsPerSample = 16;
    let dataOffset = -1;
    let dataSize = 0;

    while (offset + 8 <= rawBuffer.byteLength) {
      const id = readAscii(view, offset, 4);
      const size = view.getUint32(offset + 4, true);
      const body = offset + 8;
      if (id === 'fmt ' && size >= 16) {
        audioFormat = view.getUint16(body, true);
        numChannels = view.getUint16(body + 2, true);
        sampleRate = view.getUint32(body + 4, true);
        bitsPerSample = view.getUint16(body + 14, true);
      } else if (id === 'data') {
        dataOffset = body;
        dataSize = Math.min(size, rawBuffer.byteLength - body);
        break;
      }
      offset = body + size + (size % 2);
    }

    if (audioFormat === 1 && dataOffset >= 0 && bitsPerSample === 16) {
      const frames = Math.floor(dataSize / (numChannels * 2));
      const channelData = Array.from({ length: numChannels }, () => new Float32Array(frames));
      let p = dataOffset;
      for (let i = 0; i < frames; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
          channelData[ch][i] = view.getInt16(p, true) / 32768;
          p += 2;
        }
      }
      return { sampleRate, numberOfChannels: numChannels, length: frames, channelData };
    }
  }

  // 2. FORM / AIFF PCM
  if (sig0 === 'FORM' && sig8 === 'AIFF') {
    let offset = 12;
    let numChannels = 1;
    let sampleRate = 44100;
    let bitsPerSample = 16;
    let ssndOffset = -1;
    let ssndSize = 0;

    while (offset + 8 <= rawBuffer.byteLength) {
      const id = readAscii(view, offset, 4);
      const size = view.getUint32(offset + 4, false);
      const body = offset + 8;
      if (id === 'COMM' && size >= 18) {
        numChannels = view.getInt16(body, false);
        bitsPerSample = view.getInt16(body + 6, false);
        sampleRate = Math.round(readExtended80(view, body + 8)) || 44100;
      } else if (id === 'SSND' && size >= 8) {
        const innerOffset = view.getUint32(body, false);
        ssndOffset = body + 8 + innerOffset;
        ssndSize = Math.min(size - 8 - innerOffset, rawBuffer.byteLength - ssndOffset);
        break;
      }
      offset = body + size + (size % 2);
    }

    if (ssndOffset >= 0 && bitsPerSample === 16) {
      const frames = Math.floor(ssndSize / (numChannels * 2));
      const channelData = Array.from({ length: numChannels }, () => new Float32Array(frames));
      let p = ssndOffset;
      for (let i = 0; i < frames; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
          channelData[ch][i] = view.getInt16(p, false) / 32768;
          p += 2;
        }
      }
      return { sampleRate, numberOfChannels: numChannels, length: frames, channelData };
    }
  }

  // 3. AU / SND (.snd) PCM
  if (sig0 === '.snd' && rawBuffer.byteLength >= 24) {
    const dataOffset = view.getUint32(4, false);
    const dataSize = view.getUint32(8, false);
    const encoding = view.getUint32(12, false);
    const sampleRate = view.getUint32(16, false) || 44100;
    const numChannels = Math.max(1, view.getUint32(20, false));
    if (encoding === 3 && dataOffset < rawBuffer.byteLength) {
      const actualBytes = Math.min(
        dataSize === 0xffffffff ? rawBuffer.byteLength - dataOffset : dataSize,
        rawBuffer.byteLength - dataOffset
      );
      const frames = Math.floor(actualBytes / (numChannels * 2));
      const channelData = Array.from({ length: numChannels }, () => new Float32Array(frames));
      let p = dataOffset;
      for (let i = 0; i < frames; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
          channelData[ch][i] = view.getInt16(p, false) / 32768;
          p += 2;
        }
      }
      return { sampleRate, numberOfChannels: numChannels, length: frames, channelData };
    }
  }

  // 4. CAF (caff) lpcm
  if (sig0 === 'caff' && rawBuffer.byteLength >= 40) {
    let offset = 8;
    let sampleRate = 44100;
    let numChannels = 1;
    let bitsPerChannel = 16;
    let isLittleEndian = false;
    let isLpcm = false;
    let dataOffset = -1;
    let dataSize = 0;

    while (offset + 12 <= rawBuffer.byteLength) {
      const id = readAscii(view, offset, 4);
      const size = Number(view.getBigInt64(offset + 4, false));
      const body = offset + 12;
      if (id === 'desc' && size >= 32) {
        sampleRate = Math.round(view.getFloat64(body, false)) || 44100;
        const fmt = readAscii(view, body + 8, 4);
        const flags = view.getUint32(body + 12, false);
        numChannels = Math.max(1, view.getUint32(body + 24, false));
        bitsPerChannel = view.getUint32(body + 28, false);
        isLpcm = fmt === 'lpcm';
        isLittleEndian = (flags & 2) !== 0;
      } else if (id === 'data' && body + 4 <= rawBuffer.byteLength) {
        dataOffset = body + 4; // skip 4-byte editCount
        dataSize = size > 0 ? Math.min(size - 4, rawBuffer.byteLength - dataOffset) : rawBuffer.byteLength - dataOffset;
        break;
      }
      if (size <= 0) break;
      offset = body + size;
    }

    if (isLpcm && dataOffset >= 0 && bitsPerChannel === 16) {
      const frames = Math.floor(dataSize / (numChannels * 2));
      const channelData = Array.from({ length: numChannels }, () => new Float32Array(frames));
      let p = dataOffset;
      for (let i = 0; i < frames; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
          channelData[ch][i] = view.getInt16(p, isLittleEndian) / 32768;
          p += 2;
        }
      }
      return { sampleRate, numberOfChannels: numChannels, length: frames, channelData };
    }
  }

  return null;
}

export function encodeWavFromPcm(pcm: DecodedPcmAudio, channels: 1 | 2): Uint8Array {
  const numChannels = Math.min(channels, pcm.numberOfChannels);
  const sampleRate = pcm.sampleRate;
  const numFrames = pcm.length;
  const blockAlign = numChannels * 2;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, pcm.channelData[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}

export function encodeAiffFromPcm(pcm: DecodedPcmAudio, channels: 1 | 2): Uint8Array {
  const numChannels = Math.min(channels, pcm.numberOfChannels);
  const numFrames = pcm.length;
  const sampleRate = pcm.sampleRate;
  const dataSize = numFrames * numChannels * 2;
  const ssndSize = 8 + dataSize;
  const formSize = 4 + 8 + 18 + 8 + ssndSize;
  const buffer = new ArrayBuffer(8 + formSize);
  const view = new DataView(buffer);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'FORM');
  view.setUint32(4, formSize, false);
  writeStr(8, 'AIFF');
  writeStr(12, 'COMM');
  view.setUint32(16, 18, false);
  view.setInt16(20, numChannels, false);
  view.setUint32(22, numFrames, false);
  view.setInt16(26, 16, false);
  const exp = Math.floor(Math.log2(sampleRate)) + 16383;
  const mant = Math.round(sampleRate * Math.pow(2, 63 - Math.floor(Math.log2(sampleRate))));
  view.setUint16(28, exp, false);
  view.setUint32(30, Math.floor(mant / 0x100000000), false);
  view.setUint32(34, mant >>> 0, false);

  writeStr(38, 'SSND');
  view.setUint32(42, ssndSize, false);
  view.setUint32(46, 0, false);
  view.setUint32(50, 0, false);

  let offset = 54;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, pcm.channelData[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, false);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}

export function encodeAuFromPcm(pcm: DecodedPcmAudio, channels: 1 | 2): Uint8Array {
  const numChannels = Math.min(channels, pcm.numberOfChannels);
  const numFrames = pcm.length;
  const dataSize = numFrames * numChannels * 2;
  const buffer = new ArrayBuffer(24 + dataSize);
  const view = new DataView(buffer);

  view.setUint32(0, 0x2e736e64, false);
  view.setUint32(4, 24, false);
  view.setUint32(8, dataSize, false);
  view.setUint32(12, 3, false);
  view.setUint32(16, pcm.sampleRate, false);
  view.setUint32(20, numChannels, false);

  let offset = 24;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, pcm.channelData[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, false);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}

export function encodeCafFromPcm(pcm: DecodedPcmAudio, channels: 1 | 2): Uint8Array {
  const numChannels = Math.min(channels, pcm.numberOfChannels);
  const numFrames = pcm.length;
  const dataSize = numFrames * numChannels * 2;
  const headerSize = 8 + 12 + 32 + 12 + 4;
  const buffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'caff');
  view.setUint16(4, 1, false);
  view.setUint16(6, 0, false);

  writeStr(8, 'desc');
  view.setBigUint64(12, 32n, false);
  view.setFloat64(20, pcm.sampleRate, false);
  writeStr(28, 'lpcm');
  view.setUint32(32, 0, false);
  view.setUint32(36, numChannels * 2, false);
  view.setUint32(40, 1, false);
  view.setUint32(44, numChannels, false);
  view.setUint32(48, 16, false);

  writeStr(52, 'data');
  view.setBigUint64(56, BigInt(dataSize + 4), false);
  view.setUint32(64, 0, false);

  let offset = 68;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, pcm.channelData[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, false);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}

export async function runAudioEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, settings, onProgress } = ctx;
  onProgress({ stage: 'reading', indeterminate: true, detail: 'Reading audio bytes...' });

  const rawBuffer = await file.arrayBuffer();
  onProgress({ stage: 'parsing', indeterminate: true, detail: 'Decoding PCM samples...' });

  let pcm = tryDecodeNativePcm(rawBuffer);
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (!pcm) {
    if (!AudioCtx) {
      throw new Error('Web Audio API is not available for compressed audio decoding in this runtime.');
    }
    const audioCtx = new AudioCtx();
    try {
      const decoded = await audioCtx.decodeAudioData(rawBuffer);
      const targetRate = settings.sampleRate || decoded.sampleRate;
      const chCount = Math.min(settings.channels === 1 ? 1 : 2, decoded.numberOfChannels);
      let finalBuf = decoded;
      if (targetRate !== decoded.sampleRate) {
        const offline = new OfflineAudioContext(chCount, Math.ceil(decoded.duration * targetRate), targetRate);
        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.connect(offline.destination);
        src.start();
        finalBuf = await offline.startRendering();
      }
      const channelData = Array.from({ length: finalBuf.numberOfChannels }, (_, c) => finalBuf.getChannelData(c));
      pcm = {
        sampleRate: finalBuf.sampleRate,
        numberOfChannels: finalBuf.numberOfChannels,
        length: finalBuf.length,
        channelData,
      };
    } finally {
      await audioCtx.close();
    }
  }

  const channels: 1 | 2 = settings.channels === 1 ? 1 : 2;
  onProgress({ stage: 'encoding', indeterminate: true, detail: `Encoding ${targetFormat.toUpperCase()}...` });

  if (targetFormat === 'webm') {
    if (!AudioCtx || typeof MediaRecorder === 'undefined') {
      throw new Error('Browser MediaRecorder audio encoding is not supported here.');
    }
    const audioCtx = new AudioCtx({ sampleRate: pcm.sampleRate });
    try {
      const buf = audioCtx.createBuffer(pcm.numberOfChannels, pcm.length, pcm.sampleRate);
      for (let c = 0; c < pcm.numberOfChannels; c++) {
        buf.copyToChannel(new Float32Array(pcm.channelData[c]), c);
      }
      const dest = audioCtx.createMediaStreamDestination();
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(dest);
      const recorder = new MediaRecorder(dest.stream, { mimeType: 'audio/webm' });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'audio/webm' }));
      });
      recorder.start();
      src.start();
      src.onended = () => recorder.stop();
      const blob = await done;
      const baseName = file.name.replace(/\.[^.]+$/, '');
      onProgress({ stage: 'completed', percent: 100 });
      return {
        blob,
        filename: `${baseName}.webm`,
        mimeType: 'audio/webm',
        originalSize: file.size,
        outputSize: blob.size,
        elapsedMs: Math.round(performance.now() - start),
        previewType: 'audio',
        previewUrl: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : undefined,
      };
    } finally {
      await audioCtx.close();
    }
  }

  let bytes: Uint8Array;
  let mime = 'audio/wav';

  if (targetFormat === 'wav') {
    bytes = encodeWavFromPcm(pcm, channels);
    mime = 'audio/wav';
  } else if (targetFormat === 'aiff') {
    bytes = encodeAiffFromPcm(pcm, channels);
    mime = 'audio/aiff';
  } else if (targetFormat === 'au' || targetFormat === 'snd') {
    bytes = encodeAuFromPcm(pcm, channels);
    mime = 'audio/basic';
  } else if (targetFormat === 'caf') {
    bytes = encodeCafFromPcm(pcm, channels);
    mime = 'audio/x-caf';
  } else {
    throw new Error(`Unsupported audio output format: ${targetFormat}`);
  }

  const blob = createSafeBlob(bytes, mime);
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const durationSec = pcm.length / pcm.sampleRate;
  onProgress({ stage: 'completed', percent: 100 });

  return {
    blob,
    filename: `${baseName}.${targetFormat}`,
    mimeType: mime,
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: targetFormat === 'wav' ? 'audio' : 'none',
    previewUrl: targetFormat === 'wav' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : undefined,
    previewText: `Decoded ${durationSec.toFixed(2)}s at ${pcm.sampleRate} Hz (${channels} ch) -> ${targetFormat.toUpperCase()}`,
  };
}
