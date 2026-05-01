import pandas as pd
import numpy as np
from .smc import detect_fvg, detect_order_blocks, detect_market_structure, detect_market_regime, detect_fib_levels


def get_session_info(timestamp):
    """Returns the current trading session in UTC."""
    hour = timestamp.hour
    if 0 <= hour < 8: return "ASIAN"
    if 8 <= hour < 13: return "LONDON"
    if 13 <= hour < 17: return "LONDON_NY_OVERLAP"
    if 17 <= hour < 22: return "NEWYORK"
    return "GAP"


def prepare_features(df_live, account_info, history_trades=None):
    """
    Transforms live MT5 data into SMC and Session-based features.
    """
    history_trades = history_trades or []
    if df_live is None or df_live.empty or len(df_live) < 60:
        return None

    df = df_live.copy()
    df = df.sort_values('time')
    # MetaAPI object dtype хамгаалалт — бүх OHLC баганыг numeric болгох
    for col in ['close', 'open', 'high', 'low', 'tickVolume']:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce')
    df = df.dropna(subset=['close', 'open', 'high', 'low'])
    if len(df) < 60:
        return None

    # 1. Core Technicals
    df['EMA_20'] = df['close'].ewm(span=20, adjust=False).mean()
    df['EMA_50'] = df['close'].ewm(span=50, adjust=False).mean()
    df['EMA_Diff'] = (df['EMA_20'] - df['EMA_50']) / df['EMA_50'] * 100
    df['Price_Dist'] = (df['close'] - df['EMA_20']) / df['EMA_20'] * 100

    # 2. SMC Features
    fvgs = detect_fvg(df)
    obs = detect_order_blocks(df)
    structure, bos, choch = detect_market_structure(df)

    # 3. Volatility, Momentum & Volume
    df['Momentum_3'] = df['close'].pct_change(periods=3) * 100
    df['Vol_Avg'] = df['tickVolume'].rolling(window=20).mean()
    df['Vol_Ratio'] = df['tickVolume'] / df['Vol_Avg'].replace(0, np.nan)
    df['Vol_Ratio'] = df['Vol_Ratio'].fillna(1.0)

    latest_vol = df['tickVolume'].iloc[-1]
    avg_vol = df['Vol_Avg'].iloc[-1]

    vol_status = "NORMAL"
    if latest_vol > avg_vol * 2.0: vol_status = "SURGE"
    elif latest_vol < avg_vol * 0.5: vol_status = "DRY"

    # 4. ATR for SL/TP
    high_low = df['high'] - df['low']
    high_close = np.abs(df['high'] - df['close'].shift())
    low_close = np.abs(df['low'] - df['close'].shift())
    ranges = pd.concat([high_low, high_close, low_close], axis=1)
    true_range = np.max(ranges, axis=1)
    df['ATR'] = true_range.rolling(14).mean()

    # 5. Sessions & Liquidity
    current_time = pd.Timestamp.now(tz='UTC')
    current_session = get_session_info(current_time)

    df['Liquidity_High'] = df['high'].rolling(window=40).max().shift(1)
    df['Liquidity_Low'] = df['low'].rolling(window=40).min().shift(1)

    latest_high = df['high'].iloc[-1]
    latest_low = df['low'].iloc[-1]
    sweep_high = latest_high > df['Liquidity_High'].iloc[-1] and df['close'].iloc[-1] < df['Liquidity_High'].iloc[-1]
    sweep_low = latest_low < df['Liquidity_Low'].iloc[-1] and df['close'].iloc[-1] > df['Liquidity_Low'].iloc[-1]

    # 6. Price Action - Resistance & Support
    lookback = 30
    df['Recent_High'] = df['high'].rolling(window=lookback).max().shift(1)
    df['Recent_Low'] = df['low'].rolling(window=lookback).min().shift(1)

    prev_peak = df['Recent_High'].iloc[-1]
    dist_to_res = abs(latest_high - prev_peak)
    is_near_resistance = dist_to_res < (df['ATR'].iloc[-1] * 0.5)
    failed_to_break = latest_high < prev_peak

    # 7. Bearish Pattern (Lower High + Bearish Candle)
    is_bearish_candle = df['close'].iloc[-1] < df['open'].iloc[-1]
    peak_1 = df['high'].iloc[-20:-5].max()
    peak_2 = df['high'].iloc[-5:].max()
    is_lower_high = peak_2 < peak_1

    # 8. RSI
    delta = df['close'].diff()
    gain = (delta.where(delta > 0, 0)).rolling(window=14).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(window=14).mean()
    rs = gain / loss.replace(0, np.nan)
    df['RSI'] = 100 - (100 / (1 + rs))
    df['RSI'] = df['RSI'].fillna(50.0)  # NaN бол 50 (neutral) гэж үзнэ

    latest = df.iloc[-1]

    features = {
        'Hour': current_time.hour,
        'DayOfWeek': current_time.dayofweek,
        'RSI': latest['RSI'],
        'EMA_Diff': latest['EMA_Diff'],
        'Price_Dist': latest['Price_Dist'],
        'Momentum_3': latest['Momentum_3'],
        'Vol_Ratio': latest['Vol_Ratio'],
        'SMA_20_Slope': (latest['EMA_20'] - df['EMA_20'].iloc[-4]) / 3,

        # SMC Meta-info
        '_Regime': detect_market_regime(df),
        '_Fib_Zone': detect_fib_levels(df).get('zone', 'NEUTRAL'),
        '_Vol_Status': vol_status,
        '_ATR': latest['ATR'],
        '_Price': latest['close'],
        '_Session': current_session,
        '_Structure': structure,
        '_BOS': bos,
        '_CHoCH': choch,
        '_Sweep_High': sweep_high,
        '_Sweep_Low': sweep_low,
        '_Is_Near_Res': is_near_resistance,
        '_Failed_Break': failed_to_break,
        '_Prev_Peak': prev_peak,
        '_Is_Bearish_Candle': is_bearish_candle,
        '_Is_Lower_High': is_lower_high,
        '_FVGs': fvgs[-3:] if fvgs else [],
        '_OBs': obs[-2:] if obs else []
    }

    return pd.DataFrame([features])
