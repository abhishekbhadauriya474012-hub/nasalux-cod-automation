import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { DashboardPage } from './pages/DashboardPage';
import { TestOrdersPage } from './pages/TestOrdersPage';
import { MockWhatsAppPage } from './pages/MockWhatsAppPage';
import { EventsPage } from './pages/EventsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#f8fafc] flex flex-col selection:bg-brand-500 selection:text-white">
        <Navbar />
        <main className="flex-1 pb-16">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/admin" element={<DashboardPage />} />
            <Route path="/test-orders" element={<TestOrdersPage />} />
            <Route path="/mock-whatsapp" element={<MockWhatsAppPage />} />
            <Route path="/admin/events" element={<EventsPage />} />
            <Route path="/admin/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
        <footer className="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-400">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>© {new Date().getFullYear()} Nasalux Ecommerce Automation. All rights reserved.</span>
            <span className="font-mono text-[11px] text-slate-400">
              Provider: <span className="font-bold text-slate-700">MockWhatsAppProvider</span> (Meta Cloud API Ready)
            </span>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
