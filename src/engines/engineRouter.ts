import { validateInputFile, verifyOutputBlob } from './security';
import type { ConversionResult, ConversionSettings, ProgressCallback } from './types';
import type { ToolRecord } from '../registry/schema';

export function isToolEngineActive(tool: ToolRecord): boolean {
  return (
    tool.status === 'active' &&
    tool.engine !== 'native-pending' &&
    tool.publication_status !== 'UNSUPPORTED' &&
    tool.publication_status !== 'TOO_HEAVY' &&
    tool.publication_status !== 'FAILED_TEST'
  );
}

export async function executeToolConversion(
  tool: ToolRecord,
  file: File,
  settings: ConversionSettings,
  onProgress: ProgressCallback,
  signal?: AbortSignal
): Promise<ConversionResult> {
  if (!isToolEngineActive(tool)) {
    throw new Error(
      'This converter requires a native codec not available in browser-only static mode and is excluded from public activation.'
    );
  }

  onProgress({
    stage: 'validating',
    indeterminate: true,
    detail: 'Validating file header and format constraints...',
  });
  const validation = await validateInputFile(file, tool.input_formats, tool.max_file_size);
  if (!validation.valid) {
    throw new Error(validation.errorDetail || validation.errorKey || 'Invalid input file.');
  }

  if (signal?.aborted) {
    throw new DOMException('Conversion cancelled by user', 'AbortError');
  }

  const targetFormat = tool.output_formats[0];
  const ctx = {
    tool,
    file,
    targetFormat,
    settings,
    onProgress: (p: Parameters<ProgressCallback>[0]) => {
      // Only propagate numeric percentages when an engine explicitly measures frames/pages/bytes.
      onProgress(p);
    },
    signal,
  };

  onProgress({
    stage: 'parsing',
    indeterminate: true,
    detail: 'Processing... This operation may take some time.',
  });

  let result: ConversionResult;
  switch (tool.engine) {
    case 'data-structured': {
      const { runDataEngine } = await import('./dataEngine');
      result = await runDataEngine(ctx);
      break;
    }
    case 'subtitle-parser': {
      const { runSubtitleEngine } = await import('./subtitleEngine');
      result = await runSubtitleEngine(ctx);
      break;
    }
    case 'archive-zip': {
      const { runArchiveEngine } = await import('./archiveEngine');
      result = await runArchiveEngine(ctx);
      break;
    }
    case 'image-canvas': {
      const { runImageEngine } = await import('./imageEngine');
      result = await runImageEngine(ctx);
      break;
    }
    case 'pdf-renderer': {
      const { runPdfToImageEngine } = await import('./documentEngine');
      result = await runPdfToImageEngine(ctx);
      break;
    }
    case 'document-core': {
      const { runDocumentEngine } = await import('./documentEngine');
      result = await runDocumentEngine(ctx);
      break;
    }
    case 'pdf-suite': {
      const { runPdfSuiteEngine } = await import('./pdfSuiteEngine');
      result = await runPdfSuiteEngine(ctx);
      break;
    }
    case 'ebook-zip': {
      const { runEbookEngine } = await import('./ebookEngine');
      result = await runEbookEngine(ctx);
      break;
    }
    case 'font-opentype': {
      const { runFontEngine } = await import('./fontEngine');
      result = await runFontEngine(ctx);
      break;
    }
    case 'audio-webaudio': {
      const { runAudioEngine } = await import('./audioEngine');
      result = await runAudioEngine(ctx);
      break;
    }
    case 'video-mediarecorder': {
      const { runVideoEngine } = await import('./videoEngine');
      result = await runVideoEngine(ctx);
      break;
    }
    default:
      throw new Error(`No browser engine mapped for ${tool.engine}`);
  }

  const actualOutFormat =
    result.filename.split('.').pop()?.toLowerCase() || targetFormat;
  onProgress({
    stage: 'verifying',
    indeterminate: true,
    bytesProcessed: result.outputSize,
    totalBytes: result.outputSize,
    detail: `Verifying ${actualOutFormat.toUpperCase()} output signature...`,
  });
  const verified = await verifyOutputBlob(result.blob, actualOutFormat);
  if (!verified) {
    throw new Error(`Output verification failed for ${actualOutFormat.toUpperCase()} header.`);
  }

  onProgress({
    stage: 'completed',
    percent: 100,
    indeterminate: false,
    bytesProcessed: result.outputSize,
    totalBytes: result.outputSize,
  });
  return result;
}

export async function executeTextConversion(
  tool: ToolRecord,
  rawText: string,
  settings: ConversionSettings,
  onProgress: ProgressCallback,
  signal?: AbortSignal,
  filenameStem = 'pasted-input'
): Promise<ConversionResult> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Please enter or paste text content before converting.');
  }
  const srcExt = tool.input_formats[0] || 'txt';
  const safeExt = srcExt.startsWith('sql') ? 'sql' : srcExt;
  const mime = tool.input_mimes?.[0] || 'text/plain;charset=utf-8';
  const file = new File([rawText], `${filenameStem}.${safeExt}`, { type: mime });
  return executeToolConversion(tool, file, settings, onProgress, signal);
}
