export type ToolStatus =
  | 'draft'
  | 'testing'
  | 'active'
  | 'maintenance'
  | 'failed'
  | 'unpublished';

export type PublicationStatus =
  | 'VERIFIED_WORKING'
  | 'NEEDS_FIX'
  | 'UNSUPPORTED'
  | 'TOO_HEAVY'
  | 'DUPLICATE'
  | 'LICENSE_REVIEW'
  | 'FAILED_TEST';

export type TestStatus = 'passed' | 'failed' | 'pending' | 'unsupported';

export type SeoStatus = 'index' | 'noindex';

export type EngineId =
  | 'data-structured'
  | 'subtitle-parser'
  | 'archive-zip'
  | 'image-canvas'
  | 'pdf-renderer'
  | 'pdf-suite'
  | 'document-core'
  | 'ebook-zip'
  | 'font-opentype'
  | 'audio-webaudio'
  | 'video-mediarecorder'
  | 'native-pending';

export type CategoryId =
  | 'document'
  | 'image'
  | 'video'
  | 'audio'
  | 'ebook'
  | 'data'
  | 'subtitle'
  | 'archive'
  | 'font';

export interface ToolRecord {
  tool_id: string;
  number: number;
  name: string;
  category: CategoryId;
  input_formats: string[];
  output_formats: string[];
  input_mimes?: string[];
  output_mime?: string;
  slug: string;
  engine: EngineId;
  settings: string[];
  max_file_size: number;
  supportsTextInput?: boolean;
  license?: string;
  browser_support?: string;
  test_coverage?: string[];
  status: ToolStatus;
  publication_status?: PublicationStatus;
  test_status: TestStatus;
  seo_status: SeoStatus;
  aliases: string[];
  long_tail_keywords?: string[];
  popular?: boolean;
  featured?: boolean;
  added_order: number;
}

export interface CategoryRecord {
  id: CategoryId;
  slug: string;
  nameKey: string;
  descKey: string;
  total_tools: number;
  active_tools: number;
}

export interface AliasesRegistry {
  format_aliases: Record<string, string>;
  slug_redirects: Record<string, string>;
}
