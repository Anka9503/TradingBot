"""
AutoBay Trading Bot - Dataset Pipeline
========================================
Data татах → Feature Engineering → Labeling → Dataset бэлдэх
Нэг файлд бүгдийг нэгтгэсэн.

Ашиглах:
    python download_dukascopy.py --symbol XAUUSD --years 3
    python dataset_pipeline.py --source csv --csv-dir datasets/raw --symbol XAUUSD
    python dataset_pipeline.py --source metaapi --symbol XAUUSD
"""

import asyncio
import argparse
import pandas as pd
import numpy as np
from pathlib import Path
from datetime import datetime, timedelta
import json
import logging
import time

from dataset_config import (
    METAAPI_TOKEN, METAAPI_ACCOUNT_ID,
    SYMBOLS_CLEAN, TIMEFRAMES, INDICATORS, SMC_CONFIG,
    LABELING, SPLIT,
    OUTPUT_DIR, RAW_DATA_DIR, PROCESSED_DATA_DIR,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler("dataset_build.log"),
    ],
)
logger = logging.getLogger(__name__)


# ═══════════════════════════════════════════════
#  DATA FETCHER
# ═══════════════════════════════════════════════

async def fetch_from_metaapi(token, account_id, symbol, timeframe, candles_needed=5000):
    """MetaAPI Cloud SDK ашиглан historical OHLCV data татна."""
    try:
        from metaapi_cloud_sdk import MetaApi
    except ImportError:
        logger.error("metaapi-cloud-sdk суулгана уу: pip install metaapi-cloud-sdk")
        return pd.DataFrame()

    tf_map = {"M15": "15m", "M30": "30m", "H1": "1h", "H4": "4h", "D1": "1d"}
    mt_timeframe = tf_map.get(timeframe, "1h")

    api = MetaApi(token)
    try:
        account = await api.metatrader_account_api.get_account(account_id)
        if account.state != "DEPLOYED":
            await account.deploy()
        await account.wait_connected()

        connection = account.get_rpc_connection()
        await connection.connect()
        await connection.wait_synchronized()

        logger.info(f"MetaAPI: {symbol} {timeframe} татаж байна... ({candles_needed} candles)")

        all_candles = []
        start_time = datetime.utcnow()
        batch_size = 1000

        while len(all_candles) < candles_needed:
            candles = await connection.get_historical_candles(
                symbol=symbol, timeframe=mt_timeframe,
                start_time=start_time, limit=batch_size,
            )
            if not candles or len(candles) == 0:
                break
            all_candles.extend(candles)
            start_time = datetime.fromisoformat(
                candles[-1]["time"].replace("Z", "+00:00")
            ) - timedelta(minutes=1)
            logger.info(f"  ... {len(all_candles)}/{candles_needed} candles")

        if not all_candles:
            return pd.DataFrame()

        df = pd.DataFrame(all_candles)
        df["time"] = pd.to_datetime(df["time"])
        df = df.rename(columns={"time": "datetime", "tickVolume": "volume"})
        df = df[["datetime", "open", "high", "low", "close", "volume"]]
        df = df.sort_values("datetime").drop_duplicates(subset=["datetime"]).reset_index(drop=True)
        logger.info(f"MetaAPI: {symbol} {timeframe} = {len(df)} candles")
        return df
    except Exception as e:
        logger.error(f"MetaAPI алдаа: {e}")
        return pd.DataFrame()


def load_from_csv(filepath):
    """CSV файлаас data унших."""
    logger.info(f"CSV уншиж байна: {filepath}")
    df = pd.read_csv(filepath)
    df.columns = [c.strip().lower() for c in df.columns]

    date_cols = [c for c in df.columns if any(k in c for k in ["date", "time", "timestamp"])]
    if date_cols:
        df = df.rename(columns={date_cols[0]: "datetime"})
    elif df.columns[0] not in ["open", "high", "low", "close", "volume"]:
        df = df.rename(columns={df.columns[0]: "datetime"})

    df["datetime"] = pd.to_datetime(df["datetime"])
    if "volume" not in df.columns:
        df["volume"] = 0
    df = df[["datetime", "open", "high", "low", "close", "volume"]]
    df = df.sort_values("datetime").reset_index(drop=True)
    return df


