import { type LanguageCode, normalizeTextNfc } from '@zinh8803/shared';

const VIETNAMESE_DIACRITIC_REGEX =
  /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i;

export function normalizeDocumentText(rawText: string): string {
  const nfc = normalizeTextNfc(rawText);
  return nfc
    .replace(/\0/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function detectTextLanguage(text: string): Exclude<LanguageCode, 'auto'> {
  if (VIETNAMESE_DIACRITIC_REGEX.test(text)) {
    return 'vi';
  }
  return 'en';
}
