"""
AutoBay Trading Bot - Dual Model Training
===========================================
Classifier (BUY/SELL/HOLD) + Regressor (ATR move prediction)
Combined signal: хоёулаа зөвшөөрвөл л trade нээнэ.

Ашиглах:
    python train_dual_model.py --symbol XAUUSD
    python train_dual_model.py --symbol XAUUSD --model xgboost
"""

import argparse
import pandas as pd
import numpy as np
import joblib
import json
from pathlib import Path
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import classification_report, mean_absolute_error, r2_score
import logging
import os

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROCESSED_DIR = os.path.join(BASE_DIR, "datasets", "processed")


def load_dataset(symbol):
    """Train/Val/Test dataset ачаалах."""
    train_path = os.path.join(PROCESSED_DIR, f"{symbol}_train.csv")
    val_path = os.path.join(PROCESSED_DIR, f"{symbol}_val.csv")
    test_path = os.path.join(PROCESSED_DIR, f"{symbol}_test.csv")
    features_path = os.path.join(PROCESSED_DIR, f"{symbol}_features.txt")

    if not os.path.exists(train_path):
        raise FileNotFoundError(
            f"Dataset олдсонгүй: {train_path}\n"
            f"Эхлээд: python dataset_pipeline.py --symbol {symbol} --source yfinance"
        )

    df_train = pd.read_csv(train_path)
    df_val = pd.read_csv(val_path)
    df_test = pd.read_csv(test_path)

    with open(features_path) as f:
        feature_cols = [line.strip() for line in f if line.strip()]

    logger.info(f"Dataset: Train={len(df_train)} Val={len(df_val)} Test={len(df_test)}")
    logger.info(f"Features: {len(feature_cols)}")
    return df_train, df_val, df_test, feature_cols


def prepare_data(df, feature_cols, target_col="label"):
    """Feature matrix + target vector бэлдэх."""
    available = [c for c in feature_cols if c in df.columns]
    X = df[available].fillna(0).replace([np.inf, -np.inf], 0).values
    y = df[target_col].values
    return X, y


def train_classifier(X_train, y_train, X_val, y_val, model_type="rf"):
    """Classifier сургах: BUY(1) / SELL(-1) / HOLD(0)."""
    logger.info(f"\n{'='*50}")
    logger.info(f"  CLASSIFIER СУРГАЖ БАЙНА ({model_type})")
    logger.info(f"{'='*50}")

    # Label distribution
    unique, counts = np.unique(y_train, return_counts=True)
    for u, c in zip(unique, counts):
        label_name = {1: "BUY", -1: "SELL", 0: "HOLD"}.get(int(u), str(u))
        logger.info(f"  {label_name}: {c} ({c/len(y_train)*100:.1f}%)")

    if model_type == "xgboost":
        try:
            from xgboost import XGBClassifier
            # XGBoost needs labels 0,1,2 instead of -1,0,1
            label_map = {-1: 0, 0: 1, 1: 2}
            y_train_mapped = np.array([label_map[int(y)] for y in y_train])
            y_val_mapped = np.array([label_map[int(y)] for y in y_val])

            model = XGBClassifier(
                n_estimators=500, max_depth=8, learning_rate=0.05,
                subsample=0.8, colsample_bytree=0.8,
                use_label_encoder=False, eval_metric="mlogloss",
                verbosity=0,
            )
            model.fit(X_train, y_train_mapped,
                      eval_set=[(X_val, y_val_mapped)], verbose=False)

            # Predict ба дахин map хийх
            reverse_map = {0: -1, 1: 0, 2: 1}
            y_pred = np.array([reverse_map[p] for p in model.predict(X_val)])
            model._label_map = label_map
            model._reverse_map = reverse_map

            logger.info("\nValidation Classification Report:")
            logger.info("\n" + classification_report(
                y_val, y_pred, target_names=["SELL(-1)", "HOLD(0)", "BUY(1)"]))
            return model, "xgboost"

        except ImportError:
            logger.warning("xgboost суулаагүй, RandomForest ашиглана.")

    # RandomForest (default)
    model = RandomForestClassifier(
        n_estimators=500, max_depth=10, min_samples_leaf=20,
        class_weight="balanced", random_state=42, n_jobs=-1,
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_val)
    logger.info("\nValidation Classification Report:")
    logger.info("\n" + classification_report(
        y_val, y_pred, target_names=["SELL(-1)", "HOLD(0)", "BUY(1)"]))
    return model, "rf"


