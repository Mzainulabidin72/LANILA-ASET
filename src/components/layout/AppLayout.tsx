import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import BottomNav from './BottomNav'
import Logo from '@/components/ui/Logo'
import InstallBanner from '@/components/pwa/InstallBanner'
import SyncBar from '@/components/pwa/SyncBar'
import UpdatePrompt from '@/components/pwa/UpdatePrompt'
import { ToastProvider } from '@/components/ui/Toast'
import { OfflineProvider } from '@/contexts/OfflineContext'
import { PrivacyProvider } from '@/contexts/PrivacyContext'
import { useDemo } from '@/contexts/DemoContext'
import { RefreshCw } from 'lucide-react'

function DemoModeBar() {
  const { demoMode, resetDemoData } = useDemo()
  if (!demoMode) return null
  return (
    <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200 lg:px-8">
      <span><strong>DEMO DATA</strong> - Data contoh terisolasi tersimpan di browser.</span>
      <button type="button" onClick={resetDemoData} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40">
        <RefreshCw size={14} /> Reset demo
      </button>
    </div>
  )
}

export default function AppLayout() {
  return (
    <ToastProvider>
      <PrivacyProvider>
        <OfflineProvider>
          <div className="min-h-screen">
            <Sidebar />
            <div className="lg:pl-64">
              <SyncBar />
              <DemoModeBar />
              {/* Header ringkas khusus HP */}
              <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 lg:hidden">
                <Logo size={32} />
              </header>
              <InstallBanner />
              <main id="main" className="pb-nav px-4 py-5 lg:px-8 lg:pb-10">
                <div className="mx-auto max-w-6xl">
                  <Outlet />
                </div>
              </main>
            </div>
            <BottomNav />
            <UpdatePrompt />
          </div>
        </OfflineProvider>
      </PrivacyProvider>
    </ToastProvider>
  )
}
