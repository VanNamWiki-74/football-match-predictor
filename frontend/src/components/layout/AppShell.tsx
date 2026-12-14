import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import siteBg from '../../assets/backgrounds/site-stadium.webp'
import AppHeader from './AppHeader'
import CompetitionSidebar from './CompetitionSidebar'

export default function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  return (
    <div className="relative isolate flex min-h-screen flex-col text-fg">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-bg bg-cover bg-[position:left_center] bg-no-repeat"
        style={{ backgroundImage: `linear-gradient(rgba(11,11,11,.35), rgba(11,11,11,.55)), url(${siteBg})` }}
      />
      <AppHeader />
      <div className="flex flex-1 items-stretch">
        <aside className="hidden w-[208px] shrink-0 border-r border-white/5 bg-black/15 md:block xl:w-[248px]">
          <div className="sticky top-[var(--header-h,80px)] h-[calc(100vh-var(--header-h,80px))]">
            <div className="h-full overflow-y-auto px-3 py-5 xl:px-4">
              <CompetitionSidebar />
            </div>
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-4 md:px-[30px] md:py-6">
          <div>
            <div className="mb-4 md:hidden"><CompetitionSidebar layout="strip" /></div>
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
