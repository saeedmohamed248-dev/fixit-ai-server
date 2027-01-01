// 🔀 نسخ القطعة اللي العميل بيختار منها قبل ما يطلب (مثال: نسخ إكصدام F30).
// كل نسخة: id (بيتخزن في الطلب) + الاسم بالعربي والإنجليزي زي ما بيظهر للعميل.
// القطعة اللي مش هنا مالهاش نسخ — الصفحة بتعرضها عادي من غير اختيار.
export const ACC_VARIANTS = {
  'bmw-f30-headlight-washer-cover-front-combo-pl1660174': [
    { id: 'pre-lci', ar: 'البري فيس ليفت', en: 'pre-LCI' },
    { id: 'm', ar: 'M', en: 'M' },
    { id: 'lci', ar: 'الفيس ليفت', en: 'LCI' },
  ],
  // 🍃 ريشة تكييف ٩٠ — كل شكل اختيار باسمه، وسعر لكل اختيار (ألوان ٤٠٠ / أسود ١٢٥)
  'bmw-e90-ac-vent-blade-90': [
    { id: 'blue-strip', ar: 'اختيار شريط أزرق', en: 'Blue strip', price: 400 },
    { id: 'frost-strip', ar: 'اختيار شريط شفاف معتّش', en: 'Frosted strip', price: 400 },
    { id: 'red-strip', ar: 'اختيار شريط أحمر', en: 'Red strip', price: 400 },
    { id: 'full-blue', ar: 'اختيار وش كامل أزرق', en: 'Full blue face', price: 400 },
    { id: 'full-frost', ar: 'اختيار وش كامل شفاف معتّش', en: 'Full frosted face', price: 400 },
    { id: 'twin-blue', ar: 'اختيار خطين أزرق بالعرض', en: 'Twin blue lines', price: 400 },
    { id: 'blue-silver', ar: 'اختيار شريط أزرق وخط فضي', en: 'Blue strip + silver line', price: 400 },
    { id: 'long-lines', ar: 'اختيار خطوط طولية', en: 'Lengthwise lines', price: 400 },
    { id: 'blue-corner', ar: 'اختيار ركن أزرق بخط فضي', en: 'Blue corner + silver line', price: 400 },
    { id: 'air-arrows', ar: 'اختيار أسهم الهوا', en: 'Air arrows', price: 400 },
    { id: 'black', ar: 'اختيار الريشة السوداء', en: 'All black', price: 125 },
  ],
  // 🔥 حامل ماج سيف R60 — سعرين: الخامة العادية ١٥٠ / الخامة المقاومة للحرارة ٣٠٠ (قرار صاحب المحل ١/١)
  'mini-r60-rail-magsafe-holder': [
    { id: 'standard', ar: 'الخامة العادية', en: 'Standard material', price: 150 },
    { id: 'heat', ar: 'الخامة المقاومة للحرارة', en: 'Heat-resistant material', price: 300 },
  ],
};

// 🏷️ اسم القائمة ونص المساعدة لكل قطعة (لو مختلف عن «النسخة») — مثال: اختيار خامة مش مقاس
export const ACC_VARIANT_LABEL = {
  'mini-r60-rail-magsafe-holder': { ar: 'الخامة', en: 'Material', hintAr: 'اختار الخامة', hintEn: 'Choose the material' },
};
