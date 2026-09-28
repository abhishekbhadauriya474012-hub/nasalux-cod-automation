import React from 'react';
import { X, Calendar, User, Phone, Mail, CreditCard, Tag, MessageSquare, Clock } from 'lucide-react';
import { Order } from '../types';
import { StatusBadge, CodBadge } from './StatusBadge';
import { Link } from 'react-router-dom';

interface OrderDetailsModalProps {
  order: Order | null;
  onClose: () => void;
  onResend: (orderId: string) => void;
}

export const OrderDetailsModal: React.FC<OrderDetailsModalProps> = ({
  order,
  onClose,
  onResend,
}) => {
  if (!order) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center space-x-3">
            <h2 className="text-xl font-bold text-slate-900">Order #{order.shopifyOrderNumber}</h2>
            <StatusBadge status={order.confirmationStatus} size="sm" />
            <CodBadge isCOD={order.isCOD} />
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Order Details Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
            <div className="space-y-2">
              <div className="flex items-center text-xs text-slate-500 font-medium">
                <User className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                Customer Name
              </div>
              <div className="text-sm font-bold text-slate-900">{order.customerName}</div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center text-xs text-slate-500 font-medium">
                <Phone className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                Phone Number
              </div>
              <div className="text-sm font-mono font-semibold text-slate-900">{order.customerPhone}</div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center text-xs text-slate-500 font-medium">
                <Mail className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                Email
              </div>
              <div className="text-sm text-slate-700">{order.customerEmail || '—'}</div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center text-xs text-slate-500 font-medium">
                <CreditCard className="w-3.5 h-3.5 mr-1.5 text-slate-400" />
                Amount & Payment
              </div>
              <div className="text-sm font-bold text-slate-900">
                ₹{order.totalAmount.toLocaleString('en-IN')} ({order.paymentMethod})
              </div>
            </div>
          </div>

          {/* Shopify Tag Status */}
          <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center space-x-2">
              <Tag className="w-4 h-4 text-brand-600" />
              <span className="text-xs font-semibold text-slate-700">Shopify Tag Status:</span>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                {order.confirmationStatus === 'CONFIRMED'
                  ? 'COD-CONFIRMED'
                  : order.confirmationStatus === 'CANCELLED'
                  ? 'COD-CANCELLED'
                  : 'NONE (PENDING)'}
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              Shopify ID: {order.shopifyOrderId.replace('gid://shopify/Order/', '')}
            </span>
          </div>

          {/* Event Timeline */}
          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
              Order Event Timeline
            </h3>
            <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
              {order.events && order.events.length > 0 ? (
                order.events.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-start justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-slate-800">{evt.eventType}</span>
                      {evt.payload && (
                        <p className="text-slate-500 text-[11px] font-mono mt-0.5 line-clamp-1">
                          {evt.payload}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono shrink-0 ml-2">
                      {new Date(evt.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-xs text-slate-400 italic">No events recorded.</div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Link
            to={`/mock-whatsapp?orderId=${order.id}`}
            className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Open Mock WhatsApp Simulator</span>
          </Link>

          <div className="flex items-center space-x-2">
            {order.confirmationStatus === 'PENDING' && (
              <button
                onClick={() => onResend(order.id)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Resend Confirmation
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 text-slate-700 hover:bg-slate-300 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