def train_regressor(X_train, y_train, X_val, y_val, model_type="rf"):
    """Regressor сургах: ATR-normalized price move prediction."""
    logger.info(f"\n{'='*50}")
    logger.info(f"  REGRESSOR СУРГАЖ БАЙНА ({model_type})")
    logger.info(f"{'='*50}")

    logger.info(f"  Target stats: mean={y_train.mean():.3f} std={y_train.std():.3f}")

    if model_type == "xgboost":
        try:
            from xgboost import XGBRegressor
            model = XGBRegressor(
                n_estimators=500, max_depth=8, learning_rate=0.05,
                subsample=0.8, colsample_bytree=0.8, verbosity=0,
            )
            model.fit(X_train, y_train,
                      eval_set=[(X_val, y_val)], verbose=False)

            y_pred = model.predict(X_val)
            mae = mean_absolute_error(y_val, y_pred)
            r2 = r2_score(y_val, y_pred)
            logger.info(f"\nValidation: MAE={mae:.4f} R²={r2:.4f}")
            return model

        except ImportError:
            logger.warning("xgboost суулаагүй, RandomForest ашиглана.")

    model = RandomForestRegressor(
        n_estimators=500, max_depth=10, min_samples_leaf=20,
        random_state=42, n_jobs=-1,
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_val)
    mae = mean_absolute_error(y_val, y_pred)
    r2 = r2_score(y_val, y_pred)
    logger.info(f"\nValidation: MAE={mae:.4f} R²={r2:.4f}")
    return model


def evaluate_dual_signal(classifier, regressor, scaler, X_test, y_cls_test, y_reg_test,
                         cls_threshold=0.65, reg_min_atr=1.0, model_type="rf"):
    """Dual model combined signal evaluation."""
    logger.info(f"\n{'='*50}")
    logger.info(f"  DUAL MODEL EVALUATION (Test set)")
    logger.info(f"{'='*50}")

    X_scaled = scaler.transform(X_test)

    # Classifier predictions
    if model_type == "xgboost" and hasattr(classifier, '_reverse_map'):
        raw_pred = classifier.predict(X_scaled)
        cls_pred = np.array([classifier._reverse_map[p] for p in raw_pred])
        cls_proba = classifier.predict_proba(X_scaled)
    else:
        cls_pred = classifier.predict(X_scaled)
        cls_proba = classifier.predict_proba(X_scaled)

    # Regressor predictions
    reg_pred = regressor.predict(X_scaled)

    # Combined signal
    total = len(X_test)
    signals = {"BUY": 0, "SELL": 0, "HOLD": 0}
    correct = 0
    profitable = 0
    total_signals = 0

    for i in range(total):
        max_prob = cls_proba[i].max()
        direction = int(cls_pred[i])
        magnitude = reg_pred[i]

        # Agreement: classifier confident + regressor agrees
        if direction == 1 and max_prob >= cls_threshold and magnitude >= reg_min_atr:
            signal = "BUY"
        elif direction == -1 and max_prob >= cls_threshold and magnitude <= -reg_min_atr:
            signal = "SELL"
        else:
            signal = "HOLD"

        signals[signal] += 1

        if signal != "HOLD":
            total_signals += 1
            actual = int(y_cls_test[i])
            if (signal == "BUY" and actual == 1) or (signal == "SELL" and actual == -1):
                correct += 1
            if (signal == "BUY" and y_reg_test[i] > 0) or (signal == "SELL" and y_reg_test[i] < 0):
                profitable += 1

    logger.info(f"\nSignal distribution:")
    for k, v in signals.items():
        logger.info(f"  {k}: {v} ({v/total*100:.1f}%)")

    if total_signals > 0:
        accuracy = correct / total_signals * 100
        profitability = profitable / total_signals * 100
        logger.info(f"\nDual signal accuracy: {accuracy:.1f}% ({correct}/{total_signals})")
        logger.info(f"Profitable signals: {profitability:.1f}% ({profitable}/{total_signals})")
    else:
        logger.info("\nSignal олдсонгүй (threshold хэтэрхий өндөр байж магадгүй)")

    return signals


