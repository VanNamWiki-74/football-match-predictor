from __future__ import annotations

TEAM_LOGO = "https://media.api-sports.io/football/teams/{}.png"
LEAGUE_LOGO = "https://media.api-sports.io/football/leagues/{}.png"

API_TEAM_IDS = {
    "Arsenal": 42, "Aston Villa": 66, "Bournemouth": 35, "Brentford": 55, "Brighton": 51, "Burnley": 44, "Chelsea": 49,
    "Coventry City": 1346, "Crystal Palace": 52, "Everton": 45, "Fulham": 36, "Hull City": 64, "Ipswich Town": 57,
    "Leeds United": 63, "Leicester": 46, "Liverpool": 40, "Manchester City": 50, "Manchester United": 33, "Newcastle": 34,
    "Nottingham Forest": 65, "Southampton": 41, "Sunderland": 746, "Tottenham": 47, "West Ham": 48, "Wolves": 39,
    "Alaves": 542, "Athletic Club": 531, "Atlético Madrid": 530, "Barcelona": 529, "Celta Vigo": 538, "Elche": 797,
    "Espanyol": 540, "Getafe": 546, "Girona": 547, "Las Palmas": 534, "Leganes": 537, "Levante": 539, "Mallorca": 798,
    "Málaga": 535, "Osasuna": 727, "Rayo Vallecano": 728, "Real Betis": 543, "Real Madrid": 541, "Real Oviedo": 718,
    "Real Sociedad": 548, "Sevilla": 536, "Valencia": 532, "Valladolid": 720, "Villarreal": 533,
    "Angers": 77, "Auxerre": 108, "Brest": 106, "Le Havre": 111, "Lens": 116, "Lille": 79, "Lorient": 97, "Lyon": 80,
    "Marseille": 81, "Metz": 112, "Monaco": 91, "Montpellier": 82, "Nantes": 83, "Nice": 84, "Paris FC": 114,
    "Paris SG": 85, "Reims": 93, "Rennes": 94, "Saint-Étienne": 1063, "Strasbourg": 95, "Toulouse": 96, "Troyes": 110,
}


def _p(num, name, rating=None, *, pos=None, captain=False, out=None, sub_in=None):
    return {"num": num, "name": name, "pos": pos, "captain": captain, "rating": rating, "out": out, "in": sub_in}


SHOWCASE = {
    "div": "E0", "home": "Crystal Palace", "away": "Man United",
    "kickoff_utc": (2026, 12, 13, 19, 0), "round": "Vòng 15", "venue": "Selhurst Park", "referee": "S. Hooper",
    "score": (2, 1), "ht": (1, 0),
    "events": [
        (14, None, "home", "yellow_card", "Y. Pino", "Phi thể thao"),
        (35, None, "home", "goal", "J. Mateta", "Kiến tạo: D. Osorio"),
        (46, None, "away", "substitution", "M. Rashford", "Ra: J. Zirkzee"),
        (59, None, "home", "goal", "J. Mateta", "Kiến tạo: D. Osorio"),
        (61, None, "away", "yellow_card", "B. Mbeumo", "Phạm lỗi"),
        (63, None, "away", "substitution", "K. Mainoo", "Ra: Y. Tielemans"),
        (63, None, "away", "substitution", "P. Dorgu", "Ra: A. Heaven"),
        (72, None, "away", "substitution", "S. Lacey", "Ra: Andrey Santos"),
        (72, None, "home", "substitution", "A. Khalaili", "Ra: O. Mingueza"),
        (77, None, "home", "substitution", "J. Lerma", "Ra: D. Osorio"),
        (81, None, "away", "goal", "B. Mbeumo", "Kiến tạo: M. Rashford"),
        (86, None, "home", "substitution", "D. McNeil", "Ra: Y. Pino"),
        (87, None, "away", "substitution", "A. Diallo", "Ra: D. Dalot"),
        (90, 6, "home", "yellow_card", "D. Kamada", "Câu giờ"),
    ],
    "stats": {"all": {
        "xg": [1.86, 2.78], "possession": [36, 64], "big_chances": [4, 2], "shots": [9, 25], "shots_on": [4, 8],
        "shots_off": [4, 10], "blocked": [1, 7], "inside_box": [7, 19], "outside_box": [2, 6], "woodwork": [0, 0],
        "box_touches": [17, 44], "corners": [0, 10], "free_kicks": [11, 10], "offsides": [3, 1],
        "passes": [369, 646], "passes_acc": [292, 562], "final_third": [71, 193], "crosses": [5, 27], "crosses_acc": [2, 7],
        "key_passes": [6, 23], "fouls": [10, 11], "tackles": [19, 11], "interceptions": [14, 2], "clearances": [38, 16],
        "saves": [7, 2], "yellow": [2, 1], "red": [0, 0],
    }},
    "lineups": {
        "home": {
            "formation": "3-4-2-1", "coach": "T. Frank", "rating": 7.2,
            "start": [
                _p(1, "D. Henderson", 7.8, pos="G", captain=True), _p(26, "C. Richards", 6.8), _p(5, "A. Disasi", 7.3),
                _p(6, "J. Canvot", 7.0), _p(30, "O. Mingueza", 6.2, out=72), _p(20, "A. Wharton", 6.5), _p(18, "D. Kamada", 6.8),
                _p(33, "B. Chilwell", 7.3), _p(24, "D. Osorio", 8.3, out=77), _p(10, "Y. Pino", 6.6, out=86), _p(14, "J. Mateta", 8.8),
            ],
            "subs": [
                _p(25, "A. Khalaili", 6.1, sub_in=72), _p(8, "J. Lerma", 6.3, sub_in=77), _p(11, "D. McNeil", sub_in=86),
                _p(19, "W. Hughes"), _p(22, "J. Larsen"), _p(31, "R. Matthews", pos="G"), _p(9, "E. Nketiah"),
                _p(23, "Q. Timber"), _p(17, "T. Tomiyasu"),
            ],
            "missing": [{"name": "T. Mitchell", "reason": "Chấn thương đầu gối"}, {"name": "C. Riad", "reason": "Đứt dây chằng chéo trước"},
                        {"name": "I. Sarr", "reason": "Chấn thương háng"}],
        },
        "away": {
            "formation": "4-2-3-1", "coach": "M. Pochettino", "rating": 6.7,
            "start": [
                _p(1, "S. Lammens", 6.6, pos="G"), _p(2, "D. Dalot", 6.5, out=87), _p(5, "H. Maguire", 7.0), _p(26, "A. Heaven", 5.1, out=63),
                _p(23, "L. Shaw", 6.2), _p(18, "Y. Tielemans", 7.0, out=63), _p(17, "Andrey Santos", 6.6, out=72),
                _p(19, "B. Mbeumo", 7.2), _p(8, "B. Fernandes", 7.9, captain=True), _p(7, "M. Mount", 6.5), _p(11, "J. Zirkzee", 6.5, out=46),
            ],
            "subs": [
                _p(9, "M. Rashford", 8.0, sub_in=46), _p(37, "K. Mainoo", 6.8, sub_in=63), _p(13, "P. Dorgu", 6.5, sub_in=63),
                _p(31, "S. Lacey", 6.8, sub_in=72), _p(16, "A. Diallo", sub_in=87), _p(41, "H. Amass"), _p(57, "D. Armer"),
                _p(12, "K. Darlow", pos="G"), _p(3, "N. Mazraoui"),
            ],
            "missing": [{"name": "C. Baleba", "reason": "Chấn thương đùi"}, {"name": "M. Cunha", "reason": "Chấn thương"},
                        {"name": "M. de Ligt", "reason": "Chấn thương"}, {"name": "Li. Martínez", "reason": "Chấn thương"},
                        {"name": "B. Šeško", "reason": "Chấn thương chân"}, {"name": "M. Ugarte", "reason": "Đứt dây chằng chéo trước"},
                        {"name": "L. Yoro", "reason": "Chấn thương gân kheo"}],
        },
    },
}