async def fetch_data(symbol, timeframe, source="csv", csv_path=None,
                     candles_needed=5000, metaapi_token=None, metaapi_account_id=None):
    """Нэгтгэсэн fetch function. Dukascopy CSV эсвэл MetaAPI."""
    if source == "metaapi":
        return await fetch_from_metaapi(
            metaapi_token, metaapi_account_id, symbol, timeframe, candles_needed)
    elif source == "csv":
        return load_from_csv(csv_path) if csv_path else pd.DataFrame()
    else:
        logger.error(f"Тодорхойгүй source: {source}. 'csv' эсвэл 'metaapi' ашиглана уу.")
        return pd.DataFrame()


def save_raw_data(df, symbol, timeframe, output_dir=None):
    """Raw OHLCV data хадгалах."""
    output_dir = output_dir or RAW_DATA_DIR
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    filepath = f"{output_dir}/{symbol}_{timeframe}.csv"
    df.to_csv(filepath, index=False)
    logger.info(f"Хадгалсан: {filepath} ({len(df)} rows)")


# ═══════════════════════════════════════════════
#  FEATURE ENGINEERING (40+ features)
# ═══════════════════════════════════════════════

def add_ema(df, period, col="close"):
    df[f"ema_{period}"] = df[col].ewm(span=period, adjust=False).mean()
    return df

def add_rsi(df, period=14, col="close"):
    delta = df[col].diff()
    gain = delta.where(delta > 0, 0.0)
    loss = -delta.where(delta < 0, 0.0)
    avg_gain = gain.ewm(com=period - 1, min_periods=period).mean()
    avg_loss = loss.ewm(com=period - 1, min_periods=period).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    df["rsi"] = 100 - (100 / (1 + rs))
    return df

def add_atr(df, period=14):
    high_low = df["high"] - df["low"]
    high_close = (df["high"] - df["close"].shift(1)).abs()
    low_close = (df["low"] - df["close"].shift(1)).abs()
    true_range = pd.concat([high_low, high_close, low_close], axis=1).max(axis=1)
    df["atr"] = true_range.ewm(span=period, adjust=False).mean()
    return df

def add_bollinger_bands(df, period=20, std=2.0):
    sma = df["close"].rolling(window=period).mean()
    rolling_std = df["close"].rolling(window=period).std()
    df["bb_upper"] = sma + (rolling_std * std)
    df["bb_middle"] = sma
    df["bb_lower"] = sma - (rolling_std * std)
    df["bb_width"] = (df["bb_upper"] - df["bb_lower"]) / df["bb_middle"]
    df["bb_position"] = (df["close"] - df["bb_lower"]) / (df["bb_upper"] - df["bb_lower"])
    return df

def add_macd(df, fast=12, slow=26, signal=9):
    ema_fast = df["close"].ewm(span=fast, adjust=False).mean()
    ema_slow = df["close"].ewm(span=slow, adjust=False).mean()
    df["macd_line"] = ema_fast - ema_slow
    df["macd_signal"] = df["macd_line"].ewm(span=signal, adjust=False).mean()
    df["macd_hist"] = df["macd_line"] - df["macd_signal"]
    return df

def add_stochastic(df, k_period=14, d_period=3):
    lowest_low = df["low"].rolling(window=k_period).min()
    highest_high = df["high"].rolling(window=k_period).max()
    df["stoch_k"] = 100 * (df["close"] - lowest_low) / (highest_high - lowest_low)
    df["stoch_d"] = df["stoch_k"].rolling(window=d_period).mean()
    return df

def add_adx(df, period=14):
    high_diff = df["high"].diff()
    low_diff = -df["low"].diff()
    plus_dm = np.where((high_diff > low_diff) & (high_diff > 0), high_diff, 0.0)
    minus_dm = np.where((low_diff > high_diff) & (low_diff > 0), low_diff, 0.0)
    atr = df["atr"] if "atr" in df.columns else add_atr(df.copy(), period)["atr"]
    plus_di = 100 * pd.Series(plus_dm, index=df.index).ewm(span=period, adjust=False).mean() / atr
    minus_di = 100 * pd.Series(minus_dm, index=df.index).ewm(span=period, adjust=False).mean() / atr
    dx = 100 * (plus_di - minus_di).abs() / (plus_di + minus_di).replace(0, np.nan)
    df["adx"] = dx.ewm(span=period, adjust=False).mean()
    df["plus_di"] = plus_di
    df["minus_di"] = minus_di
    return df

