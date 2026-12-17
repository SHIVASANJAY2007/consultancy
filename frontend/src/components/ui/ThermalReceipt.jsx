import { formatDateIN, formatTime12 } from '../../utils/formatters';

export function ThermalReceipt({ sale, settings }) {
  if (!sale) return null;

  const items = sale.items || [];
  const totalQty = items.reduce((s, it) => s + Number(it.quantity || 0), 0);
  const subTotalWithTax = Number(sale.subtotal || 0) + Number(sale.taxAmount || 0) + Number(sale.freightCharges || 0);
  const roundOffVal = Number(sale.roundOff || 0);
  const totalAmount = Number(sale.totalAmount || 0);

  const mrpSavings = items.reduce((s, it) => {
    const qty = Number(it.quantity || 0);
    const mrp = Number(it.product?.mrp || it.unitPrice || 0);
    const rate = Number(it.unitPrice || 0);
    const lineSave = Math.max(0, (mrp - rate) * qty) + Number(it.discountAmount || 0);
    return s + lineSave;
  }, 0);
  const totalSaved = Math.max(0, mrpSavings + Number(sale.discountAmount || 0) + Number(sale.loyaltyDiscount || 0));

  const taxMap = new Map();
  items.forEach((it) => {
    const hsn = it.product?.hsnCode || '—';
    const rate = Number(it.taxRate || 0);
    const key = `${hsn}::${rate}`;
    const taxable = Number(it.totalAmount || 0) - Number(it.taxAmount || 0);
    const cur = taxMap.get(key) || { hsn, rate, taxable: 0, tax: 0 };
    cur.taxable += taxable;
    cur.tax += Number(it.taxAmount || 0);
    taxMap.set(key, cur);
  });
  const taxRows = Array.from(taxMap.values());

  const custAddr = sale.customer?.address
    ? `${sale.customer.address.line1 || ''}, ${sale.customer.address.city || ''} ${sale.customer.address.pincode || ''}`.trim()
    : 'DHARAPURAM';

  const billDt = sale.createdAt ? new Date(sale.createdAt) : new Date();
  const printDt = new Date();

  return (
    <div
      id="printable-receipt"
      className="mx-auto max-w-[360px] bg-white text-black border border-neutral-800 rounded-lg p-4 text-[11px] leading-snug font-sans shadow-sm"
    >
      <div className="text-center space-y-0.5 pb-2 border-b border-neutral-800">
        <div className="text-base font-extrabold tracking-tight">
          {settings?.storeName || 'Sri Murugan Stores'}
        </div>
        <div className="text-xs font-bold font-mono-num pt-0.5">
          Invoice No. : {sale.invoiceNumber}
        </div>
        <div className="text-[10px] text-neutral-800">
          {settings?.address || '116/106, UDUMALAI ROAD, DHARAPURAM'}
        </div>
        <div className="text-[10px] font-mono-num">
          GSTIN : {settings?.gstin || '33AABCS1429B1Z5'}
        </div>
        <div className="text-[10px]">
          Email : {settings?.email || 'contact@srimuruganstores.in'}
        </div>
        <div className="text-[10px] font-mono-num">
          Phone No. : {settings?.phone || '+91 98422 54321'}
        </div>
      </div>

      <div className="py-2 border-b border-neutral-800 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
        <div className="truncate">
          Name : <span className="font-semibold">{sale.customer?.fullName || 'Walk-in'}</span>
        </div>
        <div className="text-right font-mono-num">
          Date : {formatDateIN(billDt)}
        </div>
        <div className="font-mono-num">
          Mobile : {sale.customer?.phone || '-'}
        </div>
        <div className="text-right font-mono-num">
          Time : {formatTime12(billDt)}
        </div>
        <div className="col-span-2 truncate text-[9px] text-neutral-700">
          Address : {custAddr}
        </div>
      </div>

      <div className="py-1 border-b border-neutral-800">
        <table className="w-full text-[10px] border-collapse">
          <thead>
            <tr className="border-b border-neutral-800 font-bold">
              <th className="py-1 text-left w-7">S.No</th>
              <th className="py-1 text-left">Item</th>
              <th className="py-1 text-right w-10">Qty</th>
              <th className="py-1 text-right w-12">MRP</th>
              <th className="py-1 text-right w-10">Disc</th>
              <th className="py-1 text-right w-14">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, idx) => {
              const mrp = Number(it.product?.mrp || it.unitPrice || 0);
              const hsn = it.product?.hsnCode || '-';
              return (
                <tr key={it.id || idx} className="border-b border-dotted border-neutral-300 last:border-b-0">
                  <td className="py-1 align-top font-mono-num">{idx + 1}</td>
                  <td className="py-1 pr-1 align-top">
                    <div className="font-semibold leading-tight">{it.product?.name || 'Item'}</div>
                    <div className="text-[9px] text-neutral-700 font-mono-num">
                      HSN:{hsn} GST:{Number(it.taxRate || 0)}%
                    </div>
                  </td>
                  <td className="py-1 align-top text-right font-mono-num">{Number(it.quantity).toFixed(2)}</td>
                  <td className="py-1 align-top text-right font-mono-num">{mrp.toFixed(2)}</td>
                  <td className="py-1 align-top text-right font-mono-num">{Number(it.discountAmount || 0).toFixed(2)}</td>
                  <td className="py-1 align-top text-right font-mono-num font-semibold">{Number(it.totalAmount || 0).toFixed(2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="py-1.5 border-b border-neutral-800 flex justify-between items-start text-[10px]">
        <div className="font-mono-num font-semibold">QTY : {totalQty.toFixed(2)}</div>
        <div className="space-y-0.5 text-right font-mono-num">
          <div>
            Sub Total : <span className="font-semibold ml-1">{subTotalWithTax.toFixed(2)}</span>
          </div>
          <div>
            Rounded Off : <span className="ml-1">{Math.abs(roundOffVal).toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="py-2 space-y-1">
        <div className="flex justify-between items-center text-sm font-extrabold">
          <span>Total Amount :</span>
          <span className="font-mono-num text-base">INR {totalAmount.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-[10px] font-mono-num pt-0.5">
          <span>NO OF QTY : {totalQty.toFixed(2)}</span>
          <span>NO OF ITEM : {items.length}</span>
        </div>
        <div className="text-xs font-bold pt-0.5">
          You Saved Rs : <span className="font-mono-num">{totalSaved.toFixed(2)}</span>
        </div>
      </div>

      <div className="py-1.5">
        <div className="flex items-center gap-2 mb-1">
          <div className="flex-1 border-t border-neutral-800" />
          <span className="font-bold text-[10px] tracking-wider">TAX SUMMARY</span>
          <div className="flex-1 border-t border-neutral-800" />
        </div>
        <table className="w-full text-[10px] font-mono-num border-collapse">
          <thead>
            <tr className="border-b border-neutral-800">
              <th className="py-0.5 text-left">HSN/SAC</th>
              <th className="py-0.5 text-center">Tax %</th>
              <th className="py-0.5 text-right">Taxable</th>
              <th className="py-0.5 text-right">TAX Amt</th>
            </tr>
          </thead>
          <tbody>
            {taxRows.map((tr, i) => (
              <tr key={i} className="border-b border-neutral-300 last:border-b-0">
                <td className="py-1 text-left">{tr.hsn}</td>
                <td className="py-1 text-center">{tr.rate}%</td>
                <td className="py-1 text-right">{tr.taxable.toFixed(2)}</td>
                <td className="py-1 text-right">{tr.tax.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="py-1.5 border-y border-neutral-800 text-[9px] text-neutral-800">
        T&amp;C: NO CASH REFUND. SUBJECT TO DHARAPURAM JURISDICTION. · Printed {formatDateIN(printDt)}
      </div>

      <div className="pt-2 text-center space-y-1">
        <div className="text-xs font-bold italic">Thank you for shopping with us</div>
        <div className="text-xs font-bold font-mono-num">
          For Home Delivery: {settings?.phone || '+91 98422 54321'}
        </div>
        <div className="flex items-center gap-2 pt-1 text-[10px] italic text-neutral-700">
          <div className="flex-1 border-t border-neutral-400" />
          <span>Shop Smart... Live Better...</span>
          <div className="flex-1 border-t border-neutral-400" />
        </div>
      </div>
    </div>
  );
}
