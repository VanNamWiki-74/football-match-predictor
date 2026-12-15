import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import AppShell from './components/layout/AppShell'
import Home from './pages/Home'
import FixturesPage from './pages/Fixtures'
import NewsPage from './pages/News'
import MatchPage from './pages/Match'
import LivePage from './pages/Live'
import LeaguePage from './pages/League'
import TeamPage from './pages/Team'
import ModelPage from './pages/Model'
import LeaguesPage from './pages/Leagues'

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <AppShell>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/live" element={<LivePage />} />
          <Route path="/fixtures" element={<FixturesPage />} />
          <Route path="/news" element={<NewsPage />} />
          <Route path="/match/:id" element={<MatchPage />} />
          <Route path="/leagues" element={<LeaguesPage />} />
          <Route path="/league/:id" element={<LeaguePage />} />
          <Route path="/team/:id" element={<TeamPage />} />
          <Route path="/model" element={<ModelPage />} />
          <Route path="*" element={<p className="card p-10 text-center text-secondary">Không tìm thấy trang.</p>} />
        </Routes>
        </AppShell>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
