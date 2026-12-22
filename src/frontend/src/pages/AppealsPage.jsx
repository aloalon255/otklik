import React, { useEffect, useState } from 'react'
import api, { API_BASE } from '../api'
import { useApp } from '../context/AppContext'

const STATUS_LABELS = {
  open: 'Ждет ответа',
  in_review: 'На рассмотрении',
  resolved: 'Решено',
  closed: 'Решено'
}

export default function AppealsPage() {
  const { t, showToast } = useApp()
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('newest')

  const [active, setActive] = useState(null)
  const [messages, setMessages] = useState([])
  const [reply, setReply] = useState('')
  const [image, setImage] = useState(null)

  const load = async () => {
    try {
      const res = await api.get('/api/support/tickets', {
        params: { search, status, sort, page, per_page: 5 }
      })
      setItems(res.data.items || [])
      setTotal(res.data.total || 0)
      setPages(res.data.pages || 1)
    } catch {}
  }

  useEffect(() => { load() }, [page, search, status, sort])

  const openTicket = async (ticket) => {
    try {
      setActive(ticket)
      setReply('')
      setImage(null)
      const res = await api.get(`/api/support/tickets/${ticket.id}/messages`)
      setMessages(res.data.messages || [])
    } catch (err) {
      showToast(err.response?.data?.detail || 'Ошибка загрузки обращения')
    }
  }

  const sendMessage = async () => {
    if (!active || !reply.trim()) return
    try {
      const fd = new FormData()
      fd.append('text', reply.trim())
      if (image) fd.append('image', image)
      await api.post(`/api/support/tickets/${active.id}/messages`, fd)
      setReply('')
      setImage(null)
      const res = await api.get(`/api/support/tickets/${active.id}/messages`)
      setMessages(res.data.messages || [])
      load()
    } catch (err) {
      showToast(err.response?.data?.detail || 'Ошибка')
    }
  }

  const closeTicket = async () => {
    if (!active || !reply.trim()) {
      showToast('Введите ответ перед закрытием')
      return
    }
    try {
      const fd = new FormData()
      fd.append('reply', reply.trim())
      await api.post(`/api/support/tickets/${active.id}/close`, fd)
      showToast('Обращение закрыто (Решено)')
      setReply('')
      setImage(null)
      setActive(null)
      setMessages([])
      load()
    } catch (err) {
      showToast(err.response?.data?.detail || 'Ошибка')
    }
  }

  return (
    <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h3>{t.appeals}</h3>

      <div className="grid-3">
        <input className="input" placeholder={t.search} value={search}
          onChange={(e) => { setPage(1); setSearch(e.target.value) }} />
        <select className="select" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value) }}>
          <option value="all">Все</option>
          <option value="open">Ждет ответа</option>
          <option value="in_review">На рассмотрении</option>
          <option value="resolved">Решено</option>
        </select>
        <select className="select" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">{t.newest}</option>
          <option value="oldest">{t.oldest}</option>
        </select>
      </div>

      {items.length === 0 ? (
        <p className="muted" style={{ textAlign: 'center', padding: 24 }}>Обращений пока нет</p>
      ) : (
        items.map((ticket) => (
          <div key={ticket.id} className="glass-card" style={{ marginBottom: 8 }}>
            <div className="row-between">
              <strong>#{ticket.id} · ID {ticket.user_unique_id || '—'}</strong>
              <span className="badge">{STATUS_LABELS[ticket.status] || ticket.status}</span>
            </div>
            <p style={{ margin: '8px 0' }}>{ticket.last_message}</p>
            <div className="row-between">
              <span className="muted">{ticket.created_at?.slice(0, 16).replace('T', ' ')}</span>
              <button className="btn btn-secondary" onClick={() => openTicket(ticket)}>Открыть</button>
            </div>
          </div>
        ))
      )}

      <div className="row-between" style={{ marginTop: 8 }}>
        <span className="muted">Всего обращений: {total}</span>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>←</button>
          <span>{page}/{pages}</span>
          <button className="btn btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>→</button>
        </div>
      </div>

      {active && (
        <div className="modal-backdrop" onClick={() => setActive(null)}>
          <div className="glass-card modal-card" onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }}>
            <button
              onClick={() => setActive(null)}
              style={{
                position: 'absolute', top: 12, right: 12, background: 'none', border: 'none',
                fontSize: 22, cursor: 'pointer', color: 'var(--text)'
              }}
              title="Закрыть окно"
            >×</button>
            <h3 style={{ marginBottom: 12 }}>Обращение #{active.id}</h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
              {messages.map((m) => (
                <div key={m.id} style={{ padding: 10, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface-solid)' }}>
                  <div style={{ fontSize: 13 }}>{m.text}</div>
                  {m.image_url && (
                    <img src={`${API_BASE}${m.image_url}`} alt="attachment" style={{ maxWidth: 220, borderRadius: 10, marginTop: 6, display: 'block' }} />
                  )}
                  <div className="muted" style={{ marginTop: 4 }}>{m.created_at?.slice(0, 16).replace('T', ' ')}</div>
                </div>
              ))}
            </div>

            <textarea
              className="textarea"
              style={{ marginTop: 12 }}
              placeholder="Ответ (Enter — отправить сообщение)"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  sendMessage()
                }
              }}
            />
            <input type="file" accept="image/*" style={{ marginTop: 8 }} onChange={(e) => setImage(e.target.files[0])} />

            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button className="btn btn-secondary" onClick={() => setActive(null)}>Отмена</button>
              <button className="btn btn-primary" onClick={closeTicket}>Закрыть обращение</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}