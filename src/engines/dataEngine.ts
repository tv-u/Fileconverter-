import * as yaml from 'js-yaml';
import * as XLSX from 'xlsx';
import { createSafeBlob, type ConversionResult, type ConversionSettings, type EngineContext } from './types';

type RecordRow = Record<string, unknown>;

function parseCsvLines(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function tableToRecords(rows: string[][]): RecordRow[] {
  if (rows.length === 0) return [];
  const headers = rows[0].map((h, i) => (h.trim() ? h.trim() : `col_${i + 1}`));
  return rows.slice(1).map((r) => {
    const obj: RecordRow = {};
    headers.forEach((h, i) => {
      const val = r[i] ?? '';
      if (val === 'true') obj[h] = true;
      else if (val === 'false') obj[h] = false;
      else if (val !== '' && !Number.isNaN(Number(val)) && /^-?\d+(\.\d+)?$/.test(val.trim())) {
        obj[h] = Number(val);
      } else {
        obj[h] = val;
      }
    });
    return obj;
  });
}

function recordsToTable(data: unknown): string[][] {
  const arr = Array.isArray(data) ? data : data && typeof data === 'object' ? [data] : [{ value: data }];
  if (arr.length === 0) return [['value']];
  const keys = Array.from(
    new Set(
      arr.flatMap((item) => (item && typeof item === 'object' && !Array.isArray(item) ? Object.keys(item) : ['value']))
    )
  );
  const rows: string[][] = [keys];
  for (const item of arr) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const rec = item as RecordRow;
      rows.push(
        keys.map((k) => {
          const v = rec[k];
          if (v === null || v === undefined) return '';
          return typeof v === 'object' ? JSON.stringify(v) : String(v);
        })
      );
    } else {
      rows.push([String(item ?? '')]);
    }
  }
  return rows;
}

function parseXmlToObject(xmlText: string): unknown {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const err = doc.querySelector('parsererror');
  if (err) {
    throw new Error('Invalid XML syntax.');
  }
  function nodeToValue(el: Element): unknown {
    const children = Array.from(el.children);
    if (children.length === 0) {
      return el.textContent?.trim() ?? '';
    }
    const obj: Record<string, unknown> = {};
    for (const child of children) {
      const val = nodeToValue(child);
      if (child.tagName in obj) {
        const existing = obj[child.tagName];
        if (Array.isArray(existing)) existing.push(val);
        else obj[child.tagName] = [existing, val];
      } else {
        obj[child.tagName] = val;
      }
    }
    return obj;
  }
  const root = doc.documentElement;
  const parsed = nodeToValue(root);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const keys = Object.keys(parsed as RecordRow);
    if (keys.length === 1 && Array.isArray((parsed as RecordRow)[keys[0]])) {
      return (parsed as RecordRow)[keys[0]];
    }
  }
  return parsed;
}

function parseIniOrProperties(text: string): RecordRow {
  const result: RecordRow = {};
  let currentSection = '';
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith(';') || line.startsWith('!')) continue;
    const secMatch = line.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      currentSection = secMatch[1].trim();
      if (!(currentSection in result)) result[currentSection] = {};
      continue;
    }
    const sepIdx = line.search(/[=:]/);
    if (sepIdx === -1) continue;
    const key = line.slice(0, sepIdx).trim();
    const val = line.slice(sepIdx + 1).trim();
    if (currentSection && typeof result[currentSection] === 'object') {
      (result[currentSection] as RecordRow)[key] = val;
    } else {
      result[key] = val;
    }
  }
  return result;
}

