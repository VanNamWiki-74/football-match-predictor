from __future__ import annotations

import hashlib
import random
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pandas as pd

from .config import settings
from .db import Base, SessionLocal, engine, init_db, utcnow
from .ml.data import load_all
from .demo_data import API_TEAM_IDS, DEMO_LINEUPS, LEAGUE_LOGO, SHOWCASE, TEAM_LOGO
from .models import FINISHED, LIVE, SCHEDULED, League, Match, MatchEvent, MatchExtra, Team
from .services import stats
from .services.demo import squad
from .services.match_extras import CSV_COLS, csv_stats, refresh_demo_stats
from .services.prediction import predict_match
from .services.sync import _short

LONDON = ZoneInfo("Europe/London")

LEAGUES = {"E0": (39, "Premier League", "Anh", "ENG"), "SP1": (140, "La Liga", "Tây Ban Nha", "ESP"),
           "F1": (61, "Ligue 1", "Pháp", "FRA")}

DISPLAY = {
    "Man City": "Manchester City", "Man United": "Manchester United", "Nott'm Forest": "Nottingham Forest",
    "Leeds": "Leeds United", "Hull": "Hull City", "Ipswich": "Ipswich Town", "Coventry": "Coventry City",
    "Ath Madrid": "Atlético Madrid", "Ath Bilbao": "Athletic Club", "Betis": "Real Betis", "Celta": "Celta Vigo",
    "Espanol": "Espanyol", "Sociedad": "Real Sociedad", "Vallecano": "Rayo Vallecano", "La Coruna": "Deportivo La Coruña",
    "Santander": "Racing Santander", "Malaga": "Málaga", "Oviedo": "Real Oviedo", "St Etienne": "Saint-Étienne",
}

META = {
    "Arsenal": ("ARS", "#C8102E", "Emirates"), "Manchester City": ("MCI", "#4A8FCC", "Etihad"),
    "Liverpool": ("LIV", "#B5121B", "Anfield"), "Chelsea": ("CHE", "#034694", "Stamford Bridge"),
    "Tottenham": ("TOT", "#1F2A44", "Tottenham Hotspur Stadium"), "Aston Villa": ("AVL", "#670E36", "Villa Park"),
    "Newcastle": ("NEW", "#2B2B2B", "St James' Park"), "Brighton": ("BHA", "#0057B8", "Amex"),
    "Manchester United": ("MUN", "#DA291C", "Old Trafford"), "Fulham": ("FUL", "#333333", "Craven Cottage"),
    "Brentford": ("BRE", "#C8102E", "Gtech Community Stadium"), "Crystal Palace": ("CRY", "#1B458F", "Selhurst Park"),
    "Bournemouth": ("BOU", "#B50E12", "Vitality Stadium"), "Everton": ("EVE", "#003399", "Hill Dickinson Stadium"),
    "Nottingham Forest": ("NFO", "#DD0000", "City Ground"), "Leeds United": ("LEE", "#1D428A", "Elland Road"),
    "Sunderland": ("SUN", "#C8102E", "Stadium of Light"), "Hull City": ("HUL", "#D97A00", "MKM Stadium"),
    "Ipswich Town": ("IPS", "#1F4E9E", "Portman Road"), "Coventry City": ("COV", "#4AA3DF", "Coventry Building Society Arena"),
    "Real Madrid": ("RMA", "#6B5B2E", "Santiago Bernabéu"), "Barcelona": ("BAR", "#A50044", "Spotify Camp Nou"),
    "Atlético Madrid": ("ATM", "#CB3524", "Metropolitano"), "Athletic Club": ("ATH", "#B5121B", "San Mamés"),
    "Villarreal": ("VIL", "#B39500", "La Cerámica"), "Real Betis": ("BET", "#0B7A3B", "Benito Villamarín"),
    "Real Sociedad": ("RSO", "#0067B1", "Anoeta"), "Sevilla": ("SEV", "#8A1C1C", "Ramón Sánchez-Pizjuán"),
    "Valencia": ("VAL", "#333333", "Mestalla"), "Celta Vigo": ("CEL", "#4A90C2", "Balaídos"),
    "Paris SG": ("PSG", "#004170", "Parc des Princes"), "Marseille": ("OM", "#2A8FC4", "Vélodrome"),
    "Monaco": ("ASM", "#D4202C", "Stade Louis II"), "Lille": ("LIL", "#24305E", "Pierre-Mauroy"),
    "Lyon": ("OL", "#1B3A7A", "Groupama Stadium"), "Nice": ("NIC", "#B0181E", "Allianz Riviera"),
    "Lens": ("RCL", "#C9A100", "Bollaert-Delelis"), "Rennes": ("REN", "#C8102E", "Roazhon Park"),
}
PALETTE = ["#3B4A6B", "#6B3B4A", "#3B6B5A", "#6B5A3B", "#4A3B6B", "#3B5F6B", "#6B3B3B", "#55606B"]

