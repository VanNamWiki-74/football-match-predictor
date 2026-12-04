"""Module 1 — template-based pre-match write-up (no LLM).

Each section picks a sentence by thresholds on the numbers, then fills it in.
Output is plain text with '### ' headings so the frontend can render sections.
"""

from __future__ import annotations

WEEKDAYS = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]
FAVOURS = {"home": "nghiêng về {home}", "away": "nghiêng về {away}", "neutral": "cân bằng"}


def _pct(p: float) -> int:
    return round(p * 100)


def _form_sentence(team: str, rec: dict) -> str:
    n, w = rec["n"], rec["w"]
    if n == 0:
        return f"{team} chưa có dữ liệu trận đấu gần đây trong mùa giải này."
    rate = w / n
    if rate >= 0.6:
        return f"{team} đang có phong độ tốt với {w} thắng trong {n} trận gần nhất, ghi trung bình {rec['gf_avg']:.1f} bàn/trận."
    if rate <= 0.2:
        return f"{team} đang trải qua giai đoạn khó khăn khi chỉ thắng {w}/{n} trận gần đây, để thủng lưới trung bình {rec['ga_avg']:.1f} bàn/trận."
    return f"{team} thi đấu thất thường với {w} thắng, {rec['d']} hoà và {rec['l']} thua trong {n} trận gần nhất."


def build_preview(ctx: dict) -> str:
    """ctx keys: home, away, league, round, venue, kickoff_local (datetime),
    home_form, away_form (record dicts), h2h (record dict, from home's view),
    home_home (record), away_away (record), pred (dict with p_home, p_draw, p_away,
    top_scores, factors)."""
    home, away = ctx["home"], ctx["away"]
    k = ctx["kickoff_local"]
    pred = ctx["pred"]
    parts: list[tuple[str, str]] = []

    where = f" tại {ctx['venue']}" if ctx.get("venue") else ""
    rnd = f" {ctx['round'].lower()}" if ctx.get("round") else ""
    parts.append((
        "Tổng quan",
        f"{home} tiếp đón {away}{where} lúc {k:%H:%M} {WEEKDAYS[k.weekday()].lower()}, ngày {k:%d/%m/%Y}, "
        f"trong khuôn khổ{rnd} {ctx['league']}.",
    ))

    parts.append(("Phong độ gần đây", f"{_form_sentence(home, ctx['home_form'])} {_form_sentence(away, ctx['away_form'])}"))

    h = ctx["h2h"]
    if h["n"]:
        txt = f"Trong {h['n']} lần gặp nhau gần nhất, {home} thắng {h['w']}, hoà {h['d']}, thua {h['l']}."
        if h["w"] >= h["n"] * 0.6:
            txt += f" Lịch sử đối đầu đang nghiêng rõ về {home}."
        elif h["l"] >= h["n"] * 0.6:
            txt += f" {away} thường có kết quả tốt khi gặp đối thủ này."
    else:
        txt = "Hai đội chưa gặp nhau trong dữ liệu hiện có."
    parts.append(("Lịch sử đối đầu", txt))

    hh, aa = ctx["home_home"], ctx["away_away"]
    if hh["n"] and aa["n"]:
        hr, ar = _pct(hh["win_rate"]), _pct(aa["win_rate"])
        txt = f"{home} thắng {hr}% số trận sân nhà mùa này, trong khi {away} thắng {ar}% số trận trên sân khách."
        if hr - ar >= 25:
            txt += f" Lợi thế sân nhà là điểm tựa lớn của {home}."
        elif ar >= hr:
            txt += f" {away} không ngại làm khách, lợi thế sân nhà có thể không quá rõ."
        parts.append(("Yếu tố sân nhà / sân khách", txt))

    ts = pred["top_scores"][0]
    parts.append((
        "Dự đoán",
        f"{home} được đánh giá {_pct(pred['p_home'])}% khả năng chiến thắng, hoà {_pct(pred['p_draw'])}%, "
        f"{away} thắng {_pct(pred['p_away'])}%. Tỉ số khả năng cao nhất: {ts['home']}–{ts['away']} ({ts['p'] * 100:.1f}%).",
    ))

    factors = [f for f in (pred.get("factors") or []) if f["favours"] != "neutral"][:2] or (pred.get("factors") or [])[:2]
    if factors:
        names = ", ".join(f"{f['label'][0].lower() + f['label'][1:]} ({FAVOURS[f['favours']].format(home=home, away=away)})" for f in factors)
        parts.append(("Yếu tố ảnh hưởng chính", f"Các yếu tố ảnh hưởng lớn nhất đến dự đoán: {names}."))

    return "\n\n".join(f"### {title}\n{body}" for title, body in parts)
