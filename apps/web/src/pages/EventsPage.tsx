import React, { useState, useEffect } from 'react';
import { Activity, RefreshCw, Search, Code, CheckCircle, AlertCircle, Clock } from 'lucide-react';
import { fetchEvents } from '../services/api';
import { OrderEvent } from '../types';

export const EventsPage: React.FC = () => {
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [eventTypeFilter, setEventTypeFilter] = useState('');
  const [selectedPayload, setSelectedPayload] = useState<string | null>(null);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const res = await fetchEvents({
        eventType: eventTypeFilter || undefined,
        limit: 100,
      });
      setEvents(res.items);
      setTotal(res.total);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, [eventTypeFilter]);

  const eventTypes = [
    '',
    'ORDER_RECEIVED',
    'COD_DETECTED',
    'CONFIRMATION_CREATED',
    'CONFIRM_CLICKED',
    'CANCEL_CLICKED',
    'SHOPIFY_TAG_ADDED',
    'WHATSAPP_MESSAGE_GENERATED',
    'RESEND_CLICKED',
    'ERROR',
  ];

  const getEventBadgeClass = (type: string) => {
    switch (type) {
      case 'CONFIRM_CLICKED':
      case 'SHOPIFY_TAG_ADDED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'CANCEL_CLICKED':
      case 'ERROR':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'COD_DETECTED':
      case 'CONFIRMATION_CREATED':
      case 'WHATSAPP_MESSAGE_GENERATED':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center space-x-2">
            <Activity className="w-6 h-6 text-brand-600" />
            <span>Audit Event Log</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time immutable audit trail of Shopify webhooks, COD determinations, simulator button taps, and tags.
          </p>
        </div>

        <button
          onClick={loadEvents}
          disabled={loading}
          className="inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors shadow-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin text-brand-600' : 'text-slate-500'}`} />
          Refresh Events
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center space-x-2 overflow-x-auto">
        {eventTypes.map((et) => (
          <button
            key={et}
            onClick={() => setEventTypeFilter(et)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              eventTypeFilter === et
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {et === '' ? 'All Events' : et}
          </button>
        ))}
      </div>

      {/* Events Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Recorded System Events ({total})</h2>
          <span className="text-xs text-slate-400">Sorted chronologically (latest first)</span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold">
              <tr>
                <th className="px-6 py-3.5">Timestamp</th>
                <th className="px-6 py-3.5">Order</th>
                <th className="px-6 py-3.5">Event Type</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Details / Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 font-mono">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-brand-600" />
                    Loading event logs...
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400">
                    No events found.
                  </td>
                </tr>
              ) : (
                events.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-slate-500">
                      <div>{new Date(evt.createdAt).toLocaleTimeString()}</div>
                      <div className="text-[10px] text-slate-400 font-sans">
                        {new Date(evt.createdAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-900 whitespace-nowrap font-sans">
                      {evt.order ? (
                        <>
                          #{evt.order.shopifyOrderNumber}
                          <span className="block text-[11px] text-slate-500 font-normal">
                            {evt.order.customerName}
                          </span>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold border ${getEventBadgeClass(
                          evt.eventType
                        )}`}
                      >
                        {evt.eventType}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap font-sans font-semibold">
                      <span className="inline-flex items-center text-emerald-700 space-x-1">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>SUCCESS</span>
                      </span>
                    </td>
                    <td className="px-6 py-4 max-w-md font-sans">
                      {evt.payload ? (
                        <div className="flex items-center space-x-2">
                          <span className="truncate text-xs text-slate-600 font-mono bg-slate-50 p-1 rounded border border-slate-200 block max-w-xs">
                            {evt.payload}
                          </span>
                          <button
                            onClick={() => setSelectedPayload(evt.payload)}
                            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded shrink-0"
                            title="Inspect JSON"
                          >
                            <Code className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400 text-xs italic">None</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* JSON Payload Inspector Modal */}
      {selectedPayload && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Event Payload Inspector</h3>
            <pre className="p-4 bg-slate-900 text-emerald-400 text-xs font-mono rounded-xl overflow-x-auto max-h-80">
              {(() => {
                try {
                  return JSON.stringify(JSON.parse(selectedPayload), null, 2);
                } catch {
                  return selectedPayload;
                }
              })()}
            </pre>
            <div className="flex justify-end">
              <button
                onClick={() => setSelectedPayload(null)}
                className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
