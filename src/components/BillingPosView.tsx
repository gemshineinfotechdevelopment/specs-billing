import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  UserPlus,
  Eye,
  Check,
  Receipt,
  RotateCcw,
  Glasses,
} from 'lucide-react';
import {
  Product,
  Customer,
  CartItem,
  EyewearCategory,
  OpticalPrescription,
  PaymentMethod,
  OrderStatus,
  SalesInvoice,
  StoreSettings,
} from '../types';

interface BillingPosViewProps {
  products: Product[];
  customers: Customer[];
  invoices?: SalesInvoice[];
  settings: StoreSettings;
  initialCategory?: EyewearCategory | 'All';
  preselectCategoryNonce?: number;
  preselectedCustomerId?: string | null;
  preselectCustomerNonce?: number;
  onCompleteSale: (
    invoice: Omit<SalesInvoice, 'id' | 'invoiceNumber' | 'createdAt'>,
    newCustomer?: Omit<Customer, 'id' | 'totalSpent' | 'ordersCount' | 'lastVisit'>
  ) => void;
  onNavigateToProducts?: () => void;
}

const LENS_UPGRADE_OPTIONS = [
  { label: 'Standard Included Lens', price: 0 },
  { label: 'Zero-Power Blue Cut 420nm', price: 600 },
  { label: 'Single Vision Anti-Glare + UV', price: 1400 },
  { label: 'Photochromic Day/Night Transition', price: 2200 },
  { label: 'Digital Progressive High-Index 1.67', price: 3200 },
];

const DEFAULT_RX: OpticalPrescription = {
  rightEye: { sph: '-1.00', cyl: '-0.25', axis: '180', add: '+0.00' },
  leftEye: { sph: '-1.25', cyl: '-0.25', axis: '175', add: '+0.00' },
  pd: '63',
  lensType: 'Single Vision Anti-Glare',
  notes: '',
  recordedAt: new Date().toISOString().slice(0, 10),
};

const hasProductEyePower = (product: Product): boolean => {
  if (product.category !== 'Power Glasses') return false;
  const r = product.rightEyePower;
  const l = product.leftEyePower;
  return Boolean(
    (r && (r.sph?.trim() || r.cyl?.trim() || r.axis?.trim() || r.add?.trim())) ||
      (l && (l.sph?.trim() || l.cyl?.trim() || l.axis?.trim() || l.add?.trim()))
  );
};

