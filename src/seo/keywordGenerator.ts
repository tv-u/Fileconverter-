import type { ToolRecord } from '../registry/schema';

export function buildZeroCompetitionLongTailKeywords(tool: ToolRecord, lang: string): string[] {
  const base = tool.long_tail_keywords || [];
  const src = (tool.input_formats[0] || 'file').toLowerCase();
  const dst = (tool.output_formats[0] || 'output').toLowerCase();
  const isHi = lang === 'hi';

  if (base.length > 0 && !isHi) {
    return Array.from(
      new Set([
        ...base,
        `${tool.slug.replace(/-/g, ' ')} offline client side zero upload`,
        `free ${src} to ${dst} browser converter no signup watermark`,
        `${tool.name.toLowerCase()} private 100 percent local memory`,
      ])
    ).slice(0, 6);
  }

  if (isHi) {
    return [
      `${tool.name} बिना सर्वर अपलोड के मुफ्त ऑनलाइन टूल`,
      `${src.toUpperCase()} से ${dst.toUpperCase()} प्राइवेट ब्राउज़र में बिना साइनअप बदलें`,
      `${src.toUpperCase()} को ${dst.toUpperCase()} में बिना वॉटरमार्क के कन्वर्ट करें`,
      `100% सुरक्षित और ऑफलाइन ${tool.slug.replace(/-/g, ' ')} कन्वर्टर`,
      `बिना फ़ाइल साइज सीमा के तेज़ लोकल ${src.toUpperCase()} प्रोसेसिंग`,
    ];
  }

  return [
    `convert ${src} to ${dst} online free without server upload`,
    `private ${src} to ${dst} converter in browser no signup required`,
    `offline ${src} to ${dst} tool zero watermark batch processing`,
    `fast ${tool.slug.replace(/-/g, ' ')} client side verified output`,
    `secure ${src} to ${dst} local conversion on mobile and desktop`,
  ];
}
