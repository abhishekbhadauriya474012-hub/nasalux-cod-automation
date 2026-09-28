import React, { useState, useEffect } from 'react';
import {
  Settings,
  ShieldCheck,
  ShoppingBag,
  MessageSquare,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { fetchSettings } from '../services/api';
import { AppSettings } from '../types';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await fetchSettings();
      setSettings(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center space-x-2">
          <Settings className="w-6 h-6 text-brand-600" />
          <span>System & Integration Settings</span>
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Overview of active environment settings, Shopify webhooks, and WhatsApp provider status.
        </p>
      </div>

      {loading ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-brand-600" />
          Loading settings...
        </div>
      ) : settings ? (
        <div className="space-y-6">
          {/* SECTION 1: DEMO MODE */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  1. Demo / Development Mode
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                ACTIVE
              </span>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-700">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-400 block font-medium">Environment</span>
                  <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
                    {settings.environment}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-slate-400 block font-medium">Resend Cooldown</span>
                  <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
                    {settings.resendCooldownMinutes} Minutes
                  </span>
                </div>
              </div>

              <p className="text-slate-500">
                In Demo Mode, the application operates fully without requiring production Meta or Shopify credentials.
                Orders can be simulated locally and tags are logged safely.
              </p>
            </div>
          </div>

          {/* SECTION 2: SHOPIFY CONNECTION */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <ShoppingBag className="w-5 h-5 text-brand-600" />
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  2. Shopify Connection
                </h2>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  settings.shopify.isConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {settings.shopify.isConnected ? 'CONNECTED' : 'SIMULATED / DEMO'}
              </span>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-700">
              <div className="space-y-3">
                <div className="flex items-center justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Store Domain:</span>
                  <span className="font-mono font-bold text-slate-900">{settings.shopify.storeDomain}</span>
                </div>

                <div className="flex items-center justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Authentication Method:</span>
                  <span className="font-bold text-slate-900">
                    {settings.shopify.authMethod === 'CLIENT_CREDENTIALS'
                      ? 'Shopify Client Credentials Grant (Modern / Server-to-Server)'
                      : settings.shopify.authMethod === 'STATIC_TOKEN'
                      ? 'Static Admin Access Token'
                      : 'None (Demo Mode / Unconfigured)'}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Credentials Status:</span>
                  <span className="font-mono text-xs">
                    {settings.shopify.hasClientId && settings.shopify.hasClientSecret ? (
                      <span className="text-emerald-700 font-bold">Client ID & Secret Configured</span>
                    ) : settings.shopify.hasAccessToken ? (
                      <span className="text-emerald-700 font-bold">Admin Token Configured</span>
                    ) : (
                      <span className="text-amber-600 font-medium">No Credentials (Demo Mode Active)</span>
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Admin GraphQL API Version:</span>
                  <span className="font-mono font-bold text-slate-900">{settings.shopify.apiVersion}</span>
                </div>

                <div className="flex items-center justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Webhook Endpoint:</span>
                  <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                    POST {settings.shopify.webhookEndpoint}
                  </span>
                </div>

                <div className="flex items-center justify-between py-2">
                  <span className="text-slate-500 font-medium">Auto-Cancel Shopify Order on Customer Cancel:</span>
                  <span className="font-bold text-slate-900">
                    {settings.autoCancelShopifyOrder ? 'Enabled (True)' : 'Disabled (False - Adds Tag only)'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 3: WHATSAPP CONNECTION */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <MessageSquare className="w-5 h-5 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  3. WhatsApp Integration
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                MOCK MODE
              </span>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Provider Mode:</span>
                  <span className="font-mono font-bold text-slate-900">{settings.whatsapp.mode}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Meta Cloud API:</span>
                  <span className="font-bold text-slate-500">NOT CONNECTED (Intentional for Phase 1)</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Provider Status:</span>
                  <span className="text-emerald-700 font-semibold">{settings.whatsapp.statusMessage}</span>
                </div>
              </div>

              {/* Next Phase Notice */}
              <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 space-y-1">
                <div className="font-bold flex items-center space-x-1.5 text-xs">
                  <Layers className="w-4 h-4 text-sky-600" />
                  <span>Next Phase Architecture Ready</span>
                </div>
                <p className="text-[11px] text-sky-800">
                  {settings.whatsapp.nextPhase} Detailed migration roadmap is available in{' '}
                  <code className="bg-sky-100 px-1 py-0.5 rounded font-mono text-[10px]">
                    docs/FUTURE-META-INTEGRATION.md
                  </code>
                </p>
              </div>
            </div>
          </div>

          {/* SECTION 4: COD DETECTION RULES */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center space-x-2">
              <Layers className="w-5 h-5 text-slate-700" />
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                4. Configured COD Detection Rules
              </h2>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div>
                <span className="font-bold text-slate-700 block mb-2">Payment Gateway Keywords:</span>
                <div className="flex flex-wrap gap-2">
                  {settings.codRules.paymentMethods.map((pm, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono font-medium border border-slate-200"
                    >
                      {pm}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <span className="font-bold text-slate-700 block mb-2">Order Source Match Keywords:</span>
                <div className="flex flex-wrap gap-2">
                  {settings.codRules.sourceNames.map((sn, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono font-medium border border-slate-200"
                    >
                      {sn}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