def add_candle_features(df):
    df["body_size"] = (df["close"] - df["open"]).abs()
    df["body_pct"] = df["body_size"] / (df["high"] - df["low"]).replace(0, np.nan)
    df["upper_shadow"] = df["high"] - df[["open", "close"]].max(axis=1)
    df["lower_shadow"] = df[["open", "close"]].min(axis=1) - df["low"]
    df["is_bullish"] = (df["close"] > df["open"]).astype(int)

    df["consecutive_bull"] = df["is_bullish"].groupby(
        (df["is_bullish"] != df["is_bullish"].shift()).cumsum()
    ).cumcount() + 1
    df["consecutive_bull"] = df["consecutive_bull"] * df["is_bullish"]

    df["consecutive_bear"] = (1 - df["is_bullish"]).groupby(
        ((1 - df["is_bullish"]) != (1 - df["is_bullish"]).shift()).cumsum()
    ).cumcount() + 1
    df["consecutive_bear"] = df["consecutive_bear"] * (1 - df["is_bullish"])

    df["bullish_engulfing"] = (
        (df["is_bullish"] == 1) & (df["is_bullish"].shift(1) == 0) &
        (df["open"] <= df["close"].shift(1)) & (df["close"] >= df["open"].shift(1))
    ).astype(int)
    df["bearish_engulfing"] = (
        (df["is_bullish"] == 0) & (df["is_bullish"].shift(1) == 1) &
        (df["open"] >= df["close"].shift(1)) & (df["close"] <= df["open"].shift(1))
    ).astype(int)

    total_range = (df["high"] - df["low"]).replace(0, np.nan)
    df["pin_bar_bull"] = ((df["lower_shadow"] / total_range > 0.6) & (df["body_pct"] < 0.3)).astype(int)
    df["pin_bar_bear"] = ((df["upper_shadow"] / total_range > 0.6) & (df["body_pct"] < 0.3)).astype(int)
    return df


# --- SMC Features ---

def add_swing_points(df, lookback=10):
    df["swing_high"] = 0.0
    df["swing_low"] = 0.0
    for i in range(lookback, len(df) - lookback):
        if df["high"].iloc[i] == df["high"].iloc[i - lookback:i + lookback + 1].max():
            df.loc[df.index[i], "swing_high"] = df["high"].iloc[i]
        if df["low"].iloc[i] == df["low"].iloc[i - lookback:i + lookback + 1].min():
            df.loc[df.index[i], "swing_low"] = df["low"].iloc[i]

    df["last_swing_high"] = df["swing_high"].replace(0, np.nan).ffill()
    df["last_swing_low"] = df["swing_low"].replace(0, np.nan).ffill()
    df["dist_to_swing_high"] = (df["last_swing_high"] - df["close"]) / df["atr"].replace(0, np.nan)
    df["dist_to_swing_low"] = (df["close"] - df["last_swing_low"]) / df["atr"].replace(0, np.nan)
    return df

def add_bos_choch(df, lookback=50):
    df["bos_bullish"] = 0
    df["bos_bearish"] = 0
    df["choch_bullish"] = 0
    df["choch_bearish"] = 0

    if "ema_50" not in df.columns:
        df = add_ema(df, 50)

    for i in range(lookback, len(df)):
        window = df.iloc[max(0, i - lookback):i]
        current_close = df["close"].iloc[i]
        recent_highs = window.loc[window["swing_high"] > 0, "swing_high"]
        recent_lows = window.loc[window["swing_low"] > 0, "swing_low"]
        if len(recent_highs) == 0 or len(recent_lows) == 0:
            continue
        last_high = recent_highs.iloc[-1]
        last_low = recent_lows.iloc[-1]
        is_uptrend = df["close"].iloc[i] > df["ema_50"].iloc[i]

        if last_high and current_close > last_high and is_uptrend:
            df.loc[df.index[i], "bos_bullish"] = 1
        if last_low and current_close < last_low and not is_uptrend:
            df.loc[df.index[i], "bos_bearish"] = 1
        if last_high and current_close > last_high and not is_uptrend:
            df.loc[df.index[i], "choch_bullish"] = 1
        if last_low and current_close < last_low and is_uptrend:
            df.loc[df.index[i], "choch_bearish"] = 1
    return df

