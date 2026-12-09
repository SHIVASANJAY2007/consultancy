const PDFDocument = require('pdfkit');
const { formatInr, formatDateIndia, formatDateTimeIndia } = require('./formatters');

function generateSaleInvoicePdf(sale, settings, res) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Invoice-${sale.invoiceNumber}.pdf"`);
  doc.pipe(res);

  // Header
  doc.fontSize(18).font('Helvetica-Bold').text(settings?.storeName || 'Sri Murugan Stores (SmartMart)');
  doc.fontSize(9).font('Helvetica').fillColor('#475569');
  if (settings?.address) doc.text(settings.address);
  doc.text(`Phone: ${settings?.phone || '-'}  |  GSTIN: ${settings?.gstin || '-'}`);

  doc.moveUp(2.5);
  doc.fontSize(16).font('Helvetica-Bold').fillColor('#1e3a8a').text('TAX INVOICE', { align: 'right' });
  doc.fontSize(9).font('Helvetica').fillColor('#0f172a')
    .text(`Invoice No: ${sale.invoiceNumber}`, { align: 'right' })
    .text(`Date: ${formatDateTimeIndia(sale.createdAt)}`, { align: 'right' })
    .text(`Status: ${sale.status}`, { align: 'right' });

  doc.moveDown(1.5);
  doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').stroke();
  doc.moveDown(0.75);

  // Customer & Cashier
  doc.fontSize(9).font('Helvetica-Bold').text('Billed To:', 40, doc.y);
  doc.font('Helvetica').text(
    sale.customer ? `${sale.customer.fullName} (${sale.customer.phone})` : 'Walk-in Customer',
    40,
    doc.y + 2
  );
  doc.text(`Cashier: ${sale.cashier?.fullName || '-'}`, 350, doc.y - 12, { align: 'right' });

  doc.moveDown(1.2);

  // Table header
  const tableTop = doc.y;
  doc.rect(40, tableTop, 515, 22).fill('#f1f5f9');
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5);
  doc.text('#', 48, tableTop + 7, { width: 20 });
  doc.text('Item', 70, tableTop + 7, { width: 195 });
  doc.text('Qty', 270, tableTop + 7, { width: 45, align: 'right' });
  doc.text('Rate', 320, tableTop + 7, { width: 65, align: 'right' });
  doc.text('GST', 390, tableTop + 7, { width: 65, align: 'right' });
  doc.text('Total', 460, tableTop + 7, { width: 88, align: 'right' });

  let y = tableTop + 28;
  doc.font('Helvetica').fontSize(8.5);

  sale.items.forEach((item, idx) => {
    if (y > 720) {
      doc.addPage();
      y = 40;
    }
    const name = item.product?.name || `Product #${item.productId}`;
    doc.fillColor('#0f172a').text(String(idx + 1), 48, y, { width: 20 });
    doc.text(name, 70, y, { width: 195 });
    doc.text(`${Number(item.quantity)} ${item.product?.unit?.shortCode || ''}`, 270, y, { width: 45, align: 'right' });
    doc.text(formatInr(item.unitPrice), 320, y, { width: 65, align: 'right' });
    doc.text(`${Number(item.taxRate)}% (${formatInr(item.taxAmount)})`, 390, y, { width: 65, align: 'right' });
    doc.text(formatInr(item.totalAmount), 460, y, { width: 88, align: 'right' });

    y += 20;
    doc.moveTo(40, y - 4).lineTo(555, y - 4).strokeColor('#e2e8f0').stroke();
  });

  y += 10;
  const summaryX = 360;
  doc.fontSize(9).font('Helvetica');
  doc.text('Subtotal:', summaryX, y, { width: 100 });
  doc.text(formatInr(sale.subtotal), 460, y, { width: 88, align: 'right' });
  y += 16;

  if (Number(sale.discountAmount) > 0) {
    doc.text('Discount:', summaryX, y, { width: 100 });
    doc.text(`-${formatInr(sale.discountAmount)}`, 460, y, { width: 88, align: 'right' });
    y += 16;
  }

  if (Number(sale.loyaltyDiscount) > 0) {
    doc.text('Loyalty Redeemed:', summaryX, y, { width: 100 });
    doc.text(`-${formatInr(sale.loyaltyDiscount)}`, 460, y, { width: 88, align: 'right' });
    y += 16;
  }

  doc.text('Total GST:', summaryX, y, { width: 100 });
  doc.text(formatInr(sale.taxAmount), 460, y, { width: 88, align: 'right' });
  y += 18;

  doc.font('Helvetica-Bold').fontSize(11);
  doc.text('Grand Total:', summaryX, y, { width: 100 });
  doc.text(formatInr(sale.totalAmount), 460, y, { width: 88, align: 'right' });
  y += 22;

  doc.font('Helvetica').fontSize(8.5).fillColor('#475569');
  const paymentSummary = (sale.payments || [])
    .map((p) => `${p.method}: ${formatInr(p.amount)}`)
    .join('  |  ');
  doc.text(`Payments: ${paymentSummary || 'None'}`, 40, y);

  doc.moveDown(2);
  doc.fontSize(8.5).fillColor('#64748b').text('Thank you for shopping at Sri Murugan Stores.', { align: 'center' });
  doc.end();
}

