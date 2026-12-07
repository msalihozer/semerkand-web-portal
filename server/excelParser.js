import ExcelJS from 'exceljs';

const DAY_NAMES_TR = [
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
  'Pazar',
];

function extractCellText(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text || '').join('').trim();
    }
    if (val.result !== undefined) return extractCellText(val.result);
    if (val.text !== undefined) return String(val.text).trim();
    return '';
  }
  return String(val).replace(/\s+/g, ' ').trim();
}

function parseTimeToHHMM(val) {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) {
    const h = String(val.getUTCHours()).padStart(2, '0');
    const m = String(val.getUTCMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
  if (typeof val === 'number' && val >= 0 && val < 1.5) {
    const totalMinutes = Math.round((val % 1) * 24 * 60);
    const h = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
    const m = String(totalMinutes % 60).padStart(2, '0');
    return `${h}:${m}`;
  }
  const s = extractCellText(val).replace(/^O(\d)/i, '0$1');
  const m = s.match(/(\d{1,2})[:.](\d{2})/);
  if (m) {
    return `${m[1].padStart(2, '0')}:${m[2]}`;
  }
  return null;
}

function addMinutes(hhmm, mins) {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (h * 60 + m + mins) % (24 * 60);
  const nh = String(Math.floor(total / 60)).padStart(2, '0');
  const nm = String(total % 60).padStart(2, '0');
  return `${nh}:${nm}`;
}

function formatDateTR(val, fallbackIndex) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    const d = String(val.getUTCDate()).padStart(2, '0');
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const y = val.getUTCFullYear();
    return `${d}.${m}.${y}`;
  }
  const s = extractCellText(val);
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  return s || DAY_NAMES_TR[fallbackIndex] || '';
}

function inferCategoryFromTitle(title) {
  const t = title.toLocaleLowerCase('tr-TR');
  if (t.includes('neşeli petek') || t.includes('çocuk')) return { name: 'Çocuk Kuşağı', color: '#10B981' };
  if (t.includes('saliha hanım') || t.includes('aile') || t.includes('kadın')) return { name: 'Kadın & Aile', color: '#EC4899' };
  if (
    t.includes('hatm') ||
    t.includes('tefsir') ||
    t.includes('delail') ||
    t.includes('sohbet') ||
    t.includes('ilim') ||
    t.includes('kısas') ||
    t.includes('kisas') ||
    t.includes('kuduri') ||
    t.includes('büşra') ||
    t.includes('yakutu') ||
    t.includes('safvet') ||
    t.includes('riyaz') ||
    t.includes('minhâc') ||
    t.includes('mesnevi') ||
    t.includes('son inci') ||
    t.includes('kaside') ||
    t.includes('dergah') ||
    t.includes('irfan')
  ) {
    return { name: 'Dini Programlar', color: '#0F9EA8' };
  }
  return { name: 'Kültürel Programlar', color: '#F59E0B' };
}

function extractColorHex(cell) {
  try {
    const fg = cell.fill?.fgColor?.argb;
    if (fg && fg.length === 8 && fg !== '00000000' && fg !== 'FFFFFFFF') {
      return `#${fg.slice(2)}`;
    }
  } catch {
    // ignore
  }
  return null;
}

function parseGrid30MinSheet(ws) {
  // Detect header info in row 1
  const row1Texts = [];
  for (let c = 1; c <= Math.min(ws.columnCount, 12); c++) {
    const txt = extractCellText(ws.getCell(1, c).value);
    if (txt) row1Texts.push(txt);
  }
  const weekTitle = row1Texts.filter((t) => !t.toLowerCase().includes('prototip')).join(' • ') || ws.name;

  // Find time start row (usually row 3 where col 1 is 00:00)
  let timeStartRow = 3;
  for (let r = 1; r <= Math.min(ws.rowCount, 10); r++) {
    if (parseTimeToHHMM(ws.getCell(r, 1).value)) {
      timeStartRow = r;
      break;
    }
  }
  const dateRow = Math.max(1, timeStartRow - 1);

  const entries = [];
  for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
    const col = dayIdx + 2;
    const dateStr = formatDateTR(ws.getCell(dateRow, col).value, dayIdx);
    const dayName = DAY_NAMES_TR[dayIdx];

    let currentBlock = null;

    const maxRow = Math.min(ws.rowCount, 500);
    for (let r = timeStartRow; r <= maxRow; r++) {
      const slotTime = parseTimeToHHMM(ws.getCell(r, 1).value);
      if (!slotTime) continue;

      const cell = ws.getCell(r, col);
      const text = extractCellText(cell.value);
      const hasTopBorder = Boolean(cell.border?.top?.style);

      const startsNew =
        !currentBlock ||
        hasTopBorder ||
        (r === timeStartRow && text.length > 0);

      if (startsNew) {
        if (currentBlock && currentBlock.title) {
          currentBlock.endTime = slotTime;
          entries.push(currentBlock);
        }
        if (text) {
          const inferred = inferCategoryFromTitle(text);
          currentBlock = {
            dayIndex: dayIdx,
            dayName,
            dateStr,
            startTime: slotTime,
            endTime: addMinutes(slotTime, 30),
            title: text,
            subtitles: [],
            categoryName: inferred.name,
            color: inferred.color,
            excelBg: extractColorHex(cell),
          };
        } else {
          currentBlock = null;
        }
      } else if (currentBlock) {
        currentBlock.endTime = addMinutes(slotTime, 30);
        if (text && text.toLowerCase() !== dayName.toLowerCase()) {
          currentBlock.subtitles.push(text);
        }
      }
    }

    if (currentBlock && currentBlock.title) {
      entries.push(currentBlock);
    }
  }

  return {
    layout: 'grid-30min',
    sheetName: ws.name,
    weekTitle,
    entries: entries.map((e, idx) => ({
      id: `sch-${Date.now()}-${idx}`,
      dayIndex: e.dayIndex,
      dayName: e.dayName,
      dateStr: e.dateStr,
      startTime: e.startTime,
      endTime: e.endTime,
      title: e.title,
      subtitle: e.subtitles.join(' • '),
      categoryName: e.categoryName,
      color: e.color,
    })),
  };
}

