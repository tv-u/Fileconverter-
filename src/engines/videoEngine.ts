import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { runAudioEngine } from './audioEngine';
import { createSafeBlob, type ConversionResult, type EngineContext } from './types';

async function convertVideoToGif(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, settings, onProgress } = ctx;
  const fps = Math.min(15, Math.max(4, settings.fps || 10));
  const maxWidth = Math.min(720, Math.max(160, settings.resizeWidth || 480));

  onProgress({ stage: 'reading', indeterminate: true, bytesProcessed: 0, totalBytes: file.size, detail: 'Loading video metadata...' });
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Browser could not decode this video format.'));
    });

    const duration = Math.min(12, Math.max(0.5, video.duration || 3));
    const width = Math.min(maxWidth, video.videoWidth || 480);
    const height = Math.max(1, Math.round(width * ((video.videoHeight || 270) / (video.videoWidth || 480))));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;

    const totalFrames = Math.max(2, Math.floor(duration * fps));
    const delayMs = Math.round(1000 / fps);
    const gif = GIFEncoder();

    for (let i = 0; i < totalFrames; i++) {
      const targetTime = (i / totalFrames) * duration;
      video.currentTime = targetTime;
      await new Promise<void>((res) => {
        const handler = () => {
          video.removeEventListener('seeked', handler);
          res();
        };
        video.addEventListener('seeked', handler);
      });

      context.drawImage(video, 0, 0, width, height);
      const imgData = context.getImageData(0, 0, width, height);
      const palette = quantize(imgData.data, 256);
      const index = applyPalette(imgData.data, palette);
      gif.writeFrame(index, width, height, { palette, delay: delayMs });
      onProgress({
        stage: 'transforming',
        percent: Math.round(((i + 1) / totalFrames) * 100),
        detail: `Encoding frame ${i + 1} of ${totalFrames}`,
      });
    }

    gif.finish();
    const blob = createSafeBlob(gif.bytes(), 'image/gif');
    const baseName = file.name.replace(/\.[^.]+$/, '');
    onProgress({ stage: 'completed', percent: 100, indeterminate: false, bytesProcessed: blob.size, totalBytes: blob.size });

    return {
      blob,
      filename: `${baseName}.gif`,
      mimeType: 'image/gif',
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'image',
      previewUrl: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : undefined,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function transcodeVideoWithMediaRecorder(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, onProgress } = ctx;
  const preferredMime =
    targetFormat === 'mp4' && MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : 'video/webm';

  if (!MediaRecorder.isTypeSupported(preferredMime)) {
    throw new Error(`Browser MediaRecorder does not support ${targetFormat.toUpperCase()} encoding.`);
  }

  onProgress({ stage: 'reading', indeterminate: true, bytesProcessed: 0, totalBytes: file.size, detail: 'Preparing video stream...' });
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Browser could not decode this video file.'));
    });

    const stream = (video as HTMLVideoElement & { captureStream(): MediaStream }).captureStream?.();
    if (!stream) {
      throw new Error('Video captureStream() is not supported in this browser.');
    }

    const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const done = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: preferredMime }));
    });

    onProgress({ stage: 'encoding', indeterminate: true, detail: 'Recording video stream in real time...' });
    recorder.start();
    await video.play();

    await new Promise<void>((resolve) => {
      video.onended = () => resolve();
      const capMs = Math.min(20000, Math.max(1500, (video.duration || 5) * 1000 + 300));
      setTimeout(resolve, capMs);
    });

    recorder.stop();
    const blob = await done;
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const actualExt = preferredMime === 'video/mp4' ? 'mp4' : 'webm';
    onProgress({ stage: 'completed', percent: 100, indeterminate: false, bytesProcessed: blob.size, totalBytes: blob.size });

    return {
      blob,
      filename: `${baseName}.${actualExt}`,
      mimeType: preferredMime,
      originalSize: file.size,
      outputSize: blob.size,
      elapsedMs: Math.round(performance.now() - start),
      previewType: 'video',
      previewUrl: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : undefined,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function runVideoEngine(ctx: EngineContext): Promise<ConversionResult> {
  const { targetFormat } = ctx;
  if (['wav', 'aiff', 'au', 'snd', 'caf'].includes(targetFormat)) {
    return runAudioEngine(ctx);
  }
  if (targetFormat === 'gif') {
    return convertVideoToGif(ctx);
  }
  if (targetFormat === 'webm' || targetFormat === 'mp4') {
    return transcodeVideoWithMediaRecorder(ctx);
  }
  throw new Error(`Unsupported browser video output format: ${targetFormat}`);
}
