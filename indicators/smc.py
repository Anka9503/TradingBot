import numpy as np


def detect_fvg(df):
    """Identifies Fair Value Gaps (3-candle price inefficiency)."""
    fvgs = []
    for i in range(2, len(df)):
        if df['low'].iloc[i] > df['high'].iloc[i-2]:
            fvgs.append({'type': 'BULLISH', 'top': df['low'].iloc[i], 'bottom': df['high'].iloc[i-2]})
        elif df['high'].iloc[i] < df['low'].iloc[i-2]:
            fvgs.append({'type': 'BEARISH', 'top': df['low'].iloc[i-2], 'bottom': df['high'].iloc[i]})
    return fvgs


def detect_order_blocks(df):
    """Identifies Order Blocks (Last candle before a strong impulsive move)."""
    obs = []
    for i in range(1, len(df)-2):
        if df['close'].iloc[i] < df['open'].iloc[i] and df['close'].iloc[i+1] > df['high'].iloc[i]:
            obs.append({'type': 'BULLISH', 'price': df['low'].iloc[i], 'high': df['high'].iloc[i]})
        elif df['close'].iloc[i] > df['open'].iloc[i] and df['close'].iloc[i+1] < df['low'].iloc[i]:
            obs.append({'type': 'BEARISH', 'price': df['high'].iloc[i], 'low': df['low'].iloc[i]})
    return obs


def detect_market_structure(df):
    """
    Detects Market Structure: Higher Highs (HH), Higher Lows (HL),
    Lower Highs (LH), Lower Lows (LL) and BOS/CHoCH.
    """
    df = df.copy()  # Анхны DataFrame-ийг бохирдуулахгүй
    lookback = 5
    df['High_Pivot'] = (df['high'] == df['high'].rolling(window=lookback*2+1, center=True).max())
    df['Low_Pivot'] = (df['low'] == df['low'].rolling(window=lookback*2+1, center=True).min())

    highs = df[df['High_Pivot']]['high']
    lows = df[df['Low_Pivot']]['low']

    structure = "NEUTRAL"
    bos = False
    choch = False

    if len(highs) >= 2 and len(lows) >= 2:
        last_h = highs.iloc[-1]
        prev_h = highs.iloc[-2]
        last_l = lows.iloc[-1]
        prev_l = lows.iloc[-2]

        if last_h > prev_h and last_l > prev_l:
            structure = "BULLISH"
        elif last_h < prev_h and last_l < prev_l:
            structure = "BEARISH"

        current_close = df['close'].iloc[-1]
        if structure == "BULLISH" and current_close > last_h:
            bos = True
        elif structure == "BEARISH" and current_close < last_l:
            bos = True

        if structure == "BULLISH" and current_close < last_l:
            choch = True
        elif structure == "BEARISH" and current_close > last_h:
            choch = True

    return structure, bos, choch


def detect_market_regime(df):
    """
    Determines if the market is TRENDING or RANGING.
    Uses ADX-lite logic and EMA slope.
    """
    if len(df) < 50: return "NEUTRAL"

    ema_50 = df['close'].ewm(span=50, adjust=False).mean()
    slope = (ema_50.iloc[-1] - ema_50.iloc[-5]) / 5

    abs_move = abs(df['close'].diff(14)).rolling(14).mean()
    atr = (df['high'] - df['low']).rolling(14).mean()
    efficiency_ratio = abs_move / atr

    latest_er = efficiency_ratio.iloc[-1]

    if 0.35 <= latest_er <= 0.55:
        return "NEUTRAL"

    if latest_er < 0.35 or abs(slope) < (df['close'].iloc[-1] * 0.0001):
        return "RANGE"
    return "TREND"


def detect_fib_levels(df):
    """
    Calculates Fibonacci Retracement levels for the most recent significant swing.
    """
    if len(df) < 50: return {}

    lookback = 100
    swing_high = df['high'].iloc[-lookback:].max()
    swing_low = df['low'].iloc[-lookback:].min()
    swing_range = swing_high - swing_low

    if swing_range == 0: return {}

    levels = {
        '0.0': swing_low,
        '0.382': swing_low + 0.382 * swing_range,
        '0.5': swing_low + 0.5 * swing_range,
        '0.618': swing_low + 0.618 * swing_range,
        '0.786': swing_low + 0.786 * swing_range,
        '1.0': swing_high
    }

    current_price = df['close'].iloc[-1]
    zone = "EQUILIBRIUM"
    if current_price < levels['0.5']:
        zone = "DISCOUNT"
    elif current_price > levels['0.5']:
        zone = "PREMIUM"

    return {'levels': levels, 'zone': zone, 'price_at_618': levels['0.618']}


def find_smc_targets(df, direction, current_price, atr, profile=None, default_profile=None):
    """
    Finds the most relevant SMC targets (OBs, FVGs, Liquidity) for TP.
    Enforces a minimum TP distance to ensure profitability.
    """
    obs = detect_order_blocks(df)
    fvgs = detect_fvg(df)

    profile = profile or default_profile
    # ATR NaN хамгаалалт
    if atr is None or (hasattr(atr, '__class__') and str(atr) == 'nan'):
        atr = abs(current_price * 0.005)  # Fallback: 0.5% of price
    tp_atr_mult = profile["tp_atr_mult"]
    min_tp_dist = max(2.0, atr * 2.0)

    targets = []

    if direction == "BUY":
        for ob in obs:
            if ob['type'] == 'BEARISH' and ob['price'] > current_price + min_tp_dist:
                targets.append(ob['price'])
        for fvg in fvgs:
            if fvg['type'] == 'BEARISH' and fvg['bottom'] > current_price + min_tp_dist:
                targets.append(fvg['bottom'])

        recent_high = df['high'].iloc[-50:].max()
        if recent_high > current_price + min_tp_dist:
            targets.append(recent_high)

        if not targets:
            return current_price + (atr * tp_atr_mult)

        targets = sorted([t for t in targets])
        return targets[0]

    elif direction == "SELL":
        for ob in obs:
            if ob['type'] == 'BULLISH' and ob['high'] < current_price - min_tp_dist:
                targets.append(ob['high'])
        for fvg in fvgs:
            if fvg['type'] == 'BULLISH' and fvg['top'] < current_price - min_tp_dist:
                targets.append(fvg['top'])

        recent_low = df['low'].iloc[-50:].min()
        if recent_low < current_price - min_tp_dist:
            targets.append(recent_low)

        if not targets:
            return current_price - (atr * tp_atr_mult)

        targets = sorted([t for t in targets], reverse=True)
        return targets[0]

    return None
