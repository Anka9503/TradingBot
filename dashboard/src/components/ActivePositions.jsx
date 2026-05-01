import React from 'react'
import { Activity, Crosshair } from 'lucide-react'

function ActivePositions({ positions }) {
  return (
    <div className="card card-positions">
      <div className="card-title"><Activity size={12} /> Active Positions ({positions.length})</div>
      <div className="positions-list">
        {positions.length === 0 ? (
          <div className="empty-state">
            <Crosshair size={28} />
            <p>No open positions</p>
          </div>
        ) : (
          positions.map((pos, idx) => (
            <div key={pos.id || idx} className="position-item">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span className={`position-type ${pos.type?.includes('BUY') ? 'buy' : 'sell'}`}>
                  {pos.type?.includes('BUY') ? 'BUY' : 'SELL'}
                </span>
                <div className="position-details">
                  <span className="position-symbol">{pos.symbol}</span>
                  <span className="position-meta">Vol: {pos.volume} • Entry: {pos.openPrice?.toFixed(2)}</span>
                </div>
              </div>
              <div className={`position-profit ${(pos.unrealizedProfit || 0) >= 0 ? 'profit-up' : 'profit-down'}`}>
                {(pos.unrealizedProfit || 0) >= 0 ? '+' : ''}${pos.unrealizedProfit?.toFixed(2) || '0.00'}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default ActivePositions
