import type { EngineContext, ConversionResult } from './types';

interface SubtitleCue {
  index: number;
  startMs: number;
  endMs: number;
  text: string;
}

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

function formatMsSrt(ms: number, sep = ','): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3600000);
  const m = Math.floor((safe % 3600000) / 60000);
  const s = Math.floor((safe % 60000) / 1000);
  const rem = safe % 1000;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}${sep}${pad3(rem)}`;
}

function formatMsAss(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3600000);
  const m = Math.floor((safe % 3600000) / 60000);
  const s = Math.floor((safe % 60000) / 1000);
  const cs = Math.floor((safe % 1000) / 10);
  return `${h}:${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

function formatMsLrc(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const m = Math.floor(safe / 60000);
  const s = Math.floor((safe % 60000) / 1000);
  const cs = Math.floor((safe % 1000) / 10);
  return `${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

function parseTimestampToMs(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    const s = parseFloat(parts[2]) || 0;
    return Math.round((h * 3600 + m * 60 + s) * 1000);
  }
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10) || 0;
    const s = parseFloat(parts[1]) || 0;
    return Math.round((m * 60 + s) * 1000);
  }
  if (clean.endsWith('s')) {
    return Math.round(parseFloat(clean) * 1000);
  }
  return Math.round(parseFloat(clean) * 1000) || 0;
}

function parseSubtitles(content: string, format: string, fps: number): SubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const cues: SubtitleCue[] = [];

  if (format === 'srt' || format === 'vtt' || format === 'webvtt') {
    const body = normalized.replace(/^WEBVTT[^\n]*\n+/i, '');
    const blocks = body.split(/\n{2,}/);
    for (const block of blocks) {
      const lines = block.split('\n').map((l) => l.trimEnd()).filter(Boolean);
      const timeIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeIdx === -1) continue;
      const [startStr, endStr] = lines[timeIdx].split('-->').map((s) => s.trim().split(/\s+/)[0]);
      const text = lines.slice(timeIdx + 1).join('\n').replace(/<[^>]+>/g, '');
      if (text) {
        cues.push({
          index: cues.length + 1,
          startMs: parseTimestampToMs(startStr),
          endMs: parseTimestampToMs(endStr),
          text,
        });
      }
    }
    return cues;
  }

  if (format === 'sbv') {
    const blocks = normalized.split(/\n{2,}/);
    for (const block of blocks) {
      const lines = block.split('\n').filter(Boolean);
      if (lines.length < 2) continue;
      const m = lines[0].match(/^([\d:.]+),([\d:.]+)$/);
      if (!m) continue;
      cues.push({
        index: cues.length + 1,
        startMs: parseTimestampToMs(m[1]),
        endMs: parseTimestampToMs(m[2]),
        text: lines.slice(1).join('\n'),
      });
    }
    return cues;
  }

  if (format === 'ass' || format === 'ssa') {
    for (const line of normalized.split('\n')) {
      if (!line.startsWith('Dialogue:')) continue;
      const rest = line.slice('Dialogue:'.length).trim();
      const cols = rest.split(',');
      if (cols.length < 10) continue;
      const startMs = parseTimestampToMs(cols[1]);
      const endMs = parseTimestampToMs(cols[2]);
      const rawText = cols.slice(9).join(',').replace(/\{[^}]*\}/g, '').replace(/\\N/g, '\n');
      cues.push({ index: cues.length + 1, startMs, endMs, text: rawText.trim() });
    }
    return cues;
  }

  if (format === 'ttml' || format === 'dfxp') {
    const pRegex = /<p\b[^>]*begin="([^"]+)"[^>]*end="([^"]+)"[^>]*>([\s\S]*?)<\/p>/gi;
    let m: RegExpExecArray | null;
    while ((m = pRegex.exec(normalized)) !== null) {
      const text = m[3].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
      cues.push({
        index: cues.length + 1,
        startMs: parseTimestampToMs(m[1]),
        endMs: parseTimestampToMs(m[2]),
        text,
      });
    }
    return cues;
  }

  if (format === 'lrc') {
    const lrcLines: { ms: number; text: string }[] = [];
    for (const line of normalized.split('\n')) {
      const m = line.match(/^\[(\d{1,3}:\d{2}(?:\.\d{1,3})?)\](.*)$/);
      if (m) {
        lrcLines.push({ ms: parseTimestampToMs(m[1]), text: m[2].trim() });
      }
    }
    for (let i = 0; i < lrcLines.length; i++) {
      const startMs = lrcLines[i].ms;
      const endMs = i + 1 < lrcLines.length ? Math.max(startMs + 500, lrcLines[i + 1].ms) : startMs + 3000;
      if (lrcLines[i].text) {
        cues.push({ index: cues.length + 1, startMs, endMs, text: lrcLines[i].text });
      }
    }
    return cues;
  }

  if (format === 'sub') {
    for (const line of normalized.split('\n')) {
      const m = line.match(/^\{(\d+)\}\{(\d+)\}(.+)$/);
      if (!m) continue;
      const startMs = Math.round((parseInt(m[1], 10) / fps) * 1000);
      const endMs = Math.round((parseInt(m[2], 10) / fps) * 1000);
      cues.push({ index: cues.length + 1, startMs, endMs, text: m[3].replace(/\|/g, '\n').trim() });
    }
    return cues;
  }

  if (format === 'stl') {
    for (const line of normalized.split('\n')) {
      const m = line.match(/^(\d{2}:\d{2}:\d{2}[:.]\d{2})\s*,\s*(\d{2}:\d{2}:\d{2}[:.]\d{2})\s*,\s*(.+)$/);
      if (!m) continue;
      const t1 = m[1].replace(/:(\d{2})$/, '.$1');
      const t2 = m[2].replace(/:(\d{2})$/, '.$1');
      cues.push({
        index: cues.length + 1,
        startMs: parseTimestampToMs(t1),
        endMs: parseTimestampToMs(t2),
        text: m[3].replace(/\|/g, '\n').trim(),
      });
    }
    return cues;
  }

  if (format === 'sami') {
    const syncRegex = /<SYNC\s+Start=(\d+)[^>]*>([\s\S]*?)(?=<SYNC\s+Start=|<\/BODY>|$)/gi;
    const matches: { ms: number; text: string }[] = [];
    let m: RegExpExecArray | null;
    while ((m = syncRegex.exec(normalized)) !== null) {
      const clean = m[2].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
      matches.push({ ms: parseInt(m[1], 10), text: clean });
    }
    for (let i = 0; i < matches.length; i++) {
      if (!matches[i].text) continue;
      const startMs = matches[i].ms;
      const endMs = i + 1 < matches.length ? matches[i + 1].ms : startMs + 3000;
      cues.push({ index: cues.length + 1, startMs, endMs, text: matches[i].text });
    }
    return cues;
  }

  // Fallback line-based parser
  const fallbackLines = normalized.split('\n').filter((l) => l.trim());
  fallbackLines.forEach((line, idx) => {
    cues.push({ index: idx + 1, startMs: idx * 3000, endMs: (idx + 1) * 3000, text: line.trim() });
  });
  return cues;
}

function serializeSubtitles(cues: SubtitleCue[], target: string, fps: number): string {
  switch (target) {
    case 'srt':
      return cues
        .map((c, i) => `${i + 1}\n${formatMsSrt(c.startMs, ',')} --> ${formatMsSrt(c.endMs, ',')}\n${c.text}`)
        .join('\n\n') + '\n';

    case 'vtt':
    case 'webvtt':
      return (
        'WEBVTT\n\n' +
        cues
          .map((c, i) => `${i + 1}\n${formatMsSrt(c.startMs, '.')} --> ${formatMsSrt(c.endMs, '.')}\n${c.text}`)
          .join('\n\n') +
        '\n'
      );

    case 'sbv':
      return (
        cues
          .map((c) => `${formatMsSrt(c.startMs, '.')},${formatMsSrt(c.endMs, '.')}\n${c.text}`)
          .join('\n\n') + '\n'
      );

    case 'ass':
    case 'ssa': {
      const header = `[Script Info]\nScriptType: ${target === 'ass' ? 'v4.00+' : 'v4.00'}\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,30,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
      const events = cues
        .map((c) => `Dialogue: 0,${formatMsAss(c.startMs)},${formatMsAss(c.endMs)},Default,,0,0,0,,${c.text.replace(/\n/g, '\\N')}`)
        .join('\n');
      return header + events + '\n';
    }

    case 'ttml':
    case 'dfxp': {
      const escapeXml = (s: string) =>
        s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const items = cues
        .map(
          (c) =>
            `      <p begin="${formatMsSrt(c.startMs, '.')}" end="${formatMsSrt(c.endMs, '.')}">${escapeXml(c.text).replace(/\n/g, '<br/>')}</p>`
        )
        .join('\n');
      return `<?xml version="1.0" encoding="UTF-8"?>\n<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="en">\n  <body>\n    <div>\n${items}\n    </div>\n  </body>\n</tt>\n`;
    }

    case 'lrc':
      return cues.map((c) => `[${formatMsLrc(c.startMs)}]${c.text.replace(/\n/g, ' ')}`).join('\n') + '\n';

    case 'sub':
      return (
        cues
          .map((c) => `{${Math.round((c.startMs / 1000) * fps)}}{${Math.round((c.endMs / 1000) * fps)}}${c.text.replace(/\n/g, '|')}`)
          .join('\n') + '\n'
      );

    case 'stl':
      return (
        cues
          .map((c) => {
            const s = formatMsSrt(c.startMs, ':').slice(0, 11);
            const e = formatMsSrt(c.endMs, ':').slice(0, 11);
            return `${s} , ${e} , ${c.text.replace(/\n/g, ' | ')}`;
          })
          .join('\n') + '\n'
      );

    case 'sami':
      return (
        `<SAMI>\n<HEAD><TITLE>Subtitles</TITLE></HEAD>\n<BODY>\n` +
        cues
          .map((c) => `<SYNC Start=${c.startMs}><P Class=ENUSCC>${c.text.replace(/\n/g, '<br/>')}</P>\n<SYNC Start=${c.endMs}><P Class=ENUSCC>&nbsp;</P>`)
          .join('\n') +
        `\n</BODY>\n</SAMI>\n`
      );

    case 'json':
      return JSON.stringify(cues, null, 2);

    case 'txt':
    default:
      return cues.map((c) => c.text).join('\n\n') + '\n';
  }
}

