import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCheck,
  Check,
  Phone,
  Video,
  MoreVertical,
  Send,
  Sparkles,
  RefreshCw,
  Clock,
  ArrowLeft,
  ChevronDown,
  Info,
} from 'lucide-react';
import { fetchOrders, fetchOrder, fetchOrderMessages, confirmOrder, cancelOrder, sendOrderInboundMessage } from '../services/api';
import { Order, Message } from '../types';
import { StatusBadge } from '../components/StatusBadge';

export const MockWhatsAppPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const orderIdParam = searchParams.get('orderId');

  const [ordersList, setOrdersList] = useState<Order[]>([]);
  const [currentOrder, setCurrentOrder] = useState<Order | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [typedMessage, setTypedMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Load orders list for switcher
  const loadOrders = async () => {
    try {
      const res = await fetchOrders({ limit: 20 });
      setOrdersList(res.items);

      // Select target order
      const targetId = orderIdParam || res.items[0]?.id;
      if (targetId) {
        await selectOrder(targetId);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const selectOrder = async (id: string) => {
    try {
      setLoading(true);
      const [orderData, msgData] = await Promise.all([fetchOrder(id), fetchOrderMessages(id)]);
      setCurrentOrder(orderData);
      setMessages(msgData);
      setSearchParams({ orderId: id });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [orderIdParam]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleConfirmClick = async () => {
    if (!currentOrder || actionLoading) return;
    setActionLoading(true);
    setActionFeedback(null);

    try {
      const res = await confirmOrder(currentOrder.id);
      setCurrentOrder(res.order);
      // Reload full message history from backend
      const updatedMessages = await fetchOrderMessages(currentOrder.id);
      setMessages(updatedMessages);
      setActionFeedback('Order confirmed successfully! Tag COD-CONFIRMED added to Shopify.');
    } catch (err: any) {
      setActionFeedback(err.message || 'Failed to confirm order');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelClick = async () => {
    if (!currentOrder || actionLoading) return;
    setActionLoading(true);
    setActionFeedback(null);

    try {
      const res = await cancelOrder(currentOrder.id);
      setCurrentOrder(res.order);
      // Reload full message history from backend
      const updatedMessages = await fetchOrderMessages(currentOrder.id);
      setMessages(updatedMessages);
      setActionFeedback('Order cancelled! Tag COD-CANCELLED added to Shopify.');
    } catch (err: any) {
      setActionFeedback(err.message || 'Failed to cancel order');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentOrder || !typedMessage.trim() || actionLoading) return;

    const textToSend = typedMessage.trim();
    setTypedMessage('');
    setActionLoading(true);

    try {
      const res = await sendOrderInboundMessage(currentOrder.id, textToSend);
      setCurrentOrder(res.order);
      const updatedMessages = await fetchOrderMessages(currentOrder.id);
      setMessages(updatedMessages);
      if (res.whatsappResponse) {
        setActionFeedback(`Customer sent: "${textToSend}". Response generated.`);
      }
    } catch (err: any) {
      setActionFeedback(err.message || 'Failed to process message');
    } finally {
      setActionLoading(false);
    }
  };

  const isPending = currentOrder?.confirmationStatus === 'PENDING';
  const isConfirmed = currentOrder?.confirmationStatus === 'CONFIRMED';
  const isCancelled = currentOrder?.confirmationStatus === 'CANCELLED';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Demo Mode Banner */}
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-amber-900 shadow-xs">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-xl bg-amber-500/20 text-amber-800">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-sm flex items-center space-x-2">
              <span>DEMO MODE — WhatsApp messages are simulated.</span>
            </div>
            <p className="text-xs text-amber-800/80 mt-0.5">
              Interactive buttons trigger the exact production backend API, update order status, and add Shopify tags.
            </p>
          </div>
        </div>

        <Link
          to="/test-orders"
          className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 text-white hover:bg-amber-700 transition-colors shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 mr-1" />
          New Test Order
        </Link>
      </div>

      {/* Main Layout: Order Selector & Phone Mockup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Order Selector & Metadata Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
                Select Active Order
              </h2>
              <button
                onClick={() => currentOrder && selectOrder(currentOrder.id)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                title="Refresh current order"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Order Dropdown */}
            <div className="relative">
              <select
                value={currentOrder?.id || ''}
                onChange={(e) => selectOrder(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900 appearance-none cursor-pointer"
              >
                {ordersList.map((ord) => (
                  <option key={ord.id} value={ord.id}>
                    #{ord.shopifyOrderNumber} — {ord.customerName} ({ord.confirmationStatus})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
            </div>

            {/* Active Order Details Card */}
            {currentOrder && (
              <div className="pt-2 border-t border-slate-100 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Status:</span>
                  <StatusBadge status={currentOrder.confirmationStatus} size="sm" />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Customer:</span>
                  <span className="font-bold text-slate-900">{currentOrder.customerName}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Phone Number:</span>
                  <span className="font-mono font-semibold text-slate-800">{currentOrder.customerPhone}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Amount:</span>
                  <span className="font-bold text-slate-900">
                    ₹{currentOrder.totalAmount.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Payment:</span>
                  <span className="font-semibold text-slate-800">{currentOrder.paymentMethod}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Shopify Tag:</span>
                  <span className="font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
                    {currentOrder.confirmationStatus === 'CONFIRMED'
                      ? 'COD-CONFIRMED'
                      : currentOrder.confirmationStatus === 'CANCELLED'
                      ? 'COD-CANCELLED'
                      : 'None'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Action Feedback Banner */}
          {actionFeedback && (
            <div className="p-4 rounded-xl bg-slate-900 text-white text-xs font-medium flex items-center justify-between shadow-sm animate-in fade-in duration-200">
              <span>{actionFeedback}</span>
              <button
                onClick={() => setActionFeedback(null)}
                className="text-[11px] font-bold underline ml-2 text-slate-300 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Helper Tips */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 text-xs text-slate-600 space-y-2">
            <div className="flex items-center space-x-1.5 font-bold text-slate-800">
              <Info className="w-4 h-4 text-brand-600" />
              <span>How this works:</span>
            </div>
            <p>
              1. Incoming template message contains interactive buttons <strong>CONFIRM ORDER</strong> and <strong>CANCEL ORDER</strong>.
            </p>
            <p>
              2. Clicking either button makes a direct HTTP POST request to the backend server.
            </p>
            <p>
              3. The backend transitions the status, logs the event, attaches the Shopify tag, and sends the automated WhatsApp reply.
            </p>
          </div>
        </div>

        {/* Right Column: Simulated WhatsApp Mobile Device Frame */}
        <div className="lg:col-span-8 flex justify-center">
          <div className="w-full max-w-md bg-white rounded-[32px] shadow-2xl border-8 border-slate-800 overflow-hidden flex flex-col h-[650px] relative">
            {/* Phone Notch / Speaker */}
            <div className="bg-slate-800 h-5 w-full flex items-center justify-center">
              <div className="w-16 h-1 bg-slate-700 rounded-full" />
            </div>

            {/* WhatsApp Header */}
            <div className="bg-[#075e54] text-white px-4 py-3 flex items-center justify-between shadow-md shrink-0">
              <div className="flex items-center space-x-3">
                <Link to="/admin" className="text-white/80 hover:text-white">
                  <ArrowLeft className="w-5 h-5" />
                </Link>

                {/* Nasalux Avatar */}
                <div className="relative">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-brand-600 to-brand-400 flex items-center justify-center font-bold text-white shadow-sm border border-white/20">
                    N
                  </div>
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#075e54]" />
                </div>

                {/* Contact Info */}
                <div>
                  <div className="flex items-center space-x-1.5">
                    <span className="font-bold text-sm tracking-tight leading-tight">Nasalux</span>
                    <span className="bg-emerald-500 text-white rounded-full p-0.5 text-[9px] font-bold" title="Verified Official Business">
                      ✓
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-100/90 font-normal">Official Business Account</span>
                </div>
              </div>

              <div className="flex items-center space-x-3 text-white/80">
                <Video className="w-4 h-4 cursor-pointer hover:text-white" />
                <Phone className="w-4 h-4 cursor-pointer hover:text-white" />
                <MoreVertical className="w-4 h-4 cursor-pointer hover:text-white" />
              </div>
            </div>

            {/* Chat Body Wallpaper & Messages Stream */}
            <div className="flex-1 whatsapp-bg-pattern p-4 overflow-y-auto space-y-3 flex flex-col justify-start">
              {/* Date Separator */}
              <div className="flex justify-center my-1">
                <span className="bg-white/90 text-slate-600 text-[10px] font-bold px-3 py-0.5 rounded-full shadow-2xs border border-slate-200/50">
                  TODAY
                </span>
              </div>

              {/* Encryption Notice */}
              <div className="flex justify-center mb-2">
                <span className="bg-[#ffeecd] text-[#54656f] text-[10px] text-center px-3 py-1 rounded-lg shadow-2xs max-w-xs leading-tight">
                  🔒 Messages and calls are end-to-end encrypted. No one outside of this chat can read them.
                </span>
              </div>

              {/* Message List */}
              {messages.map((msg, idx) => {
                const isOutbound = msg.direction === 'OUTBOUND';
                const isTemplate = msg.messageType === 'template_order_confirmation' || msg.messageType === 'template';

                return (
                  <div
                    key={msg.id || idx}
                    className={`flex flex-col ${isOutbound ? 'items-start' : 'items-end'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl p-3.5 shadow-sm text-xs relative ${
                        isOutbound
                          ? 'bg-white text-slate-800 rounded-tl-xs border border-slate-200/40'
                          : 'bg-[#dcf8c6] text-slate-800 rounded-tr-xs border border-emerald-200/50'
                      }`}
                    >
                      {/* Message Content */}
                      <div className="whitespace-pre-line leading-relaxed font-sans text-slate-900">
                        {msg.content}
                      </div>

                      {/* Timestamp & Double Checkmarks */}
                      <div className="flex items-center justify-end space-x-1 mt-1.5 text-[10px] text-slate-400">
                        <span>
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isOutbound ? (
                          <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
                        ) : (
                          <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
                        )}
                      </div>
                    </div>

                    {/* Interactive Confirmation Buttons below template message if still pending */}
                    {isTemplate && idx === 0 && (
                      <div className="w-[85%] mt-1.5 space-y-1.5">
                        <button
                          onClick={handleConfirmClick}
                          disabled={actionLoading || !isPending}
                          className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-2 ${
                            isConfirmed
                              ? 'bg-emerald-600 text-white cursor-default'
                              : isPending
                              ? 'bg-white border-2 border-emerald-500 text-emerald-700 hover:bg-emerald-500 hover:text-white active:scale-98'
                              : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                          }`}
                        >
                          {actionLoading ? (
                            <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
                          ) : (
                            <>
                              <span>✓ CONFIRM ORDER</span>
                              {isConfirmed && <span className="text-[10px] font-normal">(Selected)</span>}
                            </>
                          )}
                        </button>

                        <button
                          onClick={handleCancelClick}
                          disabled={actionLoading || !isPending}
                          className={`w-full py-2 px-4 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center space-x-2 ${
                            isCancelled
                              ? 'bg-rose-600 text-white cursor-default'
                              : isPending
                              ? 'bg-white border border-rose-300 text-rose-600 hover:bg-rose-50 active:scale-98'
                              : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                          }`}
                        >
                          <span>✕ CANCEL ORDER</span>
                          {isCancelled && <span className="text-[10px] font-normal">(Selected)</span>}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              <div ref={chatBottomRef} />
            </div>

            {/* Chat Footer Mock Input Bar */}
            <form
              onSubmit={handleSendMessage}
              className="bg-[#f0f2f5] px-3 py-2 border-t border-slate-200 flex items-center space-x-2 shrink-0"
            >
              <input
                type="text"
                value={typedMessage}
                onChange={(e) => setTypedMessage(e.target.value)}
                disabled={actionLoading}
                placeholder="Type 'CONFIRM', 'CANCEL', or a message..."
                className="flex-1 bg-white border border-slate-300 rounded-full px-4 py-2 text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={!typedMessage.trim() || actionLoading}
                className="w-8 h-8 rounded-full bg-[#075e54] text-white flex items-center justify-center hover:bg-[#128c7e] transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
