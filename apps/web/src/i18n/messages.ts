/**
 * Copy for the two locales. Arabic is the source: every key exists in `ar` and
 * `en` is typed against it, so a missing translation is a compile error rather
 * than a blank row.
 */
export const LOCALES = ['ar', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

import type { RelativeUnit } from '@/utils/relative-time';
// Relative on purpose: `vite.config.ts` loads this module through Node, before
// the build's `@/` aliases exist.
import { surahCountLabel } from '../utils/arabic-count';

/**
 * Arabic counts agree with the noun by number: 3–10 take the plural (أشهر),
 * 11–99 the singular accusative (شهرًا), and 100+ the plain singular (شهر).
 * One and two are their own words, so the preposition travels with them.
 */
function arabicAgo(
  n: number,
  forms: { one: string; two: string; few: string; many: string; plain: string },
): string {
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n <= 10) return `قبل ${n} ${forms.few}`;
  if (n < 100) return `قبل ${n} ${forms.many}`;
  return `قبل ${n} ${forms.plain}`;
}

const ar = {
  brand: 'تلاوة',
  menu: { open: 'القائمة', close: 'إغلاق القائمة', more: 'المزيد' },
  common: {
    close: 'إغلاق',
    pin: 'تثبيت اللوحة',
    unpin: 'إلغاء التثبيت',
  },
  keys: {
    title: 'الاختصارات',
    playPause: 'تشغيل / إيقاف',
    seek: 'تقديم أو إرجاع 15 ثانية',
    surahs: 'السورة السابقة / التالية',
    reciters: 'قائمة القرّاء',
    surahList: 'قائمة السور',
    mute: 'كتم الصوت',
    followAlong: 'إظهار / إخفاء تتبّع التلاوة',
    help: 'هذه القائمة',
    close: 'إغلاق اللوحة',
    hint: 'Space للتشغيل · ←/→ 15 ثانية · اضغط مع الاستمرار على أيقونة الصوت للكتم · ؟ للمزيد',
    dismiss: 'إخفاء',
  },
  routes: {
    listen: 'الاستماع',
    settings: 'الإعدادات',
    about: 'عن تلاوة',
    privacy: 'الخصوصية',
    seed: 'شارك نسخة',
    extension: 'إضافة للمتصفح',
    reciters: 'القرّاء',
  },
  extensionPage: {
    title: 'إضافة للمتصفح',
    lede: 'احتفظ بالتلاوات داخل متصفحك وشاركها مع المستمعين بلا تشغيل عقدة.',
    coming: 'قريبًا',
    browsers: { chrome: 'كروم', firefox: 'فايرفوكس', edge: 'إيدج' },
    points: [
      'لا حساب ولا إحصائيات ولا قراءة لصفحاتك.',
      'أنت تحدّد ما تحفظ: عدد القرّاء، وسرعة الرفع، والمواعيد.',
      'إزالة قارئ تحذف نسخته من جهازك.',
    ],
    privacy: 'سياسة الخصوصية',
    terms: 'الشروط',
    support: 'الدعم',
    note: 'الإضافة تحفظ التلاوات وتشاركها ما دام المتصفح يعمل.',
    noteLinks: 'الإضافة متاحة الآن في كروم وإيدج وفايرفوكس.',
  },
  notFound: {
    title: 'هذه الصفحة غير موجودة',
    body: 'الرابط الذي فتحته لا يؤدي إلى صفحة في تلاوة.',
    home: 'العودة إلى الاستماع',
  },
  recitersPage: {
    title: 'القرّاء',
    lede: 'هؤلاء هم القرّاء المنشورون في تلاوة، ولكل واحد منهم تلاوة كاملة. اختر قارئًا، ثم اختر السورة التي تريد سماعها.',
  },
  reciterPage: {
    /**
     * The sentence names the reading, because the reading is what tells two editions
     * by one reciter apart: with only the name, `saber-…-warsh` and `saber-…-douri`
     * were the same document to a crawler. A release nobody classified keeps the
     * plain sentence — an unknown reading is an absence, never "غير محدّد".
     */
    lede: (name: string, riwaya: string | null) =>
      riwaya
        ? `استمع إلى سور القرآن كلها بصوت ${name} برواية ${riwaya}.`
        : `استمع إلى سور القرآن كلها بصوت ${name}.`,
    /** A partial release: say how many, never "all". */
    ledePartial: (name: string, count: number, riwaya: string | null) =>
      riwaya
        ? `استمع إلى ${surahCountLabel(count)} من القرآن بصوت ${name} برواية ${riwaya}.`
        : `استمع إلى ${surahCountLabel(count)} من القرآن بصوت ${name}.`,
  },
  account: {
    title: 'الحساب',
    ringOf: 'حلقتك:',
    deviceCount: (n: number) =>
      n === 1 ? 'جهاز واحد' : n === 2 ? 'جهازان' : `${n} أجهزة`,
    devices: 'الأجهزة',
    addDevice: 'إضافة جهاز',
    createTitle: 'حلقة جديدة',
    createAction: 'إنشاء حلقة',
    ringName: 'اسم الحلقة',
    rename: 'تسمية الحلقة',
    renameDevice: 'إعادة تسمية هذا الجهاز',
    renameSave: 'حفظ',
    renameCancel: 'إلغاء',
    createNote:
      'الحلقة مفتاح يُولَّد هنا ويُحفظ في هذا المتصفح — لا اسم مستخدم ولا كلمة مرور. أضف جهازاً آخر إليها الآن إن أردت أن تبقى الحلقة ومفضّلاتها بعد فقد هذا الجهاز.',
    joinTitle: 'الانضمام إلى حلقة',
    joinNote: 'امسح رمزاً من جهاز داخل الحلقة، فينسخ جهازك المفتاح نفسه.',
    manualToggle: 'إدخال الرمز يدوياً',
    manualNote: 'للأجهزة بلا كاميرا: انسخ الرمز من الجهاز الآخر وألصقه هنا.',
    manualPlaceholder: '{ ... }',
    manualAction: 'ربط',
    manualInvalid: 'الرمز غير صالح أو انتهت مدته',
    shareTitle: 'إضافة جهاز إلى الحلقة',
    shareNote:
      'الرمز يحمل مفتاحاً لمرة واحدة، لا مفتاح الحلقة. ينتهي خلال دقيقتين ويُحرق بعد أول مسح ناجح.',
    showCode: 'إظهار رمز الربط',
    newCode: 'توليد رمز جديد',
    copyCode: 'نسخ الرمز',
    copied: 'تم النسخ',
    copyFailed: 'تعذّر النسخ',
    expiresIn: (s: number) => `ينتهي خلال ${s} ثانية`,
    scanTitle: 'مسح رمز',
    scanHint: 'وجّه الكاميرا إلى رمز الربط',
    scanStart: 'المسح بالكاميرا',
    scanStop: 'إيقاف الكاميرا',
    linkedHere: 'تم ربط هذا الجهاز بالحلقة',
    linkedOther: (name?: string) =>
      name ? `أُضيف «${name}» إلى الحلقة` : 'أُضيف جهاز جديد إلى الحلقة',
    linkedHint: 'تظهر أجهزة الحلقة أدناه، وتتزامن المفضّلة والإعدادات تلقائياً.',
    scanJoining: 'جارٍ ربط هذا الجهاز…',
    scanAgain: 'إعادة المسح',
    codeTimeout: 'لم يصل رمز الربط. تحقّق من الشبكة ثم أعد المحاولة.',
    cameraUnavailable: 'الكاميرا غير متاحة',
    cameraBlockedTitle: 'المتصفح يمنع الكاميرا',
    cameraBlockedNote: 'اسمح بالكاميرا لهذا الموقع من إعدادات المتصفح، ثم أعد المحاولة.',
    cameraNoDeviceTitle: 'هذا الجهاز بلا كاميرا',
    cameraNoDeviceNote: 'انسخ الرمز من الجهاز الآخر وألصقه هنا؛ النتيجة نفسها.',
    cameraBusyTitle: 'الكاميرا قيد الاستخدام',
    cameraBusyNote: 'يستخدمها تطبيق آخر. أغلقه ثم أعد المحاولة، أو ألصق الرمز يدوياً.',
    cameraSecureTitle: 'المسح يحتاج اتصالاً آمناً',
    cameraSecureNote: 'الكاميرا لا تعمل إلا عبر https أو localhost. ألصق الرمز يدوياً بدلاً منها.',
    cameraRetry: 'إعادة المحاولة',
    scanOpening: 'جارٍ فتح الكاميرا…',
    scanBack: 'رجوع',
    codeFailed: 'تعذّر إنشاء رمز الربط',
    devicesNote:
      'كل جهاز في هذه الحلقة يحمل المفتاح نفسه. الإخراج يُسجّل خروج ذلك الجهاز محلياً فقط، ولا يُلغي المفتاح.',
    noDevices: 'لا أجهزة مسجّلة بعد.',
    thisDevice: 'هذا الجهاز',
    primary: 'الأساسي',
    lastSeen: (when: string) => `آخر ظهور ${when}`,
    added: (when: string) => `أُضيف ${when}`,
    ago: (unit: RelativeUnit, n: number): string => {
      switch (unit) {
        case 'now':
          return 'الآن';
        case 'minute':
          return arabicAgo(n, { one: 'قبل دقيقة', two: 'قبل دقيقتين', few: 'دقائق', many: 'دقيقة', plain: 'دقيقة' });
        case 'hour':
          return arabicAgo(n, { one: 'قبل ساعة', two: 'قبل ساعتين', few: 'ساعات', many: 'ساعة', plain: 'ساعة' });
        case 'day':
          return arabicAgo(n, { one: 'قبل يوم', two: 'قبل يومين', few: 'أيام', many: 'يومًا', plain: 'يوم' });
        case 'week':
          return arabicAgo(n, { one: 'قبل أسبوع', two: 'قبل أسبوعين', few: 'أسابيع', many: 'أسبوعًا', plain: 'أسبوع' });
        case 'month':
          return arabicAgo(n, { one: 'قبل شهر', two: 'قبل شهرين', few: 'أشهر', many: 'شهرًا', plain: 'شهر' });
        case 'year':
          return arabicAgo(n, { one: 'قبل سنة', two: 'قبل سنتين', few: 'سنوات', many: 'سنة', plain: 'سنة' });
      }
    },
    signOutTitle: 'تسجيل الخروج',
    signOutSafe: 'أجهزتك الأخرى تبقى مسجّلة. هذا المتصفح ينسى المفتاح ويحتاج رمز ربط جديداً.',
    signOutLast:
      'هذا هو الجهاز الوحيد في الحلقة. تسجيل الخروج هنا يمحو المفتاح من هذا المتصفح، ولا توجد كلمة مرور تستعيده — تصبح الحلقة وكل مفضّلة فيها غير قابلة للاستعادة. أضف جهازاً آخر أولاً، أو أبقِ هذا الجهاز.',
    signOutConfirm: 'اكتب «تسجيل الخروج» للتأكيد',
    signOutConfirmWord: 'تسجيل الخروج',
    signOutAction: 'تسجيل الخروج من هذا الجهاز',
  },
  settings: {
    language: 'اللغة',
    appearance: 'المظهر',
    light: 'فاتح',
    dark: 'داكن',
    speed: 'السرعة',
    shape: 'شكل الطيف',
    sleep: 'مؤقّت النوم',
    off: 'إيقاف',
    pageTitle: 'الإعدادات',
    appearanceHint: 'فاتح أو داكن — يُحفظ مع بقية اختياراتك.',
    theme: 'السمة',
    themeHint: 'ورق الصفحة وحبرها؛ لا يتغيّر التشغيل ولا التخطيط ولا حجم النص.',
    contrast: 'التباين',
    contrastHint: 'يزيد وضوح النص الثانوي وحدود البطاقات، ويتبع إعداد الجهاز ما لم تختر غير ذلك.',
    contrastSystem: 'حسب الجهاز',
    contrastOn: 'دائمًا',
    contrastOff: 'مغلق',
    paperWhite: 'أبيض',
    paperLightIvory: 'عاجي فاتح',
    paperIvory: 'عاجي',
    paperSage: 'زيتي',
    paperSlate: 'رمادي',
    paperClay: 'طيني',
    paperRose: 'وردي',
    languageHint: 'لغة الواجهة واتجاه الصفحة.',
    playbackHint: 'سرعة التلاوة ومؤقّت يوقف التشغيل وحده.',
    shapeHint: 'شكل الطيف فوق شريط التقدّم.',
    share: 'المشاركة مع المستمعين',
    shareHint:
      'تتحكم في المشاركة هنا: يمكنك إيقافها متى شئت من غير أن يتأثر استماعك أو تنزيلك. وما دامت الصفحة مفتوحة، قد يشارك جهازك أجزاءً مما نزّله مع مستمعين آخرين.',
    shareOn: 'مفعّلة',
    shareOff: 'معطّلة',
    sources: 'مصادر التلاوات',
    sourcesHint: 'رتّب المصادر بحسب الأفضلية. يُجلب القارئ من أعلى مصدر مفعّل، فإن تعذّر تشغيله انتقل التطبيق إلى المصدر التالي. يجب إبقاء مصدر واحد على الأقل مفعّلاً.',
    moveUp: 'نقل إلى الأعلى',
    moveDown: 'نقل إلى الأسفل',
    priorityN: (n: number) => `الأولوية ${n}`,
    lastSource: 'مصدر واحد على الأقل',
    dedupeMerge: 'دمج',
    dedupeAll: 'عرض الكل',
    dedupePrimary: 'المصدر الأول فقط',
    alternate: 'بديل',
    quality: 'جودة التلاوة',
    qualityHint: 'تُجلب الجودات المتاحة تلقائياً من واجهة المصدر.',
    qualityDefault: 'الافتراضية',
    sourceFanar: 'فنار',
    sourceMp3Quran: 'MP3Quran',
    dedupe: 'القرّاء المتكرّرون',
    dedupeHint: 'حين يقدّم أكثر من مصدر التلاوة نفسها، اختر طريقة عرضها: الدمج يُبقي قارئاً واحداً مع مصادر بديلة عند تعذّر التشغيل، وعرض الكل يُظهر كل نسخة، والمصدر الأول فقط يخفي النسخ الأدنى أولوية.',
    minutes: (count: number) => `${count} د`,
  },
  shapes: { bars: 'أعمدة', peaks: 'قِمم', ribbon: 'شريط' } as Record<string, string>,
  footer: {
    list: 'قائمة السور',
    reciter: 'اختيار القارئ',
    volume: 'مستوى الصوت',
    volumeMuted: 'مستوى الصوت، مكتوم',
    muted: 'مكتوم',
    unmuted: 'غير مكتوم',
    fullscreen: 'ملء الشاشة',
    exitFullscreen: 'إنهاء ملء الشاشة',
    speedChange: (rate: string) => `السرعة ${rate}، تغيير السرعة`,
  },
  source: {
    connected: 'P2P',
    waiting: 'بانتظار الأقران',
    webseed: 'HTTP',
    mixed: 'P2P + HTTP',
  },
  stream: {
    title: 'تفاصيل البث',
    peers: 'الأقران',
    down: 'التنزيل',
    up: 'الرفع',
    downloaded: 'المُنزَّل',
    progress: 'التقدّم',
    files: 'الملفات',
    source: 'المصدر',
    fallback: 'البديل',
    fallbackAvailable: 'متوفّر',
    fallbackMissing: 'غير متوفّر',
    fallbackChecking: 'جارٍ الفحص',
    waitingNote: 'لا يوجد أقران بعد. يعمل التشغيل من الخادم حتى يتصل قرين.',
    directNote: 'توقّف البث المباشر، ويُشغَّل الآن من الخادم.',
  },
  sheets: {
    surahs: 'السور',
    reciters: 'القرّاء',
    searchSurahs: 'ابحث باسم السورة أو رقمها',
    searchReciters: 'ابحث باسم القارئ',
    labelSurahs: 'بحث في السور',
    labelReciters: 'بحث في القرّاء',
    clear: 'مسح البحث',
    empty: 'لا نتائج',
    complete: 'كامل',
    partial: 'جزئي',
    all: 'الكل',
    loadingReciters: 'جارٍ تحميل المزيد…',
    recitersError: 'تعذّر تحميل القرّاء. تحقّق من اتصالك ثم أعد المحاولة.',
    sortDefault: 'أبجدي',
    myFavorites: 'مفضّلتي',
    myRecent: 'آخر ما استمعت',
    sortFavorites: 'الأكثر تفضيلاً',
    sortViews: 'الأكثر استماعاً',
    favorites: 'المفضّلة',
    views: 'الاستماعات',
    addFavorite: 'أضف إلى المفضّلة',
    removeFavorite: 'أزل من المفضّلة',
    juz: (n: number) => `الجزء ${n}`,
    verses: (n: number) =>
      n === 1 ? 'آية واحدة' : n === 2 ? 'آيتان' : n <= 10 ? `${n} آيات` : `${n} آية`,
  },
  transport: {
    previous: 'السورة السابقة',
    back: 'ارجع 15 ثانية',
    play: 'تشغيل',
    pause: 'إيقاف مؤقت',
    forward: 'تقدم 15 ثانية',
    next: 'السورة التالية',
  },
  playback: {
    mode: 'طريقة التشغيل',
    linear: 'بالترتيب',
    shuffle: 'عشوائي',
    repeatOne: 'تكرار السورة',
  },
  scrubber: { label: 'موضع التشغيل', of: 'من' },
  player: {
    error: 'تعذّر تشغيل هذا القارئ.',
    noReciters: 'لا يوجد قرّاء منشورون بعد.',
    retry: 'إعادة المحاولة',
    surah: (n: number) => `سورة ${n}`,
  },
  home: {
    page: (n: number) => `الصفحة ${n}`,
    description:
      'استمع إلى القرآن الكريم على تلاوة: اختر القارئ والسورة، ويبدأ التشغيل في ثوانٍ على أي جهاز. مجاناً، دون حساب أو إعلانات.',
  },
  about: {
    title: 'القرآن أقرب إليك',
    // The snippet a search result shows, and a different sentence from the one the
    // page opens with: the lede runs past the ~160 characters a result keeps.
    description:
      'كيف تعمل تلاوة: تنتقل التلاوات بين المستمعين أنفسهم، ويتدخّل خادم المشروع عند الحاجة، دون الحاجة إلى حساب. مجانية ومفتوحة المصدر.',
    lede: 'استمع إلى القرآن الكريم على تلاوة. اختر القارئ والسورة، فيبدأ التشغيل في ثوانٍ على أي جهاز، دون الحاجة إلى إنشاء حساب ودون إعلانات.',
    lede2: 'تصل التلاوات إليك عبر المستمعين أنفسهم: يشارك كل جهاز ما لديه من أجزاء مع غيره، ولا يتدخّل خادم المشروع إلا عند الحاجة.',
    how: {
      title: 'كيف يعمل تلاوة؟',
      p1: 'الاستماع في تلاوة بسيط: اختر القارئ والسورة وابدأ الاستماع. تعمل تقنية التورنت (WebTorrent) في الخلفية، تتيح للمستمعين تبادل أجزاء الصوت فيما بينهم بدل الاعتماد على خادم واحد.',
      p2: 'يشارك المستمعون الصوت فيما بينهم، وإن لم ترد مشاركة الملفات، يمكنك إيقاف المشاركة من الإعدادات دون أن يؤثر ذلك على استماعك للتلاوات أو استعمالك للتطبيق.',
      p3: 'الاستماع دون انتظار اكتمال التنزيل؛ يبدأ التشغيل بمجرد وصول الأجزاء الأولى، ويمكنك التقديم والتأخير في السورة أثناء الاستماع.',
    },
    noPeers: {
      title: 'ماذا يحدث عندما لا يتوفر مستمعون آخرون؟',
      p1: 'إذا لم يعثر تلاوة على أجهزة أخرى تشارك التسجيل خلال 8 ثوانٍ، يبدأ بجلب الأجزاء المطلوبة من خادم المشروع، بحد أقصى يبلغ 1 ميغابايت في الثانية لكل اتصال.',
      p2: 'ولا ينقطع الاتصال بالخادم بعد العثور على مستمعين آخرين، بل يبقى متاحاً لضمان استمرار التشغيل إذا تعذّر الحصول على بعض الأجزاء من الأجهزة المشاركة. وهذا مهم خصوصاً على الهواتف، حيث قد يتغير اتصال الإنترنت عند الانتقال بين شبكة Wi-Fi وبيانات الهاتف.',
      p3: 'وما يستقبله جهازك من الخادم يمكنه مشاركته بدوره مع مستمعين آخرين، ليصبح جزءاً من شبكة تساعد على إيصال التلاوات إلى الجميع.',
    },
    sync: {
      title: 'مزامنة أجهزتك',
      p1: 'لا تحتاج إلى حساب لتستمع للتلاوات. إن أحببت أن تظهر مفضّلتك وإعداداتك على جهاز ثانٍ، يمكنك إنشاء حلقة ومزامنتها برمز QR، أو نقل الرمز يدوياً إلى الأجهزة التي لا تتوفر فيها كاميرا.',
      p2: 'تُنشأ مفاتيح الحلقة على أجهزتك، ولا يحتفظ بها خادم ولا تُخزّن منها نسخة سحابية. وتبقى بيانات الحلقة متاحة ما دام مفتاحها محفوظاً على جهاز واحد على الأقل.',
      p3: 'احفظ المفتاح على أكثر من جهاز إن أردت نسخة احتياطية. إن فقدت جميع الأجهزة التي تحمله، لن تتمكن من استعادة بيانات الحلقة.',
      what: {
        title: 'ما الذي تتم مزامنته؟',
        items: ['المفضّلة والإعدادات.', 'سجل الاستماع.'],
      },
      position: 'أما موضع توقفك في السورة، فيُحفظ محلياً في المتصفح الذي تستخدمه، ولا تتم مزامنته بين الأجهزة.',
    },
    sources: {
      title: 'التسجيلات والروايات',
      p1: 'يعتمد تلاوة على كتالوج مجتمع إتقان (itqan.dev)، عبر منصّة «فنار» لنشر المحتوى القرآني، وعلى مكتبة MP3Quran (mp3quran.net).',
      p2: 'تعود حقوق التسجيلات إلى أصحابها من القرّاء والناشرين.',
      p3: 'ويعرض تلاوة الرواية بجانب اسم القارئ، مثل حفص أو ورش أو قالون، متى توفرت معلومات موثوقة عنها. ولا ينسب التسجيل إلى رواية غير معروفة دون دليل.',
    },
    followAlong: {
      title: 'بيانات تتبّع التلاوة والتوقيتات',
      p1: 'تعتمد توقيتات الكلمات على واجهة MP3Quran API v4 (api.mp3quran.net/v4) وتُنتَج آلياً، وعلى واجهة فنار (api.cms.itqan.dev) التابعة لمنصّة إتقان بترخيص CC-BY-NC-ND مع نسب كل تسجيل إلى ناشره الأصلي دون تعديل أو استخدام تجاري.',
      p2: 'يُؤخذ نص رواية حفص من Tanzil (Uthmani v1.0.2) وأحكامها من cpfair/quran-tajweed، ويُؤخذ نص رواية ورش من طريق الأزرق من مجموعة QUD King Fahd وأحكامها من quranic-phonemizer v3.0.10 مع خطوط DigitalKhatt Madina وKFGQPC Warsh V21 (وفق EULA) وAmiri.',
      p3: 'يمكن مراجعة البصمات المثبّتة لكل ملف داخل docs/follow-along/data-sources.md وملفّات manifest.json.',
    },
    faq: {
      title: 'أسئلة شائعة',
      items: [
        { q: 'هل تلاوة مجانية؟', a: 'نعم، تلاوة مجانية، دون إعلانات أو اشتراكات.' },
        { q: 'هل أحتاج إلى إنشاء حساب؟', a: 'لا. يمكنك الاستماع مباشرةً دون تسجيل. وإذا أردت مزامنة المفضّلة والإعدادات بين أجهزتك، يمكنك إنشاء حلقة ونقل مفتاحها باستخدام رمز QR.' },
        { q: 'من أين تأتي التسجيلات؟', a: 'من كتالوج مجتمع إتقان (itqan.dev)، عبر منصّة «فنار» لنشر المحتوى القرآني، ومن مكتبة MP3Quran (mp3quran.net). وتعود حقوق التسجيلات إلى أصحابها من القرّاء والناشرين.' },
        { q: 'ماذا لو لم يكن هناك مستمعون آخرون؟', a: 'يجلب تلاوة الأجزاء المطلوبة من خادم المشروع إذا لم يعثر على أجهزة مشاركة خلال 8 ثوانٍ، بحد أقصى يبلغ 1 ميغابايت في الثانية لكل اتصال.' },
        { q: 'هل يعمل تلاوة على الهواتف؟', a: 'نعم، يمكنك استخدامه من متصفح الهاتف، كما يمكنك تثبيته كتطبيق على أندرويد وiOS.' },
        { q: 'كيف أبلّغ عن مشكلة أو أقترح إضافة؟', a: 'إذا وجدت تسجيلاً لا يعمل أو لاحظت نقصاً في قائمة القرّاء، يمكنك التواصل معنا عبر:' },
      ],
      contact: 'contact@tilawah.cc',
    },
    open: {
      title: 'مشروع مفتوح المصدر',
      p1: 'تلاوة مشروع مفتوح المصدر. يمكنك الاطلاع على الشيفرة المصدرية، ومراجعة طريقة عمله، والمساهمة في تطويره.',
      source: 'الشيفرة المصدرية:',
    },
    node: {
      title: 'ساهم في إيصال التلاوات',
      p1: 'جهازك يشارك أثناء الاستماع بالفعل. وإن أردت المساهمة في توفير التلاوات للآخرين، فيمكنك المساهمة بثلاث طرق:',
      ways: ['إضافة في المتصفح', 'برنامج تورنت مثل qBittorrent', 'تشغيل عقدة تلاوة على لينكس'],
      p2: 'تُبقي هذه الطرق التلاوات متاحة للمستمعين، وتقلّل الاعتماد على خادم المشروع.',
      link: 'تعرّف على طرق المشاركة',
    },
    closing: 'تلاوة يجعل الوصول إلى القرآن أسهل، ويمنح المستمعين فرصة لمساعدة بعضهم بعضاً في نشر التلاوات وإيصالها.',
    license: 'الخطوط المستخدمة: IBM Plex Sans Arabic، DigitalKhatt Madina (OFL)، KFGQPC Warsh V21 (EULA)، وAmiri (OFL). الإصدار',
  },
  followAlong: {
    title: 'تتبّع التلاوة',
    hint: 'إظهار السطر القرآني المطبوع وتظليل الكلمة أثناء الاستماع.',
    riwayaNote:
      'يعمل التتبّع افتراضياً مع روايتَي حفص عن عاصم وورش عن نافع من طريق الأزرق متى توفرت توقيتات كلمات موثَّقة. يُعطَّل تلقائياً لطريق الأصبهاني وللروايات الأخرى مثل قالون والدوري تجنباً لاختلاف النص أو التوقيت.',
    on: 'مفعّل',
    off: 'معطّل',
    toggle: 'تتبّع التلاوة',
    ahkam: 'ألوان أحكام التجويد',
    ahkamHint: 'تلوين أحكام التجويد داخل السطر مع مفتاح مختصر أسفل الآية.',
    ahkamLabel: 'أحكام التجويد',
    hafsFont: 'خط مصحف حفص',
    warshFont: 'خط مصحف ورش',
    fontDigitalKhatt: 'الخط الرقمي (DigitalKhatt)',
    fontWarsh: 'مصحف ورش (KFGQPC V21)',
    fontAmiri: 'أميري (Amiri)',
    lead: 'استباق الكلمة',
    leadHint: 'تقديم التظليل قبل بدء الكلمة لتعويض زمن الاستجابة.',
    leadOption: (ms: number): string =>
      ms === 0 ? 'مباشرة' : ms === 500 ? 'نصف ثانية' : 'ثانية واحدة',
    loading: 'جارٍ تحميل السطر القرآني...',
    noTimings: 'لا تتوفر توقيتات كلمات موثَّقة لهذا التسجيل بعد.',
    unsupportedRiwaya: 'تتبّع التلاوة غير متاح لهذه الرواية.',
    unsupportedTariq: 'تتبّع التلاوة غير متاح لطريق الأصبهاني.',
    badge: 'تتبّع الكلمات',
    lineLabel: (ayah: number) => `الآية ${ayah}`,
    caption: (page: number, ayah: number) => `ص ${page} · آية ${ayah}`,
  },
  privacy: {
    title: 'الخصوصية',
    description:
      'ما نحتفظ به ولا نحتفظ به: استماع بلا حساب، بلا إعلانات ولا تتبّع. إحصاءات الاستخدام مجهولة، ولا نفعّلها إلا بموافقتك.',
    items: [
      'تستطيع الاستماع فوراً دون الحاجة لفتح حساب: لا نطلب بريداً ولا اسماً ولا كلمة مرور.',
      'لا تحتاج إلى معرف.',
      'الحلقة اختيارية؛ إن أردت مزامنة مفضّلتك وإعداداتك بين أجهزتك، يمكنك إنشاء حلقة، وتبقى بياناتها على خادم المزامنة ما دامت أجهزتك موصولة.',
      'إحصاءات الاستخدام موقوفة حتى تفعّلها بشكل مباشر، بعد تفعيلها نحتفظ بمعرف القارئ والسورة ومصدر الصوت وأخطاء التشغيل، دون الاحتفاظ بأي معلومات خاصة حول المستخدم أو عنوان IP.',
      'موضع توقّفك في السورة محفوظ في متصفحك وحده، لا يصل إلى الحلقة ولا ينتقل إلى أجهزتك الأخرى، ويبقى حتى تمسح بيانات الموقع.',
      'أثناء الاستماع يتصل جهازك بالكتالوج وشبكة التورنت (WebTorrent)، وبروابط MP3 إن لم يتوفر اتصال بشبكة التورنت.',
      'عند تفعيل الحلقة، يتصل جهازك بخادم المزامنة أيضاً.',
      'ما دمت تستمع، قد يشارك جهازك الأجزاء التي نزّلها مع مستمعين آخرين. يمكنهم رؤية عنوان IP الخاص بجهازك. وإيقاف المشاركة من الإعدادات لا يؤثر على استماعك للتلاوات.',
      'لا نبيع شيئاً، ولا نرسل شيئاً عنك إلى طرف ثالث.',
    ],
  },
  seedPage: {
    extension: {
      title: 'إضافة للمتصفح',
      lede: 'إن لم ترد تشغيل عقدة، ثبّت الإضافة: تحفظ التلاوات داخل متصفحك وتشاركها مع المستمعين ما دام المتصفح يعمل.',
      browsers: ['كروم', 'فايرفوكس', 'إيدج'],
      link: 'تعرّف على الإضافة',
    },
    title: 'شارك نسخة من التلاوات',
    cta: 'ابدأ من هنا',
    lede: 'ثبّت qBittorrent، ثم أضف إليه رابط القارئ الذي تريد الاحتفاظ بتلاواته. ينزل الملف مرة واحدة، ويبقى البرنامج يرفعه للآخرين ما دام مفتوحاً.',
    anchors: {
      label: 'محتويات الصفحة',
      app: 'البرنامج',
      list: 'الروابط',
      node: 'العقدة',
    },
    clients: {
      title: 'أي برنامج أستخدم؟',
      lede: 'مفتوح المصدر، بلا إعلانات ولا حساب. وإن لصقت في نافذة إضافة الروابط عدة روابط، كل رابط في سطر، أضافها دفعة واحدة، فتحصل على المكتبة كلها بلصقة واحدة.',
      running:
        'يُرجى إبقاء البرنامج مفتوحاً من أجل السماح باستمرار الرفع، وقد يتأخر اتصال الأقران.',
    },
    magnets: {
      title: 'قائمة القرّاء',
      lede: 'لكل قارئ رابط واحد، يجمع سوره في ملفات منفصلة. والروابط مأخوذة من فهرس الموقع.',
      totalLabel: 'المجموع',
      loading: 'جارٍ تحميل القائمة…',
      empty: 'لا يوجد قرّاء منشورون بعد.',
      failed: 'تعذّر تحميل القرّاء. تحقّق من اتصالك ثم أعد المحاولة.',
      retry: 'إعادة المحاولة',
      copyAll: 'انسخ الروابط',
      copyAllHint: 'ألصقها في نافذة إضافة الروابط في qBittorrent، كل رابط في سطر.',
      copiedAll: 'نُسخت الروابط',
      copyAllFailed: 'تعذّر النسخ',
      link: 'الرابط',
      open: 'افتح في تطبيق التورنت',
    },
    operators: {
      title: 'شغّل عقدة وشارك التلاوات',
      lede: 'احتفظ بنسخة من مكتبة التلاوات، وساهم في توزيعها على المستمعين. بأمر واحد، يمكنك تحديد مساحة التخزين وسرعة الرفع، لتصبح التلاوات أقرب إلى المستمعين حول العالم.',
    },
    why: {
      title: 'لماذا تشغّل عقدة؟',
      p1: 'لا تخزّن تلاوة الملفات الصوتية بنفسها. تتولى كل عقدة الاحتفاظ بنسخة من المكتبة ومشاركة أجزائها مع المستمعين عبر WebTorrent.',
      p2: 'وجود عقدة على شبكة مختلفة يساعد على تقريب التلاوات من المستمعين الذين يصعب عليهم الوصول إلى خوادمنا بسرعة.',
    },
    supported: {
      title: 'الأنظمة المدعومة',
      linux: 'مدعوم. يُفضّل استخدام Ubuntu أو Debian مع Docker، على جهاز مخصّص أو لا يُستخدم باستمرار.',
      windows: 'تجريبي عبر WSL2 وDocker Desktop. قد تواجه لوحة التحكم صعوبة في الاتصال بالعقدة؛ لذا يُنصح باستخدام جهاز يعمل بنظام Linux.',
      mac: 'غير مدعوم حالياً.',
    },
    linux: {
      title: 'على لينكس',
      intro: 'ثبّت Docker ثم شغّل الأمر. وسيتم تثبيت العقدة في /opt، وسيعرض المثبّت المعلومات الأربع التي تطلبها لوحة التحكم.',
      requirements: [
        'الجهاز يجب أن يبقى في وضع التشغيل، وفيه نحو 20 غيغابايت حرة.',
        'Docker وصلاحية sudo.',
        'المنفذ 6881 مفتوح على الموجّه.',
        'يُستحسن توفير اتصال ثابت باستعمال Tailscale لتجنّب مشاكل تغيّر IP.',
      ],
      commandTitle: 'أمر التشغيل',
      commandHint: '50 غيغابايت من التخزين و20 ميغابت في الثانية للرفع. أخفض سرعة الرفع على الاتصال المنزلي (العقدة لن تتجاوز الحدّ). ويمكن للسكربت محاولة فتح المنفذ عبر UPnP باستعمال --upnp؛ وهو معطّل افتراضياً ولا يفتح 8085.',
      portTitle: 'فتح منفذ المشاركة',
      portHint: 'هذا هو المنفذ الوحيد الذي تحتاج إلى إتاحته عبر الإنترنت. لا تفتح 8085: فهو يستقبل بيانات الدخول ويبقى على الشبكة المحلية أو Tailscale.',
      terminalAlt: 'الأمران كما يُكتبان في طرفية لينكس: أمر التثبيت وأمر فتح المنفذ.',
      terminalCaption: 'الأمران كما يُكتبان في طرفية لينكس.',
      afterTitle: 'ما يعرضه أمر التثبيت',
      afterBody: 'الاسم والعنوان واسم المستخدم وكلمة المرور. أرسلها إلى المسؤول، أو أضف العقدة بنفسك من لوحة التحكم.',
      exampleTitle: 'مثال لما يطبعه المثبّت',
      exampleHint: 'كلمة المرور في المثال مخفية؛ المثبّت يطبعها مرة واحدة. استخدم اسم Tailscale (MagicDNS) كي يبقى العنوان بعد تغيّر IP.',
      commandsAlt: 'نافذة إضافة عقدة في لوحة التحكم: أمر التثبيت وأمر فتح المنفذ، وزر نسخ لكل منهما.',
      commandsCaption: 'لوحة التحكم تعرض الأمرين جاهزين للنسخ، ثم الحقول الأربع.',
    },
    windows: {
      title: 'ويندوز عبر WSL2 (تجريبي)',
      warning: 'يفتح Docker Desktop منفذ المشاركة، لكن شبكة WSL قد تمنع لوحة التحكم من الوصول إلى 8085. إن لم تستجب، فاستخدم جهاز لينكس.',
      command: 'wsl --install -d Ubuntu',
      commandTitle: 'ثبّت WSL2 وأوبنتو',
      commandHint: 'في PowerShell بصلاحية مسؤول، ثم أعد التشغيل.',
      installTitle: 'ثبّت العقدة داخل أوبنتو',
      installHint: 'نفس الأمر، من طرفية أوبنتو.',
      steps: [
        { title: 'شغّل الأمر أعلاه.', body: 'من PowerShell بصلاحية مسؤول، ثم أعد التشغيل.' },
        { title: 'ثبّت Docker Desktop.', body: 'فعّل Settings ثم Resources ثم WSL Integration لأوبنتو.' },
        { title: 'شغّل أمر التثبيت أدناه.', body: 'من طرفية أوبنتو، بعد تثبيت Docker.' },
        { title: 'افتح المنفذ.', body: 'افتح 6881 TCP وUDP في جدار ويندوز، ومرّره على الموجّه. أبقِ 8085 على Tailscale أو الشبكة المحلية.' },
      ],
    },
    console: {
      title: 'أضف العقدة إلى لوحة التحكم',
      p1: 'افتح صفحة Seeders، ثم Add seeder، وألصق المعلومات الأربع. تفحص لوحة التحكم العقدة، وتعرض تلاواتها والأجهزة النظيرة، وتستطيع دفع المكتبة المنشورة إليها.',
      p2: 'لا تملك صلاحية لوحة التحكم؟ أرسل المعلومات إلى contact@tilawah.cc ونضيفها.',
      link: 'افتح Seeders',
      imageAlt: 'صفحة Seeders في لوحة التحكم.',
      imageCaption: 'صفحة Seeders في لوحة التحكم.',
      formAlt: 'نموذج إضافة عقدة: الاسم والعنوان واسم المستخدم وكلمة المرور، وخيار إضافة تلاوات المكتبة.',
      formCaption: 'ألصق المعلومات الأربع، واختر إضافة تلاوات المكتبة إن أردت.',
    },
    limits: {
      title: 'حدود التشغيل والأمان',
      items: [
        { title: 'حدّ التخزين', body: 'يحدّ الخيار --disk 50 البيانات. المكتبة كاملة نحو 18 غيغابايت.' },
        { title: 'حدّ سرعة الرفع', body: 'يحدّ الخيار --upload-kbps 20000 الرفع بـ20 ميغابت في الثانية؛ أخفضه على اتصال منزلي.' },
        { title: 'الإيقاف', body: 'إيقاف حاوية Docker يوقف المشاركة. ويمكن للوحة التحكم حذف العقدة.' },
        { title: 'الأمان', body: '8085 للإدارة ويبقى خاصاً، و6881 وحده عام. تُعرض كلمة المرور مرة واحدة فقط.' },
      ],
    },
    faq: {
      title: 'أسئلة متكررة',
      items: [
        { q: 'هل أحتاج خادماً؟', a: 'جهاز لينكس مخصّص أو خادم صغير. الاتصال المنزلي يعمل بشكل محدود.' },
        { q: 'ما مقدار استهلاك سرعة الرفع؟', a: 'ابدأ بـ20 ميغابت في الثانية، وأخفضه إن تأثر الاتصال.' },
        { q: 'هل يبطئ حاسوبي؟', a: 'لا تستهلك العقدة كامل مواردها باستمرار؛ فهي تنشط عند الحاجة إلى مشاركة التلاوات.' },
        { q: 'كيف أزيلها؟', a: 'احذف العقدة من لوحة التحكم، ثم docker compose down في مجلد التثبيت.' },
      ],
    },
    copy: 'انسخ',
    copied: 'نُسخ',
    copyFailed: 'تعذّر النسخ',
  },
  telemetry: {
    title: 'إحصاءات الاستخدام',
    hint: 'لا تحمل اسمك، وتبقى معطّلة حتى تشغّلها.',
    details:
      'إن شغّلتها، وصلنا اسم القارئ والسورة ومصدر الصوت، وإن تعطّل التشغيل وصلنا الخبر. ومرّة واحدة في اليوم على الأكثر، وصلنا أنّ جهازاً فتح التطبيق، مع فئة عمره منذ أول فتح، بلا معرّف. لا يصلنا اسمك، ولا نحتفظ بعنوان IP. ليس المقصود تتبّعك، بل معرفة ما ينكسر.',
    enabled: 'مفعّلة',
    disabled: 'معطّلة',
    nudge: 'هل تساعدنا بإحصاءات الاستخدام؟ لا تحمل اسمك، ولن نرسل شيئاً قبل موافقتك.',
    accept: 'تشغيل',
    later: 'ليس الآن',
    consent: 'أوافق على إرسال إحصاءات مجهولة الهوية',
  },
};

