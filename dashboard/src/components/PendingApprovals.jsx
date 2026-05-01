import React from 'react'
import { Shield, CheckCircle } from 'lucide-react'

function PendingApprovals({ pendingSignals, pendingCount, handleApprove, handleReject, isProcessing }) {
  return (
    <div className={`card card-approval ${pendingCount > 0 ? 'highlight' : ''}`}>
      <div className="card-title"><Shield size={12} /> Pending Approval ({pendingCount})</div>
      <div className="approval-list">
        {pendingCount === 0 ? (
          <div className="empty-state">
            <CheckCircle size={28} />
            <p>No pending signals</p>
          </div>
        ) : (
          Object.values(pendingSignals).map((sig, idx) => (
            <div key={idx} className="approval-item">
              <div className="approval-header">
                <span className={`signal-badge ${sig.action.toLowerCase()}`}>{sig.symbol} {sig.action}</span>
                <span className="approval-time">{new Date(sig.time).toLocaleTimeString()}</span>
              </div>
              <div className="approval-details">
                <div className="detail-row">
                  <span>Lot: <b>{sig.lot}</b></span>
                  <span>Conf: <b>{(sig.confidence * 100).toFixed(1)}%</b></span>
                </div>
                <div className="detail-row">
                  <span className="profit-down">SL: {sig.sl?.toFixed(2)}</span>
                  <span className="profit-up">TP: {sig.tp?.toFixed(2)}</span>
                </div>
                <div className="approval-reason">
                  <b>Үндэслэл:</b> {sig.reason}
                </div>
              </div>
              <div className="approval-actions">
                <button
                  className="btn-approve"
                  onClick={() => handleApprove(sig.symbol)}
                  disabled={isProcessing}
                >
                  {isProcessing ? 'Wait...' : 'Approve & Open'}
                </button>
                <button
                  className="btn-reject"
                  onClick={() => handleReject(sig.symbol)}
                  disabled={isProcessing}
                >
                  Reject
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default PendingApprovals