TODAY = [
    ("E0", "Man City", "Tottenham", "live", -82, 67, (2, 1)),
    ("E0", "Brighton", "Fulham", "finished", -240, None, (1, 1)),
    ("E0", "Arsenal", "Chelsea", "scheduled", 150, None, None),
    ("E0", "Liverpool", "Newcastle", "scheduled", 300, None, None),
    ("SP1", "Real Madrid", "Barcelona", "live", -69, 54, (1, 0)),
    ("SP1", "Ath Madrid", "Sevilla", "scheduled", 420, None, None),
    ("F1", "Paris SG", "Marseille", "ht", -60, 45, (0, 0)),
    ("F1", "Lyon", "Nice", "finished", -300, None, (2, 0)),
    ("F1", "Monaco", "Lille", "scheduled", 360, None, None),
    ("E0", "Aston Villa", "Man United", "scheduled", 60 * 25, None, None),
    ("E0", "Everton", "Leeds", "scheduled", 60 * 26, None, None),
    ("SP1", "Villarreal", "Betis", "scheduled", 60 * 25 + 30, None, None),
    ("F1", "Lens", "Rennes", "scheduled", 60 * 27, None, None),
]

LIVE_EVENTS = {
    ("Manchester City", "Tottenham"): [
        (23, "home", "goal", "E. Haaland", "Kiến tạo: P. Foden"), (31, "away", "yellow_card", "C. Romero", "Phạm lỗi"),
        (41, "away", "goal", "D. Solanke", "Kiến tạo: J. Maddison"), (46, "away", "substitution", "B. Johnson", "Ra: P. Sarr"),
        (58, "home", "goal", "P. Foden", "Kiến tạo: B. Silva"), (62, "home", "yellow_card", "Rodri", "Phạm lỗi chiến thuật"),
        (64, "home", "substitution", "O. Marmoush", "Ra: J. Doku"),
    ],
    ("Real Madrid", "Barcelona"): [
        (12, "away", "yellow_card", "Pedri", "Phạm lỗi"), (38, "home", "goal", "K. Mbappé", "Kiến tạo: J. Bellingham"),
        (51, "home", "yellow_card", "A. Tchouaméni", "Phạm lỗi"),
    ],
    ("Paris SG", "Marseille"): [(27, "away", "yellow_card", "A. Rabiot", "Phạm lỗi"), (39, "home", "yellow_card", "Vitinha", "Phạm lỗi")],
}


def _kickoff_utc(row) -> datetime:
    t = getattr(row, "time", None)
    hh, mm = (15, 0)
    if isinstance(t, str) and ":" in t:
        hh, mm = (int(x) for x in t.split(":")[:2])
    local = datetime(row.date.year, row.date.month, row.date.day, hh, mm, tzinfo=LONDON)
    return local.astimezone(timezone.utc).replace(tzinfo=None)


def _load_with_time() -> pd.DataFrame:
    df = load_all()
    times = []
    for path in sorted((settings.data_dir / "raw").glob("*.csv")):
        div, code = path.stem.split("_")
        raw = pd.read_csv(path, encoding="latin-1", on_bad_lines="skip", usecols=lambda c: c in {"Date", "HomeTeam", "AwayTeam", "Time", "Referee", *CSV_COLS})
        if "Time" in raw:
            raw["date"] = pd.to_datetime(raw["Date"], dayfirst=True, errors="coerce")
            extra = [c for c in ("Referee", *CSV_COLS) if c in raw]
            times.append(raw.assign(div=div).rename(columns={"HomeTeam": "home", "AwayTeam": "away", "Time": "time"})[["div", "date", "home", "away", "time", *extra]])
    if times:
        t = pd.concat(times).dropna(subset=["date"]).drop_duplicates(["div", "date", "home", "away"])
        t["home"], t["away"] = t["home"].str.strip(), t["away"].str.strip()
        df = df.merge(t, on=["div", "date", "home", "away"], how="left")
    return df


