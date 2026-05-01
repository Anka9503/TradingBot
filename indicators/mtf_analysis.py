import pandas as pd
import numpy as np
from .smc import detect_fvg, detect_order_blocks, detect_market_structure, detect_fib_levels


def calculate_d1_bias(df_d1):
    """Determines the Daily Bias using D1 candles."""
    if df_d1 is None or len(df_d1) < 2: return "NEUTRAL"

    last_d1 = df_d1.iloc[-1]
    ema_5 = df_d1['close'].ewm(span=5, adjust=False).mean().iloc[-1]

    if last_d1['close'] > ema_5 and last_d1['close'] > last_d1['open']:
        return "BULLISH"
    elif last_d1['close'] < ema_5 and last_d1['close'] < last_d1['open']:
        return "BEARISH"
    return "NEUTRAL"


def calculate_h4_bias(df_h4, profile=None, default_profile=None):
    """H4 дээрх чиглэл тодорхойлох — EMA + Structure."""
    profile = profile or default_profile
    if df_h4 is None or len(df_h4) < 20: return "NEUTRAL", {}
    df = df_h4.copy()
    for col in ['close', 'open', 'high', 'low']:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce')
    df = df.dropna(subset=['close', 'open', 'high', 'low'])
    if len(df) < 20: return "NEUTRAL", {}

    ema_20 = df['close'].ewm(span=20, adjust=False).mean()
    ema_50 = df['close'].ewm(span=50, adjust=False).mean()
    price = df['close'].iloc[-1]

    structure, bos, choch = detect_market_structure(df)

    bullish_score = 0
    bearish_score = 0

    # EMA чиглэл
    if price > ema_20.iloc[-1] > ema_50.iloc[-1]: bullish_score += 2
    elif price < ema_20.iloc[-1] < ema_50.iloc[-1]: bearish_score += 2

    # Market structure
    if structure == "BULLISH": bullish_score += 2
    elif structure == "BEARISH": bearish_score += 2

    # BOS (Break of Structure)
    if bos: bullish_score += 1 if structure == "BULLISH" else 0
    if bos: bearish_score += 1 if structure == "BEARISH" else 0

    # Сүүлийн 3 candle чиглэл
    last3 = df.tail(3)
    bullish_candles = sum(1 for _, c in last3.iterrows() if c['close'] > c['open'])
    if bullish_candles >= 2: bullish_score += 1
    else: bearish_score += 1

    info = {
        'ema_20': ema_20.iloc[-1], 'ema_50': ema_50.iloc[-1],
        'structure': structure, 'bos': bos, 'choch': choch,
        'bull_score': bullish_score, 'bear_score': bearish_score
    }

    threshold = profile["h4_bias_threshold"]
    if bullish_score >= threshold: return "BULLISH", info
    if bearish_score >= threshold: return "BEARISH", info
    return "NEUTRAL", info


def check_h1_confirmation(df_h1, bias):
    """H1 дээр H4 bias-тай нийцэж буй structure шалгах."""
    if df_h1 is None or len(df_h1) < 30: return False, {}
    df = df_h1.copy()
    for col in ['close', 'open', 'high', 'low']:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce')
    df = df.dropna(subset=['close', 'open', 'high', 'low'])
    if len(df) < 30: return False, {}

    structure, bos, choch = detect_market_structure(df)

    ema_9 = df['close'].ewm(span=9, adjust=False).mean()
    ema_21 = df['close'].ewm(span=21, adjust=False).mean()
    price = df['close'].iloc[-1]

    info = {
        'structure': structure, 'bos': bos, 'choch': choch,
        'ema_cross': 'BULL' if ema_9.iloc[-1] > ema_21.iloc[-1] else 'BEAR',
        'price_vs_ema': 'ABOVE' if price > ema_21.iloc[-1] else 'BELOW'
    }

    ema_bullish = ema_9.iloc[-1] > ema_21.iloc[-1]
    ema_bearish = ema_9.iloc[-1] < ema_21.iloc[-1]

    if bias == "BULLISH":
        confirmed = (structure == "BULLISH" or choch or bos) and (price > ema_21.iloc[-1] or ema_bullish)
        return confirmed, info
    elif bias == "BEARISH":
        confirmed = (structure == "BEARISH" or choch or bos) and (price < ema_21.iloc[-1] or ema_bearish)
        return confirmed, info

    return False, info