function parsePairedColumnsSheet(ws) {
  const row1Texts = [];
  for (let c = 1; c <= Math.min(ws.columnCount, 14); c++) {
    const txt = extractCellText(ws.getCell(1, c).value);
    if (txt) row1Texts.push(txt);
  }
  const weekTitle = row1Texts.filter((t) => !t.toLowerCase().includes('prototip')).join(' • ') || ws.name;

  const entries = [];
  for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
    const timeCol = dayIdx * 2 + 1;
    const progCol = dayIdx * 2 + 2;
    const dateStr = formatDateTR(ws.getCell(2, timeCol).value, dayIdx);
    const dayName = DAY_NAMES_TR[dayIdx];
    const dayItems = [];

    const maxRow = Math.min(ws.rowCount, 500);
    for (let r = 3; r <= maxRow; r++) {
      const startTime = parseTimeToHHMM(ws.getCell(r, timeCol).value);
      const title = extractCellText(ws.getCell(r, progCol).value);
      if (startTime && title) {
        const inferred = inferCategoryFromTitle(title);
        dayItems.push({
          dayIndex: dayIdx,
          dayName,
          dateStr,
          startTime,
          endTime: '',
          title,
          subtitle: '',
          categoryName: inferred.name,
          color: inferred.color,
        });
      }
    }
    for (let i = 0; i < dayItems.length; i++) {
      dayItems[i].endTime =
        i + 1 < dayItems.length ? dayItems[i + 1].startTime : addMinutes(dayItems[i].startTime, 60);
      entries.push({
        id: `sch-p-${Date.now()}-${dayIdx}-${i}`,
        ...dayItems[i],
      });
    }
  }

  return {
    layout: 'paired-columns',
    sheetName: ws.name,
    weekTitle,
    entries,
  };
}

function detectSheetLayout(ws) {
  // Paired columns check: col 1 & col 3 both have time in row 3
  const c1 = parseTimeToHHMM(ws.getCell(3, 1).value);
  const c3 = parseTimeToHHMM(ws.getCell(3, 3).value);
  if (c1 && c3) return 'paired-columns';
  // Grid 30min check: col 1 rows 3..6 have times and col 2..8 have titles
  const c1r4 = parseTimeToHHMM(ws.getCell(4, 1).value);
  if (c1 && c1r4) return 'grid-30min';
  return 'grid-30min';
}

export async function inspectAndParseExcel(bufferOrPath, preferredSheetName = null) {
  const workbook = new ExcelJS.Workbook();
  if (Buffer.isBuffer(bufferOrPath)) {
    await workbook.xlsx.load(bufferOrPath);
  } else {
    await workbook.xlsx.readFile(bufferOrPath);
  }

  const sheetNames = workbook.worksheets.map((w) => w.name);
  const usableSheets = workbook.worksheets.filter(
    (w) => w.rowCount >= 5 && w.columnCount >= 7 && !w.name.toLowerCase().includes('sayfa')
  );

  let targetWs =
    (preferredSheetName && workbook.getWorksheet(preferredSheetName)) ||
    usableSheets[0] ||
    workbook.worksheets[0];

  if (!targetWs) {
    throw new Error('Excel dosyasında okunabilir çalışma sayfası bulunamadı.');
  }

  const layout = detectSheetLayout(targetWs);
  const parsed =
    layout === 'paired-columns'
      ? parsePairedColumnsSheet(targetWs)
      : parseGrid30MinSheet(targetWs);

  return {
    sheetNames,
    selectedSheet: targetWs.name,
    layout: parsed.layout,
    weekTitle: parsed.weekTitle,
    totalEntries: parsed.entries.length,
    entries: parsed.entries,
  };
}
