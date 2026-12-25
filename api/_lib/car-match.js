// 🚗 اختيار العربية: من «٣٢٠ ٢٠١٠» أو «e90» أو «فئة تالتة ٢٠١٢» للشاسيه الصح
// الجدول بيتخزن في الإعدادات (carMap) وينفع يتعدل من اللوحة من غير كود.
import { getSettings } from './db.js';

export const DEFAULT_CAR_MAP = [
  // BMW — الفئة التالتة
  { model: '316', from: 2005, to: 2011, chassis: 'E90' }, { model: '316', from: 2012, to: 2019, chassis: 'F30' },
  { model: '318', from: 2005, to: 2011, chassis: 'E90' }, { model: '318', from: 2012, to: 2019, chassis: 'F30' }, { model: '318', from: 2020, to: 2030, chassis: 'G20' },
  { model: '320', from: 2005, to: 2011, chassis: 'E90' }, { model: '320', from: 2012, to: 2018, chassis: 'F30' }, { model: '320', from: 2019, to: 2030, chassis: 'G20' },
  { model: '325', from: 2005, to: 2011, chassis: 'E90' }, { model: '325', from: 2012, to: 2018, chassis: 'F30' },
  { model: '328', from: 2005, to: 2011, chassis: 'E90' }, { model: '328', from: 2012, to: 2018, chassis: 'F30' },
  { model: '330', from: 2005, to: 2011, chassis: 'E90' }, { model: '330', from: 2012, to: 2018, chassis: 'F30' }, { model: '330', from: 2019, to: 2030, chassis: 'G20' },
  { model: '335', from: 2006, to: 2011, chassis: 'E90' }, { model: '335', from: 2012, to: 2018, chassis: 'F30' },
  { model: '340', from: 2012, to: 2019, chassis: 'F30' }, { model: '340', from: 2020, to: 2030, chassis: 'G20' },
  { model: 'm3', from: 2007, to: 2013, chassis: 'E90' }, { model: 'm3', from: 2014, to: 2019, chassis: 'F80' }, { model: 'm3', from: 2021, to: 2030, chassis: 'G80' },
  // الفئة الخامسة
  { model: '520', from: 2003, to: 2010, chassis: 'E60' }, { model: '520', from: 2011, to: 2017, chassis: 'F10' }, { model: '520', from: 2018, to: 2030, chassis: 'G30' },
  { model: '523', from: 2003, to: 2010, chassis: 'E60' }, { model: '525', from: 2003, to: 2010, chassis: 'E60' }, { model: '525', from: 2011, to: 2017, chassis: 'F10' },
  { model: '528', from: 2011, to: 2017, chassis: 'F10' }, { model: '530', from: 2003, to: 2010, chassis: 'E60' }, { model: '530', from: 2011, to: 2017, chassis: 'F10' }, { model: '530', from: 2018, to: 2030, chassis: 'G30' },
  { model: '535', from: 2008, to: 2010, chassis: 'E60' }, { model: '535', from: 2011, to: 2017, chassis: 'F10' },
  { model: 'm5', from: 2005, to: 2010, chassis: 'E60' }, { model: 'm5', from: 2011, to: 2017, chassis: 'F10' },
  // الفئة الأولى
  { model: '116', from: 2004, to: 2011, chassis: 'E87' }, { model: '116', from: 2012, to: 2019, chassis: 'F20' }, { model: '116', from: 2020, to: 2030, chassis: 'F40' },
  { model: '118', from: 2004, to: 2011, chassis: 'E87' }, { model: '118', from: 2012, to: 2019, chassis: 'F20' }, { model: '118', from: 2020, to: 2030, chassis: 'F40' },
  { model: '120', from: 2004, to: 2011, chassis: 'E87' }, { model: '120', from: 2012, to: 2019, chassis: 'F20' },
  { model: '130', from: 2006, to: 2011, chassis: 'E87' }, { model: '135', from: 2008, to: 2013, chassis: 'E82' },
  // الفئة السابعة
  { model: '730', from: 2008, to: 2015, chassis: 'F01' }, { model: '740', from: 2008, to: 2015, chassis: 'F01' }, { model: '750', from: 2008, to: 2015, chassis: 'F01' },
  { model: '730', from: 2016, to: 2030, chassis: 'G11' }, { model: '740', from: 2016, to: 2030, chassis: 'G11' },
  // X
  { model: 'x1', from: 2010, to: 2015, chassis: 'E84' }, { model: 'x1', from: 2016, to: 2022, chassis: 'F48' },
  { model: 'x3', from: 2004, to: 2010, chassis: 'E83' }, { model: 'x3', from: 2011, to: 2017, chassis: 'F25' },
  { model: 'x5', from: 2000, to: 2006, chassis: 'E53' }, { model: 'x5', from: 2007, to: 2013, chassis: 'E70' }, { model: 'x5', from: 2014, to: 2018, chassis: 'F15' },
  { model: 'x6', from: 2008, to: 2014, chassis: 'E71' }, { model: 'x6', from: 2015, to: 2019, chassis: 'F16' },
  // MINI
  { model: 'cooper', from: 2007, to: 2013, chassis: 'R56' }, { model: 'cooper', from: 2014, to: 2030, chassis: 'F56' },
  { model: 'countryman', from: 2010, to: 2016, chassis: 'R60' }, { model: 'countryman', from: 2017, to: 2030, chassis: 'F60' },
  { model: 'clubman', from: 2008, to: 2014, chassis: 'R55' }, { model: 'clubman', from: 2015, to: 2030, chassis: 'F54' },
];