const en: typeof ar = {
  brand: 'Tilawah',
  menu: { open: 'Menu', close: 'Close menu', more: 'More' },
  common: {
    close: 'Close',
    pin: 'Pin this panel',
    unpin: 'Unpin this panel',
  },
  keys: {
    title: 'Keyboard',
    playPause: 'Play / pause',
    seek: 'Forward or back 15 seconds',
    surahs: 'Previous / next surah',
    reciters: 'Reciter list',
    surahList: 'Surah list',
    mute: 'Mute',
    followAlong: 'Toggle follow-along',
    help: 'This list',
    close: 'Close the panel',
    hint: 'Space to play · ←/→ 15 seconds · hold the speaker to mute · ? for more',
    dismiss: 'Dismiss',
  },
  routes: {
    listen: 'Listen',
    settings: 'Settings',
    about: 'About',
    privacy: 'Privacy',
    seed: 'Seed a copy',
    extension: 'Browser add-on',
    reciters: 'Reciters',
  },
  extensionPage: {
    title: 'A browser add-on',
    lede: 'Hold the recitations inside your browser and share them with listeners without running a node.',
    coming: 'Coming soon',
    browsers: { chrome: 'Chrome', firefox: 'Firefox', edge: 'Edge' },
    points: [
      'No account, no analytics, and no reading of your pages.',
      'You choose what is kept: how many reciters, the upload rate, the hours.',
      'Removing a reciter deletes its copy from your device.',
    ],
    privacy: 'Privacy policy',
    terms: 'Terms',
    support: 'Support',
    note: 'The add-on keeps recitations and shares them while the browser runs.',
    noteLinks: 'The add-on is available in Chrome, Edge and Firefox.',
  },
  notFound: {
    title: 'This page does not exist',
    body: 'The link you opened does not lead to a page in Tilawah.',
    home: 'Back to listening',
  },
  recitersPage: {
    title: 'Reciters',
    lede: 'These are the reciters published in Tilawah, each with a complete recitation. Pick a reciter, then the surah you want to hear.',
  },
  reciterPage: {
    lede: (name: string, riwaya: string | null) =>
      riwaya
        ? `Listen to every surah of the Quran in the voice of ${name} (${riwaya}).`
        : `Listen to every surah of the Quran in the voice of ${name}.`,
    ledePartial: (name: string, count: number, riwaya: string | null) =>
      riwaya
        ? `Listen to ${count} ${count === 1 ? 'surah' : 'surahs'} of the Quran in the voice of ${name} (${riwaya}).`
        : `Listen to ${count} ${count === 1 ? 'surah' : 'surahs'} of the Quran in the voice of ${name}.`,
  },
  account: {
    title: 'Account',
    ringOf: 'Your ring:',
    deviceCount: (n: number) => (n === 1 ? '1 device' : `${n} devices`),
    devices: 'Devices',
    addDevice: 'Add device',
    createTitle: 'New ring',
    createAction: 'Create ring',
    ringName: 'Ring name',
    rename: 'Rename the ring',
    renameDevice: 'Rename this device',
    renameSave: 'Save',
    renameCancel: 'Cancel',
    createNote:
      'A ring is a key generated here and kept in this browser — no username, no password. Add another device now if you want the ring and its favourites to outlive this one.',
    joinTitle: 'Join a ring',
    joinNote: 'Scan a code from a device already in the ring, and this device copies the key.',
    manualToggle: 'Enter the code by hand',
    manualNote: 'For devices without a camera: copy the code from the other device and paste it here.',
    manualPlaceholder: '{ ... }',
    manualAction: 'Link',
    manualInvalid: 'That code is not valid, or it has expired',
    shareTitle: 'Add a device to the ring',
    shareNote:
      'The code carries a one-time key, not the ring key. It expires in two minutes and is burned after the first successful scan.',
    showCode: 'Show pairing code',
    newCode: 'Generate a new code',
    copyCode: 'Copy the code',
    copied: 'Copied',
    copyFailed: 'Could not copy',
    expiresIn: (s: number) => `expires in ${s}s`,
    scanTitle: 'Scan a code',
    scanHint: 'Point the camera at the pairing code',
    scanStart: 'Scan with camera',
    scanStop: 'Stop camera',
    linkedHere: 'This device is now in the ring',
    linkedOther: (name?: string) =>
      name ? `“${name}” was added to the ring` : 'A new device was added to the ring',
    linkedHint: 'The ring’s devices are listed below, and favourites and settings now sync on their own.',
    scanJoining: 'Linking this device…',
    scanAgain: 'Scan again',
    codeTimeout: 'The pairing code did not arrive. Check your connection and try again.',
    cameraUnavailable: 'Camera unavailable',
    cameraBlockedTitle: 'The browser is blocking the camera',
    cameraBlockedNote: 'Allow the camera for this site in the browser settings, then try again.',
    cameraNoDeviceTitle: 'This device has no camera',
    cameraNoDeviceNote: 'Copy the code from the other device and paste it here; the result is the same.',
    cameraBusyTitle: 'The camera is in use',
    cameraBusyNote: 'Another app is using it. Close that app and try again, or paste the code instead.',
    cameraSecureTitle: 'Scanning needs a secure connection',
    cameraSecureNote: 'The camera only works over https or localhost. Paste the code instead.',
    cameraRetry: 'Try again',
    scanOpening: 'Opening the camera…',
    scanBack: 'Back',
    codeFailed: 'Could not create a pairing code',
    devicesNote:
      'Every device in this ring holds the same key. Signing one out only affects that device; it does not revoke the key.',
    noDevices: 'No devices recorded yet.',
    thisDevice: 'this device',
    primary: 'primary',
    lastSeen: (when: string) => `last seen ${when}`,
    added: (when: string) => `added ${when}`,
    ago: (unit: RelativeUnit, n: number): string => {
      switch (unit) {
        case 'now':
          return 'just now';
        case 'minute':
          return n === 1 ? '1 min ago' : `${n} min ago`;
        case 'hour':
          return n === 1 ? '1 hour ago' : `${n} hours ago`;
        case 'day':
          return n === 1 ? '1 day ago' : `${n} days ago`;
        case 'week':
          return n === 1 ? '1 week ago' : `${n} weeks ago`;
        case 'month':
          return n === 1 ? '1 month ago' : `${n} months ago`;
        case 'year':
          return n === 1 ? '1 year ago' : `${n} years ago`;
      }
    },
    signOutTitle: 'Sign out',
    signOutSafe:
      'Your other devices stay signed in. This browser forgets the key and will need a new pairing code.',
    signOutLast:
      'This is the only device in the ring. Signing out here erases the key from this browser, and there is no password to bring it back — the ring and every favourite in it become unrecoverable. Add another device first, or keep this one.',
    signOutConfirm: 'type "sign out" to confirm',
    signOutConfirmWord: 'sign out',
    signOutAction: 'Sign out on this device',
  },
  settings: {
    language: 'Language',
    appearance: 'Appearance',
    light: 'Light',
    dark: 'Dark',
    speed: 'Speed',
    shape: 'Spectrum',
    sleep: 'Sleep timer',
    off: 'Off',
    pageTitle: 'Settings',
    appearanceHint: 'Light or dark — saved with the rest of your choices.',
    theme: 'Theme',
    themeHint:
      'The paper the page is printed on, and its ink. Playback, layout and text size stay the same.',
    contrast: 'Contrast',
    contrastHint:
      'Sharpens secondary text and card edges. Follows the device unless you choose otherwise.',
    contrastSystem: 'Device',
    contrastOn: 'Always',
    contrastOff: 'Off',
    paperWhite: 'White',
    paperLightIvory: 'Light ivory',
    paperIvory: 'Ivory',
    paperSage: 'Sage',
    paperSlate: 'Slate',
    paperClay: 'Clay',
    paperRose: 'Rose',
    languageHint: 'Interface language and page direction.',
    playbackHint: 'Recitation speed, and a timer that stops playback on its own.',
    shapeHint: 'The shape of the spectrum above the scrubber.',
    share: 'Sharing with listeners',
    shareHint:
      'You are in control here: you can turn sharing off at any time without changing playback or downloads. While the page is open, your device may share pieces it has downloaded with other listeners.',
    shareOn: 'On',
    shareOff: 'Off',
    sources: 'Recitation sources',
    sourcesHint: 'Order the sources by preference. A reciter is taken from the highest enabled source, and playback falls back to the next one if it fails. Keep at least one source enabled.',
    moveUp: 'Move up',
    moveDown: 'Move down',
    priorityN: (n: number) => `Priority ${n}`,
    lastSource: 'At least one source',
    dedupeMerge: 'Merge',
    dedupeAll: 'Show all',
    dedupePrimary: 'First source only',
    alternate: 'alt',
    quality: 'Audio quality',
    qualityHint: 'Available qualities are fetched directly from each provider API.',
    qualityDefault: 'Default',
    sourceFanar: 'Fanar',
    sourceMp3Quran: 'MP3Quran',
    dedupe: 'Duplicate reciters',
    dedupeHint: 'When several sources offer the same recitation, choose how to show it: Merge keeps one reciter with backup sources for failover, Show all lists every copy, First source only hides lower-priority copies.',
    minutes: (count: number) => `${count} min`,
  },
  shapes: { bars: 'Bars', peaks: 'Peaks', ribbon: 'Ribbon' },
  footer: {
    list: 'Surah list',
    reciter: 'Choose reciter',
    volume: 'Volume',
    volumeMuted: 'Volume, muted',
    muted: 'Muted',
    unmuted: 'Unmuted',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit fullscreen',
    speedChange: (rate: string) => `Speed ${rate}, change speed`,
  },
  source: {
    connected: 'P2P',
    waiting: 'Waiting for peers',
    webseed: 'HTTP',
    mixed: 'P2P + HTTP',
  },
  stream: {
    title: 'Stream details',
    peers: 'Peers',
    down: 'Download',
    up: 'Upload',
    downloaded: 'Downloaded',
    progress: 'Progress',
    files: 'Files',
    source: 'Source',
    fallback: 'Fallback',
    fallbackAvailable: 'Available',
    fallbackMissing: 'Unavailable',
    fallbackChecking: 'Checking',
    waitingNote: 'No peers yet. Playback runs from the server until one connects.',
    directNote: 'The live stream stopped, so this plays from the server.',
  },
  sheets: {
    surahs: 'Surahs',
    reciters: 'Reciters',
    searchSurahs: 'Search by name or number',
    searchReciters: 'Search by reciter',
    labelSurahs: 'Search surahs',
    labelReciters: 'Search reciters',
    clear: 'Clear search',
    empty: 'No results',
    complete: 'Complete',
    partial: 'Partial',
    all: 'All',
    loadingReciters: 'Loading more…',
    recitersError: 'Could not load the reciters. Check your connection and try again.',
    sortDefault: 'A–Z',
    myFavorites: 'My favourites',
    myRecent: 'Recently played',
    sortFavorites: 'Most favourited',
    sortViews: 'Most listened',
    favorites: 'favourites',
    views: 'listens',
    addFavorite: 'Add to favourites',
    removeFavorite: 'Remove from favourites',
    juz: (n: number) => `Juz ${n}`,
    verses: (n: number) => (n === 1 ? '1 verse' : `${n} verses`),
  },
  transport: {
    previous: 'Previous surah',
    back: 'Back 15 seconds',
    play: 'Play',
    pause: 'Pause',
    forward: 'Forward 15 seconds',
    next: 'Next surah',
  },
  playback: {
    mode: 'Playback mode',
    linear: 'In order',
    shuffle: 'Shuffle',
    repeatOne: 'Repeat surah',
  },
  scrubber: { label: 'Playback position', of: 'of' },
  player: {
    error: 'This reciter could not start.',
    noReciters: 'No reciter is published yet.',
    retry: 'Try again',
    surah: (n: number) => `Surah ${n}`,
  },
  home: {
    page: (n: number) => `Page ${n}`,
    description:
      "Listen to the Qur'an on Tilawah: choose a reciter and a surah, and playback starts in seconds on any device. Free, no account, no ads.",
  },
  about: {
    title: 'The Quran, closer to you',
    // The snippet a search result shows, and a different sentence from the one the
    // page opens with: the lede runs past the ~160 characters a result keeps.
    description:
      "How Tilawah works: recitations travel between listeners, the project's server fills any gap, and no account is needed. Free and open source.",
    lede: "Listen to the Qur'an on Tilawah. Choose a reciter and a surah and start listening. It takes seconds on any device, with no need to open an account and no ads.",
    lede2: 'Recitations reach you through the listeners themselves: each device shares the pieces it has with the others, and the project server steps in only when needed.',
    how: {
      title: 'How Does Tilawah Work?',
      p1: 'Listening on Tilawah is simple: pick a reciter and a surah and start listening. The torrent technology (WebTorrent) works in the background, letting listeners exchange pieces of the recording instead of relying on one server.',
      p2: 'Listeners share the audio between their devices. If you would rather not share files, turn sharing off in Settings; it does not change your listening or your use of the app.',
      p3: 'You do not wait for the full download. Playback starts as soon as the first pieces arrive, and you can seek within the surah while listening.',
    },
    noPeers: {
      title: 'What Happens When No Other Listeners Are Available?',
      p1: "If Tilawah cannot find other peers sharing a recording within 8 seconds, it starts retrieving the required segments from the project's server, with a maximum transfer rate of 1 MB/s per connection.",
      p2: 'The connection to the server remains active even after peers are found. This helps prevent playback interruptions if some segments become unavailable from other devices. It is particularly useful on mobile devices, where internet connections can change when switching between Wi-Fi and mobile data.',
      p3: 'Segments received from the server can also be shared with other listeners, allowing your device to become another source for the recitation.',
    },
    sync: {
      title: 'Sync Across Your Devices',
      p1: 'You do not need an account to listen. If you want your favourites and settings on a second device, create a ring and pair it by QR code, or copy the code by hand if no camera is available.',
      p2: 'The ring keys are made on your devices. No server keeps them and there is no cloud copy. Your ring data stays available as long as the key exists on at least one device.',
      p3: 'Keep the key on more than one device if you want a backup. If you lose every device holding it, you cannot recover the ring data.',
      what: {
        title: 'What Gets Synced?',
        items: ['Favorites and settings.', 'Listening history.'],
      },
      position: 'Your playback position within a surah is saved locally in the browser you are using and is not synced across devices.',
    },
    sources: {
      title: 'Recitations and Narrations',
      p1: 'Tilawah sources its recitations from the Itqan community catalogue (itqan.dev), through Fanar, a platform for publishing Quranic content, and from the MP3Quran library (mp3quran.net).',
      p2: 'Recording rights remain with their respective reciters and publishers.',
      p3: "Tilawah displays the narration (riwayah) alongside a reciter's name, such as Hafs, Warsh, or Qalun, whenever reliable information is available. It does not assign a narration when it is unknown.",
    },
    followAlong: {
      title: 'Follow-Along Data and Timings',
      p1: 'Word timings come from MP3Quran API v4 (api.mp3quran.net/v4), where word timings are produced automatically, and from Fanar / Itqan CMS (api.cms.itqan.dev) under CC-BY-NC-ND with verbatim attribution to each original publisher and no commercial use.',
      p2: 'Hafs text comes from Tanzil (Uthmani v1.0.2) with ahkam from cpfair/quran-tajweed. Warsh al-Azraq text comes from the QUD King Fahd corpus with ahkam from quranic-phonemizer v3.0.10, paired with DigitalKhatt Madina, KFGQPC Warsh V21 (EULA), and Amiri fonts.',
      p3: 'Pinned SHA-256 digests for every file are published in docs/follow-along/data-sources.md and manifest.json.',
    },
    faq: {
      title: 'Frequently Asked Questions',
      items: [
        { q: 'Is Tilawah free?', a: 'Yes. Tilawah is free, with no ads or subscriptions.' },
        { q: 'Do I need an account?', a: 'No. You can start listening immediately without signing up. If you want to sync your favorites and settings across devices, you can create a sync circle and transfer its key using a QR code.' },
        { q: 'Where do the recitations come from?', a: 'They come from the Itqan community catalogue (itqan.dev), through Fanar, a platform for publishing Quranic content, and from the MP3Quran library (mp3quran.net). Recording rights remain with their respective reciters and publishers.' },
        { q: 'What if no other listeners are available?', a: "If Tilawah cannot find peers within 8 seconds, it retrieves the required audio segments from the project's server, with a maximum transfer rate of 1 MB/s per connection." },
        { q: 'Does Tilawah work on mobile devices?', a: 'Yes. You can use Tilawah directly in your mobile browser or install it as an app on Android and iOS.' },
        { q: 'How can I report an issue or suggest an improvement?', a: 'If you find a recording that does not work or notice a missing reciter, get in touch:' },
      ],
      contact: 'contact@tilawah.cc',
    },
    open: {
      title: 'Open Source Project',
      p1: 'Tilawah is an open-source project. You can explore its source code, review how it works, and contribute to its development.',
      source: 'Source code:',
    },
    node: {
      title: 'Help Keep Recitations Available',
      p1: 'Your device already shares while you listen. If you want to help make recitations available to others, there are three ways:',
      ways: ['A browser add-on', 'A torrent app such as qBittorrent', 'A Tilawah node on Linux'],
      p2: 'Each keeps recitations available to listeners and reduces reliance on the project’s server.',
      link: 'Learn about the ways to share',
    },
    closing: 'Tilawah makes the Quran easier to access and gives listeners a way to help one another share its recitations.',
    license: 'Fonts: IBM Plex Sans Arabic, DigitalKhatt Madina (OFL), KFGQPC Warsh V21 (EULA), and Amiri (OFL). Version',
  },
  followAlong: {
    title: 'Follow-along',
    hint: 'Show the printed Mushaf line and highlight the active word while listening.',
    riwayaNote:
      'Enabled by default for Hafs an Asim and Warsh an Nafi (tariq al-Azraq) whenever verified word timings exist. Automatically disabled for tariq al-Asbahani and other riwayat such as Qalon and al-Douri to prevent mismatched text or timings.',
    on: 'On',
    off: 'Off',
    toggle: 'Follow-along',
    ahkam: 'Tajweed ahkam colours',
    ahkamHint: 'Colour tajweed rules inside the line with a compact rule key below.',
    ahkamLabel: 'Tajweed rules',
    hafsFont: 'Hafs Mushaf font',
    warshFont: 'Warsh Mushaf font',
    fontDigitalKhatt: 'DigitalKhatt',
    fontWarsh: 'KFGQPC Warsh V21',
    fontAmiri: 'Amiri',
    lead: 'Word anticipation',
    leadHint: 'Shift the highlight slightly ahead to compensate for audio latency.',
    leadOption: (ms: number): string =>
      ms === 0 ? 'Live' : ms === 500 ? '0.5 s' : '1 s',
    loading: 'Loading Mushaf line...',
    noTimings: 'Verified word timings are not available for this recording yet.',
    unsupportedRiwaya: 'Follow-along is not available for this riwaya.',
    unsupportedTariq: 'Follow-along is not available for tariq al-Asbahani.',
    badge: 'Word follow-along',
    lineLabel: (ayah: number) => `Ayah ${ayah}`,
    caption: (page: number, ayah: number) => `Page ${page} · Ayah ${ayah}`,
  },
  privacy: {
    title: 'Privacy',
    description:
      'What we keep and what we do not: listening needs no account, no ads and no trackers. Usage statistics are anonymous and only start with your approval.',
    items: [
      'You can start listening right away without an account. No email, no name, no password.',
      'No identifier is needed.',
      'A ring is optional: if you want your favourites and settings to follow you across devices, create one. Its data is held by the sync relay while your devices are connected.',
      'Usage statistics stay off until you turn them on. Once on, we keep the reciter identifier, the surah, where the audio came from and playback errors — without keeping any personal information about the user or an IP address.',
      'Where you stop in a surah stays in this browser alone. It does not reach your ring or your other devices, and it goes when you clear site data.',
      'While listening, your device connects to the catalogue and the torrent network (WebTorrent), and to MP3 links when no torrent connection is available.',
      'When a ring is enabled, your device also connects to the sync relay.',
      'While you listen, your device may share the pieces it has downloaded with other listeners. They can see your device’s IP address. Turning sharing off in Settings does not change your listening.',
      'Nothing is sold, and nothing about you is sent to a third party.',
    ],
  },
  seedPage: {
    extension: {
      title: 'A browser add-on',
      lede: 'If you would rather not run a node, install the add-on: it keeps the recitations inside your browser and shares them with listeners while the browser runs.',
      browsers: ['Chrome', 'Firefox', 'Edge'],
      link: 'About the add-on',
    },
    title: 'Seed a copy of the recitations',
    cta: 'Start here',
    lede: 'Install qBittorrent, then copy the link for the reciter you want to keep. It downloads once and keeps uploading while the app is open.',
    anchors: {
      label: 'On this page',
      app: 'The app',
      list: 'The list',
      node: 'The node',
    },
    clients: {
      title: 'Which app?',
      lede: 'qBittorrent is open source, ad-free, and needs no account. Its add-links window takes several links at once, one per line, so the whole roster goes in with one paste.',
      running:
        'Please keep the app open so uploads keep going; peers can take a while to connect.',
    },
    magnets: {
      title: 'Reciters',
      lede: 'One link per reciter, carrying the surahs as separate files. The links come from the site catalogue, so they stay in step with it.',
      totalLabel: 'Total',
      loading: 'Loading the list…',
      empty: 'No reciters are published yet.',
      failed: 'Could not load the reciters. Check your connection and try again.',
      retry: 'Try again',
      copyAll: 'Copy all magnets',
      copyAllHint: 'Paste them into qBittorrent’s Add Torrent Link window, one link per line.',
      copiedAll: 'All links copied',
      copyAllFailed: 'Could not copy',
      link: 'Magnet',
      open: 'Open in torrent app',
    },
    operators: {
      title: 'Run a node',
      lede: 'Keep a copy of the catalogue and help distribute it to listeners. One command sets the storage and upload caps, so the recitations are closer to listeners around the world.',
    },
    why: {
      title: 'Why run a node?',
      p1: 'Tilawah does not store the audio itself. Each node keeps a copy of the catalogue and shares its pieces with listeners over WebTorrent.',
      p2: 'A node on a different network helps bring the recitations closer to listeners who cannot reach our servers quickly.',
    },
    supported: {
      title: 'Supported systems',
      linux: 'Linux: supported. Ubuntu or Debian with Docker, on a dedicated or idle machine.',
      windows: 'Windows: experimental through WSL2 and Docker Desktop. The console may not reach the node, so a Linux machine is safer.',
      mac: 'macOS: not supported yet.',
    },
    linux: {
      title: 'On Linux',
      intro: 'Install Docker, then run this. The node will be installed in /opt, and the installer will show the four values the console asks for.',
      requirements: [
        'The machine must stay powered on, with about 20 GB free.',
        'Docker, and root (sudo).',
        'Port 6881 open on the router.',
        'A stable connection through Tailscale is recommended, to avoid IP-change problems.',
      ],
      commandTitle: 'Run command',
      commandHint: '50 GB of disk and 20 Mbps of upload. Lower the upload speed on a home connection (the node will not exceed the cap). The script can try UPnP with --upnp; off by default, and it never opens 8085.',
      portTitle: 'Open peer port',
      portHint: 'This is the only port the internet needs. Do not open 8085: it answers admin credentials and stays on the LAN or tailnet.',
      terminalAlt: 'The two commands as written in a Linux terminal: the install command and the port command.',
      terminalCaption: 'The two commands as written in a Linux terminal.',
      afterTitle: 'What the install command shows',
      afterBody: 'Name, URL, user and password. Send them to the operator, or add the node yourself from the console.',
      exampleTitle: 'Example installer output',
      exampleHint: 'The password is hidden here; the installer prints it once. Use the Tailscale MagicDNS name so the address survives an IP change.',
      commandsAlt: 'The Add seeder dialog: the install command and the port command, each with a copy button.',
      commandsCaption: 'The console offers both commands ready to copy, then the four fields.',
    },
    windows: {
      title: 'Windows through WSL2 (experimental)',
      warning: 'Docker Desktop publishes the peer port, but WSL’s network can stop the console reaching 8085. If it does not answer, use a Linux machine.',
      command: 'wsl --install -d Ubuntu',
      commandTitle: 'Install WSL2 and Ubuntu',
      commandHint: 'In an elevated PowerShell, then reboot.',
      installTitle: 'Install the node inside Ubuntu',
      installHint: 'The same command, from the Ubuntu terminal.',
      steps: [
        { title: 'Run the command above.', body: 'In an elevated PowerShell, then reboot.' },
        { title: 'Install Docker Desktop.', body: 'Enable Settings → Resources → WSL Integration for Ubuntu.' },
        { title: 'Run the install command below.', body: 'From the Ubuntu terminal, after Docker is installed.' },
        { title: 'Open the port.', body: 'Allow 6881 TCP and UDP in Windows Defender Firewall, and forward it on the router. Keep 8085 on the tailnet or LAN.' },
      ],
    },
    console: {
      title: 'Add the node to the console',
      p1: 'Open Seeders, choose Add seeder, and paste the four values. The console probes the node, shows its recitations and peer devices, and can push the published library to it.',
      p2: 'No console access? Send the values to contact@tilawah.cc and we will add it.',
      link: 'Open Seeders',
      imageAlt: 'The Seeders page in the console.',
      imageCaption: 'The Seeders page in the console.',
      formAlt: 'The Add seeder form: name, URL, admin user and password, and the option to add the catalogue.',
      formCaption: 'Paste the four values, and add the catalogue if you want it.',
    },
    limits: {
      title: 'Operating limits and safety',
      items: [
        { title: 'Storage limit', body: '--disk 50 caps the data. The full catalogue is about 18 GB.' },
        { title: 'Upload limit', body: '--upload-kbps 20000 caps the uplink at 20 Mbps; lower it for a home connection.' },
        { title: 'Stop', body: 'Stopping the Docker container stops sharing. The console can remove the node.' },
        { title: 'Security', body: '8085 is admin and stays private; 6881 is the only public port. The password is shown once.' },
      ],
    },
    faq: {
      title: 'Questions',
      items: [
        { q: 'Do I need a server?', a: 'A dedicated Linux machine or a small VPS. A home connection works within limits.' },
        { q: 'How much upload bandwidth does it use?', a: 'Start at 20 Mbps and lower it if the connection suffers.' },
        { q: 'Will it slow my computer?', a: 'The node does not use its full resources all the time; it becomes active when there are recitations to share.' },
        { q: 'How do I remove it?', a: 'Remove the node in the console, then run docker compose down in the install directory.' },
      ],
    },
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Copy failed',
  },
  telemetry: {
    title: 'Usage statistics',
    hint: 'Anonymous, and off until you turn it on.',
    details:
      'If you turn it on, we learn the reciter, the surah and where the audio came from — and when playback fails. At most once a day, we also learn that a device opened the app, with the age range since its first open, and no identifier attached. We do not learn who you are, and we do not keep your IP address. It exists to fix what breaks, not to follow you.',
    enabled: 'On',
    disabled: 'Off',
    nudge: 'Help us with usage statistics? It carries no name, and nothing is sent before you agree.',
    accept: 'Turn on',
    later: 'Not now',
    consent: 'I agree to send anonymous usage statistics',
  },
};

export const MESSAGES: Record<Locale, typeof ar> = { ar, en };
export type Messages = typeof ar;

export function normaliseLocale(value: unknown): Locale {
  return value === 'en' ? 'en' : 'ar';
}

export const DIRECTION: Record<Locale, 'rtl' | 'ltr'> = { ar: 'rtl', en: 'ltr' };
