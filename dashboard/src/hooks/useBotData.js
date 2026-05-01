import { useState, useEffect, useRef, useCallback } from 'react'
import { fetchDashboardData, fetchFallbackData, fetchTradeHistory, approveSignal, rejectSignal, toggleTradeMode } from '../api/botApi'

export function useBotData() {
  const [status, setStatus] = useState({ is_running: false, symbol: '...', symbols: [] })
  const [account, setAccount] = useState({ balance: 0, equity: 0 })
  const [positions, setPositions] = useState([])
  const [candles, setCandles] = useState([])
  const [logs, setLogs] = useState([])
  const [lastUpdate, setLastUpdate] = useState(new Date())
  const [isConnected, setIsConnected] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [selectedSymbol, setSelectedSymbol] = useState('')
  const [pendingSignals, setPendingSignals] = useState({})
  const [isProcessing, setIsProcessing] = useState(false)
  const [tradeMode, setTradeMode] = useState('MANUAL')
  const [tradeHistory, setTradeHistory] = useState([])
  const [tradeStats, setTradeStats] = useState({})

  const logEndRef = useRef(null)
  const prevPendingCountRef = useRef(0)

  const playNotification = useCallback(() => {
    try {
      // Create a nice electronic notification beep using Web Audio API
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
      const oscillator = audioCtx.createOscillator()
      const gainNode = audioCtx.createGain()

      oscillator.connect(gainNode)
      gainNode.connect(audioCtx.destination)

      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime) // A5
      oscillator.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + 0.5) // A4

      gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5)

      oscillator.start()
      oscillator.stop(audioCtx.currentTime + 0.5)
    } catch (e) {
      console.warn("Audio notification failed:", e)
    }
  }, [])

  // Watch for new pending signals to play sound
  useEffect(() => {
    const currentCount = Object.keys(pendingSignals).length
    if (currentCount > prevPendingCountRef.current) {
      playNotification()
    }
    prevPendingCountRef.current = currentCount
  }, [pendingSignals, playNotification])

  const fetchData = useCallback(async () => {
    try {
      // Нэгтгэсэн endpoint оролдох, 404 бол хуучин endpoint-ууд руу fallback
      const result = await fetchDashboardData(selectedSymbol)
      if (result.ok) {
        const data = result.data
        setStatus(data.status)
        setAccount(data.account)
        setPositions(data.positions)
        setCandles(data.candles)
        setLogs(data.logs)
        setPendingSignals(data.pending_signals)
        if (data.trade_mode) setTradeMode(data.trade_mode)
        if (!selectedSymbol && data.status.symbols && data.status.symbols.length > 0) {
          setSelectedSymbol(data.status.symbols[0])
        }
      } else {
        // Fallback: хуучин endpoint-ууд
        const data = await fetchFallbackData(selectedSymbol)
        setStatus(data.status)
        setAccount(data.account)
        setPositions(data.positions)
        setCandles(data.candles)
        setLogs(data.logs)
        setPendingSignals(data.pending_signals)
        if (!selectedSymbol && data.status.symbols && data.status.symbols.length > 0) {
          setSelectedSymbol(data.status.symbols[0])
        }
      }

      // Trade history (10 секунд тутам fetch хийнэ)
      if (!window._lastTradesFetch || Date.now() - window._lastTradesFetch > 10000) {
        try {
          const tradesData = await fetchTradeHistory()
          if (tradesData) {
            setTradeHistory(tradesData.trades || [])
            setTradeStats(tradesData.stats || {})
          }
        } catch (e) { /* ignore */ }
        window._lastTradesFetch = Date.now()
      }

      setLastUpdate(new Date())
      setIsConnected(true)
      setErrorMsg('')
    } catch (err) {
      setIsConnected(false)
      setErrorMsg('Backend API холбогдож чадахгүй байна. Bot ажиллаж байгаа эсэхийг шалгана уу.')
    }
  }, [selectedSymbol])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 3000) // 3 sec polling
    return () => clearInterval(interval)
  }, [fetchData])

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  const handleApprove = async (symbol) => {
    setIsProcessing(true)
    try {
      const data = await approveSignal(symbol)
      if (data.success) {
        fetchData()
      }
    } catch (err) {
      console.error("Approval error:", err)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleReject = async (symbol) => {
    setIsProcessing(true)
    try {
      const data = await rejectSignal(symbol)
      if (data.success) {
        fetchData()
      }
    } catch (err) {
      console.error("Rejection error:", err)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleToggleMode = async () => {
    const newMode = tradeMode === 'AUTO' ? 'MANUAL' : 'AUTO'
    try {
      const data = await toggleTradeMode(newMode)
      if (data.success) setTradeMode(data.mode)
    } catch (err) {
      console.error("Mode toggle error:", err)
    }
  }

  // Live price: bid/ask-аас авах (5 сек шинэчлэгдэнэ), байхгүй бол candle close ашиглана
  const livePrice = status.live_price?.bid || status.live_price?.ask || 0
  const currentPrice = livePrice || (candles.length > 0 ? candles[candles.length - 1].close : 0)
  const prevPrice = candles.length > 1 ? candles[candles.length - 2].close : currentPrice
  const priceChange = currentPrice - prevPrice
  const priceChangePercent = prevPrice !== 0 ? (priceChange / prevPrice) * 100 : 0

  const signalAction = status.last_signal?.action || 'WAIT'
  const signalConf = ((status.last_signal?.confidence || 0) * 100).toFixed(1)

  const pendingCount = Object.keys(pendingSignals).length

  return {
    status, account, positions, candles, logs,
    lastUpdate, isConnected, errorMsg,
    selectedSymbol, setSelectedSymbol,
    pendingSignals, pendingCount,
    isProcessing, tradeMode,
    tradeHistory, tradeStats,
    logEndRef,
    currentPrice, prevPrice, priceChange, priceChangePercent,
    signalAction, signalConf,
    handleApprove, handleReject, handleToggleMode,
    fetchData
  }
}
