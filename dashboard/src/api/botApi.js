export const API_BASE = import.meta.env.VITE_API_BASE || `${window.location.protocol}//${window.location.hostname}:8000`

export async function fetchDashboardData(selectedSymbol) {
  const res = await fetch(`${API_BASE}/dashboard_data${selectedSymbol ? `?symbol=${selectedSymbol}` : ''}`)
  if (res.ok) {
    return { ok: true, data: await res.json() }
  }
  return { ok: false }
}

export async function fetchFallbackData(selectedSymbol) {
  const [statusRes, accRes, posRes, candleRes, logsRes, pendingRes] = await Promise.all([
    fetch(`${API_BASE}/status${selectedSymbol ? `?symbol=${selectedSymbol}` : ''}`),
    fetch(`${API_BASE}/account`),
    fetch(`${API_BASE}/positions?symbol=${selectedSymbol || ''}`),
    fetch(`${API_BASE}/candles?symbol=${selectedSymbol || ''}`),
    fetch(`${API_BASE}/logs`),
    fetch(`${API_BASE}/pending_signals`)
  ])
  const statusData = await statusRes.json()
  return {
    status: statusData,
    account: await accRes.json(),
    positions: await posRes.json(),
    candles: await candleRes.json(),
    logs: await logsRes.json(),
    pending_signals: await pendingRes.json()
  }
}

export async function fetchTradeHistory() {
  const tradesRes = await fetch(`${API_BASE}/bot/trades`)
  if (tradesRes.ok) {
    return await tradesRes.json()
  }
  return null
}

export async function approveSignal(symbol) {
  const res = await fetch(`${API_BASE}/approve/${symbol}`, { method: 'POST' })
  return await res.json()
}

export async function rejectSignal(symbol) {
  const res = await fetch(`${API_BASE}/reject/${symbol}`, { method: 'POST' })
  return await res.json()
}

export async function toggleTradeMode(newMode) {
  const res = await fetch(`${API_BASE}/trade_mode`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: newMode })
  })
  return await res.json()
}

export async function sendChatMessageApi(text, history) {
  const res = await fetch(`${API_BASE}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: text, history })
  })
  return await res.json()
}

export async function applyChatCodeChange(change) {
  const res = await fetch(`${API_BASE}/chat/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ changes: [change] })
  })
  return await res.json()
}
