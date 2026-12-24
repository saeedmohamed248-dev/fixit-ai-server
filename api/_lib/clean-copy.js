import { isInternalCode } from './util.js';
// 🧹 تنظيف النصوص من العلامات الفاضية — «—» أو «-» أو نقطة لوحدها مابتتطبعش للعميل خالص.
// السبب: أوصاف اتولدت بموديل فاضي فطلعت «🚗 بتركب على: —.» وده بيبان كأنه ناقص على الموقع.
// القاعدة: السطر اللي قيمته علامة فاضية بيتشال بالكامل. أي قيمة حقيقية بتفضل زي ما هي بالحرف.
const PLACEHOLDER = /^[\s—–\-\.·،,]*$/;

export const isPlaceholder = (v) => PLACEHOLDER.test(String(v == null ? '' : v));

export function cleanModels(list) {
  return (Array.isArray(list) ? list : [])
    .map((x) => String(x == null ? '' : x).trim())
    .filter((x) => x && !PLACEHOLDER.test(x));
}

// سطر «رقم القطعة (OEM)»: الأكواد الداخلية بتاعة موس تك بتتشال، ولو مافضلش رقم حقيقي السطر بيطلب رقم الشاسيه بس
function oemLine(line) {
  const m = line.match(/^(\D*\(OEM\): )([^—]+)(—.*)?$/);
  if (!m) return line;
  const all = m[2].split('/').map((x) => x.trim()).filter(Boolean), ok = all.filter((x) => !isInternalCode(x));
  if (ok.length === all.length) return line;
  return ok.length ? `${m[1]}${ok.join(' / ')} ${m[3] || ''}`.trim() : m[3] ? '🔢 ' + m[3].replace(/^—\s*/, '') : '';
}

// «عنوان: قيمة» → لو القيمة علامة فاضية السطر كله بيتشال
export function stripPlaceholderLines(text) {
  const t = String(text == null ? '' : text);
  if (!t) return t;
  return t.split('\n').map(oemLine)
    .filter((line) => {
      const m = line.match(/^([^:：]{1,40})[:：]\s*(.*)$/);
      if (!m) return true;
      return !PLACEHOLDER.test(m[2]);
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
