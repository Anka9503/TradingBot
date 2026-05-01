import React from 'react'
import { MessageSquare, X, Send, CheckCheck, ChevronRight } from 'lucide-react'

function ChatPanel({ chatOpen, setChatOpen, chatMessages, chatInput, setChatInput, chatLoading, applyStatus, chatEndRef, chatInputRef, sendChatMessage, applyCodeChange }) {
  return (
    <div className={`chat-panel ${chatOpen ? 'open' : ''}`}>
      <div className="chat-panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <MessageSquare size={14} style={{ color: 'var(--primary)' }} />
          <span>AI Assistant</span>
        </div>
        <button className="chat-close-btn" onClick={() => setChatOpen(false)}>
          <X size={14} />
        </button>
      </div>

      <div className="chat-messages-area">
        {chatMessages.map((msg, msgIdx) => (
          <div key={msgIdx} className={`chat-bubble ${msg.role}`}>
            {msg.role === 'assistant' && (
              <div className="chat-bubble-label">{'\uD83E\uDD16'} Claude</div>
            )}
            {msg.content && (
              <div className="chat-bubble-text" style={{ whiteSpace: 'pre-wrap' }}>
                {msg.content}
              </div>
            )}
            {msg.codeChanges?.map((change, changeIdx) => {
              const key = `${msgIdx}-${changeIdx}`;
              const status = applyStatus[key];
              return (
                <div key={changeIdx} className="code-change-card">
                  <div className="code-change-header">
                    <span className="code-change-file">{change.file}</span>
                    <ChevronRight size={12} />
                  </div>
                  <div className="code-change-desc">{change.description}</div>
                  <div className="code-change-diff">
                    <div className="diff-old">- {change.old}</div>
                    <div className="diff-new">+ {change.new}</div>
                  </div>
                  {status === 'done' ? (
                    <div className="code-change-success">
                      <CheckCheck size={12} /> Амжилттай хэрэгжлээ
                    </div>
                  ) : status === 'loading' ? (
                    <div className="code-change-loading">Хэрэгжүүлж байна...</div>
                  ) : status ? (
                    <div className="code-change-error">{'\u274C'} {status}</div>
                  ) : (
                    <button
                      className="btn-apply-change"
                      onClick={() => applyCodeChange(change, msgIdx, changeIdx)}
                    >
                      <CheckCheck size={12} /> Approve & Apply
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        {chatLoading && (
          <div className="chat-bubble assistant">
            <div className="chat-bubble-label">{'\uD83E\uDD16'} Claude</div>
            <div className="chat-typing-indicator">
              <span /><span /><span />
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      <div className="chat-input-area">
        <input
          ref={chatInputRef}
          className="chat-input"
          value={chatInput}
          onChange={e => setChatInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); } }}
          placeholder="Асуух зүйлээ бич..."
          disabled={chatLoading}
        />
        <button
          className="chat-send-btn"
          onClick={sendChatMessage}
          disabled={chatLoading || !chatInput.trim()}
        >
          <Send size={14} />
        </button>
      </div>
    </div>
  )
}

export default ChatPanel
