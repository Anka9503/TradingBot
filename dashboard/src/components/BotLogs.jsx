import React from 'react'
import { Shield } from 'lucide-react'

function BotLogs({ logs, logEndRef }) {
  return (
    <div className="card card-logs">
      <div className="card-title"><Shield size={12} /> Bot Intelligence Log ({logs.length})</div>
      <div className="log-viewer">
        {logs.length === 0 ? (
          <div className="empty-state">
            <Shield size={28} />
            <p>Waiting for bot logs...</p>
          </div>
        ) : (
          logs.slice(-50).map((log, idx) => (
            <div key={idx} className={`log-line level-${log.level || 'INFO'}`}>
              <span className="log-time">{log.time}</span>
              <span>{log.message}</span>
            </div>
          ))
        )}
        <div ref={logEndRef} />
      </div>
    </div>
  )
}

export default BotLogs