function parseTomlBasic(text: string): RecordRow {
  const result: RecordRow = {};
  let section: RecordRow = result;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const secMatch = line.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      const name = secMatch[1].trim();
      result[name] = {};
      section = result[name] as RecordRow;
      continue;
    }
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const vRaw = line.slice(eq + 1).trim();
    if ((vRaw.startsWith('"') && vRaw.endsWith('"')) || (vRaw.startsWith("'") && vRaw.endsWith("'"))) {
      section[k] = vRaw.slice(1, -1);
    } else if (vRaw === 'true' || vRaw === 'false') {
      section[k] = vRaw === 'true';
    } else if (!Number.isNaN(Number(vRaw))) {
      section[k] = Number(vRaw);
    } else {
      section[k] = vRaw;
    }
  }
  return result;
}

function parseSqlInserts(text: string): RecordRow[] {
  const rows: RecordRow[] = [];
  const regex = /INSERT\s+INTO\s+[`"[\w.]+[`"\]]?\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const cols = m[1].split(',').map((c) => c.replace(/[`"[\]]/g, '').trim());
    const vals = m[2].split(',').map((v) => v.trim().replace(/^['"]|['"]$/g, ''));
    const rec: RecordRow = {};
    cols.forEach((col, i) => {
      rec[col] = vals[i] ?? '';
    });
    rows.push(rec);
  }
  if (rows.length > 0) return rows;
  return [{ statement: text.trim() }];
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toXml(data: unknown, rootName = 'root'): string {
  function serialize(val: unknown, tag: string, indent: string): string {
    const safeTag = tag.replace(/[^a-zA-Z0-9_-]/g, '_') || 'item';
    if (Array.isArray(val)) {
      return val.map((item) => serialize(item, 'row', indent)).join('\n');
    }
    if (val && typeof val === 'object') {
      const entries = Object.entries(val as RecordRow);
      const inner = entries.map(([k, v]) => serialize(v, k, indent + '  ')).join('\n');
      return `${indent}<${safeTag}>\n${inner}\n${indent}</${safeTag}>`;
    }
    return `${indent}<${safeTag}>${escapeXml(String(val ?? ''))}</${safeTag}>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<${rootName}>\n${serialize(data, 'record', '  ')}\n</${rootName}>\n`;
}

function toCsv(rows: string[][], delimiter: string): string {
  return (
    rows
      .map((r) =>
        r
          .map((cell) => {
            if (cell.includes(delimiter) || cell.includes('"') || cell.includes('\n')) {
              return `"${cell.replace(/"/g, '""')}"`;
            }
            return cell;
          })
          .join(delimiter)
      )
      .join('\n') + '\n'
  );
}

function toSql(data: unknown, dialect: string): string {
  const rows = recordsToTable(data);
  if (rows.length < 2) return '-- No rows available\n';
  const cols = rows[0];
  const quoteId = dialect === 'sql-mysql' ? '`' : '"';
  const colList = cols.map((c) => `${quoteId}${c}${quoteId}`).join(', ');
  const statements = rows.slice(1).map((r) => {
    const vals = r
      .map((v) => {
        if (v === '') return 'NULL';
        if (/^-?\d+(\.\d+)?$/.test(v)) return v;
        return `'${v.replace(/'/g, "''")}'`;
      })
      .join(', ');
    return `INSERT INTO ${quoteId}converted_table${quoteId} (${colList}) VALUES (${vals});`;
  });
  return `-- Dialect: ${dialect.toUpperCase()}\n` + statements.join('\n') + '\n';
}

function toToml(data: unknown): string {
  const obj = Array.isArray(data) ? { rows: data } : (data as RecordRow);
  const lines: string[] = [];
  for (const [k, v] of Object.entries(obj || {})) {
    if (Array.isArray(v)) {
      v.forEach((item) => {
        lines.push(`[[${k}]]`);
        if (item && typeof item === 'object') {
          for (const [ik, iv] of Object.entries(item as RecordRow)) {
            lines.push(`${ik} = ${typeof iv === 'number' || typeof iv === 'boolean' ? iv : JSON.stringify(String(iv ?? ''))}`);
          }
        }
        lines.push('');
      });
    } else if (v && typeof v === 'object') {
      lines.push(`[${k}]`);
      for (const [sk, sv] of Object.entries(v as RecordRow)) {
        lines.push(`${sk} = ${typeof sv === 'number' || typeof sv === 'boolean' ? sv : JSON.stringify(String(sv ?? ''))}`);
      }
      lines.push('');
    } else {
      lines.push(`${k} = ${typeof v === 'number' || typeof v === 'boolean' ? v : JSON.stringify(String(v ?? ''))}`);
    }
  }
  return lines.join('\n') + '\n';
}

function toIniOrProperties(data: unknown, isProperties: boolean): string {
  const sep = isProperties ? '=' : ' = ';
  const flat: string[] = [];
  const obj = Array.isArray(data)
    ? Object.fromEntries(data.map((item, i) => [`item_${i + 1}`, item]))
    : (data as RecordRow);
  for (const [k, v] of Object.entries(obj || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && !isProperties) {
      flat.push(`[${k}]`);
      for (const [sk, sv] of Object.entries(v as RecordRow)) {
        flat.push(`${sk}${sep}${String(sv ?? '')}`);
      }
      flat.push('');
    } else if (v && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v as RecordRow)) {
        flat.push(`${k}.${sk}${sep}${typeof sv === 'object' ? JSON.stringify(sv) : String(sv ?? '')}`);
      }
    } else {
      flat.push(`${k}${sep}${String(v ?? '')}`);
    }
  }
  return flat.join('\n') + '\n';
}

export async function parseInputToStructuredData(file: File, srcExt: string): Promise<unknown> {
  if (srcExt === 'xlsx' || srcExt === 'xls' || srcExt === 'ods') {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const firstSheet = wb.SheetNames[0];
    const ws = wb.Sheets[firstSheet];
    return XLSX.utils.sheet_to_json(ws, { defval: '' });
  }

  const text = (await file.text()).replace(/^\uFEFF/, '');

  if (srcExt === 'json' || srcExt === 'json-schema' || srcExt === 'openapi-swagger') {
    return JSON.parse(text);
  }
  if (srcExt === 'json5' || srcExt === 'hjson') {
    // Strip comments and trailing commas for JSON5/HJSON parsing
    const cleaned = text
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(cleaned);
  }
  if (srcExt === 'ndjson') {
    return text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  }
  if (srcExt === 'yaml' || srcExt === 'yml') {
    return yaml.load(text);
  }
  if (srcExt === 'csv') {
    return tableToRecords(parseCsvLines(text, ','));
  }
  if (srcExt === 'tsv') {
    return tableToRecords(parseCsvLines(text, '\t'));
  }
  if (srcExt === 'xml' || srcExt === 'rdf') {
    return parseXmlToObject(text);
  }
  if (srcExt === 'toml') {
    return parseTomlBasic(text);
  }
  if (srcExt === 'ini' || srcExt === 'properties') {
    return parseIniOrProperties(text);
  }
  if (srcExt.startsWith('sql')) {
    return parseSqlInserts(text);
  }
  if (srcExt === 'html') {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const trs = Array.from(doc.querySelectorAll('table tr'));
    if (trs.length > 0) {
      const rows = trs.map((tr) =>
        Array.from(tr.querySelectorAll('th,td')).map((c) => c.textContent?.trim() || '')
      );
      return tableToRecords(rows);
    }
    return [{ content: doc.body?.textContent?.trim() || '' }];
  }
  if (srcExt === 'md' || srcExt === 'markdown') {
    const lines = text.split(/\r?\n/).filter((l) => l.includes('|'));
    if (lines.length >= 2) {
      const rows = lines
        .filter((l) => !/^\s*\|?[\s:-]+\|/.test(l))
        .map((l) =>
          l
            .replace(/^\||\|$/g, '')
            .split('|')
            .map((c) => c.trim())
        );
      return tableToRecords(rows);
    }
    return text
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line, i) => ({ line: i + 1, text: line }));
  }

  return text
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line, i) => ({ line: i + 1, text: line }));
}

