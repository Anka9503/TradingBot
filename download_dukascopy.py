"""
Dukascopy-аас Historical Data татах
=====================================
Tick-level нарийвчлалтай, 10+ жилийн data.
XAUUSD M15/M30/H1/H4 бүгдийг нэг дор татна.

Суулгах:
    pip install duka

Ашиглах:
    python download_dukascopy.py
    python download_dukascopy.py --symbol EURUSD --years 5
    python download_dukascopy.py --symbol XAUUSD --start 2020-01-01 --end 2025-03-15
"""

import argparse
import subprocess
import sys
import os
from pathlib import Path
from datetime import datetime, timedelta
import pandas as pd
import logging

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(BASE_DIR, "datasets", "raw")

# Dukascopy symbol mapping
DUKA_SYMBOLS = {
    "XAUUSD": "XAUUSD",
    "EURUSD": "EURUSD",
    "GBPUSD": "GBPUSD",
    "USDJPY": "USDJPY",
    "AUDUSD": "AUDUSD",
}

TIMEFRAMES = {
    "M15": 15,
    "M30": 30,
    "H1": 60,
    "H4": 240,
}


def check_duka_installed():
    """duka library суусан эсэх шалгах."""
    try:
        import duka
        return True
    except ImportError:
        return False


def download_tick_data(symbol, start_date, end_date, output_dir):
    """
    duka ашиглан tick data татаж, OHLCV candle болгоно.
    duka нь tick data-г CSV-д хадгалдаг.
    """
    Path(output_dir).mkdir(parents=True, exist_ok=True)

    tick_file = os.path.join(output_dir, f"{symbol}_ticks.csv")

    logger.info(f"Dukascopy: {symbol} tick data татаж байна...")
    logger.info(f"  {start_date} → {end_date}")

    try:
        from duka.app import app
        from duka.core.utils import TimeFrame

        # duka ашиглан tick data татах
        app(
            pair=symbol,
            year=None,
            month=None,
            day=start_date.day,
            start=start_date,
            end=end_date,
            threads=4,
            folder=output_dir,
            candle=None,  # tick data
            header=True,
        )
        logger.info(f"Tick data татагдлаа: {output_dir}")
        return True

    except Exception as e:
        logger.warning(f"duka library error: {e}")
        logger.info("Альтернатив: dukascopy-node ашиглана...")
        return False


def download_with_node(symbol, start_date, end_date, output_dir, timeframe_minutes):
    """
    npx dukascopy-node ашиглан candle data шууд татна.
    Node.js суусан байх шаардлагатай.
    """
    Path(output_dir).mkdir(parents=True, exist_ok=True)

    tf_map = {15: "m15", 30: "m30", 60: "h1", 240: "h4"}
    tf_name = tf_map.get(timeframe_minutes, "h1")

    output_file = os.path.join(output_dir, f"{symbol}_{tf_name.upper()}.csv")

    start_str = start_date.strftime("%Y-%m-%d")
    end_str = end_date.strftime("%Y-%m-%d")

    cmd = [
        "npx", "dukascopy-node",
        "-i", symbol.lower(),
        "-from", start_str,
        "-to", end_str,
        "-t", tf_name,
        "-f", "csv",
        "--cache",
    ]

    logger.info(f"Running: {' '.join(cmd)}")

    try:
        result = subprocess.run(cmd, capture_output=True, text=True, cwd=output_dir, timeout=600)
        if result.returncode == 0:
            # dukascopy-node outputs to stdout or creates file
            if result.stdout:
                with open(output_file, "w") as f:
                    f.write(result.stdout)
            logger.info(f"Татагдлаа: {output_file}")
            return output_file
        else:
            logger.error(f"Error: {result.stderr}")
            return None
    except FileNotFoundError:
        logger.error("npx олдсонгүй. Node.js суулгана уу: brew install node")
        return None
    except subprocess.TimeoutExpired:
        logger.error("Timeout (10 мин). Богино хугацаагаар туршаарай.")
        return None


