import React from 'react'
import { Layers } from 'lucide-react'

function StrategyInfo({ status, signalAction, signalConf, positions }) {
  return (
    <div className="card card-strategy">
      <div className="card-title"><Layers size={12} /> Strategy Info</div>
      <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <div>
          <span style={{ color: 'var(--text-muted)' }}>Symbol: </span>
          <span style={{ fontWeight: 600 }}>{status.symbol}</span>
        </div>
        <div>
          <span style={{ color: 'var(--text-muted)' }}>Signal: </span>
          <span className={`signal-badge ${signalAction.toLowerCase()}`} style={{ fontSize: '0.7rem' }}>
            {signalAction}
          </span>
        </div>
        <div>
          <span style={{ color: 'var(--text-muted)' }}>Confidence: </span>
          <span style={{ fontWeight: 600, color: parseFloat(signalConf) > 70 ? 'var(--success)' : parseFloat(signalConf) > 40 ? 'var(--warning)' : 'var(--text-muted)' }}>
            {signalConf}%
          </span>
        </div>
        <div>
          <span style={{ color: 'var(--text-muted)' }}>Positions: </span>
          <span style={{ fontWeight: 600 }}>{positions.length} open</span>
        </div>
        <div>
          <span style={{ color: 'var(--text-muted)' }}>Platform: </span>
          <span style={{ fontSize: '0.75rem' }}>MetaAPI Cloud RPC</span>
        </div>
        {status.last_signal?.reason && (
          <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--glass-border)' }}>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem', display: 'block', marginBottom: '0.2rem' }}>Үндэслэл:</span>
            <div style={{
              fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: '1.4',
              maxHeight: '420px', overflowY: 'auto', whiteSpace: 'pre-wrap',
              paddingRight: '4px'
            }}>
              {status.last_signal.reason}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default StrategyInfo
