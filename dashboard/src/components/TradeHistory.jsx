import React from 'react'
import { History } from 'lucide-react'

function TradeHistory({ tradeHistory, tradeStats }) {
  return (
    <div className="card card-history">
      <div className="card-title"><History size={12} /> Trade History ({tradeStats.total_trades || 0})</div>

      {/* Stats row */}
      {tradeStats.closed_trades > 0 && (
        <div className="history-stats">
          <div className="history-stat">
            <span className="history-stat-label">Win Rate</span>
            <span className={`history-stat-value ${tradeStats.win_rate >= 50 ? 'profit-up' : 'profit-down'}`}>
              {tradeStats.win_rate}%
            </span>
          </div>
          <div className="history-stat">
            <span className="history-stat-label">Total P&L</span>
            <span className={`history-stat-value ${tradeStats.total_pnl >= 0 ? 'profit-up' : 'profit-down'}`}>
              {tradeStats.total_pnl >= 0 ? '+' : ''}${tradeStats.total_pnl}
            </span>
          </div>
          <div className="history-stat">
            <span className="history-stat-label">Wins</span>
            <span className="history-stat-value profit-up">{tradeStats.wins}</span>
          </div>
          <div className="history-stat">
            <span className="history-stat-label">Losses</span>
            <span className="history-stat-value profit-down">{tradeStats.losses}</span>
          </div>
          <div className="history-stat">
            <span className="history-stat-label">Avg Win</span>
            <span className="history-stat-value profit-up">+${tradeStats.avg_win}</span>
          </div>
          <div className="history-stat">
            <span className="history-stat-label">Avg Loss</span>
            <span className="history-stat-value profit-down">${tradeStats.avg_loss}</span>
          </div>
        </div>
      )}

      {/* Trades list */}
      <div className="history-list">
        {tradeHistory.length === 0 ? (
          <div className="empty-state">
            <History size={28} />
            <p>No trade history yet</p>
          </div>
        ) : (
          tradeHistory.map((trade, idx) => {
            const profit = trade.profit;
            const isClosed = profit !== null && profit !== undefined;
            const isWin = isClosed && profit > 0;
            const isLoss = isClosed && profit < 0;
            const isOpen = !isClosed;
            const time = trade.saved_at ? new Date(trade.saved_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
            const closeTime = trade.closed_at ? new Date(trade.closed_at).toLocaleString('en-US', { hour: '2-digit', minute: '2-digit' }) : '';

            return (
              <div key={idx} className={`history-item ${isWin ? 'win' : isLoss ? 'loss' : 'open'}`}>
                <div className="history-item-left">
                  <span className={`signal-badge ${trade.action?.toLowerCase()}`} style={{ fontSize: '0.65rem', padding: '2px 6px' }}>
                    {trade.action}
                  </span>
                  <div className="history-item-info">
                    <span className="history-symbol">{trade.symbol?.replace('.s','')}</span>
                    <span className="history-time">{time}{closeTime ? ` \u2192 ${closeTime}` : ''}</span>
                  </div>
                </div>
                <div className="history-item-mid">
                  <span className="history-detail">Lot: {trade.lot}</span>
                  {trade.entry_price && <span className="history-detail profit-up">Entry: {trade.entry_price}</span>}
                  {trade.sl && <span className="history-detail profit-down">SL: {trade.sl?.toFixed?.(2) ?? trade.sl}</span>}
                  {trade.tp && <span className="history-detail profit-up">TP: {trade.tp?.toFixed?.(2) ?? trade.tp}</span>}
                  <span className="history-detail">Conf: {((trade.confidence || 0) * 100).toFixed(0)}%</span>
                  {trade.reason && (
                    <div style={{
                      marginTop: '4px', padding: '4px 6px',
                      background: 'rgba(255,255,255,0.03)', borderRadius: '4px',
                      borderLeft: '2px solid var(--accent)',
                      fontSize: '0.68rem', color: 'var(--text-muted)',
                      lineHeight: '1.3', whiteSpace: 'pre-wrap',
                      maxHeight: '80px', overflowY: 'auto', width: '100%'
                    }}>
                      {trade.reason}
                    </div>
                  )}
                </div>
                <div className={`history-item-profit ${isWin ? 'profit-up' : isLoss ? 'profit-down' : ''}`}>
                  {isOpen ? (
                    <span className="history-open-badge">OPEN</span>
                  ) : (
                    <span>{isWin ? '+' : ''}${profit?.toFixed(2)}</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  )
}

export default TradeHistory
