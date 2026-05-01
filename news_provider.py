import aiohttp
import asyncio
from datetime import datetime, timedelta, timezone
import pandas as pd
import json
import re

class NewsProvider:
    def __init__(self):
        self.calendar_urls = [
            "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
            "https://nfs.forexfactory.com/ff_calendar_thisweek.json",
        ]
        self.last_news = []
        self.last_update = None
        self.geopolitical_risk_score = 0
        self.risk_headlines = []

    async def fetch_news(self):
        """Fetches both economic calendar and geopolitical headlines."""
        await self.fetch_economic_calendar()
        await self.fetch_geopolitical_headlines()
        return self.last_news

    async def fetch_economic_calendar(self):
        """Fetches the economic calendar — fallback URL-тэй."""
        for url in self.calendar_urls:
            try:
                async with aiohttp.ClientSession() as session:
                    async with session.get(url, timeout=aiohttp.ClientTimeout(total=10)) as response:
                        if response.status == 200:
                            data = await response.json()
                            self.last_news = data
                            self.last_update = datetime.now(timezone.utc)
                            print(f"📡 News Feed Updated: {len(data)} events (from {url})")
                            return
            except Exception as e:
                print(f"⚠️ Calendar fetch failed ({url}): {e}")
        print("⚠️ Бүх economic calendar URL ажиллахгүй байна.")

    async def fetch_geopolitical_headlines(self):
        """Scans breaking news for geopolitical keywords."""
        feeds = [
            "https://www.cnbc.com/id/100727362/device/rss/rss.html", # World News
            "https://www.cnbc.com/id/10000113/device/rss/rss.html"  # Politics
        ]
        keywords = ['war', 'conflict', 'Trump', 'missile', 'strike', 'sanction', 
                     'Taiwan', 'Ukraine', 'Russia', 'Israel', 'Iran', 'nuclear', 
                     'geopolitical', 'Tariff']
        
        self.geopolitical_risk_score = 0
        self.risk_headlines = []
        
        try:
            async with aiohttp.ClientSession() as session:
                for feed_url in feeds:
                    try:
                        async with session.get(feed_url, timeout=aiohttp.ClientTimeout(total=10)) as response:
                            if response.status == 200:
                                text = await response.text()
                                # RSS title tag-ийн дотроос л хайна (false positive бууруулна)
                                titles = re.findall(r'<title[^>]*>(.*?)</title>', text, re.IGNORECASE | re.DOTALL)
                                for title in titles:
                                    title_clean = title.strip()
                                    for kw in keywords:
                                        if kw.lower() in title_clean.lower():
                                            self.geopolitical_risk_score += 1
                                            self.risk_headlines.append(f"{kw}: {title_clean[:80]}")
                    except Exception as e:
                        print(f"⚠️ Feed error ({feed_url}): {e}")
            
            print(f"🌍 Geopolitical Risk Score: {self.geopolitical_risk_score} (Based on {len(self.risk_headlines)} headline matches)")
        except Exception as e:
            print(f"🌍 Geopolitical News Error: {e}")

    def get_upcoming_high_impact(self, window_minutes=60):
        """Returns high-impact USD events in the window."""
        now = datetime.now(timezone.utc)
        upcoming = []
        for event in self.last_news:
            try:
                date_str = event.get('date', '') + " " + event.get('time', '')
                if not date_str.strip():
                    continue
                event_time = datetime.strptime(date_str, "%b %d, %Y %I:%M%p").replace(tzinfo=timezone.utc)
                if event.get('currency') == 'USD' and event.get('impact') == 'High':
                    time_diff = (event_time - now).total_seconds() / 60
                    if -30 < time_diff < window_minutes:
                        upcoming.append({'title': event.get('title'), 'time': event_time, 'minutes_to': round(time_diff, 1)})
            except (ValueError, TypeError) as e:
                # Огноо parse алдааг анхны удаа л лог хийнэ
                if not hasattr(self, '_parse_warned'):
                    print(f"⚠️ News date parse алдаа: {date_str} → {e}")
                    self._parse_warned = True
                continue
        return upcoming

    def get_market_sentiment(self):
        """
        Combines news impact and geopolitical risk to determine market sentiment.
        - RISK_OFF: Gold tends to rise (safe haven)
        - RISK_ON: Gold tends to stabilize or fall
        """
        sentiment = "NORMAL"
        
        # High intensity keywords or many coincidences = Geopolitical Tension
        if self.geopolitical_risk_score > 15:
            sentiment = "TENSION"
        
        # Check for Trump specifically (Markets react fast)
        if any('trump' in h.lower() for h in self.risk_headlines):
            sentiment = "VOLATILE_TRUMP"

        return sentiment
