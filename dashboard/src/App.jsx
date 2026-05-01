import React from 'react'
import { Activity, AlertTriangle, Clock, Shield } from 'lucide-react'
import './App.css'

import { useBotData } from './hooks/useBotData'

import MetricCards from './components/MetricCards'
import StrategyInfo from './components/StrategyInfo'
import PendingApprovals from './components/PendingApprovals'
import ActivePositions from './components/ActivePositions'
import TradeHistory from './components/TradeHistory'
import BotLogs from './components/BotLogs'

// ======== MAIN APP ========
function App() {
  const {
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
  } = useBotData()

  return (
    <div className="dashboard-container">
      <header className="glass">
        <div className="header-left">
          <div className="logo-area">
            <h1>⚡ Anka AI Dashboard</h1>
            <p>Autonomous Trading Terminal • {status.symbol}</p>
          </div>

          {status.symbols && status.symbols.length > 1 && (
            <div className="symbol-selector">
              {status.symbols.map(s => {
                const cleanSym = s.replace('.s', '').replace('/', '');
                return (
                  <button
                    key={s}
                    className={`btn-symbol ${selectedSymbol === s ? 'active' : ''} sym-${cleanSym.toLowerCase()}`}
                    onClick={() => setSelectedSymbol(s)}
                  >
                    {s.replace('.s', '')}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="header-right">
          <button
            className={`mode-toggle ${tradeMode === 'AUTO' ? 'mode-auto' : 'mode-manual'}`}
            onClick={handleToggleMode}
            title={tradeMode === 'AUTO' ? 'Автомат: Signal ирэхэд шууд trade нээнэ' : 'Гарын: Signal ирэхэд Approve хүлээнэ'}
          >
            <div className="mode-toggle-track">
              <div className="mode-toggle-thumb" />
            </div>
            <span>{tradeMode === 'AUTO' ? 'Auto' : 'Manual'}</span>
          </button>
          <div className={`status-indicator ${isConnected ? 'online' : 'offline'}`}>
            <Activity size={16} />
            <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
          </div>
          <div className={`bot-badge ${status.is_running ? 'running' : 'stopped'}`}>
            <div className="pulse-dot"></div>
            <span>{status.is_running ? 'Bot Active' : 'Bot Offline'}</span>
          </div>
        </div>
      </header>

      {/* ERROR BANNER */}
      {errorMsg && (
        <div className="error-banner">
          <div className="pulse-dot"></div>
          <AlertTriangle size={14} />
          {errorMsg}
        </div>
      )}

      <div className="main-grid">
        <MetricCards
          account={account}
          signalAction={signalAction}
          signalConf={signalConf}
          currentPrice={currentPrice}
          priceChange={priceChange}
          priceChangePercent={priceChangePercent}
        />

        <StrategyInfo
          status={status}
          signalAction={signalAction}
          signalConf={signalConf}
          positions={positions}
        />

        <PendingApprovals
          pendingSignals={pendingSignals}
          pendingCount={pendingCount}
          handleApprove={handleApprove}
          handleReject={handleReject}
          isProcessing={isProcessing}
        />

        <ActivePositions positions={positions} />

        <TradeHistory tradeHistory={tradeHistory} tradeStats={tradeStats} />

        <BotLogs logs={logs} logEndRef={logEndRef} />
      </div>

      {/* FOOTER */}
      <footer>
        <span><Clock size={10} /> Last sync: {lastUpdate.toLocaleTimeString()}</span>
        <span><Activity size={10} /> {isConnected ? 'Connected' : 'Disconnected'}</span>
        <span><Shield size={10} /> MetaAPI Cloud RPC</span>
      </footer>
    </div>
  )
}

export default App
