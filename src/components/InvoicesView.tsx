import React, { useState } from 'react';
import {
  Search,
  Printer,
  Trash2,
  Receipt,
  Eye,
  Edit3,
  X,
} from 'lucide-react';
import {
  SalesInvoice,
  InvoiceItem,
  OrderStatus,
  PaymentMethod,
  Product,
  StoreSettings,
} from '../types';

interface InvoicesViewProps {
  invoices: SalesInvoice[];
  products?: Product[];
  settings: StoreSettings;
  onSelectInvoice: (invoice: SalesInvoice) => void;
  onUpdateStatus: (invoiceId: string, status: OrderStatus, collectBalance: boolean) => void;
  onUpdateInvoice?: (invoice: SalesInvoice) => void;
  onDeleteInvoice?: (invoiceId: string) => void;
}

const formatItemDisplayName = (rawName: string): string => {
  if (!rawName) return '-';
  return rawName.replace(/^Rx Lab Order\s*-\s*/i, '').trim() || rawName;
};

const formatInvoiceDateTime = (raw: string): string => {
  if (!raw) return '-';
  const trimmed = raw.trim();
  if (/^\d{2}\/\d{2}\/\d{4}/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return parsed.toLocaleString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }
  return trimmed.replace(/\s*GMT.*$/, '').trim();
};