def seed(reset: bool = True) -> None:
    if reset:
        keep = ("models", "training_runs")
        Base.metadata.drop_all(engine, tables=[t for name, t in Base.metadata.tables.items() if name not in keep])
    init_db()
    prng = random.Random(7)
    now = utcnow()
    season = settings.season
    df = _load_with_time()

    with SessionLocal() as db:
        teams: dict[tuple[str, str], Team] = {}
        leagues: dict[str, League] = {}
        for order, (div, (api_id, name, country, code)) in enumerate(LEAGUES.items()):
            lg = League(name=name, country=country, code=code, api_league_id=api_id, season=season, sort_order=order,
                        logo_url=LEAGUE_LOGO.format(api_id))
            db.add(lg)
            db.flush()
            leagues[div] = lg
            ldf = df[(df["div"] == div) & (df["season"].isin([season - 1, season]))]
            for csv_name in sorted(set(ldf.home) | set(ldf.away)):
                disp = DISPLAY.get(csv_name, csv_name)
                short, color, venue = META.get(disp, (_short(disp),
                                                       PALETTE[int(hashlib.md5(disp.encode()).hexdigest(), 16) % len(PALETTE)], None))
                api_tid = API_TEAM_IDS.get(disp)
                t = Team(name=disp, short_name=short, color=color, venue=venue, league_id=lg.id, api_team_id=api_tid,
                         logo_url=TEAM_LOGO.format(api_tid) if api_tid else None)
                db.add(t)
                teams[(div, csv_name)] = t
            db.flush()
            for r in ldf.itertuples(index=False):
                h, a = teams[(div, r.home)], teams[(div, r.away)]
                m = Match(league_id=lg.id, season=int(r.season), home_team_id=h.id, away_team_id=a.id,
                          match_date=_kickoff_utc(r), venue=h.venue, status=FINISHED, status_short="FT",
                          home_goals=int(r.hg), away_goals=int(r.ag), home_score_live=int(r.hg), away_score_live=int(r.ag))
                row = r._asdict()
                st, ref = csv_stats(row), row.get("Referee")
                if st or isinstance(ref, str):
                    m.extra = MatchExtra(stats=st, stats_source="football-data.co.uk" if st else None,
                                         referee=ref.strip() if isinstance(ref, str) else None)
                db.add(m)
            db.commit()
            stats.recompute_team_statistics(db, lg.id)

        todays = []
        for div, hname, aname, state, offset, minute, score in TODAY:
            if (div, hname) not in teams or (div, aname) not in teams:
                print(f"skip demo fixture {hname} - {aname} (team not in data)")
                continue
            lg, h, a = leagues[div], teams[(div, hname)], teams[(div, aname)]
            played = len([m for m in stats.finished_for_team(db, h.id) if m.season == season])
            m = Match(league_id=lg.id, season=season, round=f"Vòng {played + 1}", home_team_id=h.id, away_team_id=a.id,
                      match_date=(now + timedelta(minutes=offset)).replace(second=0, microsecond=0), venue=h.venue,
                      status=SCHEDULED, status_short="NS")
            db.add(m)
            db.flush()
            todays.append((m, state, minute, score))
        db.commit()

        showcase = _add_showcase(db, leagues, teams)

        for m, *_ in todays:
            db.refresh(m)
            predict_match(db, m)
        db.commit()

        for m, state, minute, score in todays:
            if state == "scheduled":
                continue
            m.home_score_live, m.away_score_live = score
            if state == "finished":
                m.status, m.status_short = FINISHED, "FT"
                m.home_goals, m.away_goals = score
                _fake_events(m, score, prng)
            else:
                m.status = LIVE
                m.status_short = "HT" if state == "ht" else ("2H" if minute > 45 else "1H")
                m.current_minute = minute
                for mi, side, kind, player, detail in LIVE_EVENTS.get((m.home_team.name, m.away_team.name), []):
                    team = m.home_team if side == "home" else m.away_team
                    m.events.append(MatchEvent(match_id=m.id, minute=mi, event_type=kind, team_id=team.id, player_name=player,
                                               detail=detail, event_key=f"seed|{mi}|{kind}|{team.id}|{player}"))
            if m.status == FINISHED or (m.current_minute or 0) >= 45:
                first_half = [e for e in m.events if e.event_type == "goal" and e.minute <= 45]
                m.ht_home = sum(e.team_id == m.home_team_id for e in first_half)
                m.ht_away = sum(e.team_id == m.away_team_id for e in first_half)
            lineups = DEMO_LINEUPS.get((m.home_team.name, m.away_team.name))
            m.extra = MatchExtra(stats_source="demo", lineups=lineups, lineups_source="demo" if lineups else None)
            db.flush()
            refresh_demo_stats(m)
        if showcase is not None:
            _finish_showcase(showcase)
        db.commit()
        if showcase is not None:
            stats.recompute_team_statistics(db, showcase.league_id)
        local_now = now.replace(tzinfo=timezone.utc).astimezone(settings.tz)
        print(f"Seeded {db.query(Match).count()} matches, {db.query(Team).count()} teams. Local time {local_now:%H:%M %d/%m}.")


