"""
AutoBay Trading Bot - Dataset Configuration
=============================================
Тохиргооны файл: symbol, timeframe, feature, labeling тохиргоо
.env-ээс MetaAPI credentials уншина.
"""
import os
from dotenv import load_dotenv

load_dotenv()

# ============================================
# 1. BROKER / API ТОХИРГОО
# ============================================
METAAPI_TOKEN = os.getenv("META_API_TOKEN", os.getenv("METAAPI_TOKEN", ""))
METAAPI_ACCOUNT_ID = os.getenv("META_API_ACCOUNT_ID", os.getenv("METAAPI_ACCOUNT_ID", ""))

# ============================================
# 2. SYMBOL ТОХИРГОО
# ============================================
SYMBOLS = [s.strip() for s in os.getenv("SYMBOLS", "XAUUSD").split(",") if s.strip()]
# MetaAPI symbol suffix (.s) арилгах
SYMBOLS_CLEAN = [s.replace(".s", "").replace(".S", "") for s in SYMBOLS]

JPY_PAIRS = ["USDJPY", "EURJPY", "GBPJPY", "AUDJPY", "CADJPY"]

# ============================================
# 3. TIMEFRAME ТОХИРГОО (MTF бүтэц)
# ============================================
TIMEFRAMES = {
    "H4":  {"minutes": 240,  "role": "bias",          "candles_needed": 5000},
    "H1":  {"minutes": 60,   "role": "confirmation",  "candles_needed": 10000},
    "M30": {"minutes": 30,   "role": "entry_zone",    "candles_needed": 20000},
    "M15": {"minutes": 15,   "role": "exact_entry",   "candles_needed": 40000},
}

# ============================================
# 4. TECHNICAL INDICATOR ТОХИРГОО
# ============================================
INDICATORS = {
    "ema_fast": 9,
    "ema_medium": 21,
    "ema_slow": 50,
    "ema_trend": 200,
    "rsi_period": 14,
    "atr_period": 14,
    "bb_period": 20,
    "bb_std": 2.0,
    "adx_period": 14,
    "stoch_k": 14,
    "stoch_d": 3,
    "macd_fast": 12,
    "macd_slow": 26,
    "macd_signal": 9,
}

# ============================================
# 5. SMC (Smart Money Concepts) ТОХИРГОО
# ============================================
SMC_CONFIG = {
    "swing_lookback": 10,
    "fvg_min_gap_pips": 2,
    "ob_lookback": 20,
    "bos_lookback": 50,
    "liquidity_lookback": 100,
}

# ============================================
# 6. LABELING ТОХИРГОО (Target variable)
# ============================================
LABELING = {
    "method": "triple_barrier",
    "tp_atr_mult": 1.5,
    "sl_atr_mult": 1.2,
    "max_holding_bars": 30,
}

# ============================================
# 7. DATASET ХУВААЛТ
# ============================================
SPLIT = {
    "train_ratio": 0.70,
    "val_ratio": 0.15,
    "test_ratio": 0.15,
}

# ============================================
# 8. OUTPUT ТОХИРГОО
# ============================================
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUTPUT_DIR = os.path.join(BASE_DIR, "datasets")
RAW_DATA_DIR = os.path.join(BASE_DIR, "datasets", "raw")
PROCESSED_DATA_DIR = os.path.join(BASE_DIR, "datasets", "processed")

# ============================================
# 9. DUAL MODEL ТОХИРГОО
# ============================================
CLASSIFIER_THRESHOLD = 0.55   # Classifier confidence >= 55% байвал signal
REGRESSOR_MIN_ATR = 0.2       # Regressor >= 0.2 ATR move предикт хийвэл trade
