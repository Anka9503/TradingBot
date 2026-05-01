import pandas as pd
import numpy as np
import joblib
import os
import json
import asyncio

from indicators.smc import (
    detect_fvg, detect_order_blocks, detect_market_structure,
    detect_market_regime, detect_fib_levels, find_smc_targets
)
from indicators.technical import prepare_features, get_session_info
from indicators.mtf_analysis import (
    calculate_d1_bias, calculate_h4_bias,
    check_h1_confirmation, check_m30_entry_zone
)

class StrategyProvider:
    # ═══ SYMBOL PROFILES — symbol тус бүрийн тусгай параметрүүд ═══
    SYMBOL_PROFILES = {
        "XAUUSD": {
            "sl_atr_mult": 1.5,          # SL = ATR × 1.5
            "tp_atr_mult": 2.5,          # TP = ATR × 2.5 → R:R ≈ 1.7
            "min_rr": 1.5,              # Хамгийн бага R:R ratio
            "m30_entry_score": 3,        # M30 entry баталгааны оноо
            "h4_bias_threshold": 4,      # H4 bias тогтоох оноо
            "scalp_pip_size": 0.10,      # 1 pip = $0.10
            "scalp_sl_pips": 30,         # SL: 30 pip
            "scalp_tp_pips": 50,         # TP: 50 pip → R:R ≈ 1.7
        },
    }

    # Default profile — шинэ symbol нэмэхэд ашиглана
    DEFAULT_PROFILE = SYMBOL_PROFILES["XAUUSD"]

    def _get_profile(self, symbol: str) -> dict:
        """Symbol нэрнээс тохирох profile олно."""
        sym = symbol.upper().replace(".S", "").replace(".s", "")
        for key, profile in self.SYMBOL_PROFILES.items():
            if key in sym:
                return profile
        return self.DEFAULT_PROFILE

    def __init__(self):
        # ═══ DUAL MODEL (Classifier + Regressor) — Цорын ганц model ═══
        self.classifier = None
        self.regressor = None
        self.dual_scaler = None
        self.dual_feature_cols = None
        self.dual_model_info = {}
        self._load_dual_model()

    def _load_dual_model(self):
        """Dual model (Classifier + Regressor) ачаалах."""
        base_dir = os.path.dirname(os.path.abspath(__file__))
        cls_path = os.path.join(base_dir, "classifier_model.joblib")
        reg_path = os.path.join(base_dir, "regressor_model.joblib")
        scl_path = os.path.join(base_dir, "dual_scaler.joblib")
        feat_path = os.path.join(base_dir, "dual_model_features.txt")
        info_path = os.path.join(base_dir, "dual_model_info.json")

        if all(os.path.exists(p) for p in [cls_path, reg_path, scl_path, feat_path]):
            try:
                self.classifier = joblib.load(cls_path)
                self.regressor = joblib.load(reg_path)
                self.dual_scaler = joblib.load(scl_path)
                with open(feat_path) as f:
                    self.dual_feature_cols = [line.strip() for line in f if line.strip()]

                self.dual_model_info = {}
                if os.path.exists(info_path):
                    with open(info_path) as f:
                        self.dual_model_info = json.load(f)

                print(f"🎯 Dual Model ачааллаа! ({len(self.dual_feature_cols)} features, "
                      f"type={self.dual_model_info.get('model_type', 'rf')})")
            except Exception as e:
                print(f"⚠️ Dual Model ачаалах алдаа: {e}")
                self.classifier = None
                self.regressor = None
        else:
            print("❌ Dual Model файлууд олдсонгүй! Эхлээд dataset_pipeline.py → train_dual_model.py ажиллуулна уу.")

    def reload_dual_model(self):
        """Dual model дахин ачаалах (retrain хийсний дараа)."""
        self._load_dual_model()

    def _dual_model_signal(self, multi_data, symbol):
        """
        Dual Model signal: Classifier (BUY/SELL/HOLD) + Regressor (ATR move).
        Returns: (action, confidence, magnitude, reason)
        """
        if self.classifier is None or self.regressor is None:
            return "WAIT", 0, 0, "ML Модель ачаалаагүй. Эхлээд train_dual_model.py ажиллуулна уу."

        try:
            from dataset_pipeline import compute_live_features
        except ImportError:
            return "WAIT", 0, 0, "Системийн алдаа: dataset_pipeline модуль олдсонгүй. Файл байгаа эсэхийг шалгана уу."

        # Live features тооцоолох
        features_df = compute_live_features(multi_data, self.dual_feature_cols)
        if features_df is None or features_df.empty:
            return "WAIT", 0, 0, "Live features тооцоолж чадсангүй — хангалттай candle дата ирээгүй эсвэл indicator тооцоолол амжилтгүй."

        X = features_df.fillna(0).replace([np.inf, -np.inf], 0).values
        X_scaled = self.dual_scaler.transform(X)

        # Classifier
        model_type = self.dual_model_info.get("model_type", "rf")
        if model_type == "xgboost" and hasattr(self.classifier, '_reverse_map'):
            raw_pred = self.classifier.predict(X_scaled)
            cls_pred = int(self.classifier._reverse_map[int(raw_pred[0])])
        else:
            cls_pred = int(self.classifier.predict(X_scaled)[0])

        cls_proba = self.classifier.predict_proba(X_scaled)[0]
        max_prob = float(cls_proba.max())

        # Regressor
        magnitude = float(self.regressor.predict(X_scaled)[0])

        # Тохиргоо
        from dataset_config import CLASSIFIER_THRESHOLD, REGRESSOR_MIN_ATR

        # Agreement logic
        if cls_pred == 1 and max_prob >= CLASSIFIER_THRESHOLD and magnitude >= REGRESSOR_MIN_ATR:
            action = "BUY"
            confidence = max_prob
            reason = (f"ML Модель: АВАХ чиглэл илэрсэн.\n"
                      f"  - Classifier итгэлцэл: {max_prob:.1%} (босго: {CLASSIFIER_THRESHOLD:.0%})\n"
                      f"  - Regressor таамаг: +{magnitude:.2f} ATR хөдөлгөөн (босго: {REGRESSOR_MIN_ATR} ATR)\n"
                      f"  - 89 feature-ийн дүн шинжилгээнд суурилсан")
        elif cls_pred == -1 and max_prob >= CLASSIFIER_THRESHOLD and magnitude <= -REGRESSOR_MIN_ATR:
            action = "SELL"
            confidence = max_prob
            reason = (f"ML Модель: ЗАРАХ чиглэл илэрсэн.\n"
                      f"  - Classifier итгэлцэл: {max_prob:.1%} (босго: {CLASSIFIER_THRESHOLD:.0%})\n"
                      f"  - Regressor таамаг: {magnitude:.2f} ATR хөдөлгөөн (босго: {REGRESSOR_MIN_ATR} ATR)\n"
                      f"  - 89 feature-ийн дүн шинжилгээнд суурилсан")
        else:
            action = "WAIT"
            confidence = 0
            label_name = {1: "АВАХ", -1: "ЗАРАХ", 0: "ХҮЛЭЭХ"}.get(cls_pred, "?")
            if max_prob < CLASSIFIER_THRESHOLD:
                fail_reason = f"Classifier итгэлцэл хангалтгүй ({max_prob:.1%} < {CLASSIFIER_THRESHOLD:.0%} босго)"
            elif cls_pred == 0:
                fail_reason = f"Classifier ХҮЛЭЭХ гэж үнэлсэн ({max_prob:.1%})"
            elif cls_pred == 1 and magnitude < REGRESSOR_MIN_ATR:
                fail_reason = f"Regressor АВАХ хөдөлгөөн сул ({magnitude:.2f} ATR < {REGRESSOR_MIN_ATR} ATR босго)"
            elif cls_pred == -1 and magnitude > -REGRESSOR_MIN_ATR:
                fail_reason = f"Regressor ЗАРАХ хөдөлгөөн сул ({magnitude:.2f} ATR > -{REGRESSOR_MIN_ATR} ATR босго)"
            else:
                fail_reason = f"Classifier ({label_name} {max_prob:.1%}) ба Regressor ({magnitude:.2f} ATR) зөвшөөрөгдөөгүй"
            reason = (f"ML Модель: Арилжааны нөхцөл хангаагүй.\n"
                      f"  - Шалтгаан: {fail_reason}\n"
                      f"  - Classifier: {label_name} ({max_prob:.1%})\n"
                      f"  - Regressor: {magnitude:.2f} ATR")

        print(f"🎯 [{symbol}] Dual Model: cls={cls_pred}({max_prob:.2f}) reg={magnitude:.2f}ATR → {action}", flush=True)
        return action, confidence, magnitude, reason

    # --- Delegate methods to indicator modules (backward compatibility) ---
    def get_session_info(self, timestamp):
        """Returns the current trading session in UTC."""
        return get_session_info(timestamp)

    def detect_fvg(self, df):
        """Identifies Fair Value Gaps (3-candle price inefficiency)."""
        return detect_fvg(df)

    def detect_order_blocks(self, df):
        """Identifies Order Blocks (Last candle before a strong impulsive move)."""
        return detect_order_blocks(df)

    def detect_market_structure(self, df):
        """Detects Market Structure: HH, HL, LH, LL and BOS/CHoCH."""
        return detect_market_structure(df)

    def prepare_features(self, df_live, account_info, history_trades=None):
        """Transforms live MT5 data into SMC and Session-based features."""
        return prepare_features(df_live, account_info, history_trades)

    def detect_market_regime(self, df):
        """Determines if the market is TRENDING or RANGING."""
        return detect_market_regime(df)

    def detect_fib_levels(self, df):
        """Calculates Fibonacci Retracement levels."""
        return detect_fib_levels(df)

    def find_smc_targets(self, df, direction, current_price, atr, profile=None):
        """Finds the most relevant SMC targets for TP."""
        return find_smc_targets(df, direction, current_price, atr, profile=profile, default_profile=self.DEFAULT_PROFILE)

    def _calculate_d1_bias(self, df_d1):
        """Determines the Daily Bias using D1 candles."""
        return calculate_d1_bias(df_d1)

    def _calculate_h4_bias(self, df_h4, profile=None):
        """H4 дээрх чиглэл тодорхойлох — EMA + Structure."""
        return calculate_h4_bias(df_h4, profile=profile, default_profile=self.DEFAULT_PROFILE)

    def _check_h1_confirmation(self, df_h1, bias):
        """H1 дээр H4 bias-тай нийцэж буй structure шалгах."""
        return check_h1_confirmation(df_h1, bias)

    def _check_m30_entry_zone(self, df_m30, bias, profile=None):
        """M30 дээр entry бүс шалгах — OB, FVG, Liquidity Sweep, CHoCH."""
        return check_m30_entry_zone(df_m30, bias, profile=profile, default_profile=self.DEFAULT_PROFILE)

    # --- MAIN SIGNAL GENERATOR ---
    async def generate_signal(self, multi_data, account_info, history_trades=None,
                        upcoming_news=None, sentiment='NORMAL',
                        memory_summary="", symbol="XAUUSD"):
        """
        Dual Model Strategy:
        1. Classifier (BUY/SELL/HOLD) + Regressor (ATR move) → чиглэл + хүч
        2. SMC confluence → entry чанар баталгаажуулна
        3. News sentiment filter
        4. SL/TP + R:R шалгалт
        """
        upcoming_news = upcoming_news or []

        if self.classifier is None or self.regressor is None:
            return "WAIT", 0, None, None, "ML Модель ачаалаагүй байна. Эхлээд train_dual_model.py ажиллуулж модель сургана уу."

        # ═══ PROFILE ═══
        profile = self._get_profile(symbol)
        PIP     = profile.get('scalp_pip_size', 0.10)
        sl_pips = profile['scalp_sl_pips']
        tp_pips = profile['scalp_tp_pips']

        # ═══ АЛХАМ 1: DUAL MODEL SIGNAL ═══
        dual_action, dual_conf, dual_mag, dual_reason = self._dual_model_signal(multi_data, symbol)
        if dual_action == "WAIT":
            return "WAIT", 0, None, None, dual_reason

        direction = "BULLISH" if dual_action == "BUY" else "BEARISH"

        # ═══ АЛХАМ 1.5: MARKET REGIME — RANGE бол WAIT ═══
        h1_df = multi_data.get('h1')
        m30_regime_df = multi_data.get('m30')
        regime = "NEUTRAL"
        if h1_df is not None and len(h1_df) >= 50:
            df_regime = h1_df.copy()
            for col in ['close', 'open', 'high', 'low']:
                df_regime[col] = pd.to_numeric(df_regime[col], errors='coerce')
            df_regime = df_regime.dropna(subset=['close', 'open', 'high', 'low'])
            if len(df_regime) >= 50:
                regime = self.detect_market_regime(df_regime)

        # M30 дээр бас шалгах — H1 RANGE + M30 RANGE = бүрэн consolidation
        m30_regime = "NEUTRAL"
        if m30_regime_df is not None and len(m30_regime_df) >= 50:
            df_m30r = m30_regime_df.copy()
            for col in ['close', 'open', 'high', 'low']:
                df_m30r[col] = pd.to_numeric(df_m30r[col], errors='coerce')
            df_m30r = df_m30r.dropna(subset=['close', 'open', 'high', 'low'])
            if len(df_m30r) >= 50:
                m30_regime = self.detect_market_regime(df_m30r)

        # ═══ ГОРИМ СОНГОЛТ: RANGE SCALP vs TREND TRADE ═══
        is_range = (regime == "RANGE" and m30_regime == "RANGE")
        is_partial_range = (regime == "RANGE" or m30_regime == "RANGE") and not is_range

        if is_range:
            # ═══ RANGE SCALP MODE ═══
            # M5 дата дээр range-ийн дээд/доод хязгаараас bounce scalp хийнэ
            m5_df_raw = multi_data.get('m5')
            if m5_df_raw is None or len(m5_df_raw) < 30:
                print(f"⏸️ [{symbol}] RANGE + M5 data хангалтгүй — хүлээнэ", flush=True)
                return "WAIT", 0, None, None, "Range Scalp: M5 дата хангалтгүй"

            df_m5 = m5_df_raw.copy()
            for col in ['close', 'open', 'high', 'low']:
                df_m5[col] = pd.to_numeric(df_m5[col], errors='coerce')
            df_m5 = df_m5.dropna(subset=['close', 'open', 'high', 'low'])

            # Range хязгаар тооцох (сүүлийн 60 M5 candle = 5 цаг)
            lookback = min(60, len(df_m5))
            range_high = float(df_m5['high'].iloc[-lookback:].max())
            range_low = float(df_m5['low'].iloc[-lookback:].min())
            range_size = range_high - range_low
            price_now = float(df_m5['close'].iloc[-1])

            # M5 ATR тооцох
            h5 = df_m5['high'].values
            l5 = df_m5['low'].values
            c5 = df_m5['close'].values
            tr5 = [h5[0] - l5[0]]
            for i in range(1, len(h5)):
                tr5.append(max(h5[i] - l5[i], abs(h5[i] - c5[i-1]), abs(l5[i] - c5[i-1])))
            m5_atr = sum(tr5[-14:]) / 14 if len(tr5) >= 14 else range_size * 0.1

            # Үнэ range-ийн хаана байгаа (0=доод, 1=дээд)
            if range_size > 0:
                position_in_range = (price_now - range_low) / range_size
            else:
                print(f"⏸️ [{symbol}] RANGE хэт нарийхан — хүлээнэ", flush=True)
                return "WAIT", 0, None, None, "Range Scalp: Range хэт нарийхан"

            # Сүүлийн candle confirmation
            last_candle_bull = df_m5['close'].iloc[-1] > df_m5['open'].iloc[-1]
            last_candle_bear = df_m5['close'].iloc[-1] < df_m5['open'].iloc[-1]

            # 2 candle confirmation (сүүлийн 2 candle-ийн чиглэл)
            if len(df_m5) >= 2:
                prev_candle_bull = df_m5['close'].iloc[-2] > df_m5['open'].iloc[-2]
            else:
                prev_candle_bull = last_candle_bull

            scalp_sl = max(PIP * 5, m5_atr * 1.0)   # SL: 1 ATR эсвэл 5 pip
            scalp_tp = max(PIP * 8, m5_atr * 1.5)    # TP: 1.5 ATR эсвэл 8 pip

            # Range доод 25%-д + bullish confirmation = BUY scalp
            if position_in_range <= 0.25 and last_candle_bull:
                scalp_sl_price = round(price_now - scalp_sl, 2)
                scalp_tp_price = round(price_now + scalp_tp, 2)
                # TP-г range дунд хэсгээс хэтрүүлэхгүй
                range_mid = range_low + range_size * 0.55
                scalp_tp_price = min(scalp_tp_price, round(range_mid, 2))

                print(f"🎯 [{symbol}] RANGE SCALP BUY: price={price_now:.2f} range=[{range_low:.2f}-{range_high:.2f}] pos={position_in_range:.0%}", flush=True)
                return "BUY", 0.70, scalp_sl_price, scalp_tp_price, (
                    f"📦 Range Scalp BUY — Consolidation горимд ажиллаж байна\n"
                    f"  - H1: {regime} | M30: {m30_regime}\n"
                    f"  - Range: {range_low:.2f} - {range_high:.2f} ({range_size/PIP:.0f} pip)\n"
                    f"  - Үнэ range-ийн {position_in_range:.0%} (доод хэсэг)\n"
                    f"  - Candle confirmation: Bullish ✓\n"
                    f"  - SL: {scalp_sl_price:.2f} | TP: {scalp_tp_price:.2f} (range дундаас доош)"
                )

            # Range дээд 25%-д + bearish confirmation = SELL scalp
            elif position_in_range >= 0.75 and last_candle_bear:
                scalp_sl_price = round(price_now + scalp_sl, 2)
                scalp_tp_price = round(price_now - scalp_tp, 2)
                range_mid = range_low + range_size * 0.45
                scalp_tp_price = max(scalp_tp_price, round(range_mid, 2))

                print(f"🎯 [{symbol}] RANGE SCALP SELL: price={price_now:.2f} range=[{range_low:.2f}-{range_high:.2f}] pos={position_in_range:.0%}", flush=True)
                return "SELL", 0.70, scalp_sl_price, scalp_tp_price, (
                    f"📦 Range Scalp SELL — Consolidation горимд ажиллаж байна\n"
                    f"  - H1: {regime} | M30: {m30_regime}\n"
                    f"  - Range: {range_low:.2f} - {range_high:.2f} ({range_size/PIP:.0f} pip)\n"
                    f"  - Үнэ range-ийн {position_in_range:.0%} (дээд хэсэг)\n"
                    f"  - Candle confirmation: Bearish ✓\n"
                    f"  - SL: {scalp_sl_price:.2f} | TP: {scalp_tp_price:.2f} (range дундаас дээш)"
                )

            # Range дунд хэсэгт = хүлээнэ
            else:
                edge = "доод" if position_in_range < 0.5 else "дээд"
                print(f"⏸️ [{symbol}] RANGE: price {position_in_range:.0%} — {edge} хязгаарт хүрээгүй, хүлээнэ", flush=True)
                return "WAIT", 0, None, None, (
                    f"Range Scalp: Хязгаарт хүрээгүй — хүлээж байна\n"
                    f"  - Range: {range_low:.2f} - {range_high:.2f}\n"
                    f"  - Үнэ: {price_now:.2f} ({position_in_range:.0%})\n"
                    f"  - BUY бүс: <25% + bullish candle | SELL бүс: >75% + bearish candle\n"
                    f"  - {edge} хязгаар руу хүлээж байна"
                )

        elif is_partial_range:
            print(f"⚠️ [{symbol}] PARTIAL RANGE: H1={regime} M30={m30_regime} — confidence бууруулсан", flush=True)
            dual_conf = dual_conf * 0.85
            dual_reason += f"\n⚠️ Range анхааруулга: H1={regime}, M30={m30_regime}"
        else:
            print(f"📈 [{symbol}] TREND MODE: H1={regime} M30={m30_regime}", flush=True)

        # ═══ АЛХАМ 2: SMC CONFLUENCE + OVERRIDE ═══
        # ML чиглэл болон ЭСРЭГ чиглэлд SMC шалгана — хүчтэй эсрэг дохио байвал ML-ийг давна
        m30_df = multi_data.get('m30')
        smc_override_applied = False
        if m30_df is not None and len(m30_df) >= 30:
            df_m30 = m30_df.copy()
            for col in ['close', 'open', 'high', 'low']:
                df_m30[col] = pd.to_numeric(df_m30[col], errors='coerce')
            df_m30 = df_m30.dropna(subset=['close', 'open', 'high', 'low'])

            # ML-ийн чиглэлд SMC шалгах (M30)
            smc_confirmed, smc_reason, smc_info = self._check_m30_entry_zone(df_m30, direction, profile)
            smc_score = smc_info.get('score', 0)

            # ЭСРЭГ чиглэлд SMC шалгах (M30 + M15 хослуулах)
            contra_direction = "BULLISH" if direction == "BEARISH" else "BEARISH"
            contra_confirmed, contra_reason, contra_info = self._check_m30_entry_zone(df_m30, contra_direction, profile)
            contra_score = contra_info.get('score', 0)

            # M15 дээр нэмэлт sweep шалгах — M30-аас мэдрэмтгий
            m15_df_raw = multi_data.get('m15')
            if m15_df_raw is not None and len(m15_df_raw) >= 30:
                df_m15 = m15_df_raw.copy()
                for col in ['close', 'open', 'high', 'low']:
                    df_m15[col] = pd.to_numeric(df_m15[col], errors='coerce')
                df_m15 = df_m15.dropna(subset=['close', 'open', 'high', 'low'])
                if len(df_m15) >= 30:
                    _, _, contra_m15_info = self._check_m30_entry_zone(df_m15, contra_direction, profile)
                    contra_m15_score = contra_m15_info.get('score', 0)
                    # M15 дээр илүү хүчтэй дохио олдвол ашиглах
                    if contra_m15_score > contra_score:
                        m15_reasons = contra_m15_info.get('reasons', [])
                        print(f"📐 [{symbol}] M15 contra boost: {contra_direction} M15={contra_m15_score} > M30={contra_score}", flush=True)
                        contra_score = contra_m15_score
                        contra_info = contra_m15_info

            print(f"📐 [{symbol}] SMC: {direction} score={smc_score} | {contra_direction} score={contra_score}", flush=True)

            # ═══ SMC OVERRIDE (2 шатлал) ═══
            # Шат 1: Contra >= 7 → бүрмөсөн чиглэл СОЛИХ
            # Шат 2: Contra >= 5 → ML дохиог БЛОКЛОЖ WAIT буцаах
            contra_reasons_text = "\n  - ".join(contra_info.get('reasons', []))

            if contra_score >= 7:
                # ═══ ШАТЛАЛ 1: БҮРЭН OVERRIDE — чиглэл солих ═══
                old_action = dual_action
                old_direction = direction
                direction = contra_direction
                dual_action = "BUY" if contra_direction == "BULLISH" else "SELL"
                smc_override_applied = True
                dual_conf = min(0.85, 0.50 + contra_score * 0.05)

                print(f"🔄 [{symbol}] SMC OVERRIDE: {old_action} → {dual_action} (contra SMC={contra_score} vs ML SMC={smc_score})", flush=True)
                dual_reason = (
                    f"⚡ SMC Override: ML модель {old_action} гэсэн ч SMC {dual_action} руу шилжүүллээ!\n"
                    f"  - ML {old_direction} SMC оноо: {smc_score}\n"
                    f"  - {contra_direction} SMC оноо: {contra_score} (>= 7 босго)\n"
                    f"  - Liquidity sweep / market structure эсрэг чиглэл хүчтэй\n"
                    f"SMC {contra_direction} баталгаа:\n  - {contra_reasons_text}"
                )

            elif contra_score >= 5:
                # ═══ ШАТЛАЛ 2: БЛОКЛОХ — WAIT буцаах ═══
                print(f"🛑 [{symbol}] SMC BLOCK: {dual_action} blocked — contra {contra_direction} SMC={contra_score} (ML SMC={smc_score})", flush=True)
                return "WAIT", 0, None, None, (
                    f"SMC Block: ML модель {dual_action} гэсэн ч эсрэг {contra_direction} дохио хүчтэй (SMC={contra_score}).\n"
                    f"  - ML {direction} SMC оноо: {smc_score}\n"
                    f"  - {contra_direction} SMC оноо: {contra_score}\n"
                    f"  - Эсрэг дохионууд:\n  - {contra_reasons_text}\n"
                    f"  - Зах зээл тодорхойгүй — хүлээх нь зөв"
                )

            else:
                # ═══ Override/Block байхгүй — хуучин логик ═══
                print(f"📐 [{symbol}] SMC: score={smc_score} ({smc_reason})", flush=True)
                if smc_confirmed and smc_score >= 4:
                    dual_conf = min(0.99, dual_conf * 1.10)
                    dual_reason += (f"\nSMC Баталгаа (оноо: {smc_score}/10, хүчтэй):\n  - {smc_reason}")
                elif smc_confirmed:
                    dual_reason += (f"\nSMC Баталгаа (оноо: {smc_score}/10):\n  - {smc_reason}")
                else:
                    dual_reason += f"\nSMC: Нэмэлт баталгаа олдсонгүй (оноо: {smc_score})"
                if contra_score >= 3:
                    dual_reason += f"\n⚠️ Анхааруулга: Эсрэг {contra_direction} SMC={contra_score}"

        # ═══ АЛХАМ 3: ОДООГИЙН ҮНЭ + ATR ═══
        m15_df = multi_data.get('m15')
        m5_df = multi_data.get('m5')
        price_df = m5_df if (m5_df is not None and len(m5_df) >= 5) else m15_df
        if price_df is None or len(price_df) < 5:
            return "WAIT", 0, None, None, "Үнийн дата хангалтгүй — M5/M15 candle дата ирээгүй. MetaAPI холболт шалгана уу."

        price_close = pd.to_numeric(price_df['close'], errors='coerce')
        price = float(price_close.iloc[-1])

        # ATR тооцоолох (M15 эсвэл M5 дата дээр)
        atr_df = price_df.copy()
        for col in ['high', 'low', 'close']:
            atr_df[col] = pd.to_numeric(atr_df[col], errors='coerce')
        atr_df = atr_df.dropna(subset=['high', 'low', 'close'])
        if len(atr_df) >= 14:
            high = atr_df['high'].values
            low = atr_df['low'].values
            close = atr_df['close'].values
            tr_list = [high[0] - low[0]]
            for i in range(1, len(high)):
                tr_list.append(max(high[i] - low[i], abs(high[i] - close[i-1]), abs(low[i] - close[i-1])))
            atr_value = sum(tr_list[-14:]) / 14
        else:
            atr_value = sl_pips * PIP  # fallback: хуучин тогтмол утга

        # ═══ АЛХАМ 3.5: CHASE FILTER + PULLBACK ENTRY ═══
        # Үнэ аль хэдийн хөдөлсөн бол хөөж орохгүй, pullback хүлээнэ
        chase_lookback = 10  # Сүүлийн 10 candle шалгана
        if len(price_close) >= chase_lookback + 1:
            recent_high = float(pd.to_numeric(price_df['high'], errors='coerce').iloc[-chase_lookback:].max())
            recent_low = float(pd.to_numeric(price_df['low'], errors='coerce').iloc[-chase_lookback:].min())
            recent_move = recent_high - recent_low
            chase_threshold = atr_value * 2.0  # 2 ATR-аас их хөдөлсөн бол extended

            # Сүүлийн 3 candle-ийн чиглэл (pullback байгаа эсэх)
            last3_close = price_close.iloc[-3:].values
            last3_open = pd.to_numeric(price_df['open'], errors='coerce').iloc[-3:].values
            bullish_candles = sum(1 for i in range(3) if last3_close[i] > last3_open[i])
            bearish_candles = 3 - bullish_candles

            if dual_action == "SELL":
                # SELL хийх гэж байна — үнэ аль хэдийн их буурсан уу?
                drop_from_high = recent_high - price
                if drop_from_high > chase_threshold:
                    # Үнэ аль хэдийн 2+ ATR буурсан — chase хийхгүй
                    if bearish_candles >= 2:
                        # Сүүлийн candle-ууд бас bearish = бүр ч chase
                        print(f"🚫 [{symbol}] CHASE FILTER: SELL blocked — price already dropped {drop_from_high/PIP:.0f}pip (>{chase_threshold/PIP:.0f}pip) and still falling. Wait for pullback.", flush=True)
                        return "WAIT", 0, None, None, (
                            f"Chase Filter: Үнэ аль хэдийн {drop_from_high/PIP:.0f} pip буурсан (>{chase_threshold/PIP:.0f} pip босго).\n"
                            f"  - Сүүлийн {chase_lookback} candle: High {recent_high:.2f} → Low {recent_low:.2f}\n"
                            f"  - Одоо ч гэсэн буурч байна (bearish candle давамгай)\n"
                            f"  - Pullback хүлээх шаардлагатай — weak retracement дээр SELL орох нь зөв"
                        )
                    # Pullback эхэлж байвал зөвшөөрнө (bullish candle давамгай = буцаж байна)

            elif dual_action == "BUY":
                # BUY хийх гэж байна — үнэ аль хэдийн их өссөн үү?
                rise_from_low = price - recent_low
                if rise_from_low > chase_threshold:
                    if bullish_candles >= 2:
                        print(f"🚫 [{symbol}] CHASE FILTER: BUY blocked — price already rose {rise_from_low/PIP:.0f}pip (>{chase_threshold/PIP:.0f}pip) and still rising. Wait for pullback.", flush=True)
                        return "WAIT", 0, None, None, (
                            f"Chase Filter: Үнэ аль хэдийн {rise_from_low/PIP:.0f} pip өссөн (>{chase_threshold/PIP:.0f} pip босго).\n"
                            f"  - Сүүлийн {chase_lookback} candle: Low {recent_low:.2f} → High {recent_high:.2f}\n"
                            f"  - Одоо ч гэсэн өсч байна (bullish candle давамгай)\n"
                            f"  - Pullback хүлээх шаардлагатай — weak retracement дээр BUY орох нь зөв"
                        )

            # EMA pullback шалгалт — үнэ EMA21-ээс хол байвал хүлээх
            if len(price_close) >= 21:
                ema21 = price_close.ewm(span=21).mean().iloc[-1]
                ema_dist = abs(price - ema21)
                ema_dist_atr = ema_dist / atr_value if atr_value > 0 else 0

                if ema_dist_atr > 1.5:
                    # Үнэ EMA21-ээс 1.5 ATR-аас хол — extended
                    if (dual_action == "SELL" and price < ema21) or (dual_action == "BUY" and price > ema21):
                        print(f"🚫 [{symbol}] EMA FILTER: {dual_action} blocked — price {ema_dist_atr:.1f} ATR from EMA21. Wait for mean reversion.", flush=True)
                        return "WAIT", 0, None, None, (
                            f"EMA Filter: Үнэ EMA21-ээс {ema_dist_atr:.1f} ATR хол байна (>1.5 ATR босго).\n"
                            f"  - Одоогийн үнэ: {price:.2f} | EMA21: {ema21:.2f}\n"
                            f"  - {dual_action} чиглэлд аль хэдийн хөдөлсөн — extended байна\n"
                            f"  - EMA21 руу буцаж pullback хийх хүртэл хүлээх нь зөв"
                        )

            print(f"✅ [{symbol}] Entry timing OK — not chasing, pullback zone detected", flush=True)

        # Динамик SL/TP = ATR × multiplier
        sl_atr_mult = profile.get('sl_atr_mult', 1.5)
        tp_atr_mult = profile.get('tp_atr_mult', 2.5)
        dynamic_sl_dist = round(atr_value * sl_atr_mult, 2)
        dynamic_tp_dist = round(atr_value * tp_atr_mult, 2)

        # Хамгийн бага/их хязгаар (pip-ээр)
        min_sl = 10 * PIP   # хамгийн багадаа 10 pip
        max_sl = 80 * PIP   # хамгийн ихдээ 80 pip
        dynamic_sl_dist = max(min_sl, min(max_sl, dynamic_sl_dist))
        dynamic_tp_dist = max(dynamic_sl_dist * profile.get('min_rr', 1.5), dynamic_tp_dist)

        atr_pips = round(atr_value / PIP, 1)
        sl_pips_actual = round(dynamic_sl_dist / PIP, 1)
        tp_pips_actual = round(dynamic_tp_dist / PIP, 1)

        print(f"📊 [{symbol}] Entry price={price:.2f} | ATR={atr_pips}pip | SL={sl_pips_actual}pip | TP={tp_pips_actual}pip", flush=True)

        # ═══ АЛХАМ 4: BUY/SELL + SL/TP ═══
        action = dual_action
        confidence = dual_conf
        reason = dual_reason

        if action == "BUY":
            sl = round(price - dynamic_sl_dist, 2)
            tp = round(price + dynamic_tp_dist, 2)
            reason += (f"\nЭрсдэл удирдлага (ATR динамик):"
                       f"\n  - Орох үнэ: {price:.2f}"
                       f"\n  - ATR(14): {atr_pips} pip"
                       f"\n  - Зогсоох алдагдал (SL): {sl:.2f} ({sl_pips_actual} pip доош)"
                       f"\n  - Ашиг авах (TP): {tp:.2f} ({tp_pips_actual} pip дээш)")
        else:
            sl = round(price + dynamic_sl_dist, 2)
            tp = round(price - dynamic_tp_dist, 2)
            reason += (f"\nЭрсдэл удирдлага (ATR динамик):"
                       f"\n  - Орох үнэ: {price:.2f}"
                       f"\n  - ATR(14): {atr_pips} pip"
                       f"\n  - Зогсоох алдагдал (SL): {sl:.2f} ({sl_pips_actual} pip дээш)"
                       f"\n  - Ашиг авах (TP): {tp:.2f} ({tp_pips_actual} pip доош)")

        # ═══ SENTIMENT ШАЛГАЛТ ═══
        if sentiment == "VOLATILE_TRUMP":
            return "WAIT", 0, None, None, "Арилжаа зогсоов: Trump-тай холбоотой мэдээний нөлөөгөөр зах зээл тогтворгүй байна. Хүлээх нь зөв."

        if sentiment == "TENSION" and action == "BUY" and "XAU" in symbol.upper():
            confidence = min(0.99, confidence * 1.15)
            reason += "\nГеополитик нөлөө: Дэлхийн хурцадмал байдал → Алт (safe haven) руу мөнгө шилжиж байна, АВАХ дохио хүчирхэгжлээ"

        # ═══ SL/TP VALIDITY ШАЛГАЛТ ═══
        if sl is not None and tp is not None:
            import math
            if math.isnan(sl) or math.isnan(tp) or math.isnan(price):
                return "WAIT", 0, None, None, "Тооцооллын алдаа: SL/TP утга тодорхойгүй (NaN). Дата шалгах шаардлагатай."
            if action == "BUY" and not (sl < price < tp):
                return "WAIT", 0, None, None, (
                    f"SL/TP алдаа: АВАХ дохионд SL({sl:.2f}) < Үнэ({price:.2f}) < TP({tp:.2f}) байх ёстой боловч зөрүүтэй байна."
                )
            if action == "SELL" and not (tp < price < sl):
                return "WAIT", 0, None, None, (
                    f"SL/TP алдаа: ЗАРАХ дохионд TP({tp:.2f}) < Үнэ({price:.2f}) < SL({sl:.2f}) байх ёстой боловч зөрүүтэй байна."
                )

        # ═══ R:R RATIO ШАЛГАЛТ ═══
        reward = abs(tp - price)
        risk   = abs(price - sl)
        if risk > 0:
            rr_ratio = reward / risk
            if rr_ratio < profile["min_rr"]:
                return "WAIT", 0, None, None, (
                    f"Эрсдэл/Ашгийн харьцаа хангалтгүй: R:R = {rr_ratio:.1f} (шаардлага: {profile['min_rr']}+).\n"
                    f"Ашиг ({reward:.2f}) нь алдагдал ({risk:.2f})-аас хангалттай их биш. Илүү сайн нэвтрэх цэг хүлээх нь зөв."
                )
        else:
            return "WAIT", 0, None, None, "Алдаа: SL болон орох үнэ ижил байна. Тооцоолол боломжгүй."

        rr_display = f"{reward/risk:.1f}" if risk > 0 else "?"
        reason += f"\nR:R харьцаа: {rr_display}:1 (шаардлага: {profile['min_rr']}+)"
        print(f"[{symbol}] SIGNAL: {action} | Conf:{confidence:.1%} | R:R {rr_display}")
        return action, min(0.99, confidence), sl, tp, reason