def add_fvg(df, min_gap_pips=2.0):
    df["fvg_bullish"] = 0.0
    df["fvg_bearish"] = 0.0
    df["in_fvg_zone"] = 0
    for i in range(2, len(df)):
        gap_bull = df["low"].iloc[i] - df["high"].iloc[i - 2]
        if gap_bull > 0:
            df.loc[df.index[i], "fvg_bullish"] = gap_bull
        gap_bear = df["low"].iloc[i - 2] - df["high"].iloc[i]
        if gap_bear > 0:
            df.loc[df.index[i], "fvg_bearish"] = gap_bear

    for i in range(20, len(df)):
        for j in range(max(0, i - 20), i):
            if df["fvg_bullish"].iloc[j] > 0:
                fvg_low = df["high"].iloc[j - 2]
                fvg_high = df["low"].iloc[j]
                if fvg_low <= df["close"].iloc[i] <= fvg_high:
                    df.loc[df.index[i], "in_fvg_zone"] = 1
                    break
            if df["fvg_bearish"].iloc[j] > 0:
                fvg_high = df["low"].iloc[j - 2]
                fvg_low = df["high"].iloc[j]
                if fvg_low <= df["close"].iloc[i] <= fvg_high:
                    df.loc[df.index[i], "in_fvg_zone"] = -1
                    break
    return df

def add_order_blocks(df, lookback=20):
    df["ob_bullish"] = 0.0
    df["ob_bearish"] = 0.0
    df["near_ob"] = 0
    atr_mean = df["atr"].mean() if "atr" in df.columns else 0.001
    for i in range(3, len(df)):
        move_up = df["close"].iloc[i] - df["close"].iloc[i - 2]
        if move_up > atr_mean * 2:
            for j in range(i - 1, max(i - 4, 0), -1):
                if df["close"].iloc[j] < df["open"].iloc[j]:
                    df.loc[df.index[j], "ob_bullish"] = df["low"].iloc[j]
                    break
        move_down = df["close"].iloc[i - 2] - df["close"].iloc[i]
        if move_down > atr_mean * 2:
            for j in range(i - 1, max(i - 4, 0), -1):
                if df["close"].iloc[j] > df["open"].iloc[j]:
                    df.loc[df.index[j], "ob_bearish"] = df["high"].iloc[j]
                    break
    for i in range(lookback, len(df)):
        for j in range(max(0, i - lookback), i):
            if df["ob_bullish"].iloc[j] > 0:
                ob_zone = df["ob_bullish"].iloc[j]
                if abs(df["close"].iloc[i] - ob_zone) < atr_mean * 1.5:
                    df.loc[df.index[i], "near_ob"] = 1
                    break
            if df["ob_bearish"].iloc[j] > 0:
                ob_zone = df["ob_bearish"].iloc[j]
                if abs(df["close"].iloc[i] - ob_zone) < atr_mean * 1.5:
                    df.loc[df.index[i], "near_ob"] = -1
                    break
    return df


# --- Session & Volatility ---

def add_session_features(df):
    hour = df["datetime"].dt.hour
    df["session_asian"] = ((hour >= 0) & (hour < 8)).astype(int)
    df["session_london"] = ((hour >= 8) & (hour < 16)).astype(int)
    df["session_newyork"] = ((hour >= 13) & (hour < 21)).astype(int)
    df["session_overlap"] = ((hour >= 13) & (hour < 16)).astype(int)
    df["day_of_week"] = df["datetime"].dt.dayofweek
    df["hour_of_day"] = hour
    return df