const KNOWN_CHASSIS = /^(E\d{2}|F\d{2}|G\d{2}|R\d{2}|U\d{2}|X[1-7])$/i;
const SERIES_WORDS = [
  [/فئه\s*(ال)?(اولى|1)|سيريز\s*1|1\s*series/, '1'],
  [/فئه\s*(ال)?(تانيه|2)|سيريز\s*2|2\s*series/, '2'],
  [/فئه\s*(ال)?(تالته|ثالثه|3)|سيريز\s*3|3\s*series/, '3'],
  [/فئه\s*(ال)?(رابعه|4)|سيريز\s*4|4\s*series/, '4'],
  [/فئه\s*(ال)?(خامسه|5)|سيريز\s*5|5\s*series/, '5'],
  [/فئه\s*(ال)?(سادسه|6)|سيريز\s*6|6\s*series/, '6'],
  [/فئه\s*(ال)?(سابعه|7)|سيريز\s*7|7\s*series/, '7'],
];
const SERIES_MODELS = { 1: ['116', '118', '120', '130', '135', 'm1'], 2: ['218', '220', '228', '230'], 3: ['316', '318', '320', '325', '328', '330', '335', '340', 'm3'], 4: ['420', '428', '430', '435', '440'], 5: ['520', '523', '525', '528', '530', '535', 'm5'], 6: ['630', '640', '650'], 7: ['730', '740', '750', '760'] };

const toLatin = (x) => String(x || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const norm = (x) => toLatin(x).toLowerCase().replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();

// «سيريز 5» / «فئة خامسة» / «series 5» في جدول الإعدادات = قاعدة لكل موديلات الفئة
function normModel(m) {
  const x = norm(m);
  for (const [re, n] of SERIES_WORDS) if (re.test(x)) return 'series' + n;
  return x;
}
const expandModel = (m) => (m.startsWith('series') ? SERIES_MODELS[m.slice(6)] || [] : [m]);

export async function carMap() {
  try {
    const s = await getSettings();
    const m = s && Array.isArray(s.carMap) ? s.carMap : null;
    if (m && m.length) return m.filter((r) => r && r.model && r.chassis).map((r) => ({ model: normModel(r.model), from: Number(r.from) || 0, to: Number(r.to) || 9999, chassis: String(r.chassis).toUpperCase() }));
  } catch {}
  return DEFAULT_CAR_MAP.map((r) => ({ ...r, model: norm(r.model) }));
}

// بيرجّع { chassis, model, year, why } — أو null لو مش عارف
export async function chassisFromText(text) {
  const raw = norm(text);
  if (!raw) return null;
  const map = await carMap();
  // 1) كود شاسيه صريح
  const codes = raw.toUpperCase().match(/\b(E\d{2}|F\d{2}|G\d{2}|R\d{2}|U\d{2}|X[1-7])\b/g);
  if (codes && codes.length) return { chassis: codes[codes.length - 1], why: 'chassis' };
  // 2) سنة
  const ym = raw.match(/\b(19[89]\d|20[0-4]\d)\b/);
  const year = ym ? Number(ym[1]) : 0;
  // 3) موديل بالأرقام (320 / 320i / 118d)
  let model = (raw.match(/\b(\d{3})[a-z]?\b/) || [])[1] || '';
  // 4) كلام فئة («فئة تالتة» / «سيريز 5»)
  if (!model) {
    for (const [re, n] of SERIES_WORDS) if (re.test(raw) || re.test(norm(text))) { model = 'series' + n; break; }
  }
  // 5) أسماء موديلات MINI
  if (!model) {
    if (/cooper|كوبر/.test(raw)) model = 'cooper';
    else if (/countryman|كانتريمان|كانترى/.test(raw)) model = 'countryman';
    else if (/clubman|كلوبمان/.test(raw)) model = 'clubman';
  }
  if (!model) return null;
  const models = model.startsWith('series') ? (SERIES_MODELS[model.slice(6)] || []) : [model];
  if (!models.length) return null;
  const hits = map.filter((r) => { const rm = expandModel(r.model); return models.some((m) => rm.includes(m) || rm.some((x) => x.startsWith(m))); });
  if (!hits.length) return null;
  const pick = year ? hits.find((r) => year >= r.from && year <= r.to) : hits[0];
  if (!pick) return { chassis: '', model, year, why: 'year-out-of-range' };
  return { chassis: pick.chassis, model: model.startsWith('series') ? model.slice(6) : model, year, why: 'map' };
}
