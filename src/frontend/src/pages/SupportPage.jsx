import React, { useEffect, useRef, useState } from 'react'
import api, { API_BASE } from '../api'
import { useApp } from '../context/AppContext'

export default function SupportPage() {
  const { t, showToast, user } = useApp()
  const [ticketId, setTicketId] = useState(null)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [image, setImage] = useState(null)
  const [mode, setMode] = useState('initial')
  const [waitText, setWaitText] = useState('Примерное время ожидания: ~5 минут')
  const [siteText, setSiteText] = useState('')
  const [siteRating, setSiteRating] = useState(5)
  const [mySite, setMySite] = useState(null)
  const fileRef = useRef(null)

  useEffect(() => {
    api.get('/api/support/tickets/my').then(r => {
      const open = (r.data.items || []).find(x => x.ticket_type === 'support' && (x.status === 'open' || x.status === 'in_review'))
      if (open) { setTicketId(open.id); setMode('chat') }
    }).catch(() => {})
    api.get('/api/site-feedback/my').then(r => {
      setMySite(r.data.feedback)
      if (r.data.feedback) { setSiteText(r.data.feedback.text); setSiteRating(r.data.feedback.rating) }
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!ticketId) return
    api.get(`/api/support/tickets/${ticketId}/messages`).then(r => setMessages(r.data.messages || [])).catch(() => {})
  }, [ticketId])

  const reloadMessages = async (id) => {
    const r = await api.get(`/api/support/tickets/${id}/messages`)
    setMessages(r.data.messages || [])
  }

  const startChat = async () => {
    if (!text.trim()) return
    try {
      const fd = new FormData()
      fd.append('ticket_type', 'support')
      fd.append('text', text.trim())
      if (image) fd.append('image', image)
      const res = await api.post('/api/support/tickets', fd)
      setTicketId(res.data.ticket_id)
      setMode('chat')
      setText(''); setImage(null)
      if (fileRef.current) fileRef.current.value = ''
      await reloadMessages(res.data.ticket_id)
    } catch (e) { showToast(e.response?.data?.detail || 'Ошибка') }
  }

  const sendComplaint = async () => {
    if (!text.trim()) return
    try {
      const fd = new FormData()
      fd.append('ticket_type', 'complaint')
      fd.append('text', text.trim())
      if (image) fd.append('image', image)
      await api.post('/api/support/tickets', fd)
      setText(''); setImage(null)
      if (fileRef.current) fileRef.current.value = ''
      setMode('complaint')
      setWaitText('Жалоба отправлена. Ответ придет в уведомлении.')
    } catch (e) { showToast(e.response?.data?.detail || 'Ошибка') }
  }

  const sendMessage = async () => {
    if (!ticketId || !text.trim()) return
    try {
      const fd = new FormData()
      fd.append('text', text.trim())
      if (image) fd.append('image', image)
      await api.post(`/api/support/tickets/${ticketId}/messages`, fd)
      setText(''); setImage(null)
      if (fileRef.current) fileRef.current.value = ''
      await reloadMessages(ticketId)
    } catch (e) { showToast(e.response?.data?.detail || 'Ошибка') }
  }

  const closeTicket = async () => {
    if (!ticketId) return
    try {
      await api.post(`/api/support/tickets/${ticketId}/close-by-user`)
      showToast('Обращение закрыто')
      setTicketId(null)
      setMessages([])
      setMode('initial')
      setText(''); setImage(null)
      if (fileRef.current) fileRef.current.value = ''
    } catch (e) { showToast(e.response?.data?.detail || 'Ошибка') }
  }

  const saveSite = async () => {
    try {
      await api.post('/api/site-feedback', { text: siteText, rating: siteRating })
      showToast('Отзыв о сайте сохранён')
      const r = await api.get('/api/site-feedback/my')
      setMySite(r.data.feedback)
    } catch (e) { showToast(e.response?.data?.detail || 'Ошибка') }
  }

  return (
    <>
      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3>{t.support}</h3>

        {mode === 'chat' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
            {messages.map(m => (
              <div key={m.id} style={{
                alignSelf: m.sender_id === user?.id ? 'flex-end' : 'flex-start',
                maxWidth: '80%', padding: 10, borderRadius: 12,
                background: 'var(--surface-solid)', border: '1px solid var(--border)'
              }}>
                {m.text}
                {m.image_url && <img src={`${API_BASE}${m.image_url}`} alt="img" style={{ maxWidth: 200, display: 'block', marginTop: 6 }} />}
              </div>
            ))}
          </div>
        )}

        {mode === 'complaint' && (
          <div className="glass-card" style={{ textAlign: 'center' }}>Жалоба отправлена. Ответ придет в уведомлении.</div>
        )}

        {mode !== 'complaint' && (
          <>
            <textarea
              className="textarea"
              placeholder="Введите сообщение..."
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={(e) => {
                if (mode === 'chat' && e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  sendMessage()
                }
              }}
            />
            <input ref={fileRef} type="file" accept="image/*" onChange={e => setImage(e.target.files[0])} />

            {mode === 'initial' && (
              <>
                <div className="muted">{waitText}</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary" onClick={startChat}>Дождаться ответа поддержки</button>
                  <button className="btn btn-danger" onClick={sendComplaint}>Отправить как жалобу</button>
                </div>
              </>
            )}

            {mode === 'chat' && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary" onClick={sendMessage}>Отправить</button>
                <button className="btn btn-secondary" onClick={closeTicket}>Закрыть обращение</button>
              </div>
            )}
          </>
        )}
      </div>

      <div style={{ height: '60vh' }} />

      <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h4>Отзыв о сайте</h4>
        <textarea className="textarea" placeholder="Ваш отзыв о сайте" value={siteText} onChange={e => setSiteText(e.target.value)} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {[1, 2, 3, 4, 5].map(star => (
            <button key={star} type="button" onClick={() => setSiteRating(star)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 28,
                       color: star <= siteRating ? '#eab308' : 'var(--text-muted)' }}>
              {star <= siteRating ? '★' : '☆'}
            </button>
          ))}
        </div>
        <button className="btn btn-primary" onClick={saveSite}>{mySite ? 'Обновить отзыв' : 'Оставить отзыв'}</button>
      </div>
    </>
  )
}