def download_with_python_requests(symbol, start_date, end_date, output_dir, timeframe_minutes):
    """
    Dukascopy API-аас шууд HTTP request-ээр data татна.
    Ямар ч нэмэлт library шаардахгүй.
    """
    import requests
    import struct
    import lzma
    from io import BytesIO

    Path(output_dir).mkdir(parents=True, exist_ok=True)

    tf_map = {15: "M15", 30: "M30", 60: "H1", 240: "H4"}
    tf_name = tf_map.get(timeframe_minutes, "H1")

    # Dukascopy stores data hourly in .bi5 (LZMA compressed binary)
    # URL format: https://datafeed.dukascopy.com/datafeed/XAUUSD/2024/00/01/01h_ticks.bi5
    # For candles, we download ticks and resample

    logger.info(f"HTTP download: {symbol} {tf_name} ({start_date} → {end_date})")

    all_data = []
    current = start_date

    base_url = "https://datafeed.dukascopy.com/datafeed"

    session = requests.Session()
    session.headers.update({
        "User-Agent": "Mozilla/5.0 (compatible; AutoBay/1.0)"
    })

    hours_processed = 0
    total_hours = int((end_date - start_date).total_seconds() / 3600)

    while current < end_date:
        year = current.year
        month = current.month - 1  # Dukascopy months are 0-indexed
        day = current.day
        hour = current.hour

        url = f"{base_url}/{symbol}/{year}/{month:02d}/{day:02d}/{hour:02d}h_ticks.bi5"

        try:
            resp = session.get(url, timeout=10)
            if resp.status_code == 200 and len(resp.content) > 0:
                try:
                    decompressed = lzma.decompress(resp.content)
                    # Each tick: 4 bytes time_ms (uint32) + 4 bytes ask (uint32) + 4 bytes bid (uint32)
                    #            + 4 bytes ask_vol (float32) + 4 bytes bid_vol (float32) = 20 bytes
                    row_size = 20
                    n_rows = len(decompressed) // row_size

                    for j in range(n_rows):
                        offset = j * row_size
                        time_ms, ask_raw, bid_raw, ask_vol, bid_vol = struct.unpack(
                            '>IIIff', decompressed[offset:offset + row_size])

                        # Price needs point value adjustment
                        if "JPY" in symbol:
                            point = 1000.0
                        elif "XAU" in symbol:
                            point = 1000.0
                        else:
                            point = 100000.0

                        ask = ask_raw / point
                        bid = bid_raw / point
                        mid = (ask + bid) / 2.0

                        tick_time = current.replace(minute=0, second=0, microsecond=0) + timedelta(milliseconds=time_ms)
                        all_data.append({
                            "datetime": tick_time,
                            "price": mid,
                            "ask": ask,
                            "bid": bid,
                            "volume": ask_vol + bid_vol,
                        })
                except Exception:
                    pass  # Corrupt or empty hour

        except requests.exceptions.RequestException:
            pass  # Network error for this hour, skip

        current += timedelta(hours=1)
        hours_processed += 1

        if hours_processed % 500 == 0:
            logger.info(f"  ... {hours_processed}/{total_hours} hours ({len(all_data)} ticks)")

    if not all_data:
        logger.error("Data татагдсангүй!")
        return None

    logger.info(f"Нийт {len(all_data)} ticks татагдлаа. Candle болгож байна...")

    # Tick → OHLCV candle
    df = pd.DataFrame(all_data)
    df = df.set_index("datetime")

    rule = f"{timeframe_minutes}min"
    candles = df["price"].resample(rule).agg(["first", "max", "min", "last"])
    candles.columns = ["open", "high", "low", "close"]
    candles["volume"] = df["volume"].resample(rule).sum()
    candles = candles.dropna().reset_index()
    candles = candles.rename(columns={"datetime": "datetime"})

    output_file = os.path.join(output_dir, f"{symbol}_{tf_name}.csv")
    candles.to_csv(output_file, index=False)

    logger.info(f"Хадгалсан: {output_file} ({len(candles)} candles)")
    return output_file


def main():
    parser = argparse.ArgumentParser(description="Dukascopy Data Downloader")
    parser.add_argument("--symbol", type=str, default="XAUUSD")
    parser.add_argument("--years", type=int, default=3, help="Хэдэн жилийн data (default: 3)")
    parser.add_argument("--start", type=str, default=None, help="Эхлэх огноо (YYYY-MM-DD)")
    parser.add_argument("--end", type=str, default=None, help="Дуусах огноо (YYYY-MM-DD)")
    parser.add_argument("--timeframe", type=str, default="all",
                        choices=["M15", "M30", "H1", "H4", "all"])
    args = parser.parse_args()

    # Date range
    if args.start:
        start_date = datetime.strptime(args.start, "%Y-%m-%d")
    else:
        start_date = datetime.now() - timedelta(days=365 * args.years)

    if args.end:
        end_date = datetime.strptime(args.end, "%Y-%m-%d")
    else:
        end_date = datetime.now()

    symbol = DUKA_SYMBOLS.get(args.symbol, args.symbol)

    logger.info(f"╔{'═'*50}╗")
    logger.info(f"║  Dukascopy Data Download")
    logger.info(f"║  Symbol: {symbol}")
    logger.info(f"║  Range: {start_date.date()} → {end_date.date()}")
    logger.info(f"╚{'═'*50}╝")

    # Download each timeframe
    if args.timeframe == "all":
        timeframes = TIMEFRAMES
    else:
        timeframes = {args.timeframe: TIMEFRAMES[args.timeframe]}

    results = {}
    for tf_name, tf_minutes in timeframes.items():
        logger.info(f"\n--- {symbol} {tf_name} ---")
        output_file = download_with_python_requests(
            symbol, start_date, end_date, RAW_DIR, tf_minutes)
        if output_file:
            df = pd.read_csv(output_file)
            results[tf_name] = len(df)
            logger.info(f"  {tf_name}: {len(df)} candles")
        else:
            logger.warning(f"  {tf_name}: АМЖИЛТГҮЙ")

    # Summary
    logger.info(f"\n{'='*50}")
    logger.info(f"ДҮГНЭЛТ:")
    for tf, count in results.items():
        logger.info(f"  {tf}: {count} candles")
    logger.info(f"Файлууд: {RAW_DIR}/")
    logger.info(f"\nДараагийн алхам:")
    logger.info(f"  python dataset_pipeline.py --symbol {symbol} --source csv --csv-dir {RAW_DIR}")
    logger.info(f"{'='*50}")


if __name__ == "__main__":
    main()