export async function runSubtitleEngine(ctx: EngineContext): Promise<ConversionResult> {
  const start = performance.now();
  const { file, targetFormat, settings, onProgress } = ctx;
  onProgress({ stage: 'reading', indeterminate: true, bytesProcessed: 0, totalBytes: file.size, detail: 'Reading subtitle cues...' });

  const text = await file.text();
  const srcExt = file.name.split('.').pop()?.toLowerCase() || 'srt';
  const fps = settings.fps || 25;
  const offset = settings.timeOffsetMs || 0;

  onProgress({ stage: 'parsing', indeterminate: true, detail: `Parsing ${srcExt.toUpperCase()} timestamps...` });
  const cues = parseSubtitles(text, srcExt === 'webvtt' ? 'vtt' : srcExt, fps);
  if (cues.length === 0) {
    throw new Error('No subtitle cues were found in the uploaded file.');
  }

  onProgress({ stage: 'transforming', indeterminate: true, detail: `Transforming ${cues.length} subtitle cues...` });
  const shifted = offset === 0
    ? cues
    : cues.map((c) => ({
        ...c,
        startMs: Math.max(0, c.startMs + offset),
        endMs: Math.max(100, c.endMs + offset),
      }));

  onProgress({ stage: 'encoding', indeterminate: true, detail: `Formatting ${targetFormat.toUpperCase()} output...` });
  const output = serializeSubtitles(shifted, targetFormat, fps);
  const mime =
    targetFormat === 'vtt'
      ? 'text/vtt;charset=utf-8'
      : targetFormat === 'json'
      ? 'application/json;charset=utf-8'
      : 'text/plain;charset=utf-8';
  const blob = new Blob([output], { type: mime });
  const baseName = file.name.replace(/\.[^.]+$/, '');

  onProgress({ stage: 'completed', percent: 100, indeterminate: false, bytesProcessed: blob.size, totalBytes: blob.size });
  return {
    blob,
    filename: `${baseName}.${targetFormat}`,
    mimeType: mime,
    originalSize: file.size,
    outputSize: blob.size,
    elapsedMs: Math.round(performance.now() - start),
    previewType: 'text',
    previewText: output.slice(0, 4000),
  };
}
