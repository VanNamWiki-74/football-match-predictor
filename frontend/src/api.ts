import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { CountryLeagues, NewsPage, DayMatches, Featured, LeagueRef, MatchDetail, MatchSummary, ModelInfo, NewsItem, Scorers, Standings, TeamDetail, CompareRow, TeamRef } from './types'

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json() as Promise<T>
}

export const useLeagues = () => useQuery({ queryKey: ['leagues'], queryFn: () => get<LeagueRef[]>('/api/leagues'), refetchInterval: 60_000 })

export const useDayMatches = (date: string) =>
  useQuery({ queryKey: ['matches', date], queryFn: () => get<DayMatches>(`/api/matches?date=${date}`), refetchInterval: 60_000 })

export const useMatch = (id: number) => useQuery({ queryKey: ['match', id], queryFn: () => get<MatchDetail>(`/api/matches/${id}`) })

export const useStandings = (leagueId: number, venue: string) =>
  useQuery({ queryKey: ['standings', leagueId, venue], enabled: leagueId > 0, queryFn: () => get<Standings>(`/api/leagues/${leagueId}/standings?venue=${venue}`) })

export const useTeam = (id: number) => useQuery({ queryKey: ['team', id], queryFn: () => get<TeamDetail>(`/api/teams/${id}`) })

export const useTeamCompare = (id: number, other: number | null) =>
  useQuery({
    queryKey: ['compare', id, other],
    enabled: other != null,
    queryFn: () => get<{ team: TeamRef; other: TeamRef; rows: CompareRow[] }>(`/api/teams/${id}/compare/${other}`),
  })

export const useModel = () => useQuery({ queryKey: ['model'], queryFn: () => get<ModelInfo>('/api/model') })
export const useFeatured = () => useQuery({ queryKey: ['featured'], queryFn: () => get<Featured[]>('/api/predictions/featured') })
export const useUpcoming = (limit = 6) =>
  useQuery({ queryKey: ['matches', 'upcoming', limit], queryFn: () => get<MatchSummary[]>(`/api/home/upcoming?limit=${limit}`), refetchInterval: 60_000 })
export const useScorers = (limit = 5) =>
  useQuery({ queryKey: ['scorers', limit], queryFn: () => get<Scorers>(`/api/home/scorers?limit=${limit}`), refetchInterval: 120_000 })
export const useNews = (limit = 4) => useQuery({ queryKey: ['news', limit], queryFn: () => get<NewsItem[]>(`/api/news?limit=${limit}`) })

export const useLeaguesAll = (q: string) =>
  useQuery({ queryKey: ['leagues-all', q], staleTime: 300_000, queryFn: () => get<CountryLeagues[]>(`/api/leagues/all${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`) })

export const useNewsPage = (status: 'upcoming' | 'finished', leagueId: number | null, limit: number) =>
  useQuery({
    queryKey: ['news', status, leagueId, limit],
    placeholderData: (prev) => prev,
    queryFn: () => get<NewsPage>(`/api/news?status=${status}&limit=${limit}${leagueId ? `&league_id=${leagueId}` : ''}`),
  })
export const useNewsLeagues = () => useQuery({ queryKey: ['news-leagues'], staleTime: 600_000, queryFn: () => get<LeagueRef[]>('/api/news/leagues') })

export const useSearch = (q: string) =>
  useQuery({
    queryKey: ['search', q],
    enabled: q.trim().length >= 2,
    staleTime: 60_000,
    queryFn: () => get<{ leagues: LeagueRef[]; teams: TeamRef[] }>(`/api/search?q=${encodeURIComponent(q.trim())}`),
  })

export const useSystem = () =>
  useQuery({ queryKey: ['system'], queryFn: () => get<{ demo_mode: boolean; quota: { used: number; limit: number } }>('/api/system/status') })

export function useLiveChannel(path: string, invalidate: unknown[][]) {
  const qc = useQueryClient()
  const key = JSON.stringify(invalidate)
  useEffect(() => {
    let ws: WebSocket | null = null
    let retry: number | undefined
    let closed = false
    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      ws = new WebSocket(`${proto}://${location.host}${path}`)
      ws.onmessage = () => {
        for (const k of JSON.parse(key) as unknown[][]) qc.invalidateQueries({ queryKey: k })
      }
      ws.onclose = () => {
        if (!closed) retry = window.setTimeout(connect, 3000)
      }
    }
    connect()
    return () => {
      closed = true
      window.clearTimeout(retry)
      ws?.close()
    }
  }, [path, key, qc])
}
