from __future__ import annotations

import random

GROUPS: list[tuple[str, list[tuple[str, str]]]] = [
    ("Thống kê chính", [("xg", "Bàn thắng kỳ vọng (xG)"), ("possession", "Kiểm soát bóng"), ("big_chances", "Cơ hội lớn"),
                        ("shots", "Tổng cú sút"), ("shots_on", "Sút trúng đích"), ("corners", "Phạt góc")]),
    ("Dứt điểm", [("shots", "Tổng cú sút"), ("shots_on", "Sút trúng đích"), ("shots_off", "Sút ra ngoài"),
                  ("blocked", "Sút bị chặn"), ("inside_box", "Sút trong vòng cấm"), ("outside_box", "Sút ngoài vòng cấm"),
                  ("woodwork", "Trúng cột/xà")]),
    ("Tấn công", [("box_touches", "Chạm bóng trong vòng cấm đối phương"), ("big_chances", "Cơ hội lớn"),
                  ("corners", "Phạt góc"), ("free_kicks", "Đá phạt"), ("offsides", "Việt vị")]),
    ("Chuyền bóng", [("passes", "Đường chuyền"), ("passes_acc", "Chuyền chính xác"), ("final_third", "Chuyền vào 1/3 cuối sân"),
                     ("crosses", "Tạt bóng"), ("crosses_acc", "Tạt bóng chính xác"), ("key_passes", "Chuyền then chốt")]),
    ("Phòng ngự", [("fouls", "Phạm lỗi"), ("tackles", "Tắc bóng"), ("interceptions", "Cắt bóng"), ("clearances", "Phá bóng")]),
    ("Thủ môn", [("saves", "Cứu thua")]),
    ("Kỷ luật", [("yellow", "Thẻ vàng"), ("red", "Thẻ đỏ")]),
]
PERIODS = [("all", "Cả trận"), ("1h", "Hiệp 1"), ("2h", "Hiệp 2")]
RATIO_OF = {"passes_acc": "passes", "crosses_acc": "crosses"}


def _fmt(key: str, v: float, flat: dict, side: int) -> str:
    if key == "possession":
        return f"{v:.0f}%"
    if key == "xg":
        return f"{v:.2f}"
    base = RATIO_OF.get(key)
    if base and base in flat and flat[base][side]:
        return f"{v:.0f} ({v / flat[base][side] * 100:.0f}%)"
    return f"{v:.0f}"


def stats_payload(stats: dict | None, source: str | None) -> dict | None:
    if not stats:
        return None
    periods = []
    for key, label in PERIODS:
        flat = stats.get(key)
        if not flat:
            continue
        groups = []
        for title, rows in GROUPS:
            out = [
                {"key": k, "label": lab, "home": flat[k][0], "away": flat[k][1],
                 "home_text": _fmt(k, flat[k][0], flat, 0), "away_text": _fmt(k, flat[k][1], flat, 1)}
                for k, lab in rows if k in flat
            ]
            if out:
                groups.append({"title": title, "rows": out})
        periods.append({"key": key, "label": label, "groups": groups})
    return {"periods": periods, "source": source}


CSV_COLS = {"HS": ("shots", 0), "AS": ("shots", 1), "HST": ("shots_on", 0), "AST": ("shots_on", 1),
            "HC": ("corners", 0), "AC": ("corners", 1), "HF": ("fouls", 0), "AF": ("fouls", 1),
            "HY": ("yellow", 0), "AY": ("yellow", 1), "HR": ("red", 0), "AR": ("red", 1)}


def csv_stats(row: dict) -> dict | None:
    flat: dict[str, list] = {}
    for col, (key, side) in CSV_COLS.items():
        v = row.get(col)
        if v is None or v != v:
            continue
        flat.setdefault(key, [0, 0])[side] = int(v)
    if "shots" in flat and "shots_on" in flat:
        flat["shots_off"] = [max(0, flat["shots"][i] - flat["shots_on"][i]) for i in (0, 1)]
    return {"all": flat} if len(flat) >= 4 else None


