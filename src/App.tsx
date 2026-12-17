/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Bell,
  Database,
  LogOut,
  Moon,
  Search,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import type {
  ClientRecord,
  ClienixUser,
  ConnectionStatus,
  CustomColumnDef,
  DocumentItem,
} from './types/clienix.ts';
import { fetchClientsApi, fetchHealth, setAuthToken } from './lib/api.ts';
import { ClienixMark } from './components/ClienixMark.tsx';
import { ClientsListView } from './components/ClientsListView.tsx';
import { ClientDetailView } from './components/ClientDetailView.tsx';
import { ConnectionModal } from './components/ConnectionModal.tsx';
import { DocumentViewerModal } from './components/DocumentViewerModal.tsx';
import { LoginView } from './components/LoginView.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { RemindersView } from './components/RemindersView.tsx';
import { SearchDocsView } from './components/SearchDocsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';

type NavTab = 'clients' | 'archive' | 'search' | 'reminders' | 'settings';

const DEFAULT_STATUS: ConnectionStatus = {
  mode: 'demo',
  connected: true,
  hostLabel: 'Demo Mode',
  port: 5432,
  dbname: 'demo',
  archiveConfigured: true,
  envConfigured: false,
};

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('clienix_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(DEFAULT_STATUS);
  const [connModalOpen, setConnModalOpen] = useState(false);

  const [user, setUser] = useState<ClienixUser | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('clients');
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);

  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [activeTotal, setActiveTotal] = useState(0);
  const [archivedTotal, setArchivedTotal] = useState(0);
  const [customColumns, setCustomColumns] = useState<CustomColumnDef[]>([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [clientsError, setClientsError] = useState('');

  const [activeDoc, setActiveDoc] = useState<{ doc: DocumentItem; clientName: string } | null>(null);

  // Sync Tailwind dark mode class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('clienix_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  // Load initial backend connection status
  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((res) => {
        if (active && res.status) setConnectionStatus(res.status);
      })
      .catch(() => {
        // Offline / server starting
      });
    return () => {
      active = false;
    };
  }, []);

  const loadClients = useCallback(
    async (archivedMode: boolean) => {
      if (!user) return;
      setClientsLoading(true);
      setClientsError('');
      try {
        const res = await fetchClientsApi(archivedMode);
        setClients(res.clients);
        setActiveTotal(res.active_total);
        setArchivedTotal(res.archived_total);
        setCustomColumns(res.custom_columns || []);
      } catch (err) {
        setClientsError(err instanceof Error ? err.message : 'تعذر تحميل قائمة العملاء.');
      } finally {
        setClientsLoading(false);
      }
    },
    [user]
  );

  // Fetch clients whenever user logs in or switches between active/archived list
  useEffect(() => {
    if (!user) return;
    if (activeTab === 'clients' || activeTab === 'archive') {
      void loadClients(activeTab === 'archive');
    }
  }, [user, activeTab, loadClients]);

  const handleLoggedIn = (token: string, loggedUser: ClienixUser) => {
    setAuthToken(token);
    setUser(loggedUser);
    setActiveTab('clients');
    setSelectedClientId(null);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setClients([]);
    setSelectedClientId(null);
    setActiveDoc(null);
  };

  const handleConnectionUpdated = (next: ConnectionStatus) => {
    setConnectionStatus(next);
    // Reset active session if backend DB source switched
    if (user) {
      handleLogout();
    }
  };

  const canEditConn =
    connectionStatus.mode === 'demo' || user?.role === 'admin';

  if (!user) {
    return (
      <>
        <LoginView
          theme={theme}
          onToggleTheme={toggleTheme}
          connectionStatus={connectionStatus}
          onOpenConnectionModal={() => setConnModalOpen(true)}
          onLoggedIn={handleLoggedIn}
        />
        {connModalOpen && (
          <ConnectionModal
            status={connectionStatus}
            canEditConfig={canEditConn}
            onClose={() => setConnModalOpen(false)}
            onUpdated={handleConnectionUpdated}
          />
        )}
        <OfflineIndicator />
      </>
    );
  }

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'clients', label: 'العملاء', icon: <Users className="w-5 h-5" /> },
    { id: 'archive', label: 'الحفظ', icon: <Archive className="w-5 h-5" /> },
    { id: 'search', label: 'بحث ملفات', icon: <Search className="w-5 h-5" /> },
    { id: 'reminders', label: 'التذكيرات', icon: <Bell className="w-5 h-5" /> },
    { id: 'settings', label: 'الإعدادات', icon: <Settings className="w-5 h-5" /> },
  ];

  const handleNavClick = (tab: NavTab) => {
    setActiveTab(tab);
    setSelectedClientId(null);
  };

  const isArchiveMode = activeTab === 'archive';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#eef4fb] dark:bg-[#061226] text-[#071934] dark:text-slate-100">
      {/* Desktop Sidebar Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen bg-[#071934] text-white border-l border-sky-300/15">
        <div className="p-5 border-b border-sky-200/15 flex items-center gap-3">
          <ClienixMark size="md" />
          <div className="min-w-0">
            <div className="text-base font-extrabold tracking-wider">CLIENIX</div>
            <div className="text-[11px] text-sky-300 truncate">عارض الموبايل · للقراءة فقط</div>
          </div>
        </div>

        <nav aria-label="التنقل الرئيسي" className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id && selectedClientId === null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-3 transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-sky-200/15 space-y-3 text-xs">
          <button
            type="button"
            onClick={() => setConnModalOpen(true)}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-between gap-2 text-sky-100 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Database className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="truncate">
                {connectionStatus.mode === 'postgres' ? connectionStatus.hostLabel : 'معاينة تجريبية'}
              </span>
            </span>
          </button>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold text-white truncate">{user.username}</div>
              <div className="text-[11px] text-sky-200/80">
                {user.role === 'admin' ? 'مدير عام' : 'صلاحية عرض'}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="تسجيل الخروج"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-rose-600/80 hover:bg-rose-600 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Sticky Header (Mobile + Desktop context bar, <= 52px) */}
        <header className="sticky top-0 z-30 h-13 px-3 sm:px-6 bg-[#071934] lg:bg-white lg:dark:bg-[#0d1f3d] text-white lg:text-[#071934] lg:dark:text-white border-b border-sky-300/20 lg:border-slate-200 lg:dark:border-sky-900/50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden">
              <ClienixMark size="sm" />
            </div>
            <div className="min-w-0 flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-wide lg:hidden">CLIENIX</span>
              <span className="hidden lg:inline text-sm font-bold text-slate-600 dark:text-slate-300">
                نافذة العرض والمشاركة للقراءة فقط
              </span>
              <span className="text-xs text-sky-300 lg:text-slate-400" aria-hidden="true">·</span>
              <span className="text-xs text-sky-200 lg:text-sky-700 lg:dark:text-sky-300 font-semibold truncate">
                {connectionStatus.mode === 'postgres' ? connectionStatus.hostLabel : 'معاينة تجريبية'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-3 sm:p-6 pb-20 lg:pb-8 max-w-7xl w-full mx-auto">
          {selectedClientId !== null ? (
            <ClientDetailView
              clientId={selectedClientId}
              user={user}
              customColumns={customColumns}
              onBack={() => setSelectedClientId(null)}
              onOpenDoc={(doc, clientName) => setActiveDoc({ doc, clientName })}
            />
          ) : activeTab === 'clients' || activeTab === 'archive' ? (
            <ClientsListView
              title={isArchiveMode ? 'قائمة الحفظ والأرشيف' : 'العملاء النشطين'}
              archived={isArchiveMode}
              clients={clients}
              activeTotal={activeTotal}
              archivedTotal={archivedTotal}
              loading={clientsLoading}
              error={clientsError}
              user={user}
              onSelectClient={(id) => setSelectedClientId(id)}
              onSwitchMode={(arch) => setActiveTab(arch ? 'archive' : 'clients')}
              onRetry={() => void loadClients(isArchiveMode)}
            />
          ) : activeTab === 'search' ? (
            <SearchDocsView
              onOpenDoc={(doc, clientName) => setActiveDoc({ doc, clientName })}
              onSelectClient={(id) => setSelectedClientId(id)}
            />
          ) : activeTab === 'reminders' ? (
            <RemindersView onSelectClient={(id) => setSelectedClientId(id)} />
          ) : (
            <SettingsView
              user={user}
              theme={theme}
              connectionStatus={connectionStatus}
              onToggleTheme={toggleTheme}
              onOpenConnectionModal={() => setConnModalOpen(true)}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Navigation Bar (h-14 = 56px) */}
      <nav
        aria-label="التنقل السفلي للموبايل"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 pb-safe bg-white/95 dark:bg-[#0d1f3d]/95 backdrop-blur-md border-t border-slate-200 dark:border-sky-900/50 grid grid-cols-5"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id && selectedClientId === null;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors cursor-pointer ${
                active
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Status */}
      {activeDoc && (
        <DocumentViewerModal
          doc={activeDoc.doc}
          clientName={activeDoc.clientName}
          onClose={() => setActiveDoc(null)}
        />
      )}

      {connModalOpen && (
        <ConnectionModal
          status={connectionStatus}
          canEditConfig={canEditConn}
          onClose={() => setConnModalOpen(false)}
          onUpdated={handleConnectionUpdated}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
