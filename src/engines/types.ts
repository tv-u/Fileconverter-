import type { ToolRecord } from '../registry/schema';

export type ConversionStage =
  | 'reading'
  | 'validating'
  | 'parsing'
  | 'transforming'
  | 'encoding'
  | 'verifying'
  | 'completed';

export interface ConversionProgress {
  stage: ConversionStage;
  /** Numeric percent (0-100) only when measurable (e.g. frames/pages); undefined when indeterminate */
  percent?: number;
  indeterminate?: boolean;
  bytesProcessed?: number;
  totalBytes?: number;
  detail?: string;
}

export interface ConversionSettings {
  quality?: number; // 0.1 - 1.0
  resizeWidth?: number;
  backgroundColor?: string;
  delimiter?: ',' | ';' | '\t' | '|';
  prettyPrint?: boolean;
  includeHeader?: boolean;
  fps?: number;
  timeOffsetMs?: number;
  sampleRate?: number;
  channels?: 1 | 2;
  pageSize?: 'A4' | 'Letter';
  fontSize?: number;
  scale?: number;
  compressionLevel?: number;
  title?: string;
  author?: string;
}

export interface ConversionResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  originalSize: number;
  outputSize: number;
  elapsedMs: number;
  previewType: 'text' | 'image' | 'audio' | 'video' | 'pdf' | 'none';
  previewText?: string;
  previewUrl?: string;
  warnings?: string[];
}

export type ProgressCallback = (progress: ConversionProgress) => void;

export interface EngineContext {
  tool: ToolRecord;
  file: File;
  targetFormat: string;
  settings: ConversionSettings;
  onProgress: ProgressCallback;
  signal?: AbortSignal;
}

export function createSafeBlob(data: string | Uint8Array, mimeType: string): Blob {
  if (typeof data === 'string') {
    return new Blob([data], { type: mimeType });
  }
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return new Blob([copy.buffer], { type: mimeType });
}
