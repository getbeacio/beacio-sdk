import { EN_STRINGS } from '../../../src/detect/i18n';
import type { LocaleStrings } from '../../../src/detect/i18n';

/** A right-to-left pack for tests: Arabic where a value is put into a sentence, else English. */
export const ARABIC: LocaleStrings = {
  ...EN_STRINGS,
  lang: 'ar',
  dir: 'rtl',
  states: {
    ...EN_STRINGS.states,
    'not-installed': { title: 'إعداد Bluetooth في سفاري', body: 'اتبع الخطوات أدناه للعودة إلى {operator} وتوصيل {device}.' },
  },
  returnCta: 'العودة إلى {operator}',
  clipboardHint: 'تم نسخ الرابط أيضًا. الصقه في سفاري إذا لم يفتح {operator}.',
  openInSafariFallback: 'إذا لم يحدث شيء، انسخ هذا العنوان إلى سفاري: {address}',
  howBody: 'يحتاج beacio إلى تطبيق مرافق. {guide}.',
  howLink: 'عرض دليل الإعداد',
  readyToast: 'beacio جاهز. وصّل جهازك مع {operator}.',
  error: { ...EN_STRINGS.error, heading: '{operator}: {title}', generic: { title: 'حدث خطأ', body: 'حاول مرة أخرى.' } },
};
