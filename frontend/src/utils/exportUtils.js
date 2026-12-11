import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { api } from '../services/api';
import { APP_DEFAULTS } from '../config/constants';

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export async function downloadBlobFromApi(endpoint, filename) {
  const res = await api.get(endpoint, { responseType: 'blob' });
  triggerBlobDownload(res.data, filename);
}

export function downloadSaleInvoicePdf(saleId, invoiceNumber) {
  return downloadBlobFromApi(`/pos/sales/${saleId}/pdf`, `Invoice-${invoiceNumber || saleId}.pdf`);
}

export function downloadPurchaseOrderPdf(poId, poNumber) {
  return downloadBlobFromApi(`/purchases/${poId}/pdf`, `PO-${poNumber || poId}.pdf`);
}

export function exportRowsToCsv(filename, rows) {
  if (!rows || !rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => {
          const val = r[h] === null || r[h] === undefined ? '' : String(r[h]);
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',')
    ),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `${filename}.csv`);
}

export function exportRowsToExcel(filename, sheetName, rows) {
  if (!rows || !rows.length) return;
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName || 'Report');
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportTableToPdf(filename, title, columns, rows) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(14);
  doc.text(APP_DEFAULTS.storeName, 14, 15);
  doc.setFontSize(11);
  doc.text(title, 14, 22);
  doc.setFontSize(8);
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 14, 27);

  autoTable(doc, {
    startY: 32,
    head: [columns],
    body: rows,
    styles: { fontSize: 8 },
    headStyles: { fillColor: APP_DEFAULTS.pdfHeaderRgb },
  });

  doc.save(`${filename}.pdf`);
}
