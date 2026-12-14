from __future__ import annotations

import argparse
import json
from datetime import datetime

import joblib
import lightgbm as lgb
import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, PoissonRegressor
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, log_loss
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from ..config import settings
from ..db import utcnow
from .data import load_all
from .features import FEATURE_LABELS, FEATURES, build_dataset
from .poisson import fit_rho

ARTIFACT = settings.artifacts_dir / "model.joblib"
METRICS = settings.artifacts_dir / "metrics.json"

XGB_PARAMS = dict(
    n_estimators=600, max_depth=3, learning_rate=0.03, subsample=0.8, colsample_bytree=0.8,
    min_child_weight=5, objective="multi:softprob", eval_metric="mlogloss", early_stopping_rounds=50,
)
LGB_PARAMS = dict(
    n_estimators=600, learning_rate=0.03, num_leaves=15, min_child_samples=40, subsample=0.8,
    subsample_freq=1, colsample_bytree=0.8, verbose=-1,
)


def brier(y: np.ndarray, proba: np.ndarray) -> float:
    onehot = np.eye(3)[y]
    return float(np.mean(np.sum((proba - onehot) ** 2, axis=1)))


def decide(proba: np.ndarray, weights=(1.0, 1.0, 1.0)) -> np.ndarray:
    return (proba * np.asarray(weights)).argmax(axis=1)


def tune_decision(y: np.ndarray, proba: np.ndarray, max_acc_drop: float = 0.02) -> tuple[float, float, float]:
    base_acc = accuracy_score(y, proba.argmax(axis=1))
    best, best_f1 = (1.0, 1.0, 1.0), f1_score(y, proba.argmax(axis=1), average="macro")
    for wd in np.arange(1.0, 2.01, 0.02):
        for wa in np.arange(0.8, 1.61, 0.02):
            w = (1.0, float(wd), float(wa))
            pred = decide(proba, w)
            if accuracy_score(y, pred) < base_acc - max_acc_drop:
                continue
            f1 = f1_score(y, pred, average="macro")
            if f1 > best_f1 + 1e-9:
                best, best_f1 = (1.0, round(float(wd), 2), round(float(wa), 2)), f1
    return best


def evaluate(y: np.ndarray, proba: np.ndarray, weights=(1.0, 1.0, 1.0)) -> dict:
    pred = decide(proba, weights)
    return {
        "accuracy": float(accuracy_score(y, pred)),
        "f1_macro": float(f1_score(y, pred, average="macro")),
        "log_loss": float(log_loss(y, proba, labels=[0, 1, 2])),
        "brier": brier(y, proba),
    }


def calibration(y: np.ndarray, proba: np.ndarray, bins: int = 10, min_count: int = 20) -> list[dict]:
    p, hit = proba[:, 0], (y == 0).astype(float)
    edges = np.linspace(0, 1, bins + 1)
    out = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        mask = (p >= lo) & (p < hi)
        if mask.sum() >= min_count:
            out.append({"predicted": round(float(p[mask].mean()), 3), "observed": round(float(hit[mask].mean()), 3), "n": int(mask.sum())})
    return out


def shap_importance(kind: str, model, X: pd.DataFrame) -> np.ndarray:
    if kind == "xgboost":
        contrib = model.get_booster().predict(xgb.DMatrix(X), pred_contribs=True)
        return np.abs(contrib[:, :, :-1]).mean(axis=(0, 1))
    if kind == "lightgbm":
        contrib = model.predict(X, pred_contrib=True)
        nf = X.shape[1]
        contrib = np.asarray(contrib).reshape(len(X), 3, nf + 1)
        return np.abs(contrib[:, :, :-1]).mean(axis=(0, 1))
    coef = model[-1].coef_
    return np.abs(coef).mean(axis=0)


