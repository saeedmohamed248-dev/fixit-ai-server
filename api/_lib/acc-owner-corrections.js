// 🛠️ تصحيحات مباشرة من صاحب المحل (اسم/وصف/أي حقل) — بتتطبّق آخر حاجة بعد كل التصحيحات التانية وبتغلبها.
// الملف ده بإيد، ومش بيتولّد من أي سكربت.
export const ACC_OWNER_CORRECTIONS = {
  // صاحب المحل ٢٥/١٢: «المكنة مش بتعمل شاحن» — الملف المصدري حامل بيتثبت فيه شاحن جاهز
  'bmw-f30-magsafe-wireless-charger': {
    name: 'حامل شاحن ماج سيف F30',
    nameEn: 'BMW F30 MagSafe Charger Holder',
    description: 'حامل بيركب جوه درج الكونسول الوسطاني في BMW F30 وF31. الشاحن الماج سيف نفسه بيتجاب جاهز وبيتثبت جوه الحامل، والموبايل بيلزق عليه بالمجنطيس ويتشحن من غير سلك.',
  },
  // حوامل شواحن: الحامل هو اللي بنعمله والشاحن بيتجاب جاهز (ترخيص البيع مسموح: CC BY-SA / CC BY)
  'mini-r56-r57-usb-c-charger': {
    name: 'حامل شاحن USB-C مزدوج R56/R57',
    description: 'حامل بيركب في الكنسول الوسطاني في MINI Cooper R56 وR57. وحدة الشاحن USB-C نفسها بتتجاب جاهزة وبتتثبت جوه الحامل.',
  },
  'bmw-g20-slim-wireless-charger': {
    name: 'حامل شاحن لاسلكي رفيع G20/G21',
    description: 'حامل رفيع بيركب في الكنسول الوسطاني في BMW الفئة الثالثة G20 وG21. الشاحن اللاسلكي نفسه بيتجاب جاهز وبيتثبت جوه الحامل، والموبايل بيتشحن من غير سلك.',
  },
  'bmw-i4-magsafe-charger': {
    name: 'حامل شاحن ماج سيف i4',
    description: 'حامل بيركب في الكنسول الوسطاني في BMW i4. الشاحن الماج سيف نفسه بيتجاب جاهز وبيتثبت جوه الحامل، والموبايل بيلزق عليه بالمجنطيس ويتشحن من غير سلك.',
  },
  // كلام صاحب المحل ٢٨ ديسمبر: «شيل رقم ٩٠» من الاسم — الـE90 فضل في سطر الشاسيه بس
  // ٢٨ ديسمبر: «غير السعر خلي الملون كله ب٢٠٠» — الأسود فضل ١٢٥
  'bmw-e90-ac-vent-blade-90': { name: 'ريشة تكييف', nameEn: 'A/C Vent Blade', price: 200 },
  // أسماء وأوصاف وأسعار صاحب المحل ٣٠ ديسمبر ٢٠٢٦ — sort بالسالب عشان يظهروا أول صفحة الإكسسوارات بالترتيب
  'e60-headlamp-upper-mounting-tab-repair': { imagePrinted: '/assets/acc/e60-headlamp-upper-mounting-tab-repair/wb-01.jpg', sort: -100, featured: true, name: "ودن تثبيت فانوس أمامي E60 - جديدة", nameEn: "BMW E60 Headlight Upper Mounting Tab", description: "ودن التثبيت العلوية للفانوس الأمامي في BMW E60، جديدة. لو الودن البلاستيك اتكسرت والفانوس بقى مرتخي وبيهتز، دي بتركب مكانها وترجّع تثبيت الفانوس. لون أسود، خامة ASA بتستحمل الشمس والحرارة. السعر للودن الواحدة. متوفرة يمين وشمال: اكتب لنا الجنب المطلوب مع الطلب.", fitLocation: "الفانوس الأمامي - ودن التثبيت العلوية", price: 100 },
  'bmw-e90-e91-headlight-washer-cover': { imagePrinted: '/assets/acc/bmw-e90-e91-headlight-washer-cover/wb-01.jpg', sort: -99, featured: true, name: "طقم غطا رشاش فانوس E90 / E91 M Sport قبل الفيس ليفت - جديد", nameEn: "BMW E90/E91 Pre-LCI M Sport Headlight Washer Covers (Pair)", description: "طقم غطيين (يمين وشمال) لرشاش غسيل الفوانيس في الإكصدام الأمامي لـ BMW E90 وE91 قبل الفيس ليفت بإكصدام M Sport. جديد، لون أسود وقابل للرش بلون العربية.", fitLocation: "الإكصدام الأمامي - فتحة رشاش الفانوس", price: 150 },
  'bmw-e90-lci-headlight-washer-covers': { imagePrinted: '/assets/acc/bmw-e90-lci-headlight-washer-covers/wb-01.jpg', sort: -98, featured: true, name: "طقم غطا رشاش فانوس E90 / E91 فيس ليفت - جديد", nameEn: "BMW E90/E91 LCI Headlight Washer Covers (Pair)", description: "طقم غطيين (يمين وشمال) لرشاش غسيل الفوانيس في الإكصدام الأمامي لـ BMW E90 وE91 فيس ليفت. جديد، لون أسود وقابل للرش بلون العربية.", fitLocation: "الإكصدام الأمامي - فتحة رشاش الفانوس", price: 175 },
  'bmw-e9x-bumper-tow-hook-cover': { imagePrinted: '/assets/acc/bmw-e9x-bumper-tow-hook-cover/wb-01.jpg', sort: -97, featured: true, name: "غطا فتحة القطر E90 / E92 / E93 شكل M4 - جديد", nameEn: "BMW E90/E92/E93 M4-Look Tow Hook Cover", description: "غطا مدوّر جديد لفتحة كلابة القطر في إكصدام شكل M4 المركّب على BMW E90 وE92 وE93. بيقفل الفتحة وبيمسك بالكلبسات اللي في ضهره. لون أسود وقابل للرش بلون العربية. قبل الطلب اتأكد إن إكصدامك شكل M4.", fitLocation: "الإكصدام - فتحة كلابة القطر", price: 150 },
  'bmw-e90-f30-isofix-cover': { imagePrinted: '/assets/acc/bmw-e90-f30-isofix-cover/wb-01.jpg', sort: -95, featured: true, name: "غطا إيزوفيكس الكنبة الخلفية E90 / E91 / F30 - جديد", nameEn: "BMW E90/E91/F30 Rear Seat ISOFIX Cover", description: "الغطا الصغير اللي في الكنبة الخلفية، بين الضهر والقعدة، وبيغطي حلقات تثبيت كرسي الأطفال (إيزوفيكس). جديد لـ BMW E90 وE91 وF30، بيركب مكان الغطا المكسور أو الضايع. لون أسود. السعر للغطا الواحد.", fitLocation: "الكنبة الخلفية - بين الضهر والقعدة، فوق حلقات كرسي الأطفال", price: 250 },
  'e46-steptronic-shift-boot-frame': { imagePrinted: '/assets/acc/e46-steptronic-shift-boot-frame/wb-01.jpg', sort: -94, featured: true, name: "فريم جلدة الفتيس فقط E46 أوتوماتيك - جديد", nameEn: "BMW E46 Steptronic Shift Boot Frame (Frame Only)", description: "الفريم البلاستيك اللي بيمسك جلدة الفتيس في BMW E46 أوتوماتيك (Steptronic). ده الفريم بس: من غير الجلدة ومن غير عصاية الفتيس. جديد، لون أسود، عليه علامات PRND و4 كلبسات تثبيت. متوافق مع رقم 51167060677.", fitLocation: "الكونسول الوسطاني - حوالين جلدة الفتيس", price: 550 },
  'bmw-e90-headlight-access-cover': { imagePrinted: '/assets/acc/bmw-e90-headlight-access-cover/wb-01.jpg', sort: -93, featured: true, name: "غطا فتحة الوصول للفانوس E90 - جديد", nameEn: "BMW E90 Headlight Access Cover", description: "غطا فتحة الوصول للفانوس في BMW E90 ومعاه 2 قفل تثبيت. جديد، لون أسود، بيركب مكان الغطا المكسور أو الضايع. السعر للغطا الواحد بأقفاله.", fitLocation: "فتحة الوصول للفانوس الأمامي", price: 350 },
  'bmw-e60-vent-cup-holder': { imagePrinted: '/assets/acc/bmw-e60-vent-cup-holder/wb-01.jpg', sort: -92, featured: true, name: "حامل أكواب مكان هواية التابلوه E60 - جديد", nameEn: "BMW E60 Dashboard Vent Cup Holder", description: "حامل أكواب لـ BMW E60 بيركب مكان هواية التكييف في التابلوه: بتتشال الهواية الأصلية من مكانها ويدخل الحامل في نفس الفتحة. جديد، لون أسود. السعر للطقم كامل (8 قطع بتتجمع مع بعض).", fitLocation: "التابلوه - مكان هواية التكييف", price: 1500 },
  'bmw-mini-door-panel-clips-51418224768': { imagePrinted: '/assets/acc/bmw-mini-door-panel-clips-51418224768/wb-01.jpg', sort: -91, featured: true, name: "كلبسات فرش الباب BMW / MINI - 25 كلبس", nameEn: "BMW & MINI Door Panel Clips - Pack of 25", description: "كيس 25 كلبس جديد لتثبيت فرش الباب في BMW وMINI. السعر للـ 25 كلبس مع بعض. متوافق مع رقم 51418224768.", fitLocation: "الباب - ورا فرش الباب", price: 100 },
  'bmw-e90-obd-port-cover': { sort: -96, featured: true },
};