const isLabOrderInvoice = (inv: SalesInvoice): boolean => {
  return Boolean(
    inv.prescription ||
      inv.orderStatus === 'Lab Fitting' ||
      inv.items.some(
        (i) =>
          i.sku === 'RX-LAB' ||
          i.productId === 'rx-lab-lens' ||
          i.name.toLowerCase().includes('rx lab order')
      )
  );
};

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  invoices,
  products = [],
  settings,
  onSelectInvoice,
  onUpdateInvoice,
  onDeleteInvoice,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'All'>('All');
  const [viewingInvoice, setViewingInvoice] = useState<SalesInvoice | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<SalesInvoice | null>(null);

  // Edit invoice form state
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editCustomerPhone, setEditCustomerPhone] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('Cash');
  const [editOrderStatus, setEditOrderStatus] = useState<OrderStatus>('Completed');
  const [editItems, setEditItems] = useState<InvoiceItem[]>([]);
  const [editGstAmount, setEditGstAmount] = useState('');
  const [editDiscount, setEditDiscount] = useState('');
  const [editAmountPaid, setEditAmountPaid] = useState('');

  const openEditModal = (inv: SalesInvoice) => {
    setEditingInvoice(inv);
    setEditCustomerName(inv.customerName);
    setEditCustomerPhone(inv.customerPhone.replace(/\D/g, '').slice(-10));
    setEditPaymentMethod(inv.paymentMethod || 'Cash');
    setEditOrderStatus(inv.orderStatus);
    setEditItems(inv.items.map((it) => ({ ...it })));
    setEditGstAmount(String((inv.cgstAmount || 0) + (inv.sgstAmount || 0)));
    setEditDiscount(String(inv.totalDiscount || 0));
    setEditAmountPaid(String(inv.amountPaid ?? inv.grandTotal));
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoice || !onUpdateInvoice) return;

    const cleanDigits = editCustomerPhone.replace(/\D/g, '').slice(0, 10);
    const formattedPhone =
      cleanDigits.length === 10
        ? `+91 ${cleanDigits}`
        : editingInvoice.customerPhone;

    const normalizedItems: InvoiceItem[] = editItems.map((it) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const lineTotal = Math.max(0, Number(it.lineTotal) || 0);
      const unitPrice = qty > 0 ? Math.round((lineTotal - (it.lensUpgradePrice || 0) * qty + (it.discount || 0)) / qty) : it.unitPrice;
      return {
        ...it,
        name: it.name.trim() || 'Optical Item',
        quantity: qty,
        unitPrice: Math.max(0, unitPrice),
        lineTotal,
      };
    });

    const recalculatedSubtotal = normalizedItems.reduce((s, it) => s + (it.lineTotal || 0), 0);
    const totalGst = Math.max(0, Math.round(Number(editGstAmount) || 0));
    const cgst = Math.round(totalGst / 2);
    const sgst = totalGst - cgst;
    const parsedDiscount = Math.max(0, Number(editDiscount) || 0);
    const recalculatedGrandTotal = Math.max(
      0,
      Math.round(recalculatedSubtotal + totalGst - parsedDiscount)
    );
    const parsedPaid = Math.min(
      recalculatedGrandTotal,
      Math.max(0, Number(editAmountPaid) || 0)
    );
    const recalculatedBalance = Math.max(0, recalculatedGrandTotal - parsedPaid);

    const updated: SalesInvoice = {
      ...editingInvoice,
      customerName: editCustomerName.trim() || editingInvoice.customerName,
      customerPhone: formattedPhone,
      paymentMethod: editPaymentMethod,
      orderStatus: editOrderStatus,
      items: normalizedItems,
      subtotal: recalculatedSubtotal,
      cgstAmount: cgst,
      sgstAmount: sgst,
      totalDiscount: parsedDiscount,
      grandTotal: recalculatedGrandTotal,
      amountPaid: parsedPaid,
      balanceDue: recalculatedBalance,
    };

    onUpdateInvoice(updated);
    setEditingInvoice(null);
  };

  const filteredInvoices = invoices.filter((inv) => {
    const matchesStatus = statusFilter === 'All' || inv.orderStatus === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      inv.invoiceNumber.toLowerCase().includes(q) ||
      inv.customerName.toLowerCase().includes(q) ||
      inv.customerPhone.toLowerCase().includes(q) ||
      inv.items.some((i) => i.name.toLowerCase().includes(q));
    return matchesStatus && matchesQuery;
  });

  const fmt = (val: number) =>
    `${settings.currencySymbol}${(val || 0).toLocaleString('en-IN', {
      maximumFractionDigits: 0,
    })}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sales Invoices &amp; Optical Lab Orders
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            View GST tax invoices, print receipts, and settle advance balances upon eyewear handover
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice number (1001, 1002...), customer name, phone, or frame..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', 'Completed', 'Lab Fitting', 'Ready for Pickup'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/70">
                <th className="py-3.5 px-4">Invoice No / Date</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Eyewear &amp; Rx Details</th>
                <th className="py-3.5 px-4">Payment Mode</th>
                <th className="py-3.5 px-4 text-right">Grand Total</th>
                <th className="py-3.5 px-4">Order Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-400 text-xs">
                    <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    No sales invoices recorded yet. Completed POS bills and Eye Test orders will be listed here.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const labOrder = isLabOrderInvoice(inv);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-semibold text-slate-900">
                          {inv.invoiceNumber}
                        </div>
                        <div className="text-xs font-mono text-slate-500 mt-0.5 whitespace-nowrap">
                          {formatInvoiceDateTime(inv.createdAt)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900">{inv.customerName}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="text-slate-900 font-medium">
                          {inv.items
                            .map((i) => `${formatItemDisplayName(i.name)} (×${i.quantity})`)
                            .join(', ')}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {labOrder ? 'Lab Order' : 'Retail Counter Sale'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs">
                        <span className="inline-block font-medium text-slate-800 bg-slate-100 px-2.5 py-1 rounded-md whitespace-nowrap">
                          {inv.paymentMethod}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono">
                        <div className="font-bold text-slate-900">{fmt(inv.grandTotal)}</div>
                        {inv.totalDiscount > 0 && (
                          <div className="text-[11px] font-semibold text-emerald-700 mt-0.5 whitespace-nowrap">
                            Staff Disc: -{fmt(inv.totalDiscount)}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-medium ${
                            inv.orderStatus === 'Completed'
                              ? 'text-emerald-700'
                              : inv.orderStatus === 'Ready for Pickup'
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-700'
                          }`}
                        >
                          {inv.orderStatus}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingInvoice(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="View Full Invoice Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Edit Invoice"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectInvoice(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Print Tax Invoice"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {onDeleteInvoice && (
                            <button
                              type="button"
                              onClick={() => onDeleteInvoice(inv.id)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete Invoice"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Full Invoice Details Modal */}
      {viewingInvoice && (() => {
        const totalGst =
          (viewingInvoice.cgstAmount || 0) + (viewingInvoice.sgstAmount || 0);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden shadow-xl my-2 sm:my-8 max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between px-5 py-4 bg-slate-900 text-white shrink-0">
                <div className="flex items-center gap-2.5">
                  <Receipt className="w-5 h-5 text-amber-400" />
                  <div>
                    <h2 className="text-base font-semibold">
                      Invoice Details · #{viewingInvoice.invoiceNumber}
                    </h2>
                    <p className="text-[11px] text-slate-400 font-mono">
                      {formatInvoiceDateTime(viewingInvoice.createdAt)} · {viewingInvoice.orderStatus}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingInvoice(null)}
                  className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-4 overflow-y-auto bg-slate-50/40">
                {/* Customer Info Card */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                      Customer Details
                    </span>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {viewingInvoice.customerName}
                    </div>
                    <div className="text-xs font-mono text-slate-600 mt-0.5">
                      Mobile: {viewingInvoice.customerPhone}
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                      Payment Mode
                    </span>
                    <span className="inline-block mt-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200">
                      {viewingInvoice.paymentMethod}
                    </span>
                  </div>
                </div>

                {/* Products & Pricing Breakdown Card */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Products &amp; Amount Summary ({viewingInvoice.items.length})
                  </h3>

                  <div className="space-y-2">
                    {viewingInvoice.items.map((item, idx) => (
                      <div
                        key={`${item.productId}-${idx}`}
                        className="rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {formatItemDisplayName(item.name)}
                          </div>
                          <div className="text-xs font-mono text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                            <span>SKU: {item.sku}</span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-semibold">
                              Qty: {item.quantity}
                            </span>
                            {item.lensUpgradeLabel && (
                              <span className="font-sans">· {item.lensUpgradeLabel}</span>
                            )}
                          </div>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <div className="text-sm font-bold text-slate-900">
                            {fmt(item.lineTotal)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            GST: {item.gstRate}%
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Financial Details */}
                  <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Subtotal Amount:</span>
                      <span className="font-mono font-medium text-slate-900">
                        {fmt(viewingInvoice.subtotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Staff Discount:</span>
                      <span className="font-mono font-medium text-emerald-700">
                        {viewingInvoice.totalDiscount > 0
                          ? `-${fmt(viewingInvoice.totalDiscount)}`
                          : fmt(0)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-blue-600">
                      <span>GST Amount (CGST + SGST):</span>
                      <span className="font-mono font-semibold">{fmt(totalGst)}</span>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm font-bold text-slate-900">
                      <span>Grand Total Amount:</span>
                      <span className="font-mono text-base">{fmt(viewingInvoice.grandTotal)}</span>
                    </div>

                    <div className="flex items-center justify-between pt-1 text-emerald-700 font-semibold">
                      <span>Advance / Amount Paid:</span>
                      <span className="font-mono font-bold">{fmt(viewingInvoice.amountPaid)}</span>
                    </div>
                    <div className="flex items-center justify-between text-rose-600 font-semibold">
                      <span>Balance Amount:</span>
                      <span className="font-mono font-bold">{fmt(viewingInvoice.balanceDue)}</span>
                    </div>
                  </div>
                </div>

                {/* Prescription Summary if available */}
                {viewingInvoice.prescription && (
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">
                        Optical Prescription · {viewingInvoice.prescription.lensType}
                      </span>
                      <span className="font-mono text-slate-500">
                        PD: {viewingInvoice.prescription.pd} mm
                      </span>
                    </div>
                    <table className="w-full text-xs font-mono border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1 text-left font-sans">Eye</th>
                          <th className="py-1 text-right">SPH</th>
                          <th className="py-1 text-right">CYL</th>
                          <th className="py-1 text-right">AXIS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="py-1.5 font-sans font-medium text-slate-800">OD (Right)</td>
                          <td className="py-1.5 text-right">{viewingInvoice.prescription.rightEye.sph}</td>
                          <td className="py-1.5 text-right">{viewingInvoice.prescription.rightEye.cyl}</td>
                          <td className="py-1.5 text-right">{viewingInvoice.prescription.rightEye.axis}°</td>
                        </tr>
                        <tr>
                          <td className="py-1.5 font-sans font-medium text-slate-800">OS (Left)</td>
                          <td className="py-1.5 text-right">{viewingInvoice.prescription.leftEye.sph}</td>
                          <td className="py-1.5 text-right">{viewingInvoice.prescription.leftEye.cyl}</td>
                          <td className="py-1.5 text-right">{viewingInvoice.prescription.leftEye.axis}°</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const inv = viewingInvoice;
                      setViewingInvoice(null);
                      openEditModal(inv);
                    }}
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Edit Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const inv = viewingInvoice;
                      setViewingInvoice(null);
                      onSelectInvoice(inv);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-500 text-slate-950 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Tax Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewingInvoice(null)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Edit Invoice Modal */}
      {editingInvoice && (() => {
        const previewSubtotal = editItems.reduce((s, it) => s + (Number(it.lineTotal) || 0), 0);
        const totalGst = Math.max(0, Math.round(Number(editGstAmount) || 0));
        const parsedDiscount = Math.max(0, Number(editDiscount) || 0);
        const previewGrandTotal = Math.max(
          0,
          Math.round(previewSubtotal + totalGst - parsedDiscount)
        );
        const parsedPaid = Math.min(
          previewGrandTotal,
          Math.max(0, Number(editAmountPaid) || 0)
        );
        const previewBalance = Math.max(0, previewGrandTotal - parsedPaid);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden shadow-xl my-4 max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between px-5 py-4 bg-slate-900 text-white shrink-0">
                <div className="flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-amber-400" />
                  <h2 className="text-base font-semibold">
                    Edit Invoice · #{editingInvoice.invoiceNumber}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingInvoice(null)}
                  className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
                {/* Customer Name & Mobile Number */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Customer Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editCustomerName}
                      onChange={(e) => setEditCustomerName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile Number (10 Digits)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500 font-semibold select-none">
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={editCustomerPhone}
                        onChange={(e) =>
                          setEditCustomerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                        }
                        className="w-full pl-11 pr-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>
                </div>

                {/* Product Name (Static), Qty (Adjustable) & Amount (Static) */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Products &amp; Line Amounts ({editItems.length})
                  </div>
                  <div className="space-y-2">
                    {editItems.map((item, idx) => {
                      const updateItemQty = (nextQtyVal: number) => {
                        const safeQty = Math.max(1, nextQtyVal);
                        const perUnitAmount =
                          item.quantity > 0
                            ? item.lineTotal / item.quantity
                            : item.unitPrice + (item.lensUpgradePrice || 0);
                        const next = [...editItems];
                        next[idx] = {
                          ...next[idx],
                          quantity: safeQty,
                          lineTotal: Math.round(perUnitAmount * safeQty),
                        };
                        setEditItems(next);
                      };

                      const displayName = formatItemDisplayName(item.name);

                      return (
                        <div
                          key={`${item.productId}-${idx}`}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-white p-2.5 rounded-lg border border-slate-200 items-end"
                        >
                          <div className="sm:col-span-6">
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Product Name
                            </label>
                            <div
                              className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100/80 border border-slate-200 rounded-md truncate select-none"
                              title={displayName}
                            >
                              {displayName}
                            </div>
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Qty
                            </label>
                            <div className="flex items-center border border-slate-200 rounded-md bg-slate-50 overflow-hidden">
                              <button
                                type="button"
                                onClick={() => updateItemQty(item.quantity - 1)}
                                className="px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={1}
                                value={item.quantity}
                                onChange={(e) => updateItemQty(Number(e.target.value) || 1)}
                                className="w-full py-1.5 text-xs font-mono font-semibold text-center bg-white focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => updateItemQty(item.quantity + 1)}
                                className="px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Amount ({settings.currencySymbol})
                            </label>
                            <div className="w-full px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 bg-slate-100/80 border border-slate-200 rounded-md text-right">
                              {fmt(item.lineTotal)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Payment Mode & Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Payment Mode
                    </label>
                    <select
                      value={editPaymentMethod}
                      onChange={(e) =>
                        setEditPaymentMethod(e.target.value as PaymentMethod)
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    >
                      <option value="Cash">Cash Counter</option>
                      <option value="UPI / QR">UPI</option>
                      <option value="Card">Credit</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Order Status
                    </label>
                    <select
                      value={editOrderStatus}
                      onChange={(e) =>
                        setEditOrderStatus(e.target.value as OrderStatus)
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    >
                      <option value="Completed">Completed</option>
                      <option value="Lab Fitting">Lab Fitting</option>
                      <option value="Ready for Pickup">Ready for Pickup</option>
                    </select>
                  </div>
                </div>

                {/* GST, Staff Discount & Advance Paid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      GST Amount ({settings.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editGstAmount}
                      onChange={(e) => setEditGstAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Staff Discount ({settings.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editDiscount}
                      onChange={(e) => setEditDiscount(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Advance / Paid ({settings.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={previewGrandTotal}
                      value={editAmountPaid}
                      onChange={(e) => setEditAmountPaid(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal Amount:</span>
                    <span className="font-mono font-medium text-slate-900">
                      {fmt(previewSubtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Updated Grand Total:</span>
                    <span className="font-mono font-bold text-slate-900">
                      {fmt(previewGrandTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-rose-600 font-semibold">
                    <span>Remaining Balance:</span>
                    <span className="font-mono font-bold">{fmt(previewBalance)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setEditingInvoice(null)}
                    className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Save Invoice Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