def add_volatility_features(df):
    df["range_atr_ratio"] = (df["high"] - df["low"]) / df["atr"].replace(0, np.nan)
    df["atr_sma20"] = df["atr"].rolling(20).mean()
    df["volatility_regime"] = df["atr"] / df["atr_sma20"].replace(0, np.nan)
    df["momentum_1"] = df["close"].pct_change(1)
    df["momentum_5"] = df["close"].pct_change(5)
    df["momentum_10"] = df["close"].pct_change(10)
    return df


def engineer_features(df, indicators=None, smc_config=None):
    """Бүх features нэмэх master function."""
    if indicators is None:
        indicators = INDICATORS
    if smc_config is None:
        smc_config = SMC_CONFIG

    logger.info(f"Feature engineering эхэлж байна... ({len(df)} rows)")

    # Technical Indicators
    df = add_ema(df, indicators["ema_fast"])
    df = add_ema(df, indicators["ema_medium"])
    df = add_ema(df, indicators["ema_slow"])
    df = add_ema(df, indicators["ema_trend"])

    df["ema_cross_fast_med"] = np.where(
        df[f"ema_{indicators['ema_fast']}"] > df[f"ema_{indicators['ema_medium']}"], 1, -1)
    df["ema_cross_med_slow"] = np.where(
        df[f"ema_{indicators['ema_medium']}"] > df[f"ema_{indicators['ema_slow']}"], 1, -1)
    df["ema_alignment"] = (
        (df[f"ema_{indicators['ema_fast']}"] > df[f"ema_{indicators['ema_medium']}"]).astype(int) +
        (df[f"ema_{indicators['ema_medium']}"] > df[f"ema_{indicators['ema_slow']}"]).astype(int) +
        (df[f"ema_{indicators['ema_slow']}"] > df[f"ema_{indicators['ema_trend']}"]).astype(int)
    )

    df = add_rsi(df, indicators["rsi_period"])
    df = add_atr(df, indicators["atr_period"])
    df = add_bollinger_bands(df, indicators["bb_period"], indicators["bb_std"])
    df = add_macd(df, indicators["macd_fast"], indicators["macd_slow"], indicators["macd_signal"])
    df = add_stochastic(df, indicators["stoch_k"], indicators["stoch_d"])
    df = add_adx(df, indicators["adx_period"])

    # Candle Features
    df = add_candle_features(df)

    # SMC Features
    df = add_swing_points(df, smc_config["swing_lookback"])
    df = add_bos_choch(df, smc_config["bos_lookback"])
    df = add_fvg(df, smc_config["fvg_min_gap_pips"])
    df = add_order_blocks(df, smc_config["ob_lookback"])

    # Session & Volatility
    df = add_session_features(df)
    df = add_volatility_features(df)

    initial_len = len(df)
    df = df.dropna().reset_index(drop=True)
    logger.info(f"Feature engineering дууссан! {initial_len} -> {len(df)} rows")
    return df


# ═══════════════════════════════════════════════
#  LABELING
# ═══════════════════════════════════════════════