export function serializeStructuredData(
  data: unknown,
  targetFormat: string,
  settings: ConversionSettings
): { bytes: Uint8Array | string; mime: string; isBinary: boolean } {
  const pretty = settings.prettyPrint !== false;
  const delim = settings.delimiter || ',';

  if (targetFormat === 'xlsx' || targetFormat === 'xls' || targetFormat === 'ods') {
    const rows = recordsToTable(data);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const bookType = targetFormat === 'xls' ? 'biff8' : targetFormat === 'ods' ? 'ods' : 'xlsx';
    const out = XLSX.write(wb, { type: 'array', bookType }) as ArrayBuffer;
    const mime =
      targetFormat === 'ods'
        ? 'application/vnd.oasis.opendocument.spreadsheet'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    return { bytes: new Uint8Array(out), mime, isBinary: true };
  }

  if (targetFormat === 'json' || targetFormat === 'json5' || targetFormat === 'hjson') {
    return {
      bytes: JSON.stringify(data, null, pretty ? 2 : 0) + '\n',
      mime: 'application/json;charset=utf-8',
      isBinary: false,
    };
  }
  if (targetFormat === 'ndjson') {
    const arr = Array.isArray(data) ? data : [data];
    return {
      bytes: arr.map((r) => JSON.stringify(r)).join('\n') + '\n',
      mime: 'application/x-ndjson;charset=utf-8',
      isBinary: false,
    };
  }
  if (targetFormat === 'yaml' || targetFormat === 'yml') {
    return {
      bytes: yaml.dump(data, { lineWidth: 120 }),
      mime: 'text/yaml;charset=utf-8',
      isBinary: false,
    };
  }
  if (targetFormat === 'csv') {
    return {
      bytes: toCsv(recordsToTable(data), delim),
      mime: 'text/csv;charset=utf-8',
      isBinary: false,
    };
  }
  if (targetFormat === 'tsv') {
    return {
      bytes: toCsv(recordsToTable(data), '\t'),
      mime: 'text/tab-separated-values;charset=utf-8',
      isBinary: false,
    };
  }
  if (targetFormat === 'xml') {
    return {
      bytes: toXml(data),
      mime: 'application/xml;charset=utf-8',
      isBinary: false,
    };
  }
  if (targetFormat === 'toml') {
    return { bytes: toToml(data), mime: 'application/toml;charset=utf-8', isBinary: false };
  }
  if (targetFormat === 'ini' || targetFormat === 'properties') {
    return {
      bytes: toIniOrProperties(data, targetFormat === 'properties'),
      mime: 'text/plain;charset=utf-8',
      isBinary: false,
    };
  }
  if (targetFormat.startsWith('sql')) {
    return { bytes: toSql(data, targetFormat), mime: 'application/sql;charset=utf-8', isBinary: false };
  }
  if (targetFormat === 'html') {
    const rows = recordsToTable(data);
    const header = rows[0].map((c) => `<th>${escapeXml(c)}</th>`).join('');
    const body = rows
      .slice(1)
      .map((r) => `<tr>${r.map((c) => `<td>${escapeXml(c)}</td>`).join('')}</tr>`)
      .join('\n');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Converted Table</title><style>table{border-collapse:collapse;font-family:sans-serif}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f1f5f9}</style></head><body><table><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></body></html>\n`;
    return { bytes: html, mime: 'text/html;charset=utf-8', isBinary: false };
  }
  if (targetFormat === 'md' || targetFormat === 'markdown') {
    const rows = recordsToTable(data);
    const head = `| ${rows[0].join(' | ')} |`;
    const sep = `| ${rows[0].map(() => '---').join(' | ')} |`;
    const body = rows.slice(1).map((r) => `| ${r.join(' | ')} |`);
    return { bytes: [head, sep, ...body].join('\n') + '\n', mime: 'text/markdown;charset=utf-8', isBinary: false };
  }
  if (targetFormat === 'json-schema') {
    const rows = recordsToTable(data);
    const props = Object.fromEntries(rows[0].map((col) => [col, { type: 'string' }]));
    const schema = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      properties: props,
    };
    return { bytes: JSON.stringify(schema, null, 2) + '\n', mime: 'application/schema+json', isBinary: false };
  }
  if (targetFormat === 'graphql') {
    const rows = recordsToTable(data);
    const fields = rows[0].map((col) => `  ${col.replace(/[^a-zA-Z0-9_]/g, '_')}: String`).join('\n');
    return { bytes: `type ConvertedRecord {\n${fields}\n}\n`, mime: 'text/plain;charset=utf-8', isBinary: false };
  }
  if (targetFormat === 'openapi-swagger') {
    const rows = recordsToTable(data);
    const props = Object.fromEntries(rows[0].map((col) => [col, { type: 'string' }]));
    const spec = {
      openapi: '3.0.3',
      info: { title: 'Converted Schema', version: '1.0.0' },
      components: { schemas: { ConvertedRecord: { type: 'object', properties: props } } },
    };
    return { bytes: JSON.stringify(spec, null, 2) + '\n', mime: 'application/json;charset=utf-8', isBinary: false };
  }
  if (targetFormat === 'rdf') {
    return { bytes: toXml(data, 'rdf:RDF'), mime: 'application/rdf+xml;charset=utf-8', isBinary: false };
  }
  if (targetFormat === 'turtle') {
    const rows = recordsToTable(data);
    const cols = rows[0];
    const triples = rows
      .slice(1)
      .map((r, i) => `<#row${i + 1}>\n  ` + cols.map((c, j) => `<#${c}> ${JSON.stringify(r[j] || '')}`).join(' ;\n  ') + ' .')
      .join('\n\n');
    return { bytes: `@prefix : <http://example.org/data#> .\n\n${triples}\n`, mime: 'text/turtle;charset=utf-8', isBinary: false };
  }

  return { bytes: JSON.stringify(data, null, 2), mime: 'text/plain;charset=utf-8', isBinary: false };
}