def main():
    parser = argparse.ArgumentParser(description="AutoBay Dual Model Training")
    parser.add_argument("--symbol", type=str, default="XAUUSD")
    parser.add_argument("--model", choices=["rf", "xgboost"], default="rf")
    args = parser.parse_args()

    # 1. Load dataset
    df_train, df_val, df_test, feature_cols = load_dataset(args.symbol)

    # 2. Prepare data
    X_train, y_cls_train = prepare_data(df_train, feature_cols, "label")
    X_val, y_cls_val = prepare_data(df_val, feature_cols, "label")
    X_test, y_cls_test = prepare_data(df_test, feature_cols, "label")

    _, y_reg_train = prepare_data(df_train, feature_cols, "label_regression")
    _, y_reg_val = prepare_data(df_val, feature_cols, "label_regression")
    _, y_reg_test = prepare_data(df_test, feature_cols, "label_regression")

    # 3. Scale features
    scaler = StandardScaler()
    X_train_s = scaler.fit_transform(X_train)
    X_val_s = scaler.transform(X_val)

    # 4. Train Classifier
    classifier, actual_model_type = train_classifier(
        X_train_s, y_cls_train, X_val_s, y_cls_val, args.model)

    # 5. Train Regressor
    regressor = train_regressor(
        X_train_s, y_reg_train, X_val_s, y_reg_val, args.model)

    # 6. Evaluate dual signal
    from dataset_config import CLASSIFIER_THRESHOLD, REGRESSOR_MIN_ATR
    evaluate_dual_signal(
        classifier, regressor, scaler, X_test, y_cls_test, y_reg_test,
        cls_threshold=CLASSIFIER_THRESHOLD, reg_min_atr=REGRESSOR_MIN_ATR,
        model_type=actual_model_type)

    # 7. Save models
    model_dir = BASE_DIR
    joblib.dump(classifier, os.path.join(model_dir, "classifier_model.joblib"))
    joblib.dump(regressor, os.path.join(model_dir, "regressor_model.joblib"))
    joblib.dump(scaler, os.path.join(model_dir, "dual_scaler.joblib"))

    # Feature list
    with open(os.path.join(model_dir, "dual_model_features.txt"), "w") as f:
        f.write("\n".join(feature_cols))

    # Model info
    info = {
        "symbol": args.symbol,
        "model_type": actual_model_type,
        "features": len(feature_cols),
        "train_rows": len(df_train),
        "classifier_classes": [int(c) for c in sorted(np.unique(y_cls_train))],
    }
    with open(os.path.join(model_dir, "dual_model_info.json"), "w") as f:
        json.dump(info, f, indent=2)

    logger.info(f"\n{'='*50}")
    logger.info(f"  MODELS ХАДГАЛАГДЛАА!")
    logger.info(f"  classifier_model.joblib")
    logger.info(f"  regressor_model.joblib")
    logger.info(f"  dual_scaler.joblib")
    logger.info(f"  dual_model_features.txt ({len(feature_cols)} features)")
    logger.info(f"{'='*50}")


if __name__ == "__main__":
    main()
