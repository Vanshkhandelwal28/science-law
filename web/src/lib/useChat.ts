import { useCallback, useState } from 'react'
import { api, ApiError } from './api'
import type { ChatResponse } from './types'

// Shared chat state for the text assistant and the voice assistant, so both
// behave identically and both keep the same honesty fields.

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  meta?: {
    mode: ChatResponse['mode']
    provider: string
    model?: string
    isLocal?: boolean
    limitations: string
    citations: ChatResponse['citations']
    flags: string[]
  }
}

let counter = 0
const nextId = () => `m${++counter}`

export function useChat(lang: 'en' | 'hi') {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  const send = useCallback(
    async (text: string) => {
      const question = text.trim()
      if (!question || sending) return null
      setError(null)
      setSending(true)
      const userMsg: ChatMessage = { id: nextId(), role: 'user', content: question }
      const history = messages.slice(-6).map((m) => ({ role: m.role, content: m.content }))
      setMessages((prev) => [...prev, userMsg])

      try {
        const res = await api.post<ChatResponse>('/assistant/chat', {
          message: question,
          language: lang,
          history,
        })
        setMessages((prev) => [
          ...prev,
          {
            id: nextId(),
            role: 'assistant',
            content: res.reply,
            meta: {
              mode: res.mode,
              provider: res.provider,
              model: res.model,
              isLocal: res.is_local,
              limitations: res.limitations,
              citations: res.citations ?? [],
              flags: res.flags ?? [],
            },
          },
        ])
        return res
      } catch (e) {
        const err =
          e instanceof ApiError
            ? e
            : new ApiError(0, { error: { code: 'UNKNOWN', message_en: 'Unexpected error.', message_hi: 'अनपेक्षित त्रुटि।' } })
        setError(err)
        return null
      } finally {
        setSending(false)
      }
    },
    [lang, messages, sending],
  )

  const reset = useCallback(() => {
    setMessages([])
    setError(null)
  }, [])

  return { messages, sending, error, send, reset }
}