function generatePurchaseOrderPdf(po, settings, res) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="PO-${po.poNumber}.pdf"`);
  doc.pipe(res);

  doc.fontSize(18).font('Helvetica-Bold').text(settings?.storeName || 'Sri Murugan Stores (SmartMart)');
  doc.fontSize(9).font('Helvetica').fillColor('#475569');
  if (settings?.address) doc.text(settings.address);
  doc.text(`Phone: ${settings?.phone || '-'}  |  GSTIN: ${settings?.gstin || '-'}`);

  doc.moveUp(2.5);
  doc.fontSize(16).font('Helvetica-Bold').fillColor('#1e3a8a').text('PURCHASE ORDER', { align: 'right' });
  doc.fontSize(9).font('Helvetica').fillColor('#0f172a')
    .text(`PO Number: ${po.poNumber}`, { align: 'right' })
    .text(`Order Date: ${formatDateIndia(po.orderDate)}`, { align: 'right' })
    .text(`Expected: ${formatDateIndia(po.expectedDate)}`, { align: 'right' })
    .text(`Status: ${po.status}`, { align: 'right' });

  doc.moveDown(1.5);
  doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#cbd5e1').stroke();
  doc.moveDown(0.75);

  doc.fontSize(9).font('Helvetica-Bold').text('Supplier:');
  doc.font('Helvetica')
    .text(`${po.supplier?.businessName || '-'} (${po.supplier?.supplierCode || '-'})`)
    .text(`Phone: ${po.supplier?.phone || '-'}  |  GSTIN: ${po.supplier?.gstin || 'N/A'}`)
    .text(`Address: ${po.supplier?.address || '-'}`);

  doc.moveDown(1.2);

  const tableTop = doc.y;
  doc.rect(40, tableTop, 515, 22).fill('#f1f5f9');
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5);
  doc.text('#', 48, tableTop + 7, { width: 20 });
  doc.text('Product', 70, tableTop + 7, { width: 195 });
  doc.text('Ordered', 270, tableTop + 7, { width: 55, align: 'right' });
  doc.text('Unit Cost', 330, tableTop + 7, { width: 65, align: 'right' });
  doc.text('GST', 400, tableTop + 7, { width: 55, align: 'right' });
  doc.text('Line Total', 460, tableTop + 7, { width: 88, align: 'right' });

  let y = tableTop + 28;
  doc.font('Helvetica').fontSize(8.5);
  po.items.forEach((item, idx) => {
    doc.fillColor('#0f172a').text(String(idx + 1), 48, y, { width: 20 });
    doc.text(`${item.product?.name || ''} (${item.product?.sku || ''})`, 70, y, { width: 195 });
    doc.text(`${Number(item.orderedQty)}`, 270, y, { width: 55, align: 'right' });
    doc.text(formatInr(item.unitCost), 330, y, { width: 65, align: 'right' });
    doc.text(`${Number(item.taxRate)}%`, 400, y, { width: 55, align: 'right' });
    doc.text(formatInr(item.totalAmount), 460, y, { width: 88, align: 'right' });
    y += 20;
    doc.moveTo(40, y - 4).lineTo(555, y - 4).strokeColor('#e2e8f0').stroke();
  });

  y += 12;
  doc.font('Helvetica').fontSize(9);
  doc.text('Subtotal:', 360, y, { width: 100 });
  doc.text(formatInr(po.subtotal), 460, y, { width: 88, align: 'right' });
  y += 16;
  doc.text('Tax:', 360, y, { width: 100 });
  doc.text(formatInr(po.taxAmount), 460, y, { width: 88, align: 'right' });
  y += 18;
  doc.font('Helvetica-Bold').fontSize(11);
  doc.text('Total PO Value:', 360, y, { width: 100 });
  doc.text(formatInr(po.totalAmount), 460, y, { width: 88, align: 'right' });

  doc.end();
}

module.exports = {
  generateSaleInvoicePdf,
  generatePurchaseOrderPdf,
};