export const BillingPosView: React.FC<BillingPosViewProps> = ({
  products,
  customers,
  invoices,
  settings,
  initialCategory = 'All',
  preselectCategoryNonce = 0,
  preselectedCustomerId,
  preselectCustomerNonce = 0,
  onCompleteSale,
  onNavigateToProducts,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<EyewearCategory | 'All'>(
    initialCategory
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);

  // Customer selection & inputs (empty by default unless loaded from Customers & Rx)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    preselectedCustomerId || ''
  );
  const initialCustomer = preselectedCustomerId
    ? customers.find((c) => c.id === preselectedCustomerId)
    : undefined;
  const [customerNameInput, setCustomerNameInput] = useState<string>(initialCustomer?.name || '');
  const [customerPhoneInput, setCustomerPhoneInput] = useState<string>(
    initialCustomer ? initialCustomer.phone.replace(/\D/g, '').slice(-10) : ''
  );

  // Optical Prescription (Rx) toggle & values
  const [attachRx, setAttachRx] = useState<boolean>(Boolean(initialCustomer?.prescription));
  const [rxData, setRxData] = useState<OpticalPrescription>(
    initialCustomer?.prescription || DEFAULT_RX
  );

  // Payment & Calculations
  const [extraBillDiscount, setExtraBillDiscount] = useState<number>(0);
  const [customGstRate, setCustomGstRate] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [advancePaidInput, setAdvancePaidInput] = useState<string>('');
  const [staffName, setStaffName] = useState<string>('Suresh K.');
  const [activeTab, setActiveTab] = useState<'catalog' | 'bill'>(
    preselectedCustomerId ? 'bill' : 'catalog'
  );
  const [billProductQuery, setBillProductQuery] = useState('');
  const [isBillProductDropdownOpen, setIsBillProductDropdownOpen] = useState(false);
  const billDropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (billDropdownRef.current && !billDropdownRef.current.contains(e.target as Node)) {
        setIsBillProductDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const billMatchingProducts = useMemo(() => {
    const q = billProductQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, billProductQuery]);

  // Check for any loaded Eye Test Order (with 'Lab Fitting' status)
  const loadedEyeOrder = useMemo(() => {
    if (!selectedCustomerId || !invoices) return null;
    return (
      invoices.find(
        (i) => i.customerId === selectedCustomerId && i.orderStatus === 'Lab Fitting'
      ) || null
    );
  }, [selectedCustomerId, invoices]);

  // Sync Rx and customer inputs when customer switches
  const handleSelectCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const found = customers.find((c) => c.id === custId);
    const cartHasPowerData = cart.some((item) => hasProductEyePower(item.product));
    if (found) {
      setCustomerNameInput(found.name);
      setCustomerPhoneInput(found.phone.replace(/\D/g, '').slice(-10));
      if (found.prescription) {
        setRxData(found.prescription);
        setAttachRx(true);
      } else if (!cartHasPowerData) {
        setAttachRx(false);
        setRxData(DEFAULT_RX);
      }
    } else {
      setCustomerNameInput('');
      setCustomerPhoneInput('');
      if (!cartHasPowerData) {
        setAttachRx(false);
        setRxData(DEFAULT_RX);
      }
    }
  };

  // Sync category filter only when user clicks a top-bar or dashboard category shortcut
  React.useEffect(() => {
    if (preselectCategoryNonce > 0) {
      setSelectedCategory(initialCategory);
      setActiveTab('catalog');
    }
  }, [preselectCategoryNonce, initialCategory]);

  // When "Load into Billing POS" is clicked (preselectCustomerNonce increments),
  // automatically populate customer details, switch to Counter Bill tab, and load the order
  const lastLoadedNonceRef = React.useRef<number>(0);
  React.useEffect(() => {
    if (preselectedCustomerId && preselectCustomerNonce > lastLoadedNonceRef.current) {
      lastLoadedNonceRef.current = preselectCustomerNonce;
      setSelectedCustomerId(preselectedCustomerId);
      setActiveTab('bill');
      const found = customers.find((c) => c.id === preselectedCustomerId);
      if (found) {
        setCustomerNameInput(found.name);
        setCustomerPhoneInput(found.phone.replace(/\D/g, '').slice(-10));
        if (found.prescription) {
          setRxData(found.prescription);
          setAttachRx(true);
        }
      }
      const pendingInv = invoices?.find(
        (i) => i.customerId === preselectedCustomerId && i.orderStatus === 'Lab Fitting'
      );
      if (pendingInv && pendingInv.items && pendingInv.items.length > 0) {
        const isLegacyGstSplitLab =
          pendingInv.staffName === 'Optometrist / Lab' &&
          (pendingInv.cgstAmount || 0) + (pendingInv.sgstAmount || 0) > 0 &&
          pendingInv.subtotal < pendingInv.grandTotal;
        const orderCartItems: CartItem[] = pendingInv.items.map((item) => {
          const effectiveUnitPrice =
            pendingInv.items.length === 1 &&
            item.productId === 'rx-lab-lens' &&
            isLegacyGstSplitLab
              ? pendingInv.grandTotal / (item.quantity || 1)
              : item.unitPrice;
          return {
            product: {
              id: item.productId,
              sku: item.sku,
              name: item.name,
              brand: 'Rx Order',
              category: 'Power Glasses',
              frameMaterial: 'Alloy',
              frameShape: 'Standard',
              lensFeature: item.lensUpgradeLabel || 'Power Lens',
              price: effectiveUnitPrice,
              costPrice: 0,
              gstRate: 0,
              stock: 99,
              reorderLevel: 5,
              hsnCode: item.hsnCode || '90031100',
            },
            quantity: item.quantity,
            lensUpgradeLabel: item.lensUpgradeLabel || 'Standard Included Lens',
            lensUpgradePrice: item.lensUpgradePrice || 0,
            itemDiscount: item.discount || 0,
          };
        });
        setCart(orderCartItems);
        setExtraBillDiscount(pendingInv.totalDiscount || 0);
        if (!isLegacyGstSplitLab && pendingInv.subtotal > 0) {
          const taxAmt = (pendingInv.cgstAmount || 0) + (pendingInv.sgstAmount || 0);
          setCustomGstRate(taxAmt > 0 ? Math.round((taxAmt * 100) / pendingInv.subtotal) : 0);
        }
        if (pendingInv.amountPaid !== undefined) {
          setAdvancePaidInput(String(pendingInv.amountPaid));
        }
      }
    }
  }, [preselectedCustomerId, preselectCustomerNonce, customers, invoices]);

  const handleClearBill = () => {
    setCart([]);
    setExtraBillDiscount(0);
    setAdvancePaidInput('');
    setCustomerNameInput('');
    setCustomerPhoneInput('');
    setSelectedCustomerId('');
    setAttachRx(false);
    setRxData(DEFAULT_RX);
  };

  // Products available in Billing POS directly from Catalog
  const posProducts = useMemo(() => products, [products]);

  const filteredProducts = useMemo(() => {
    return posProducts.filter((p) => {
      const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.lensFeature.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [posProducts, selectedCategory, searchQuery]);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const existingIndex = prev.findIndex((item) => item.product.id === product.id);
      if (existingIndex > -1) {
        const currentQty = prev[existingIndex].quantity;
        if (currentQty >= product.stock) return prev;
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: currentQty + 1,
        };
        return updated;
      }
      const defaultLens =
        product.category === 'Power Glasses'
          ? LENS_UPGRADE_OPTIONS[2]
          : LENS_UPGRADE_OPTIONS[0];
      return [
        ...prev,
        {
          product,
          quantity: 1,
          lensUpgradeLabel: defaultLens.label,
          lensUpgradePrice: defaultLens.price,
          itemDiscount: 0,
        },
      ];
    });

    if (hasProductEyePower(product)) {
      setRxData((prev) => ({
        ...prev,
        rightEye: {
          sph: product.rightEyePower?.sph || '0.00',
          cyl: product.rightEyePower?.cyl || '0.00',
          axis: product.rightEyePower?.axis || '0',
          add: '',
        },
        leftEye: {
          sph: product.leftEyePower?.sph || '0.00',
          cyl: product.leftEyePower?.cyl || '0.00',
          axis: product.leftEyePower?.axis || '0',
          add: '',
        },
      }));
      setAttachRx(true);
    }
  };

  const syncRxAfterCartChange = (nextCart: CartItem[]) => {
    const hasPowerInCart = nextCart.some((item) => hasProductEyePower(item.product));
    const hasCustomerRx = Boolean(
      selectedCustomerId && customers.find((c) => c.id === selectedCustomerId)?.prescription
    );
    if (!hasPowerInCart && !hasCustomerRx) {
      setAttachRx(false);
    }
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) => {
      const next = prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.product.stock) return item;
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean) as CartItem[];
      syncRxAfterCartChange(next);
      return next;
    });
  };

  const updateCartLens = (productId: string, lensLabel: string) => {
    const foundLens =
      LENS_UPGRADE_OPTIONS.find((o) => o.label === lensLabel) || LENS_UPGRADE_OPTIONS[0];
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? {
              ...item,
              lensUpgradeLabel: foundLens.label,
              lensUpgradePrice: foundLens.price,
            }
          : item
      )
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => {
      const next = prev.filter((item) => item.product.id !== productId);
      syncRxAfterCartChange(next);
      return next;
    });
  };

  // Financial Calculations
  const calculations = useMemo(() => {
    let subtotal = 0;
    let itemLevelDiscounts = 0;

    cart.forEach((item) => {
      if (!item || !item.product) return;
      const unitCombined = item.product.price + item.lensUpgradePrice;
      const grossLine = unitCombined * item.quantity;
      subtotal += grossLine;
      itemLevelDiscounts += item.itemDiscount;
    });

    subtotal = Math.round(subtotal);
    const taxableAmount = Math.max(0, subtotal - itemLevelDiscounts);
    const totalGst = Math.round((taxableAmount * customGstRate) / 100);
    const cgst = Math.round(totalGst / 2);
    const sgst = totalGst - cgst;

    const totalDiscount = itemLevelDiscounts + extraBillDiscount;
    const netBeforeStaffDiscount = taxableAmount + totalGst;
    const grandTotal = Math.max(0, Math.round(netBeforeStaffDiscount - extraBillDiscount));

    return {
      subtotal,
      itemLevelDiscounts,
      extraBillDiscount,
      totalDiscount,
      totalGst,
      cgst,
      sgst,
      grandTotal,
    };
  }, [cart, extraBillDiscount, customGstRate]);

  const parsedAdvance = !loadedEyeOrder
    ? calculations.grandTotal
    : advancePaidInput.trim() === ''
    ? calculations.grandTotal
    : Math.min(calculations.grandTotal, Math.max(0, Number(advancePaidInput) || 0));

  const balanceDue = loadedEyeOrder ? Math.max(0, calculations.grandTotal - parsedAdvance) : 0;

  const fmt = (val: number) =>
    `${settings.currencySymbol}${val.toLocaleString('en-IN', {
      maximumFractionDigits: 0,
    })}`;

  const handleCheckout = () => {
    if (cart.length === 0) return;

    const customerName = customerNameInput.trim() || 'Walk-In Customer';
    const cleanDigits = customerPhoneInput.replace(/\D/g, '').slice(0, 10);
    const customerPhone = cleanDigits ? `+91 ${cleanDigits}` : '+91 90000 00000';

    const isExistingCust = Boolean(
      selectedCustomerId && customers.some((c) => c.id === selectedCustomerId)
    );
    const finalCustId = isExistingCust ? selectedCustomerId : `cust-${Date.now()}`;

    onCompleteSale(
      {
        customerId: finalCustId,
        customerName,
        customerPhone,
        items: cart.map((c) => ({
          productId: c.product.id,
          sku: c.product.sku,
          name: c.product.name,
          category: c.product.category,
          hsnCode: c.product.hsnCode,
          quantity: c.quantity,
          unitPrice: c.product.price,
          lensUpgradeLabel: c.lensUpgradeLabel,
          lensUpgradePrice: c.lensUpgradePrice,
          discount: c.itemDiscount,
          gstRate: customGstRate,
          lineTotal:
            (c.product.price + c.lensUpgradePrice) * c.quantity - c.itemDiscount,
        })),
        prescription: attachRx ? rxData : undefined,
        subtotal: calculations.subtotal,
        totalDiscount: calculations.totalDiscount,
        cgstAmount: calculations.cgst,
        sgstAmount: calculations.sgst,
        grandTotal: calculations.grandTotal,
        amountPaid: parsedAdvance,
        balanceDue,
        paymentMethod,
        orderStatus: 'Completed',
        deliveryDate: undefined,
        staffName,
      },
      !isExistingCust && customerNameInput.trim()
        ? {
            name: customerName,
            phone: customerPhone,
            email: '',
            prescription: attachRx ? rxData : undefined,
          }
        : undefined
    );

    // Clear cart & fields after billing
    setCart([]);
    setExtraBillDiscount(0);
    setAdvancePaidInput('');
    setCustomerNameInput('');
    setCustomerPhoneInput('');
    setSelectedCustomerId('');
    setAttachRx(false);
    setRxData(DEFAULT_RX);
  };

  const categories: (EyewearCategory | 'All')[] = [
    'All',
    'Sunglasses',
    'Cooling Glasses',
    'Power Glasses',
    'Lenses & Care',
  ];

  const totalCartCount = cart.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="space-y-4">
      {/* Top Tab Bar: Product Catalog vs Counter Bill */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2 p-1.5 bg-slate-200/90 rounded-xl text-xs sm:text-sm font-semibold select-none shadow-xs w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`flex-1 sm:flex-none py-2 px-4 text-center rounded-lg transition-all cursor-pointer flex items-center justify-center gap-2 ${
              activeTab === 'catalog'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Glasses className="w-4 h-4" />
            <span>Product Catalog ({filteredProducts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bill')}
            className={`flex-1 sm:flex-none py-2 px-4 text-center rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'bill'
                ? 'bg-slate-900 text-white shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Counter Bill ({totalCartCount})</span>
            {cart.length > 0 && (
              <span className="font-mono text-amber-400 font-bold">· {fmt(calculations.grandTotal)}</span>
            )}
          </button>
        </div>

        {activeTab === 'catalog' && cart.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveTab('bill')}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer self-start sm:self-auto shrink-0 shadow-xs"
          >
            <span>Proceed to Counter Bill ({totalCartCount} items)</span>
            <span className="font-mono text-amber-400 font-bold">· {fmt(calculations.grandTotal)}</span>
            <span>→</span>
          </button>
        )}
      </div>

      {/* Tab 1: Product Catalog View */}
      {activeTab === 'catalog' && (
        <div className="space-y-4 w-full">
        {/* Search & Category Segmented Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Scan barcode, SKU (e.g. SUN-AV-901), frame brand, or lens feature..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white transition-colors"
            />
          </div>

          {/* Interactive Filter Controls */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'All' ? 'All Eyewear' : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Tablet-Friendly Eyewear Grid */}
        {posProducts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <Glasses className="w-6 h-6 stroke-[1.5]" />
            </div>
            <p className="text-base font-semibold text-slate-800">
              No Products in Catalog
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Only products added in the Product page appear in Billing POS. Please add eyewear models from the Product Catalog.
            </p>
            {onNavigateToProducts && (
              <button
                type="button"
                onClick={onNavigateToProducts}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Go to Product Page to Add
              </button>
            )}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
            <p className="text-base font-semibold text-slate-800">
              No matching optical products found
            </p>
            <p className="text-xs text-slate-500">
              Try clearing the search filter or switching eyewear categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
              }}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 bg-slate-50/80">
                    <th className="py-2.5 sm:py-3 px-3 sm:px-4">Product</th>
                    <th className="hidden sm:table-cell py-2.5 sm:py-3 px-3 sm:px-4">Category & Specs</th>
                    <th className="hidden md:table-cell py-2.5 sm:py-3 px-3 sm:px-4 font-mono">HSN / GST</th>
                    <th className="py-2.5 sm:py-3 px-2 sm:px-4 text-right">Price</th>
                    <th className="py-2.5 sm:py-3 px-2 sm:px-4 text-center">Stock</th>
                    <th className="py-2.5 sm:py-3 px-3 sm:px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredProducts.map((product) => {
                    const inCartQty =
                      cart.find((c) => c.product.id === product.id)?.quantity || 0;
                    const isOutOfStock = product.stock <= 0;
                    const isLowStock = product.stock > 0 && product.stock <= product.reorderLevel;

                    return (
                      <tr
                        key={product.id}
                        onClick={() => !isOutOfStock && addToCart(product)}
                        className={`transition-colors select-none ${
                          isOutOfStock
                            ? 'opacity-60 bg-slate-50/50 cursor-not-allowed'
                            : inCartQty > 0
                            ? 'bg-amber-50/60 hover:bg-amber-100/70 cursor-pointer'
                            : 'hover:bg-slate-50/80 cursor-pointer'
                        }`}
                      >
                        {/* 1. Product Name, SKU & Brand */}
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 line-clamp-1">
                            {product.name}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono mt-0.5">
                            <span className="font-semibold text-slate-700">{product.sku}</span>
                            <span>·</span>
                            <span className="font-sans text-slate-600">{product.brand}</span>
                          </div>
                        </td>

                        {/* 2. Category & Specifications */}
                        <td className="hidden sm:table-cell py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 uppercase tracking-wider">
                              {product.category}
                            </span>
                            {product.category === 'Power Glasses' && (product.rightEyePower || product.leftEyePower) && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-amber-100 text-amber-900 border border-amber-300">
                                R: {product.rightEyePower?.sph || '0'} | L: {product.leftEyePower?.sph || '0'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600 mt-1 truncate max-w-[220px]" title={`${product.frameShape} · ${product.frameMaterial}`}>
                            {product.frameShape} · {product.frameMaterial}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[220px]" title={product.lensFeature}>
                            {product.lensFeature}
                          </div>
                        </td>

                        {/* 3. HSN & GST */}
                        <td className="hidden md:table-cell py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                          <div>{product.hsnCode}</div>
                          <div className="text-[11px] text-slate-400">{product.gstRate}% GST</div>
                        </td>

                        {/* 4. Unit Price */}
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {fmt(product.price)}
                        </td>

                        {/* 5. Stock Level Badge */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-mono font-medium px-2.5 py-1 rounded-full ${
                              isOutOfStock
                                ? 'bg-rose-100 text-rose-800'
                                : isLowStock
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isOutOfStock
                                  ? 'bg-rose-500'
                                  : isLowStock
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              }`}
                            />
                            {isOutOfStock ? 'Out of Stock' : `${product.stock} in Stock`}
                          </span>
                        </td>

                        {/* 6. Action / In-Bill Status */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {inCartQty > 0 ? (
                            <div className="inline-flex items-center gap-1.5 bg-slate-900 text-white text-xs font-mono font-semibold px-2.5 py-1.5 rounded-lg shadow-xs">
                              <Check className="w-3.5 h-3.5 text-amber-400 stroke-[3]" />
                              <span>{inCartQty} in Bill</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isOutOfStock}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isOutOfStock) addToCart(product);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Tab 2: Active POS Counter Bill View */}
      {activeTab === 'bill' && (
        <div className="w-full bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          {/* POS Header */}
          <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Active Optical Counter Bill</h2>
              <p className="text-xs text-slate-400">
                Instant GST Calculation · Frame &amp; Rx Lens Fitting
              </p>
            </div>
            {(cart.length > 0 || customerNameInput || customerPhoneInput) && (
              <button
                type="button"
                onClick={handleClearBill}
                className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear Bill
              </button>
            )}
          </div>

          <div className="p-5 sm:p-6 space-y-6">
          {/* 1. Customer & Patient Details Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                CUSTOMER &amp; PATIENT DETAILS
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Pick saved customer:</span>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => handleSelectCustomer(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 font-medium text-slate-800"
                >
                  <option value="">-- Manual Entry / New Customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerNameInput}
                  onChange={(e) => setCustomerNameInput(e.target.value)}
                  placeholder="Enter customer name (e.g. Ramesh)"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Number (10 Digits) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500 font-semibold select-none">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    value={customerPhoneInput.replace(/\D/g, '').slice(0, 10)}
                    onChange={(e) => setCustomerPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    onKeyDown={(e) => {
                      if (['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
                      if (!/^[0-9]$/.test(e.key)) {
                        e.preventDefault();
                      }
                    }}
                    placeholder="98401 23456"
                    className="w-full pl-11 pr-3.5 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Amber banner if an eye test order is loaded */}
            {loadedEyeOrder && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg space-y-2 mt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5" />
                    Loaded Eye Test Order ({loadedEyeOrder.invoiceNumber})
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-200/80 text-amber-900 uppercase">
                    LAB FITTING
                  </span>
                </div>
                <div className="grid grid-cols-3 text-xs pt-2 border-t border-amber-200/70">
                  <div>
                    <div className="text-slate-500 text-[11px]">Total Bill</div>
                    <div className="font-bold text-slate-900 font-mono text-sm">{fmt(loadedEyeOrder.grandTotal)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[11px]">Advance Paid</div>
                    <div className="font-bold text-emerald-700 font-mono text-sm">{fmt(loadedEyeOrder.amountPaid)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 text-[11px]">Balance to Collect</div>
                    <div className="font-bold text-amber-800 font-mono text-sm">{fmt(loadedEyeOrder.balanceDue)}</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Optical Eye Prescription (OD / OS) — shown only when Power Glass has power data or Customer Rx is loaded */}
          {attachRx && (
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <Eye className="w-4 h-4 text-slate-600" />
                  <span>Optical Prescription (OD / OS)</span>
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  PD: {rxData.pd}mm
                </span>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Prescribed Lens Type
                    </label>
                    <select
                      value={rxData.lensType}
                      onChange={(e) =>
                        setRxData({
                          ...rxData,
                          lensType: e.target.value as OpticalPrescription['lensType'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    >
                      <option value="Zero-Power Blue Cut">Zero-Power Blue Cut</option>
                      <option value="Single Vision Anti-Glare">Single Vision Anti-Glare</option>
                      <option value="Bifocal">Bifocal</option>
                      <option value="Progressive High-Index">Progressive High-Index</option>
                      <option value="Photochromic Transition">Photochromic Transition</option>
                      <option value="Standard Tint">Standard Polarized / Tint</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      PD (mm)
                    </label>
                    <input
                      type="text"
                      value={rxData.pd}
                      onChange={(e) => setRxData({ ...rxData, pd: e.target.value })}
                      placeholder="63"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md text-right"
                    />
                  </div>
                </div>

                {/* OD / OS Diopter Grid (SPH / CYL / AXIS) */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-200">
                        <th className="py-1 text-left font-sans">Eye</th>
                        <th className="py-1 text-center">SPH</th>
                        <th className="py-1 text-center">CYL</th>
                        <th className="py-1 text-center">AXIS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60">
                      <tr>
                        <td className="py-1.5 font-sans font-semibold text-slate-800 pr-2">
                          OD (R)
                        </td>
                        {(['sph', 'cyl', 'axis'] as const).map((field) => (
                          <td key={field} className="p-1">
                            <input
                              type="text"
                              value={rxData.rightEye[field]}
                              onChange={(e) =>
                                setRxData({
                                  ...rxData,
                                  rightEye: { ...rxData.rightEye, [field]: e.target.value },
                                })
                              }
                              placeholder={field === 'axis' ? '0' : '0.00'}
                              className="w-full px-1.5 py-1 text-center bg-white border border-slate-200 rounded text-xs font-mono"
                            />
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-1.5 font-sans font-semibold text-slate-800 pr-2">
                          OS (L)
                        </td>
                        {(['sph', 'cyl', 'axis'] as const).map((field) => (
                          <td key={field} className="p-1">
                            <input
                              type="text"
                              value={rxData.leftEye[field]}
                              onChange={(e) =>
                                setRxData({
                                  ...rxData,
                                  leftEye: { ...rxData.leftEye, [field]: e.target.value },
                                })
                              }
                              placeholder={field === 'axis' ? '0' : '0.00'}
                              className="w-full px-1.5 py-1 text-center bg-white border border-slate-200 rounded text-xs font-mono"
                            />
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. Cart Line Items with Type-Ahead Product Dropdown */}
          <div className="space-y-3 pb-4 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                EYEWEAR &amp; LENS LINE ITEMS ({totalCartCount})
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('catalog')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
              >
                + Open Product Catalog
              </button>
            </div>

            {/* Product Type-Ahead Search Dropdown */}
            <div ref={billDropdownRef} className="relative">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={billProductQuery}
                  onFocus={() => setIsBillProductDropdownOpen(true)}
                  onChange={(e) => {
                    setBillProductQuery(e.target.value);
                    setIsBillProductDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setIsBillProductDropdownOpen(false);
                  }}
                  placeholder="Type product name, SKU, or brand to select..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900 focus:bg-white transition-colors"
                />
              </div>

              {isBillProductDropdownOpen && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl max-h-64 overflow-y-auto z-30 divide-y divide-slate-100">
                  {billMatchingProducts.length === 0 ? (
                    <div className="px-4 py-4 text-xs text-slate-500 text-center">
                      No matching products found.
                    </div>
                  ) : (
                    billMatchingProducts.map((product) => {
                      const outOfStock = product.stock <= 0;
                      return (
                        <button
                          key={product.id}
                          type="button"
                          disabled={outOfStock}
                          onClick={() => {
                            addToCart(product);
                            setBillProductQuery('');
                            setIsBillProductDropdownOpen(false);
                          }}
                          className="w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 truncate flex items-center gap-2">
                              <span>{product.name}</span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                                {product.category}
                              </span>
                            </div>
                            <div className="text-xs font-mono text-slate-500 mt-0.5">
                              {product.sku} · {product.brand} ·{' '}
                              <span className={outOfStock ? 'text-rose-600 font-semibold' : 'text-emerald-700'}>
                                {outOfStock ? 'Out of Stock' : `${product.stock} in stock`}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="text-sm font-mono font-bold text-slate-900">
                              {fmt(product.price)}
                            </span>
                            {!outOfStock && (
                              <span className="px-2 py-1 text-[11px] font-semibold rounded-md bg-slate-900 text-white">
                                + Add
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-5 text-center bg-slate-50/70 border border-dashed border-slate-200 rounded-xl">
                <p className="text-xs text-slate-500">
                  No eyewear frames or lenses in bill yet. Search &amp; select a product above.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {item.product.name}
                        </div>
                        <div className="text-xs font-mono text-slate-500">
                          {item.product.sku} · Base: {fmt(item.product.price)} · GST{' '}
                          {item.product.gstRate}%
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.product.id)}
                        aria-label="Remove item"
                        className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Lens Package Upgrade & Quantity Stepper */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                      <select
                        value={item.lensUpgradeLabel}
                        onChange={(e) => updateCartLens(item.product.id, e.target.value)}
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                      >
                        {LENS_UPGRADE_OPTIONS.map((opt) => (
                          <option key={opt.label} value={opt.label}>
                            {opt.label} {opt.price > 0 ? `(+${fmt(opt.price)})` : '(Included)'}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center justify-between sm:justify-end gap-3">
                        <div className="flex items-center border border-slate-200 rounded-md bg-white">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, -1)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-mono font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.product.id, 1)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-sm font-mono font-bold text-slate-900 min-w-[72px] text-right">
                          {fmt(
                            (item.product.price + item.lensUpgradePrice) * item.quantity -
                              item.itemDiscount
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4. Discount, Payment Mode & Advance (only when loaded from Customer & Rx) */}
          <div className="space-y-3 pb-4 border-b border-slate-200">
            <div className={`grid grid-cols-1 ${loadedEyeOrder ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4`}>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Staff Discount ({settings.currencySymbol})
                </label>
                <input
                  type="number"
                  min={0}
                  value={extraBillDiscount || ''}
                  onChange={(e) => setExtraBillDiscount(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="000"
                  className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              {loadedEyeOrder && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Advance / Paid Now ({settings.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={calculations.grandTotal}
                    value={advancePaidInput}
                    onChange={(e) => setAdvancePaidInput(e.target.value)}
                    placeholder={`${calculations.grandTotal} (Full)`}
                    className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-900"
                >
                  <option value="Cash">Cash Counter</option>
                  <option value="UPI / QR">UPI</option>
                  <option value="Card">Credit</option>
                </select>
              </div>
            </div>
          </div>

          {/* 5. Bill Summary & Complete CTA */}
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between text-slate-600 text-xs">
              <span>Subtotal (Frames + Lenses)</span>
              <span className="font-mono">{fmt(calculations.subtotal)}</span>
            </div>
            {calculations.itemLevelDiscounts > 0 && (
              <div className="flex justify-between text-emerald-700 text-xs">
                <span>Item Discount</span>
                <span className="font-mono">-{fmt(calculations.itemLevelDiscounts)}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-slate-600 text-xs">
              <div className="flex items-center gap-2.5">
                <span>GST (CGST + SGST)</span>
                <div className="relative inline-flex items-center">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={customGstRate}
                    onChange={(e) => setCustomGstRate(Math.max(0, Number(e.target.value) || 0))}
                    className="w-16 px-2 py-0.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded text-center pr-5 focus:outline-none focus:border-slate-900"
                  />
                  <span className="absolute right-2 text-[11px] text-slate-500 font-semibold select-none">%</span>
                </div>
              </div>
              <span className="font-mono text-slate-800">
                {fmt(calculations.totalGst)}
              </span>
            </div>
            {extraBillDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 text-xs font-semibold">
                <span>Staff Discount</span>
                <span className="font-mono">-{fmt(extraBillDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold text-slate-900 pt-2 border-t border-slate-200">
              <span>Grand Total</span>
              <span className="font-mono">{fmt(calculations.grandTotal)}</span>
            </div>
            {loadedEyeOrder && (
              <div className="flex justify-between text-xs font-semibold text-amber-700 pt-1">
                <span>Advance Paid: {fmt(parsedAdvance)}</span>
                <span className="font-mono">Balance on Pickup: {fmt(balanceDue)}</span>
              </div>
            )}

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handleCheckout}
              className="w-full mt-3 py-3.5 px-5 rounded-xl text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <Receipt className="w-4 h-4" />
              Generate Optical Tax Invoice ({fmt(calculations.grandTotal)})
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Floating Proceed to Bill Button when on Catalog */}
      {cart.length > 0 && activeTab === 'catalog' && (
        <div className="fixed bottom-5 inset-x-4 sm:right-8 sm:left-auto z-30">
          <button
            type="button"
            onClick={() => setActiveTab('bill')}
            className="w-full sm:w-auto bg-slate-900 text-white px-5 py-3 rounded-xl shadow-xl flex items-center justify-between sm:justify-start gap-4 border border-slate-800 cursor-pointer hover:bg-slate-800 transition-colors"
          >
            <div className="flex items-center gap-2">
              <span className="bg-amber-400 text-slate-950 font-mono font-bold text-xs px-2.5 py-0.5 rounded-full">
                {totalCartCount} Items
              </span>
              <span className="text-xs text-slate-300">Total:</span>
              <span className="text-sm font-bold font-mono text-white">
                {fmt(calculations.grandTotal)}
              </span>
            </div>
            <span className="text-xs font-semibold text-amber-300 flex items-center gap-1">
              Proceed to Counter Bill →
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