def simulate_stats(seed: int, minute: int, score: tuple[int, int], cards: tuple[tuple[int, int], tuple[int, int]],
                   strength: float = 0.5) -> dict:
    rng = random.Random(seed)
    minute = max(1, min(minute, 90))
    poss_h = min(72, max(28, round(50 + (strength - 0.5) * 40 + rng.uniform(-6, 6))))

    def half(lo: int, hi: int, factor: float) -> dict:
        span = max(0, min(minute, hi) - lo) / 45
        if span <= 0:
            return {}
        out: dict[str, list] = {}
        for i, share in enumerate((poss_h / 100, 1 - poss_h / 100)):
            r = random.Random(seed * 7 + lo + i)
            att = (0.55 + share) * factor
            shots = round(r.uniform(4, 8) * att * span)
            on = min(shots, round(shots * r.uniform(0.3, 0.45)))
            blocked = min(shots - on, round(shots * r.uniform(0.15, 0.3)))
            inside = round(shots * r.uniform(0.6, 0.8))
            passes = round(r.uniform(190, 260) * share * 2 * span)
            crosses = round(r.uniform(4, 11) * att * span)
            vals = {
                "xg": round(shots * r.uniform(0.07, 0.13), 2), "possession": poss_h if i == 0 else 100 - poss_h,
                "big_chances": round(on * r.uniform(0.2, 0.5)), "shots": shots, "shots_on": on,
                "shots_off": shots - on - blocked, "blocked": blocked, "inside_box": inside, "outside_box": shots - inside,
                "woodwork": 1 if r.random() < 0.08 * span else 0,
                "box_touches": round(shots * r.uniform(1.6, 2.4)), "corners": round(r.uniform(1.5, 4) * att * span),
                "free_kicks": round(r.uniform(4, 7) * span), "offsides": round(r.uniform(0, 2) * span),
                "passes": passes, "passes_acc": round(passes * r.uniform(0.74, 0.89)),
                "final_third": round(passes * r.uniform(0.18, 0.28)),
                "crosses": crosses, "crosses_acc": round(crosses * r.uniform(0.2, 0.38)), "key_passes": round(shots * r.uniform(0.5, 0.8)),
                "fouls": round(r.uniform(4, 7) * span), "tackles": round(r.uniform(6, 11) * (1.3 - share) * span),
                "interceptions": round(r.uniform(3, 7) * (1.3 - share) * span), "clearances": round(r.uniform(5, 14) * (1.3 - share) * span),
            }
            for k, v in vals.items():
                out.setdefault(k, [0, 0])[i] = v
        return out

    h1, h2 = half(0, 45, 1.0), half(45, 90, 1.1)
    total: dict[str, list] = {}
    for part in (h1, h2):
        for k, (a, b) in part.items():
            cur = total.setdefault(k, [0, 0])
            cur[0], cur[1] = cur[0] + a, cur[1] + b
    for i in (0, 1):
        total["shots_on"][i] = max(total["shots_on"][i], score[i])
        total["shots"][i] = max(total["shots"][i], total["shots_on"][i] + total["blocked"][i] + total["shots_off"][i])
        total["xg"][i] = round(total["xg"][i], 2)
    total["possession"] = [poss_h, 100 - poss_h]
    total["saves"] = [max(0, total["shots_on"][1] - score[1]), max(0, total["shots_on"][0] - score[0])]
    total["yellow"], total["red"] = list(cards[0]), list(cards[1])
    out = {"all": total, "1h": h1}
    if h2:
        out["2h"] = h2
    return out


def refresh_demo_stats(m) -> None:
    ex = m.extra
    if ex is None or ex.stats_source != "demo":
        return
    ev = m.events
    side = lambda e: 0 if e.team_id == m.home_team_id else 1
    cards = ([0, 0], [0, 0])
    for e in ev:
        if e.event_type in ("yellow_card", "red_card"):
            cards[0 if e.event_type == "yellow_card" else 1][side(e)] += 1
    hs, as_ = m.score
    pred = m.latest_prediction
    strength = (pred.p_home + 0.5 * pred.p_draw) if pred else 0.5
    minute = 90 if m.status == "finished" else (m.current_minute or 1)
    ex.stats = simulate_stats(m.id * 1009, minute, (hs or 0, as_ or 0), (tuple(cards[0]), tuple(cards[1])), strength)