export async function runDataEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, settings, onProgress } = ctx;
  const srcExt = file.name.split('.').pop()?.toLowerCase() || 'json';

  onProgress({
    stage: 'reading',
    indeterminate: true,
    bytesProcessed: 0,
    totalBytes: file.size,
    detail: `Reading ${srcExt.toUpperCase()} input...`,
  });
  const parsed = await parseInputToStructuredData(file, srcExt);

  onProgress({
    stage: 'transforming',
    indeterminate: true,
    bytesProcessed: file.size,
    totalBytes: file.size,
    detail: `Converting structured data to ${targetFormat.toUpperCase()}...`,
  });
  const { bytes, mime, isBinary } = serializeStructuredData(parsed, targetFormat, settings);

  onProgress({
    stage: 'encoding',
    indeterminate: true,
    detail: `Preparing ${targetFormat.toUpperCase()} output...`,
  });
  const blob = createSafeBlob(bytes, mime);
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const outExt = targetFormat.startsWith('sql') ? 'sql' : targetFormat === 'openapi-swagger' ? 'json' : targetFormat;

  let previewText = '';
  if (!isBinary && typeof bytes === 'string') {
    previewText = bytes.slice(0, 5000);
  } else {
    previewText = `Binary spreadsheet (${targetFormat.toUpperCase()}) generated with ${blob.size} bytes.`;
  }

  onProgress({ stage: 'completed', percent: 100, indeterminate: false, bytesProcessed: blob.size, totalBytes: blob.size });
  return {
    blob,
    filename: `${baseName}.${outExt}`,
    mimeType: mime,
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: 'text',
    previewText,
  };
}