def triple_barrier_label(df, tp_atr_mult=2.0, sl_atr_mult=1.0, max_holding_bars=20):
    """
    Triple Barrier Method.
    label: 1=BUY(TP hit), -1=SELL(SL hit), 0=HOLD(time expired)
    label_regression: actual ATR-normalized price excursion (for regressor)
    """
    if "atr" not in df.columns:
        raise ValueError("ATR column байхгүй!")

    logger.info(f"Triple Barrier: TP={tp_atr_mult}x ATR, SL={sl_atr_mult}x ATR, Max={max_holding_bars} bars")

    labels = np.zeros(len(df))
    label_reg = np.zeros(len(df))
    touch_times = np.zeros(len(df))

    for i in range(len(df) - max_holding_bars):
        entry_price = df["close"].iloc[i]
        atr_val = df["atr"].iloc[i]
        if pd.isna(atr_val) or atr_val <= 0:
            continue

        tp_price = entry_price + (atr_val * tp_atr_mult)
        sl_price = entry_price - (atr_val * sl_atr_mult)

        # Track max favorable/adverse excursion
        max_high = entry_price
        min_low = entry_price

        for j in range(1, max_holding_bars + 1):
            idx = i + j
            if idx >= len(df):
                break
            high = df["high"].iloc[idx]
            low = df["low"].iloc[idx]
            max_high = max(max_high, high)
            min_low = min(min_low, low)

            if high >= tp_price:
                labels[i] = 1
                touch_times[i] = j
                break
            if low <= sl_price:
                labels[i] = -1
                touch_times[i] = j
                break
        else:
            labels[i] = 0
            touch_times[i] = max_holding_bars

        # Regressor label: max favorable excursion in ATR units
        if labels[i] == 1:
            label_reg[i] = (max_high - entry_price) / atr_val
        elif labels[i] == -1:
            label_reg[i] = -(entry_price - min_low) / atr_val
        else:
            end_price = df["close"].iloc[min(i + max_holding_bars, len(df) - 1)]
            label_reg[i] = (end_price - entry_price) / atr_val

    df["label"] = labels.astype(int)
    df["label_regression"] = label_reg
    df["bars_to_touch"] = touch_times.astype(int)

    win = (df["label"] == 1).sum()
    loss = (df["label"] == -1).sum()
    hold = (df["label"] == 0).sum()
    total = win + loss + hold
    logger.info(f"  BUY(1): {win} ({win/total*100:.1f}%)")
    logger.info(f"  SELL(-1): {loss} ({loss/total*100:.1f}%)")
    logger.info(f"  HOLD(0): {hold} ({hold/total*100:.1f}%)")
    return df


def merge_mtf_features(df_entry, higher_tf_data):
    """Дээд timeframe features-ийг entry timeframe-д merge хийнэ."""
    logger.info("Multi-timeframe features нэгтгэж байна...")
    df = df_entry.copy()
    df["datetime"] = pd.to_datetime(df["datetime"])
    df = df.set_index("datetime")

    merge_cols = [
        "rsi", "atr", "adx", "ema_alignment", "macd_hist",
        "bos_bullish", "bos_bearish", "choch_bullish", "choch_bearish",
        "in_fvg_zone", "near_ob", "volatility_regime",
    ]

    for tf_name, df_tf in higher_tf_data.items():
        df_tf = df_tf.copy()
        df_tf["datetime"] = pd.to_datetime(df_tf["datetime"])
        df_tf = df_tf.set_index("datetime")
        available_cols = [c for c in merge_cols if c in df_tf.columns]
        tf_subset = df_tf[available_cols].rename(
            columns={c: f"{tf_name}_{c}" for c in available_cols})
        df = pd.merge_asof(
            df.sort_index(), tf_subset.sort_index(),
            left_index=True, right_index=True, direction="backward")
        logger.info(f"  {tf_name}: {len(available_cols)} features нэмэгдлээ")

    df = df.reset_index()
    return df


def get_feature_columns(df):
    """ML model-д оруулах feature column жагсаалт."""
    exclude_cols = [
        "datetime", "open", "high", "low", "close", "volume",
        "label", "label_regression", "bars_to_touch",
        "swing_high", "swing_low", "ob_bullish", "ob_bearish",
        "fvg_bullish", "fvg_bearish", "last_swing_high", "last_swing_low",
    ]
    return [c for c in df.columns if c not in exclude_cols]


def split_dataset(df, train_ratio=0.70, val_ratio=0.15):
    """Цаг хугацааны дарааллаар хуваана (shuffle хийхгүй!)."""
    n = len(df)
    train_end = int(n * train_ratio)
    val_end = int(n * (train_ratio + val_ratio))
    df_train = df.iloc[:train_end].copy()
    df_val = df.iloc[train_end:val_end].copy()
    df_test = df.iloc[val_end:].copy()
    logger.info(f"Train: {len(df_train)} | Val: {len(df_val)} | Test: {len(df_test)}")
    return df_train, df_val, df_test


