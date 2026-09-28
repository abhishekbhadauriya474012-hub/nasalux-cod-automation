import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search,
  RefreshCw,
  PlusCircle,
  MessageSquare,
  Eye,
  Send,
  ExternalLink,
} from 'lucide-react';
import { fetchOrders, fetchStats, resendConfirmation } from '../services/api';
import { Order, DashboardStats } from '../types';
import { StatusBadge, CodBadge } from '../components/StatusBadge';
import { StatCard } from '../components/StatCard';
import { OrderDetailsModal } from '../components/OrderDetailsModal';

export const DashboardPage: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'error';
    canOverrideOrderId?: string;
  } | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsData, ordersData] = await Promise.all([
        fetchStats(),
        fetchOrders({ status: statusFilter || undefined, search: searchTerm || undefined }),
      ]);
      setStats(statsData);
      setOrders(ordersData.items);
      setTotal(ordersData.total);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const handleResend = async (orderId: string, forceOverride: boolean = false) => {
    setResendingId(orderId);
    try {
      const res = await resendConfirmation(orderId, forceOverride);
      setNotification({ message: res.message, type: 'success' });
      await loadData();
    } catch (err: any) {
      const isCooldown = err.message && err.message.includes('recently sent');
      setNotification({
        message: err.message,
        type: 'error',
        canOverrideOrderId: isCooldown ? orderId : undefined,
      });
    } finally {
      setResendingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Banner & Title */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center space-x-2">
            <span>Shopify COD Automation Dashboard</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time Cash on Delivery confirmation monitoring and WhatsApp simulator integration.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin text-brand-600' : 'text-slate-500'}`} />
            Refresh
          </button>

          <Link
            to="/test-orders"
            className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold bg-brand-600 text-white hover:bg-brand-700 shadow-sm transition-colors shadow-brand-600/20"
          >
            <PlusCircle className="w-4 h-4 mr-1.5" />
            Create Test Order
          </Link>
        </div>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm animate-in fade-in duration-200 ${
            notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center space-x-2">
            <span>{notification.message}</span>
          </div>

          <div className="flex items-center space-x-3 shrink-0">
            {notification.canOverrideOrderId && (
              <button
                onClick={() => handleResend(notification.canOverrideOrderId!, true)}
                className="px-2.5 py-1 rounded-md text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition-colors"
              >
                Force Resend (Admin Override)
              </button>
            )}
            <button
              onClick={() => setNotification(null)}
              className="text-xs font-bold underline hover:opacity-80"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard
          label="Total Orders"
          value={stats?.total ?? 0}
          icon={Package}
          colorVariant="slate"
          onClick={() => setStatusFilter('')}
          active={statusFilter === ''}
        />
        <StatCard
          label="Pending"
          value={stats?.pending ?? 0}
          icon={Clock}
          colorVariant="amber"
          subtext="Awaiting WhatsApp"
          onClick={() => setStatusFilter('PENDING')}
          active={statusFilter === 'PENDING'}
        />
        <StatCard
          label="Confirmed"
          value={stats?.confirmed ?? 0}
          icon={CheckCircle2}
          colorVariant="emerald"
          subtext="Tag: COD-CONFIRMED"
          onClick={() => setStatusFilter('CONFIRMED')}
          active={statusFilter === 'CONFIRMED'}
        />
        <StatCard
          label="Cancelled"
          value={stats?.cancelled ?? 0}
          icon={XCircle}
          colorVariant="rose"
          subtext="Tag: COD-CANCELLED"
          onClick={() => setStatusFilter('CANCELLED')}
          active={statusFilter === 'CANCELLED'}
        />
        <StatCard
          label="Failed"
          value={stats?.failed ?? 0}
          icon={AlertCircle}
          colorVariant="slate"
          onClick={() => setStatusFilter('FAILED')}
          active={statusFilter === 'FAILED'}
        />
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center space-x-2 w-full md:w-auto overflow-x-auto">
          {['', 'PENDING', 'CONFIRMED', 'CANCELLED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                statusFilter === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === '' ? 'All Orders' : st}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="w-full md:w-80 flex items-center space-x-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search order #, customer, phone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            Search
          </button>
        </form>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Recent Orders ({total})</h2>
          <span className="text-xs text-slate-400">Displaying latest order entries</span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold">
              <tr>
                <th className="px-6 py-3.5">Order</th>
                <th className="px-6 py-3.5">Customer</th>
                <th className="px-6 py-3.5">Phone</th>
                <th className="px-6 py-3.5">Amount</th>
                <th className="px-6 py-3.5">Type</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Created</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-brand-600" />
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                    No orders found matching the filter criteria.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-slate-900">
                      #{order.shopifyOrderNumber}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{order.customerName}</div>
                      {order.customerEmail && (
                        <div className="text-[11px] text-slate-400">{order.customerEmail}</div>
                      )}
                    </td>
                    <td className="px-6 py-4 font-mono text-slate-600">{order.customerPhone}</td>
                    <td className="px-6 py-4 font-bold text-slate-900">
                      ₹{order.totalAmount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-6 py-4">
                      <CodBadge isCOD={order.isCOD} />
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={order.confirmationStatus} size="sm" />
                    </td>
                    <td className="px-6 py-4 text-slate-500">
                      {new Date(order.createdAt).toLocaleDateString()}{' '}
                      <span className="text-[11px] text-slate-400">
                        {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setSelectedOrder(order)}
                        className="inline-flex items-center p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      <Link
                        to={`/mock-whatsapp?orderId=${order.id}`}
                        className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                        title="Open Conversation in Simulator"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Simulate</span>
                      </Link>

                      {order.confirmationStatus === 'PENDING' && (
                        <button
                          onClick={() => handleResend(order.id, false)}
                          disabled={resendingId === order.id}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                          title="Resend WhatsApp Confirmation"
                        >
                          <Send className={`w-3.5 h-3.5 ${resendingId === order.id ? 'animate-spin' : ''}`} />
                          <span>Resend</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <OrderDetailsModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onResend={(id) => handleResend(id, true)}
        />
      )}
    </div>
  );
};
