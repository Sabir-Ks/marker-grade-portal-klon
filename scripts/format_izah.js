function formatIzah(rawText) {
  if (!rawText) return null;
  const text = String(rawText).trim();
  if (!text) return null;

  // Split into lines
  const rawLines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const formattedLines = [];

  for (let line of rawLines) {
    // 1. Criteria markers (A, B, C, D)
    // Examples: "A- tam (2) balla...", "A meyarı üzrə iş 1 balla...", "A - tam..."
    const criteriaMatch = line.match(/^([ABCD])\s*[-–:]\s*(.*)$/i) || line.match(/^([ABCD]\s+meyarı[^\.\:\,]*[\.\:\,])\s*(.*)$/i);
    if (criteriaMatch) {
      const label = criteriaMatch[1].trim();
      const rest = criteriaMatch[2].trim();
      // Look for the score part if present, e.g. "tam (2) balla qiymətləndirilmişdir,"
      const scoreSub = rest.match(/^([^,.:]+(?:qiymətləndirilmişdir|balla|bal)[^,.:]*[,.:])\s*(.*)$/i);
      if (scoreSub) {
        formattedLines.push(`<b>${label} – ${scoreSub[1]}</b> ${scoreSub[2]}`);
      } else {
        formattedLines.push(`<b>${label}</b> ${rest}`);
      }
      continue;
    }

    // 2. Numbered list items: "1. “sense of scaring”...", "1. Artikl Səhvləri"
    const numMatch = line.match(/^(\d+\.)\s*(.*)$/);
    if (numMatch) {
      const num = numMatch[1];
      const rest = numMatch[2].trim();
      const subHeading = rest.match(/^([^–\-\:\"]+[:–\-])\s*(.*)$/);
      if (subHeading && subHeading[1].length < 40) {
        formattedLines.push(`<b>${num} ${subHeading[1]}</b> ${subHeading[2]}`);
      } else {
        formattedLines.push(`<b>${num}</b> ${rest}`);
      }
      continue;
    }

    // 3. Section headings / notices
    if (line.startsWith('Lakin') || line.startsWith('Bundan əlavə') || line.startsWith('Şagird aşağıdakı') || line.startsWith('Şagird yazı işində aşağıdakı')) {
      formattedLines.push(`<b>${line}</b>`);
      continue;
    }

    if (line.startsWith('Yol verilən səhvlərin sayı') || line.startsWith('Səhv sayı')) {
      const parts = line.split(/(Yekun olaraq.*$)/i);
      if (parts.length > 1) {
        formattedLines.push(`<b>${parts[0].trim()}</b><br/><b>${parts[1].trim()}</b>`);
      } else {
        formattedLines.push(`<b>${line}</b>`);
      }
      continue;
    }

    if (line.startsWith('Yekun olaraq')) {
      formattedLines.push(`<b>${line}</b>`);
      continue;
    }

    if (line.startsWith('Tapşırığın şərtinə görə')) {
      formattedLines.push(`<b>Tapşırığın şərti:</b> ${line.replace(/^Tapşırığın şərtinə görə\s*/i, '')}`);
      continue;
    }

    if (line.startsWith('Yazı işinə verilən bal qüvvədə qaldı')) {
      formattedLines.push(`<b>Yazı işinə verilən bal qüvvədə qaldı.</b> ${line.replace(/^Yazı işinə verilən bal qüvvədə qaldı[\.\s]*/i, '')}`);
      continue;
    }

    // Standard line
    formattedLines.push(line);
  }

  return formattedLines.join('<br/>\n');
}

module.exports = { formatIzah };

if (require.main === module) {
  const xlsx = require('xlsx');
  const path = require('path');
  const wb = xlsx.readFile(path.join(__dirname, '..', 'ingilis_yeni', 'ing-9. training.xlsx'));
  for (const sheet of wb.SheetNames) {
    const rows = xlsx.utils.sheet_to_json(wb.Sheets[sheet]);
    const withIzah = rows.filter(r => (r['İZAH'] || r['izah'] || r['IZAH'] || '').toString().trim().length > 0);
    console.log(`\n================ Formatted sample from Sheet ${sheet} ================`);
    console.log(formatIzah(withIzah[0]['İZAH'] || withIzah[0]['izah'] || withIzah[0]['IZAH']));
  }
}