def check_m30_entry_zone(df_m30, bias, profile=None, default_profile=None):
    """M30 дээр entry бүс шалгах — OB, FVG, Liquidity Sweep, CHoCH."""
    profile = profile or default_profile
    if df_m30 is None or len(df_m30) < 30: return False, "M30 data хангалтгүй", {}
    df = df_m30.copy()
    for col in ['close', 'open', 'high', 'low']:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors='coerce')
    df = df.dropna(subset=['close', 'open', 'high', 'low'])
    if len(df) < 30: return False, "M30 data хангалтгүй (dropna)", {}

    obs = detect_order_blocks(df)
    fvgs = detect_fvg(df)
    structure, bos, choch = detect_market_structure(df)
    fib = detect_fib_levels(df)
    fib_zone = fib.get('zone', 'EQUILIBRIUM')

    price = df['close'].iloc[-1]
    # Бодит ATR тооцоолох (True Range)
    high_vals = pd.to_numeric(df['high'], errors='coerce')
    low_vals = pd.to_numeric(df['low'], errors='coerce')
    close_vals = pd.to_numeric(df['close'], errors='coerce')
    tr = pd.concat([
        high_vals - low_vals,
        (high_vals - close_vals.shift(1)).abs(),
        (low_vals - close_vals.shift(1)).abs()
    ], axis=1).max(axis=1)
    atr = tr.rolling(14).mean().iloc[-1]
    if pd.isna(atr):
        atr = (high_vals - low_vals).rolling(14).mean().iloc[-1]
    if pd.isna(atr):
        atr = abs(price * 0.003)  # Fallback: 0.3% of price

    # RSI M30 — numeric dtype баталгаажуулалт (MetaAPI object dtype хамгаалалт)
    close_numeric = pd.to_numeric(df['close'], errors='coerce')
    delta = close_numeric.diff()
    gain = delta.clip(lower=0).rolling(14).mean()
    loss = (-delta.clip(upper=0)).rolling(14).mean()
    rs = gain / loss.replace(0, np.nan)
    rsi = (100 - (100 / (1 + rs))).iloc[-1]
    if rsi is None or (isinstance(rsi, float) and np.isnan(rsi)): rsi = 50.0

    entry_reasons = []
    entry_score = 0
    sweep_lookbacks = [20, 50]  # Богино + урт хугацааны swing цэг

    if bias == "BULLISH":
        # Bullish OB дээр хүрсэн эсэх
        for ob in obs:
            if ob['type'] == 'BULLISH' and abs(price - ob['price']) < atr:
                entry_reasons.append(f"Өсөх Order Block ({ob['price']:.2f}) — томоос худалдан авалт хийсэн бүс, үнэ дахин ойртлоо")
                entry_score += 2
        # Bullish FVG дотор байгаа эсэх
        for fvg in fvgs:
            if fvg['type'] == 'BULLISH' and fvg['bottom'] <= price <= fvg['top']:
                entry_reasons.append(f"Өсөх FVG ({fvg['bottom']:.2f}-{fvg['top']:.2f}) — үнэт цоорхой бүс, нөхөгдөх магадлалтай")
                entry_score += 2

        # ═══ LIQUIDITY SWEEP LOW (сайжруулсан v3) ═══
        sweep_found = False
        sweep_check_candles = 20  # 20 candle = 10 цаг (M30)

        # Нөхцөл 1: Wick sweep — candle доод liquidity-г цоолоод буцсан
        for lb in sweep_lookbacks:
            if len(df) >= lb + sweep_check_candles:
                swing_low = df['low'].iloc[-(lb+sweep_check_candles):-sweep_check_candles].min()
                recent_n = df.iloc[-sweep_check_candles:]
                for idx in range(len(recent_n)):
                    candle = recent_n.iloc[idx]
                    if candle['low'] <= swing_low * 1.001 and candle['close'] > swing_low:
                        wick_below = candle['close'] - candle['low']
                        body = abs(candle['close'] - candle['open'])
                        if wick_below > body * 0.3:
                            score_add = 4 if lb >= 50 else 3
                            entry_reasons.append(
                                f"Liquidity Sweep ({lb}-bar low {swing_low:.2f}) — доод stop loss устгаад "
                                f"дээш эргэсэн (wick rejection), хүчтэй bullish дохио"
                            )
                            entry_score += score_add
                            sweep_found = True
                            break
                if sweep_found:
                    break

        # Нөхцөл 2: Recovery momentum — доод бүсийг шүүрдсэний дараа хүчтэй буцалт
        if not sweep_found and len(df) >= 30:
            swing_low_30 = df['low'].iloc[-30:-5].min()
            # Сүүлийн 20 candle-д swing low-тай ойр хүрсэн эсэх
            recent_20_low = df['low'].iloc[-20:].min()
            touched_low = recent_20_low <= swing_low_30 * 1.005  # 0.5% tolerance

            if touched_low:
                # Одоо хэр хол буцсан бэ?
                recovery_dist = price - recent_20_low
                recovery_atr = recovery_dist / atr if atr > 0 else 0

                if recovery_atr >= 2.0:
                    # 2 ATR-аас их буцсан = хүчтэй recovery
                    entry_reasons.append(
                        f"Recovery Momentum — доод бүс ({swing_low_30:.2f}) руу хүрсний дараа "
                        f"{recovery_atr:.1f} ATR ({recovery_dist:.0f} pip) буцсан, хүчтэй bullish"
                    )
                    entry_score += 4
                    sweep_found = True
                elif recovery_atr >= 1.0:
                    entry_reasons.append(
                        f"Liquidity Reclaim — доод бүс ({swing_low_30:.2f}) руу хүрээд "
                        f"{recovery_atr:.1f} ATR буцсан ({price:.2f}), bullish дохио"
                    )
                    entry_score += 3
                    sweep_found = True

        if not sweep_found:
            lows = df['low'].rolling(20).min()
            if len(lows) >= 2 and price <= lows.iloc[-2] * 1.001 and df['close'].iloc[-1] > df['open'].iloc[-1]:
                entry_reasons.append("Хамгийн доод цэгийг шүүрдсэн + Өсөх лаа — Stop Loss устгаад эргэсэн дохио")
                entry_score += 3

        # Олон bullish OB = хүчтэй demand бүс
        bullish_obs_below = [ob for ob in obs if ob['type'] == 'BULLISH' and ob['price'] < price]
        if len(bullish_obs_below) >= 3:
            entry_reasons.append(f"Demand Zone — {len(bullish_obs_below)} bullish OB доор байна, хүчтэй дэмжлэг")
            entry_score += 2

        # CHoCH M30
        if choch and structure == "BULLISH":
            entry_reasons.append("M30 чиглэл өөрчлөгдсөн (CHoCH) — буурах чиглэлээс өсөх чиглэл рүү шилжлээ")
            entry_score += 2
        # CHoCH байхгүй ч structure BEARISH-аас NEUTRAL руу шилжсэн = эргэлт эхлэж байна
        elif choch and structure != "BEARISH":
            entry_reasons.append("M30 CHoCH илэрсэн — буурах momentum суларч байна")
            entry_score += 1
        # Fib discount
        if fib_zone == "DISCOUNT":
            entry_reasons.append("Fibonacci Discount бүс — хямд үнийн бүсэд байна, авах тохиромжтой")
            entry_score += 1
        # RSI oversold M30
        if rsi < 40:
            entry_reasons.append(f"RSI хэт зарагдсан ({rsi:.0f}) — эргэх магадлал өндөр")
            entry_score += 1
        # RSI divergence — үнэ шинэ доод цэг гаргасан ч RSI буураагүй = bullish divergence
        if len(df) >= 10 and rsi < 50:
            if df['low'].iloc[-1] < df['low'].iloc[-5] and rsi > 30:
                entry_reasons.append(f"RSI Bullish Divergence — үнэ шинэ low гаргасан ч RSI ({rsi:.0f}) сулраагүй")
                entry_score += 2

    elif bias == "BEARISH":
        for ob in obs:
            if ob['type'] == 'BEARISH' and abs(price - ob['price']) < atr:
                entry_reasons.append(f"Буурах Order Block ({ob['price']:.2f}) — томоос зарагдсан бүс, үнэ дахин ойртлоо")
                entry_score += 2
        for fvg in fvgs:
            if fvg['type'] == 'BEARISH' and fvg['bottom'] <= price <= fvg['top']:
                entry_reasons.append(f"Буурах FVG ({fvg['bottom']:.2f}-{fvg['top']:.2f}) — үнэт цоорхой бүс, нөхөгдөх магадлалтай")
                entry_score += 2

        # ═══ LIQUIDITY SWEEP HIGH (сайжруулсан v3) ═══
        sweep_found = False
        sweep_check_candles = 20

        for lb in sweep_lookbacks:
            if len(df) >= lb + sweep_check_candles:
                swing_high = df['high'].iloc[-(lb+sweep_check_candles):-sweep_check_candles].max()
                recent_n = df.iloc[-sweep_check_candles:]
                for idx in range(len(recent_n)):
                    candle = recent_n.iloc[idx]
                    if candle['high'] >= swing_high * 0.999 and candle['close'] < swing_high:
                        wick_above = candle['high'] - candle['close']
                        body = abs(candle['close'] - candle['open'])
                        if wick_above > body * 0.3:
                            score_add = 4 if lb >= 50 else 3
                            entry_reasons.append(
                                f"Liquidity Sweep ({lb}-bar high {swing_high:.2f}) — дээд stop loss устгаад "
                                f"доош эргэсэн (wick rejection), хүчтэй bearish дохио"
                            )
                            entry_score += score_add
                            sweep_found = True
                            break
                if sweep_found:
                    break

        if not sweep_found and len(df) >= 30:
            swing_high_30 = df['high'].iloc[-30:-5].max()
            recent_20_high = df['high'].iloc[-20:].max()
            touched_high = recent_20_high >= swing_high_30 * 0.995

            if touched_high:
                drop_dist = recent_20_high - price
                drop_atr = drop_dist / atr if atr > 0 else 0

                if drop_atr >= 2.0:
                    entry_reasons.append(
                        f"Recovery Momentum — дээд бүс ({swing_high_30:.2f}) руу хүрсний дараа "
                        f"{drop_atr:.1f} ATR ({drop_dist:.0f} pip) буурсан, хүчтэй bearish"
                    )
                    entry_score += 4
                    sweep_found = True
                elif drop_atr >= 1.0:
                    entry_reasons.append(
                        f"Liquidity Reclaim — дээд бүс ({swing_high_30:.2f}) руу хүрээд "
                        f"{drop_atr:.1f} ATR буурсан ({price:.2f}), bearish дохио"
                    )
                    entry_score += 3
                    sweep_found = True

        if not sweep_found:
            highs = df['high'].rolling(20).max()
            if len(highs) >= 2 and price >= highs.iloc[-2] * 0.999 and df['close'].iloc[-1] < df['open'].iloc[-1]:
                entry_reasons.append("Хамгийн дээд цэгийг шүүрдсэн + Буурах лаа — Stop Loss устгаад эргэсэн дохио")
                entry_score += 3

        # Олон bearish OB = хүчтэй supply бүс
        bearish_obs_above = [ob for ob in obs if ob['type'] == 'BEARISH' and ob['price'] > price]
        if len(bearish_obs_above) >= 3:
            entry_reasons.append(f"Supply Zone — {len(bearish_obs_above)} bearish OB дээр байна, хүчтэй эсэргүүцэл")
            entry_score += 2

        if choch and structure == "BEARISH":
            entry_reasons.append("M30 чиглэл өөрчлөгдсөн (CHoCH) — өсөх чиглэлээс буурах чиглэл рүү шилжлээ")
            entry_score += 2
        elif choch and structure != "BULLISH":
            entry_reasons.append("M30 CHoCH илэрсэн — өсөх momentum суларч байна")
            entry_score += 1
        if fib_zone == "PREMIUM":
            entry_reasons.append("Fibonacci Premium бүс — үнэтэй бүсэд байна, зарах тохиромжтой")
            entry_score += 1
        if rsi > 60:
            entry_reasons.append(f"RSI хэт худалдан авагдсан ({rsi:.0f}) — эргэх магадлал өндөр")
            entry_score += 1
        # RSI Bearish Divergence
        if len(df) >= 10 and rsi > 50:
            if df['high'].iloc[-1] > df['high'].iloc[-5] and rsi < 70:
                entry_reasons.append(f"RSI Bearish Divergence — үнэ шинэ high гаргасан ч RSI ({rsi:.0f}) сулраагүй")
                entry_score += 2

    info = {
        'rsi': rsi, 'fib_zone': fib_zone, 'ob_count': len(obs),
        'fvg_count': len(fvgs), 'choch': choch, 'score': entry_score,
        'reasons': entry_reasons
    }

    # Score >= profile threshold бол M30 баталгаа авсан гэж үзнэ
    confirmed = entry_score >= profile["m30_entry_score"]
    reason_text = "\n  - ".join(entry_reasons) if entry_reasons else "SMC баталгаа олдсонгүй — Order Block, FVG, Liquidity Sweep илрээгүй"
    return confirmed, reason_text, info