def save_dataset(df_train, df_val, df_test, symbol, output_dir=None):
    """Dataset хадгалах + summary."""
    output_dir = output_dir or PROCESSED_DATA_DIR
    Path(output_dir).mkdir(parents=True, exist_ok=True)

    df_train.to_csv(f"{output_dir}/{symbol}_train.csv", index=False)
    df_val.to_csv(f"{output_dir}/{symbol}_val.csv", index=False)
    df_test.to_csv(f"{output_dir}/{symbol}_test.csv", index=False)

    feature_cols = get_feature_columns(df_train)
    with open(f"{output_dir}/{symbol}_features.txt", "w") as f:
        f.write("\n".join(feature_cols))

    summary = {
        "symbol": symbol,
        "train_rows": len(df_train),
        "val_rows": len(df_val),
        "test_rows": len(df_test),
        "total_features": len(feature_cols),
        "label_distribution_train": df_train["label"].value_counts().to_dict(),
    }
    with open(f"{output_dir}/{symbol}_summary.json", "w") as f:
        json.dump(summary, f, indent=2, default=str)

    logger.info(f"Хадгалсан: {output_dir}/{symbol}_*.csv ({len(feature_cols)} features)")


# ═══════════════════════════════════════════════
#  LIVE FEATURE COMPUTATION (for inference)
# ═══════════════════════════════════════════════

def compute_live_features(multi_data, feature_cols=None):
    """
    Live candle data-аас training-тай ижил features тооцоолно.
    multi_data: {'h4': df, 'h1': df, 'm30': df, 'm15': df}
    Returns: single-row DataFrame with feature values, or None
    """
    tf_data = {}

    for tf_key, mt_tf in [("H4", "h4"), ("H1", "h1"), ("M30", "m30"), ("M15", "m15")]:
        df = multi_data.get(mt_tf)
        if df is None or len(df) < 60:
            continue
        df = df.copy()
        # MetaAPI column нэрийг стандартчилах
        if "time" in df.columns and "datetime" not in df.columns:
            df = df.rename(columns={"time": "datetime"})
        if "tickVolume" in df.columns and "volume" not in df.columns:
            df = df.rename(columns={"tickVolume": "volume"})

        for col in ["close", "open", "high", "low", "volume"]:
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors="coerce")
        df = df.dropna(subset=["close", "open", "high", "low"])

        if "datetime" in df.columns:
            df["datetime"] = pd.to_datetime(df["datetime"])
        else:
            df["datetime"] = pd.Timestamp.now()

        if len(df) < 60:
            continue

        df = engineer_features(df, INDICATORS, SMC_CONFIG)
        tf_data[tf_key] = df

    if not tf_data:
        return None

    # Entry timeframe = M15 (хамгийн жижиг)
    entry_tf = "M15" if "M15" in tf_data else min(tf_data.keys(), key=lambda x: TIMEFRAMES[x]["minutes"])
    higher_tfs = {k: v for k, v in tf_data.items() if k != entry_tf}

    if higher_tfs:
        df_merged = merge_mtf_features(tf_data[entry_tf], higher_tfs)
    else:
        df_merged = tf_data[entry_tf].copy()

    if len(df_merged) == 0:
        return None

    # Сүүлийн мөрийг авах
    last_row = df_merged.iloc[[-1]].copy()

    # Feature columns filter
    if feature_cols:
        available = [c for c in feature_cols if c in last_row.columns]
        missing = [c for c in feature_cols if c not in last_row.columns]
        for col in missing:
            last_row[col] = 0.0
        last_row = last_row[feature_cols]

    return last_row


# ═══════════════════════════════════════════════
#  MAIN: DATASET BUILD
# ═══════════════════════════════════════════════

