import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import Header from './components/Header'
import Home from './pages/Home'
import MatchPage from './pages/Match'
import LivePage from './pages/Live'
import LeaguePage from './pages/League'
import TeamPage from './pages/Team'
import ModelPage from './pages/Model'

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Header />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/live" element={<LivePage />} />
          <Route path="/match/:id" element={<MatchPage />} />
          <Route path="/league/:id" element={<LeaguePage />} />
          <Route path="/team/:id" element={<TeamPage />} />
          <Route path="/model" element={<ModelPage />} />
          <Route path="*" element={<p className="p-10 text-center text-muted">Không tìm thấy trang.</p>} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