def main(register: bool = False) -> dict:
    started = utcnow()
    print("Loading data...")
    raw = load_all()
    data, _ = build_dataset(raw)

    seasons = sorted(data["season"].unique())
    counts = data.groupby("season").size()
    complete = [s for s in seasons if counts[s] >= 0.9 * counts.max()]
    if len(complete) < 4:
        raise SystemExit(f"Need >= 4 complete seasons, have {complete}. Download more data.")
    test_s, val_s = complete[-1], complete[-2]
    warmup = seasons[0]
    train_mask = (data["season"] > warmup) & (data["season"] < val_s)
    tr, va, te = data[train_mask], data[data["season"] == val_s], data[data["season"] == test_s]
    print(f"train {tr.season.min()}-{tr.season.max()}: {len(tr)} | val {val_s}: {len(va)} | test {test_s}: {len(te)}")

    Xtr, ytr = tr[FEATURES], tr["y"].to_numpy()
    Xva, yva = va[FEATURES], va["y"].to_numpy()
    Xte, yte = te[FEATURES], te["y"].to_numpy()

    results: dict[str, dict] = {}
    fitted = {}

    m_xgb = xgb.XGBClassifier(**XGB_PARAMS)
    m_xgb.fit(Xtr, ytr, eval_set=[(Xva, yva)], verbose=False)
    results["xgboost"] = evaluate(yte, m_xgb.predict_proba(Xte)) | {"best_iteration": int(m_xgb.best_iteration)}
    fitted["xgboost"] = m_xgb

    m_lgb = lgb.LGBMClassifier(**LGB_PARAMS)
    m_lgb.fit(Xtr, ytr, eval_set=[(Xva, yva)], callbacks=[lgb.early_stopping(50, verbose=False)])
    results["lightgbm"] = evaluate(yte, m_lgb.predict_proba(Xte)) | {"best_iteration": int(m_lgb.best_iteration_)}
    fitted["lightgbm"] = m_lgb

    m_lr = make_pipeline(SimpleImputer(strategy="median"), StandardScaler(), LogisticRegression(max_iter=2000, C=0.5))
    m_lr.fit(Xtr, ytr)
    results["logreg"] = evaluate(yte, m_lr.predict_proba(Xte))
    fitted["logreg"] = m_lr

    prior = np.bincount(np.concatenate([ytr, yva]), minlength=3) / (len(ytr) + len(yva))
    results["baseline_home"] = {
        "accuracy": float((yte == 0).mean()),
        **{k: v for k, v in evaluate(yte, np.tile(prior, (len(yte), 1))).items() if k != "accuracy"},
    }

    for name, r in results.items():
        print(f"  {name:14s} acc={r['accuracy']:.3f}  logloss={r['log_loss']:.4f}  brier={r['brier']:.4f}  f1={r['f1_macro']:.3f}")

    best = min(["xgboost", "lightgbm", "logreg"], key=lambda k: results[k]["log_loss"])
    print(f"Best by log loss: {best}")
    best_model = fitted[best]
    best_proba = best_model.predict_proba(Xte)

    weights = tune_decision(yva, best_model.predict_proba(Xva))
    tuned = evaluate(yte, best_proba, weights) | {k: v for k, v in results[best].items() if k == "best_iteration"}
    results[f"{best}_draw"] = tuned
    print(f"Decision weights (H, D, A) = {weights}")
    print(f"  {best + '_draw':14s} acc={tuned['accuracy']:.3f}  f1={tuned['f1_macro']:.3f}")

    importance = shap_importance(best, best_model, Xte)
    order = np.argsort(importance)[::-1]
    feat_imp = [{"feature": FEATURES[i], "label": FEATURE_LABELS[FEATURES[i]], "value": round(float(importance[i]), 4)} for i in order]

    pois = lambda: make_pipeline(SimpleImputer(strategy="median"), StandardScaler(), PoissonRegressor(alpha=1e-3, max_iter=500))
    trva = pd.concat([tr, va])
    ph, pa = pois(), pois()
    ph.fit(trva[FEATURES], trva["hg"])
    pa.fit(trva[FEATURES], trva["ag"])
    lam_h_te, lam_a_te = ph.predict(Xte), pa.predict(Xte)
    mae = float(np.mean(np.abs(lam_h_te - te["hg"])) / 2 + np.mean(np.abs(lam_a_te - te["ag"])) / 2)
    rho = fit_rho(ph.predict(trva[FEATURES]), pa.predict(trva[FEATURES]), trva["hg"].to_numpy(), trva["ag"].to_numpy())
    print(f"Poisson MAE={mae:.3f}  Dixon-Coles rho={rho:.4f}")

    full = data[(data["season"] > warmup)]
    if best == "xgboost":
        final = xgb.XGBClassifier(**{**XGB_PARAMS, "early_stopping_rounds": None, "n_estimators": results[best]["best_iteration"] + 1})
    elif best == "lightgbm":
        final = lgb.LGBMClassifier(**{**LGB_PARAMS, "n_estimators": results[best]["best_iteration"]})
    else:
        final = make_pipeline(SimpleImputer(strategy="median"), StandardScaler(), LogisticRegression(max_iter=2000, C=0.5))
    final.fit(full[FEATURES], full["y"])
    ph_f, pa_f = pois(), pois()
    ph_f.fit(full[FEATURES], full["hg"])
    pa_f.fit(full[FEATURES], full["ag"])

    version = f"{best[:3]}-{datetime.now():%Y%m%d-%H%M}"
    metrics = {
        "version": version,
        "algorithm": best,
        "test": tuned,
        "test_argmax": results[best],
        "comparison": results,
        "decision": {"key": f"{best}_draw", "weights": list(weights)},
        "confusion_matrix": confusion_matrix(yte, decide(best_proba, weights), labels=[0, 1, 2]).tolist(),
        "confusion_matrix_argmax": confusion_matrix(yte, best_proba.argmax(axis=1), labels=[0, 1, 2]).tolist(),
        "calibration": calibration(yte, best_proba),
        "feature_importance": feat_imp,
        "poisson": {"mae": mae, "rho": rho},
        "dataset": {
            "source": "football-data.co.uk",
            "leagues": sorted(data["div"].unique().tolist()),
            "train_seasons": f"{int(tr.season.min())}/{int(tr.season.min()) + 1} - {int(val_s)}/{int(val_s) + 1}",
            "test_season": f"{int(test_s)}/{int(test_s) + 1}",
            "n_train": int(len(tr) + len(va)),
            "n_test": int(len(te)),
            "n_features": len(FEATURES),
        },
    }

    settings.artifacts_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {"kind": best, "clf": final, "features": FEATURES, "poisson_home": ph_f, "poisson_away": pa_f, "rho": rho, "version": version,
         "weights": list(weights)},
        ARTIFACT,
    )
    METRICS.write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved {ARTIFACT} and {METRICS}")

    if register:
        register_model(metrics, started, best)
    return metrics


def register_model(metrics: dict, started, best: str) -> None:
    from ..db import SessionLocal, init_db
    from ..models import MLModel, TrainingRun

    init_db()
    params = {"xgboost": XGB_PARAMS, "lightgbm": LGB_PARAMS, "logreg": {"C": 0.5}}[best]
    with SessionLocal() as db:
        db.query(MLModel).update({MLModel.is_active: False})
        t = metrics["test"]
        m = MLModel(
            name={"xgboost": "XGBoost", "lightgbm": "LightGBM", "logreg": "Logistic Regression"}[best],
            version=metrics["version"], algorithm=best, accuracy=t["accuracy"], f1_score=t["f1_macro"],
            log_loss=t["log_loss"], brier_score=t["brier"], is_active=True, details=metrics,
        )
        db.add(m)
        db.flush()
        db.add(TrainingRun(
            model_id=m.id, started_at=started, finished_at=utcnow(),
            dataset_range=metrics["dataset"]["train_seasons"], hyperparameters={k: v for k, v in params.items() if v is not None},
        ))
        db.commit()
        print(f"Registered model #{m.id} ({m.name} {m.version}) as active.")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--register", action="store_true", help="save as the active model in the database")
    main(register=p.parse_args().register)