async def build_dataset_for_symbol(symbol, source="csv", csv_dir=None):
    """Нэг symbol-д зориулсан бүрэн dataset бүтээнэ."""
    logger.info(f"\n{'='*60}")
    logger.info(f"  {symbol} DATASET БҮТЭЭЖ БАЙНА")
    logger.info(f"{'='*60}")

    start_time = time.time()
    tf_data = {}

    # 1. Data татах + Feature Engineering
    for tf_name, tf_config in TIMEFRAMES.items():
        logger.info(f"\n--- {symbol} {tf_name} ---")

        if source == "csv":
            data_dir = csv_dir or RAW_DATA_DIR
            csv_path = f"{data_dir}/{symbol}_{tf_name}.csv"
            if not Path(csv_path).exists():
                logger.warning(f"  CSV олдсонгүй: {csv_path}")
                continue
            df = await fetch_data(symbol, tf_name, source="csv", csv_path=csv_path)
        elif source == "metaapi":
            df = await fetch_data(
                symbol, tf_name, source="metaapi",
                candles_needed=tf_config["candles_needed"],
                metaapi_token=METAAPI_TOKEN,
                metaapi_account_id=METAAPI_ACCOUNT_ID)
        else:
            logger.error(f"  Тодорхойгүй source: {source}")
            continue

        if df.empty:
            logger.warning(f"  {tf_name} data хоосон!")
            continue

        save_raw_data(df, symbol, tf_name)
        df = engineer_features(df, INDICATORS, SMC_CONFIG)
        tf_data[tf_name] = df
        logger.info(f"  {tf_name}: {len(df)} rows, {len(df.columns)} columns")

    if not tf_data:
        logger.error(f"{symbol}: Ямар ч data татагдсангүй!")
        return

    # 2. Multi-Timeframe Merge
    entry_tf = "M15" if "M15" in tf_data else min(tf_data.keys(), key=lambda x: TIMEFRAMES[x]["minutes"])
    higher_tfs = {k: v for k, v in tf_data.items() if k != entry_tf}

    if higher_tfs:
        df_merged = merge_mtf_features(tf_data[entry_tf], higher_tfs)
    else:
        df_merged = tf_data[entry_tf].copy()

    logger.info(f"Merge: {len(df_merged)} rows, {len(df_merged.columns)} columns")

    # 3. Labeling
    if LABELING["method"] == "triple_barrier":
        df_labeled = triple_barrier_label(
            df_merged,
            tp_atr_mult=LABELING["tp_atr_mult"],
            sl_atr_mult=LABELING["sl_atr_mult"],
            max_holding_bars=LABELING["max_holding_bars"])
    else:
        # Fixed horizon fallback
        horizon = 10
        future_return = df_merged["close"].shift(-horizon) / df_merged["close"] - 1
        df_merged["label"] = 0
        df_merged.loc[future_return > 0.001, "label"] = 1
        df_merged.loc[future_return < -0.001, "label"] = -1
        df_merged["label_regression"] = future_return
        df_labeled = df_merged

    df_labeled = df_labeled.dropna().reset_index(drop=True)

    # 4. Split
    df_train, df_val, df_test = split_dataset(
        df_labeled, train_ratio=SPLIT["train_ratio"], val_ratio=SPLIT["val_ratio"])

    # 5. Save
    save_dataset(df_train, df_val, df_test, symbol)

    elapsed = time.time() - start_time
    feature_cols = get_feature_columns(df_train)
    logger.info(f"\n{'='*60}")
    logger.info(f"  {symbol} DATASET АМЖИЛТТАЙ!")
    logger.info(f"  Features: {len(feature_cols)} | Хугацаа: {elapsed:.1f}с")
    logger.info(f"{'='*60}")


async def main():
    parser = argparse.ArgumentParser(description="AutoBay Dataset Builder")
    parser.add_argument("--source", choices=["metaapi", "csv"], default="csv")
    parser.add_argument("--symbol", type=str, default=None)
    parser.add_argument("--csv-dir", type=str, default=None,
                        help="CSV файлуудын хавтас (default: datasets/raw)")
    args = parser.parse_args()

    Path(RAW_DATA_DIR).mkdir(parents=True, exist_ok=True)
    Path(PROCESSED_DATA_DIR).mkdir(parents=True, exist_ok=True)

    symbols = [args.symbol] if args.symbol else SYMBOLS_CLEAN
    logger.info(f"Source: {args.source} | Symbols: {symbols}")

    for symbol in symbols:
        try:
            await build_dataset_for_symbol(symbol, source=args.source, csv_dir=args.csv_dir)
        except Exception as e:
            logger.error(f"{symbol} алдаа: {e}", exc_info=True)

    logger.info("\nБүх dataset бэлэн!")


if __name__ == "__main__":
    asyncio.run(main())
