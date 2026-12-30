// 🆔 صور لقطع ملهاش SKU خالص — المفتاح هنا هو id القطعة نفسه، مش الـ SKU.
// نفس القاعدة: بنكتب image و imageSource بس، ومبنلمسش أي حقل تاني.
// الملف ده منفصل عن parts-photos-data.js عشان الـ builder مبيعيدش كتابته.
export const PARTS_PHOTOS_BY_ID = {
  // فيشة تيل f30 امامي — القطعة ملهاش SKU في المتجر، فاتربطت بالـ id
  'p1797087528561': {
    image: 'https://res.cloudinary.com/gbooxyif/image/upload/v1798151008/pmqqiseyewx0rutmnlrt.jpg',
    imageSource: 'https://www.ebay.com/sch/i.html?_nkw=BMW+brake+pad+wear+sensor+front+F30&_sacat=0',
    brandMatch: 'type-match',
    typeKey: 'فيشه تيل f30 امامي'
  },
  // موبينه — الصورة القديمة كانت موبينة سيلفر والقطعة اللي بتتباع سودة (قرار سعيد ٣٠ ديسمبر ٢٠٢٦)
  // الصورة دي صورة سعيد نفسه للقطعة (مربعة ١٥٠٠×١٥٠٠، من غير علامة مائية)
  'p1789649508964d4f': {
    image: 'https://res.cloudinary.com/gbooxyif/image/upload/v1798622027/qsmvnzhrobvmsh1ufq8g.jpg',
    imageSource: 'photo by owner (Saied) — 2026-12-30',
    brandMatch: 'type-match',
    typeKey: 'موبينه سودة',
    replace: true
  },
  // موبينه B48 (YOUPARTS، OEM 12138643360) — صورة سعيد بنفسه، مربعة ١٥٠٠×١٥٠٠ على خلفية بيضا
  'p1789649577940yim': {
    image: 'https://res.cloudinary.com/gbooxyif/image/upload/v1798622154/n1otlldujllibi1hhd6u.jpg',
    imageSource: 'photo by owner (Saied) — 2026-12-30',
    brandMatch: 'type-match',
    typeKey: 'موبينه سودة',
    replace: true
  }
};
