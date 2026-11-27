// Excel and PDF downloads, generated in the browser.
// columns: [{ header: 'Leader', key: 'name', width: 20 }]
import { nowStamp } from './dates.js';

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const safe = (s) => String(s).replace(/[\\/:*?"<>|]+/g, '-');

/** sheets: [{ name, title, columns, rows }] */
export async function exportExcel(filename, sheets) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Audit Resource Hub';
  wb.created = new Date();
  for (const sh of sheets) {
    const ws = wb.addWorksheet(safe(sh.name).slice(0, 31));
    let r = 1;
    if (sh.title) {
      ws.getCell(r, 1).value = sh.title;
      ws.getCell(r, 1).font = { bold: true, size: 14 };
      r += 1;
      ws.getCell(r, 1).value = `Generated ${nowStamp()}${sh.subtitle ? ' · ' + sh.subtitle : ''}`;
      ws.getCell(r, 1).font = { italic: true, color: { argb: 'FF475569' } };
      r += 2;
    }
    const header = ws.getRow(r);
    sh.columns.forEach((c, i) => {
      const cell = header.getCell(i + 1);
      cell.value = c.header;
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3B82F6' } };
      cell.alignment = { vertical: 'middle', wrapText: true };
      ws.getColumn(i + 1).width = c.width || 18;
    });
    header.height = 22;
    sh.rows.forEach((row, ri) => {
      const xr = ws.getRow(r + 1 + ri);
      sh.columns.forEach((c, i) => {
        const v = row[c.key];
        const cell = xr.getCell(i + 1);
        cell.value = v === null || v === undefined ? '' : v;
        cell.alignment = { vertical: 'top', wrapText: true };
      });
    });
    ws.views = [{ state: 'frozen', ySplit: r }];
    ws.autoFilter = { from: { row: r, column: 1 }, to: { row: r, column: sh.columns.length } };
  }
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), safe(filename) + '.xlsx');
}

/** sections: [{ title, columns, rows }] */
export async function exportPdf(filename, title, subtitle, sections) {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 40, 40);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`${subtitle ? subtitle + ' · ' : ''}Generated ${nowStamp()}`, 40, 56);
  doc.setTextColor(15, 23, 42);
  let y = 72;
  for (const s of sections) {
    if (s.title) {
      if (y > 520) {
        doc.addPage();
        y = 40;
      }
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text(s.title, 40, y + 12);
      doc.setFont('helvetica', 'normal');
      y += 20;
    }
    autoTable(doc, {
      startY: y,
      head: [s.columns.map((c) => c.header)],
      body: s.rows.map((r) => s.columns.map((c) => (r[c.key] === null || r[c.key] === undefined ? '' : String(r[c.key])))),
      styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak', valign: 'top' },
      headStyles: { fillColor: [59, 130, 246], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 40, right: 40 },
      didDrawPage: () => {
        doc.setFontSize(8);
        doc.setTextColor(100);
        doc.text(`Page ${doc.internal.getNumberOfPages()}`, doc.internal.pageSize.getWidth() - 80, doc.internal.pageSize.getHeight() - 20);
        doc.setTextColor(15, 23, 42);
      }
    });
    y = doc.lastAutoTable.finalY + 24;
  }
  doc.save(safe(filename) + '.pdf');
}

export function downloadText(filename, text, type = 'application/json') {
  download(new Blob([text], { type }), safe(filename));
}
