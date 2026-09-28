import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { PlusCircle, MessageSquare, CheckCircle, ArrowRight, Sparkles, RefreshCw } from 'lucide-react';
import { createTestOrder } from '../services/api';
import { Order } from '../types';

export const TestOrdersPage: React.FC = () => {
  const navigate = useNavigate();

  const [customerName, setCustomerName] = useState('Kaphmingliana Hmingtea');
  const [customerPhone, setCustomerPhone] = useState('+916261234567');
  const [customerEmail, setCustomerEmail] = useState('kaphmingliana@example.com');
  const [shopifyOrderNumber, setShopifyOrderNumber] = useState('1001');
  const [totalAmount, setTotalAmount] = useState('2598');
  const [paymentMethod, setPaymentMethod] = useState('Cash on Delivery');
  const [isCOD, setIsCOD] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handlePresetSelect = (preset: {
    name: string;
    phone: string;
    email: string;
    amount: string;
    isCOD: boolean;
    payment: string;
  }) => {
    setCustomerName(preset.name);
    setCustomerPhone(preset.phone);
    setCustomerEmail(preset.email);
    setTotalAmount(preset.amount);
    setIsCOD(preset.isCOD);
    setPaymentMethod(preset.payment);
    setShopifyOrderNumber(`${Math.floor(1000 + Math.random() * 9000)}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await createTestOrder({
        customerName,
        customerPhone,
        customerEmail: customerEmail || undefined,
        shopifyOrderNumber: shopifyOrderNumber ? shopifyOrderNumber.replace(/^#/, '') : undefined,
        totalAmount: parseFloat(totalAmount) || 0,
        paymentMethod,
        isCOD,
      });

      setCreatedOrder(res.order);
    } catch (err: any) {
      setError(err.message || 'Failed to create test order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center space-x-2">
          <span>Test Order Creator</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Generate simulated Shopify COD orders to test the entire confirmation flow in development mode.
        </p>
      </div>

      {/* Preset Quick-Fill Buttons */}
      <div className="bg-slate-100/70 p-4 rounded-2xl border border-slate-200">
        <div className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2 flex items-center space-x-1.5">
          <Sparkles className="w-3.5 h-3.5 text-brand-600" />
          <span>Quick Fill Presets</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              handlePresetSelect({
                name: 'Kaphmingliana Hmingtea',
                phone: '+916261234567',
                email: 'kaphmingliana@example.com',
                amount: '2598',
                isCOD: true,
                payment: 'Cash on Delivery',
              })
            }
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-800 hover:border-brand-500 hover:text-brand-600 transition-colors shadow-2xs"
          >
            📦 Kaphmingliana (COD ₹2,598)
          </button>
          <button
            type="button"
            onClick={() =>
              handlePresetSelect({
                name: 'Aarav Sharma',
                phone: '+919876543210',
                email: 'aarav.sharma@example.com',
                amount: '1999',
                isCOD: true,
                payment: 'Cash on Delivery',
              })
            }
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-800 hover:border-brand-500 hover:text-brand-600 transition-colors shadow-2xs"
          >
            📦 Aarav Sharma (COD ₹1,999)
          </button>
          <button
            type="button"
            onClick={() =>
              handlePresetSelect({
                name: 'Priya Patel',
                phone: '+919123456789',
                email: 'priya.patel@example.com',
                amount: '3499',
                isCOD: true,
                payment: 'Cash on Delivery',
              })
            }
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-800 hover:border-brand-500 hover:text-brand-600 transition-colors shadow-2xs"
          >
            📦 Priya Patel (COD ₹3,499)
          </button>
        </div>
      </div>

      {/* Success Banner when created */}
      {createdOrder && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 shadow-sm animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start space-x-3">
              <CheckCircle className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-emerald-900">
                  Order created successfully!
                </h3>
                <p className="text-xs text-emerald-700 mt-0.5">
                  Order #{createdOrder.shopifyOrderNumber} for {createdOrder.customerName} (₹
                  {createdOrder.totalAmount.toLocaleString('en-IN')}) is now in{' '}
                  <span className="font-bold uppercase">{createdOrder.confirmationStatus}</span> status.
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-3">
              <Link
                to={`/mock-whatsapp?orderId=${createdOrder.id}`}
                className="inline-flex items-center px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition-all hover:scale-102"
              >
                <MessageSquare className="w-4 h-4 mr-2" />
                OPEN MOCK WHATSAPP
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 md:p-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Customer Name */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Customer Name <span className="text-brand-600">*</span>
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Kaphmingliana Hmingtea"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
            />
          </div>

          {/* Phone Number */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Phone Number <span className="text-brand-600">*</span>
            </label>
            <input
              type="text"
              required
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="e.g. +916261234567 or 6261234567"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white font-mono transition-colors"
            />
            <span className="text-[11px] text-slate-400">
              Indian 10-digit mobile numbers are automatically normalized to E.164 (+91).
            </span>
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Customer Email
            </label>
            <input
              type="email"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              placeholder="e.g. customer@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
            />
          </div>

          {/* Order Number */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Order Number <span className="text-brand-600">*</span>
            </label>
            <input
              type="text"
              required
              value={shopifyOrderNumber}
              onChange={(e) => setShopifyOrderNumber(e.target.value)}
              placeholder="e.g. 1001"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white font-mono font-bold transition-colors"
            />
          </div>

          {/* Amount */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Amount (₹ INR) <span className="text-brand-600">*</span>
            </label>
            <input
              type="number"
              required
              min="1"
              step="1"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
              placeholder="e.g. 2598"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white font-bold transition-colors"
            />
          </div>

          {/* Payment Method */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => {
                setPaymentMethod(e.target.value);
                setIsCOD(e.target.value.toLowerCase().includes('cash on delivery') || e.target.value.toLowerCase().includes('cod'));
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-colors"
            >
              <option value="Cash on Delivery">Cash on Delivery (COD)</option>
              <option value="COD">COD</option>
              <option value="Prepaid (UPI / Credit Card)">Prepaid (UPI / Credit Card)</option>
            </select>
          </div>
        </div>

        {/* COD Toggle Box */}
        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
              Is Cash on Delivery (COD) Order?
            </span>
            <span className="text-xs text-slate-500">
              When enabled, the automated WhatsApp confirmation message will be queued.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsCOD(!isCOD)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
              isCOD ? 'bg-slate-900' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                isCOD ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Submit Button */}
        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center px-6 py-3 rounded-xl text-sm font-bold bg-slate-900 text-white hover:bg-slate-800 shadow-md transition-all hover:scale-101 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <RefreshCw className="w-4 h-4 mr-2 animate-spin text-brand-400" />
                Creating Order...
              </>
            ) : (
              <>
                <PlusCircle className="w-4 h-4 mr-2" />
                CREATE TEST ORDER
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
