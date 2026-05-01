import { useState, useEffect, useRef } from 'react'
import { sendChatMessageApi, applyChatCodeChange } from '../api/botApi'

export function useChat() {
  const [chatOpen, setChatOpen] = useState(false)
  const [chatMessages, setChatMessages] = useState([
    { role: 'assistant', content: 'Сайн уу! Би ANKA bot-ийн AI туслах. Зах зээл, тохиргоо, стратегийн талаар асуугаарай.', codeChanges: [] }
  ])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [applyStatus, setApplyStatus] = useState({})

  const chatEndRef = useRef(null)
  const chatInputRef = useRef(null)

  // Chat auto-scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages, chatLoading])

  // Focus input when chat opens
  useEffect(() => {
    if (chatOpen) setTimeout(() => chatInputRef.current?.focus(), 100)
  }, [chatOpen])

  const sendChatMessage = async () => {
    const text = chatInput.trim()
    if (!text || chatLoading) return
    setChatInput('')
    const userMsg = { role: 'user', content: text, codeChanges: [] }
    setChatMessages(prev => [...prev, userMsg])
    setChatLoading(true)
    try {
      const history = chatMessages.map(m => ({ role: m.role, content: m.content }))
      const data = await sendChatMessageApi(text, history)
      setChatMessages(prev => [...prev, {
        role: 'assistant',
        content: data.response || '...',
        codeChanges: data.code_changes || []
      }])
    } catch (err) {
      setChatMessages(prev => [...prev, {
        role: 'assistant',
        content: '\u274C API холбогдож чадсангүй. Bot ажиллаж байгаа эсэхийг шалгана уу.',
        codeChanges: []
      }])
    } finally {
      setChatLoading(false)
    }
  }

  const applyCodeChange = async (change, msgIdx, changeIdx) => {
    const key = `${msgIdx}-${changeIdx}`
    setApplyStatus(prev => ({ ...prev, [key]: 'loading' }))
    try {
      const data = await applyChatCodeChange(change)
      const result = data.results?.[0]
      if (result?.success) {
        setApplyStatus(prev => ({ ...prev, [key]: 'done' }))
      } else {
        setApplyStatus(prev => ({ ...prev, [key]: result?.error || 'error' }))
      }
    } catch {
      setApplyStatus(prev => ({ ...prev, [key]: 'error' }))
    }
  }

  return {
    chatOpen, setChatOpen,
    chatMessages, chatInput, setChatInput,
    chatLoading, applyStatus,
    chatEndRef, chatInputRef,
    sendChatMessage, applyCodeChange
  }
}
