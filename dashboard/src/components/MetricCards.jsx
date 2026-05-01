import React from 'react'
import { DollarSign, TrendingUp, TrendingDown, BarChart2, Zap, Clock, Crosshair } from 'lucide-react'

function MetricCards({ account, signalAction, signalConf, currentPrice, priceChange, priceChangePercent }) {
  return (
    <>
      {/* METRIC 1: Equity */}
      <div className="card card-metric">
        <div className="metric-icon equity"><DollarSign size={18} /></div>
        <div className="card-title"><DollarSign size={12} /> Total Equity</div>
        <div className="card-value">${account?.equity?.toFixed(2) || '0.00'}</div>
        <div className="card-subvalue">
          Balance: <span style={{ color: 'var(--text-muted)' }}>${account?.balance?.toFixed(2) || '0.00'}</span>
        </div>
      </div>

      {/* METRIC 2: Floating P/L */}
      <div className="card card-metric">
        <div className={`metric-icon ${(account?.unrealizedProfit || 0) >= 0 ? 'profit' : 'signal'}`}>
          {(account?.unrealizedProfit || 0) >= 0 ? <TrendingUp size={18} /> : <TrendingDown size={18} />}
        </div>
        <div className="card-title"><Zap size={12} /> Floating P/L</div>
        <div className={`card-value ${(account?.unrealizedProfit || 0) >= 0 ? 'profit-up' : 'profit-down'}`}>
          {(account?.unrealizedProfit || 0) >= 0 ? '+' : ''}${account?.unrealizedProfit?.toFixed(2) || '0.00'}
        </div>
        <div className="card-subvalue">Unrealized Profit/Loss</div>
      </div>

      {/* METRIC 3: Current Signal */}
      <div className="card card-metric">
        <div className="metric-icon signal"><Crosshair size={18} /></div>
        <div className="card-title"><Crosshair size={12} /> AI Signal</div>
        <div style={{ marginBottom: '0.3rem' }}>
          <span className={`signal-badge ${signalAction.toLowerCase()}`}>
            {signalAction === 'BUY' ? <TrendingUp size={12} /> : signalAction === 'SELL' ? <TrendingDown size={12} /> : <Clock size={12} />}
            {signalAction}
          </span>
        </div>
        <div className="card-subvalue">
          Confidence: <span style={{ fontWeight: 600 }}>{signalConf}%</span>
        </div>
      </div>

      {/* METRIC 4: Market Info */}
      <div className="card card-metric">
        <div className="metric-icon risk"><BarChart2 size={18} /></div>
        <div className="card-title"><BarChart2 size={12} /> Live Price</div>
        <div className="card-value" style={{ fontSize: '1.4rem' }}>
          {currentPrice ? currentPrice.toFixed(2) : '---'}
        </div>
        <div className="card-subvalue">
          <span className={priceChange >= 0 ? 'profit-up' : 'profit-down'}>
            {priceChange >= 0 ? '+' : ''}{priceChange.toFixed(2)} ({priceChangePercent.toFixed(3)}%)
          </span>
        </div>
      </div>
    </>
  )
}

export default MetricCards
