export type Status = 'scheduled' | 'live' | 'finished' | 'postponed'
export type Result = 'W' | 'D' | 'L'

export interface TeamRef { id: number; name: string; short: string; color: string | null; logo: string | null; venue?: string | null }
export interface LeagueRef { id: number; name: string; country: string; code: string; season: number; logo: string | null; flag?: string | null; type?: string | null; live_count?: number }
export interface CountryLeagues { country: string; flag: string | null; leagues: LeagueRef[] }
export interface Brief { p_home: number; p_draw: number; p_away: number }

export interface MatchSummary {
  id: number
  status: Status
  status_short: string
  minute: number | null
  kickoff: string
  round: string | null
  venue: string | null
  season: number
  league: LeagueRef
  home: TeamRef
  away: TeamRef
  score: { home: number | null; away: number | null }
  ht: { home: number; away: number } | null
  prediction: Brief | null
  is_home?: boolean
}

export interface MatchEvent {
  id: number; minute: number; extra: number | null
  type: 'goal' | 'yellow_card' | 'red_card' | 'substitution' | 'corner'
  side: 'home' | 'away' | null; player: string | null; detail: string | null
}

export interface Factor { feature: string; label: string; impact: number; favours: 'home' | 'away' | 'neutral' }
export interface PredictionFull extends Brief {
  pick: 'home' | 'draw' | 'away'
  expected_home_goals: number; expected_away_goals: number
  top_scores: { home: number; away: number; p: number }[]
  factors: Factor[]; preview_text: string | null; model: string; created_at: string; retro?: boolean
}

export interface FormGame {
  match_id: number; date: string; home: boolean; result: Result; gf: number; ga: number
  opponent: { id: number; name: string; short: string }; score: string; home_team: string; away_team: string
  home_team_id?: number; away_team_id?: number; home_logo?: string | null; away_logo?: string | null
  league?: { id: number; name: string; logo: string | null }
}
export interface WDLRecord { n: number; w: number; d: number; l: number; gf: number; ga: number; gf_avg: number | null; ga_avg: number | null; win_rate: number | null; points: number }
export interface CompareRow { key: string; label: string; home: string | null; away: string | null; home_value: number | null; away_value: number | null; higher_is_better: boolean }

export interface MatchDetail {
  match: MatchSummary
  events: MatchEvent[]
  prediction: PredictionFull | null
  form: { home: FormGame[]; away: FormGame[] }
  recent: { home: FormGame[]; away: FormGame[] }
  upcoming?: { home: MatchSummary[]; away: MatchSummary[] }
  h2h: { summary: WDLRecord; matches: FormGame[] }
  compare: CompareRow[]
  other_live: MatchSummary[]
  referee: string | null
  stats: MatchStats | null
  lineups: Lineups | null
}

export interface StatRow { key: string; label: string; home: number; away: number; home_text: string; away_text: string }
export interface MatchStats { source: string | null; periods: { key: string; label: string; groups: { title: string; rows: StatRow[] }[] }[] }
export interface LineupPlayer { num: number; name: string; pos: 'G' | null; captain: boolean; rating: number | null; in: number | null; out: number | null }
export interface TeamLineup {
  formation: string; coach: string | null; rating?: number | null
  start: LineupPlayer[]; subs: LineupPlayer[]; missing: { name: string; reason: string }[]
}
export interface Lineups { home: TeamLineup; away: TeamLineup; source: string | null }

export interface DayMatches {
  date: string
  counts: { all: number; live: number; scheduled: number; finished: number }
  groups: { league: LeagueRef; matches: MatchSummary[] }[]
}

export interface StandingRow {
  rank: number; team: TeamRef; played: number; win: number; draw: number; lose: number
  gf: number; ga: number; gd: number; points: number; form: Result[]; zone: 'cl' | 'el' | 'relegation' | null
  group?: string | null; note?: string | null
}
export interface Standings {
  league: LeagueRef; venue: string; round: number | null; table: StandingRow[]; upcoming: MatchSummary[]; results?: MatchSummary[]
  season_stats: { matches: number; goals_per_match: number; home_win: number; draw: number; away_win: number } | null
}

export interface TeamDetail {
  team: TeamRef; league: LeagueRef; rank: number | null; points: number | null; played: number
  elo: number; elo_change_5: number; gf_avg: number | null; ga_avg: number | null; goals_for: number; goals_against: number
  clean_sheets: number; form: FormGame[]; results?: FormGame[]; live?: MatchSummary[]; elo_history: { date: string; elo: number }[]
  venues: { home: WDLRecord; away: WDLRecord }; upcoming: MatchSummary[]; opponents: TeamRef[]
}

export interface ModelMetrics { accuracy: number; f1_macro: number; log_loss: number; brier: number; best_iteration?: number }
export interface ModelInfo {
  available: boolean; id?: number; name?: string; version?: string; algorithm?: string; trained_at?: string
  accuracy?: number; f1_score?: number; log_loss?: number; brier_score?: number
  details?: {
    test: ModelMetrics
    comparison: { [k: string]: ModelMetrics }
    confusion_matrix: number[][]
    confusion_matrix_argmax?: number[][]
    test_argmax?: ModelMetrics
    decision?: { key: string; weights: number[] }
    calibration: { predicted: number; observed: number; n: number }[]
    feature_importance: { feature: string; label: string; value: number }[]
    poisson: { mae: number; rho: number }
    dataset: { source: string; leagues: string[]; train_seasons: string; test_season: string; n_train: number; n_test: number; n_features: number }
  }
}

export interface Featured { match: MatchSummary; pick: 'home' | 'away'; probability: number }

export interface ScorerRow { player: string; photo: string | null; goals: number; team: TeamRef | null; league: LeagueRef | null }
export interface Scorers { source: 'api' | 'events'; rows: ScorerRow[] }
export interface Verdict { pick: 'home' | 'draw' | 'away'; actual: 'home' | 'draw' | 'away'; correct: boolean; score_in_top3: boolean }
export interface NewsItem { id: number; match: MatchSummary; title: string; excerpt: string; created_at: string; retro?: boolean; verdict?: Verdict | null }
export interface NewsPage { total: number; items: NewsItem[] }