DEMO_LINEUPS = {
    ("Manchester City", "Tottenham"): {
        "home": {"formation": "4-1-4-1", "coach": "P. Guardiola", "start": [
            _p(25, "G. Donnarumma", pos="G"), _p(27, "Matheus Nunes"), _p(3, "R. Dias"), _p(24, "J. Gvardiol"), _p(33, "N. O'Reilly"),
            _p(16, "Rodri", captain=True), _p(26, "Savinho"), _p(20, "B. Silva"), _p(47, "P. Foden"), _p(11, "J. Doku", out=64),
            _p(9, "E. Haaland")],
            "subs": [_p(7, "O. Marmoush", sub_in=64), _p(1, "J. Trafford", pos="G"), _p(4, "T. Reijnders"), _p(5, "J. Stones"),
                     _p(14, "N. González"), _p(10, "R. Cherki")], "missing": []},
        "away": {"formation": "4-3-3", "coach": "T. Frank", "start": [
            _p(1, "G. Vicario", pos="G"), _p(23, "P. Porro"), _p(17, "C. Romero", captain=True), _p(37, "M. van de Ven"), _p(13, "D. Udogie"),
            _p(29, "P. Sarr", out=46), _p(30, "R. Bentancur"), _p(10, "J. Maddison"), _p(21, "D. Kulusevski"), _p(19, "D. Solanke"),
            _p(20, "M. Kudus")],
            "subs": [_p(22, "B. Johnson", sub_in=46), _p(31, "A. Kinský", pos="G"), _p(8, "Y. Bissouma"), _p(11, "M. Tel")], "missing": []},
    },
    ("Real Madrid", "Barcelona"): {
        "home": {"formation": "4-3-3", "coach": "X. Alonso", "start": [
            _p(1, "T. Courtois", pos="G"), _p(12, "T. Alexander-Arnold"), _p(3, "É. Militão"), _p(22, "D. Huijsen"), _p(18, "Á. Carreras"),
            _p(8, "F. Valverde", captain=True), _p(14, "A. Tchouaméni"), _p(5, "J. Bellingham"), _p(11, "Rodrygo"), _p(10, "K. Mbappé"),
            _p(7, "Vinícius Jr")],
            "subs": [_p(13, "A. Lunin", pos="G"), _p(6, "E. Camavinga"), _p(15, "A. Güler"), _p(19, "D. Ceballos"), _p(16, "Gonzalo")], "missing": []},
        "away": {"formation": "4-2-3-1", "coach": "H. Flick", "start": [
            _p(1, "J. García", pos="G"), _p(23, "J. Koundé"), _p(5, "P. Cubarsí"), _p(4, "R. Araujo"), _p(3, "A. Balde"),
            _p(21, "F. de Jong", captain=True), _p(8, "Pedri"), _p(10, "Lamine Yamal"), _p(20, "Dani Olmo"), _p(11, "Raphinha"),
            _p(9, "R. Lewandowski")],
            "subs": [_p(13, "W. Szczęsny", pos="G"), _p(7, "F. Torres"), _p(6, "Gavi"), _p(16, "Fermín López"), _p(17, "M. Casadó")], "missing": []},
    },
}