def _add_showcase(db, leagues: dict, teams: dict) -> Match | None:
    sc = SHOWCASE
    key_h, key_a = (sc["div"], sc["home"]), (sc["div"], sc["away"])
    if key_h not in teams or key_a not in teams:
        return None
    h, a = teams[key_h], teams[key_a]
    m = Match(league_id=leagues[sc["div"]].id, season=settings.season, round=sc["round"], home_team_id=h.id, away_team_id=a.id,
              match_date=datetime(*sc["kickoff_utc"]), venue=sc["venue"], status=SCHEDULED, status_short="NS")
    db.add(m)
    db.flush()
    db.refresh(m)
    predict_match(db, m)
    return m


def _finish_showcase(m: Match) -> None:
    sc = SHOWCASE
    m.status, m.status_short = FINISHED, "FT"
    m.home_goals, m.away_goals = sc["score"]
    m.home_score_live, m.away_score_live = sc["score"]
    m.ht_home, m.ht_away = sc["ht"]
    for minute, extra, side, kind, player, detail in sc["events"]:
        team = m.home_team if side == "home" else m.away_team
        m.events.append(MatchEvent(match_id=m.id, minute=minute, extra_minute=extra, event_type=kind, team_id=team.id,
                                   player_name=player, detail=detail, event_key=f"showcase|{minute}|{kind}|{team.id}|{player}"))
    m.extra = MatchExtra(referee=sc["referee"], stats=sc["stats"], stats_source="Flashscore (13/12/2026)",
                         lineups=sc["lineups"], lineups_source="Flashscore (13/12/2026)")


def _fake_events(m: Match, score: tuple[int, int], rng: random.Random) -> None:
    minutes = sorted(rng.sample(range(3, 90), score[0] + score[1] + 2))
    sides = ["home"] * score[0] + ["away"] * score[1]
    rng.shuffle(sides)
    for i, side in enumerate(sides):
        team = m.home_team if side == "home" else m.away_team
        p = rng.choice(squad(team.name))
        m.events.append(MatchEvent(match_id=m.id, minute=minutes[i], event_type="goal", team_id=team.id, player_name=p,
                                   event_key=f"seed|{minutes[i]}|goal|{team.id}|{p}"))
    for minute in minutes[len(sides):]:
        team = rng.choice([m.home_team, m.away_team])
        p = rng.choice(squad(team.name))
        m.events.append(MatchEvent(match_id=m.id, minute=minute, event_type="yellow_card", team_id=team.id, player_name=p,
                                   detail="Phạm lỗi", event_key=f"seed|{minute}|yc|{team.id}|{p}"))


if __name__ == "__main__":
    seed()
