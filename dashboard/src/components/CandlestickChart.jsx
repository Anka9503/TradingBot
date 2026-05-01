import React, { useRef, useEffect } from 'react'

// ======== MINI CANDLESTICK CHART ========
function CandlestickChart({ candles }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !candles || candles.length === 0) return
    const ctx = canvas.getContext('2d')
    const dpr = window.devicePixelRatio || 1

    // Handle high DPI
    const rect = canvas.getBoundingClientRect()
    canvas.width = rect.width * dpr
    canvas.height = rect.height * dpr
    ctx.scale(dpr, dpr)
    const W = rect.width
    const H = rect.height

    // Clear
    ctx.clearRect(0, 0, W, H)

    const data = candles.slice(-40) // Last 40 candles
    if (data.length === 0) return

    const highs = data.map(c => c.high)
    const lows = data.map(c => c.low)
    const maxPrice = Math.max(...highs)
    const minPrice = Math.min(...lows)
    const priceRange = maxPrice - minPrice || 1
    const padding = { top: 15, bottom: 25, left: 10, right: 60 }
    const chartW = W - padding.left - padding.right
    const chartH = H - padding.top - padding.bottom

    const toX = (i) => padding.left + (i / (data.length - 1 || 1)) * chartW
    const toY = (price) => padding.top + (1 - (price - minPrice) / priceRange) * chartH

    // Grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)'
    ctx.lineWidth = 1
    const gridLines = 5
    for (let i = 0; i <= gridLines; i++) {
      const y = padding.top + (i / gridLines) * chartH
      const price = maxPrice - (i / gridLines) * priceRange
      ctx.beginPath()
      ctx.moveTo(padding.left, y)
      ctx.lineTo(W - padding.right, y)
      ctx.stroke()

      // Price labels
      ctx.fillStyle = 'rgba(100, 116, 139, 0.6)'
      ctx.font = '10px JetBrains Mono, monospace'
      ctx.textAlign = 'left'
      ctx.fillText(price.toFixed(2), W - padding.right + 5, y + 3)
    }

    // EMA line (20 period approximation)
    if (data.length >= 5) {
      ctx.beginPath()
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.5)'
      ctx.lineWidth = 1.5
      const emaData = []
      let ema = data[0].close
      const mult = 2 / (Math.min(20, data.length) + 1)
      for (let i = 0; i < data.length; i++) {
        ema = (data[i].close - ema) * mult + ema
        emaData.push(ema)
      }
      for (let i = 0; i < data.length; i++) {
        const x = toX(i)
        const y = toY(emaData[i])
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }

    // Candles
    const candleW = Math.max(2, (chartW / data.length) * 0.6)
    data.forEach((c, i) => {
      const x = toX(i)
      const isBull = c.close >= c.open
      const bodyTop = toY(Math.max(c.open, c.close))
      const bodyBottom = toY(Math.min(c.open, c.close))
      const bodyHeight = Math.max(1, bodyBottom - bodyTop)

      // Wick
      ctx.strokeStyle = isBull ? 'rgba(16, 185, 129, 0.6)' : 'rgba(239, 68, 68, 0.6)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, toY(c.high))
      ctx.lineTo(x, toY(c.low))
      ctx.stroke()

      // Body
      ctx.fillStyle = isBull ? '#10b981' : '#ef4444'
      ctx.fillRect(x - candleW / 2, bodyTop, candleW, bodyHeight)
    })

    // Current price line
    const lastPrice = data[data.length - 1].close
    const lastY = toY(lastPrice)
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.8)'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.moveTo(padding.left, lastY)
    ctx.lineTo(W - padding.right, lastY)
    ctx.stroke()
    ctx.setLineDash([])

    // Price tag
    ctx.fillStyle = '#6366f1'
    const tagW = 55
    const tagH = 18
    ctx.beginPath()
    ctx.roundRect(W - padding.right + 2, lastY - tagH / 2, tagW, tagH, 3)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 10px JetBrains Mono, monospace'
    ctx.textAlign = 'left'
    ctx.fillText(lastPrice.toFixed(2), W - padding.right + 6, lastY + 4)

  }, [candles])

  return <canvas ref={canvasRef} className="chart-canvas" style={{ width: '100%', height: '100%' }} />
}

export default CandlestickChart
