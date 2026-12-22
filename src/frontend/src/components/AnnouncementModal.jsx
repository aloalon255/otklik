import React, { useEffect, useState } from 'react'
import api from '../api'
import { useApp } from '../context/AppContext'

export default function AnnouncementModal() {
  const { activeAnnouncement, setActiveAnnouncement, showToast } = useApp()
  const [secondsLeft, setSecondsLeft] = useState(5)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [rating, setRating] = useState(0)
  const [answers, setAnswers] = useState([])
  const [topics, setTopics] = useState([])
  const [selectedTopics, setSelectedTopics] = useState([])

  useEffect(() => {
    if (!activeAnnouncement) return
    setSecondsLeft(5)
    setTitle(''); setText(''); setRating(0)
    setAnswers((activeAnnouncement.poll_data || []).map(() => ''))
    const tps = activeAnnouncement.feedback_template?.topics || []
    setTopics(tps)
    setSelectedTopics(tps[0] ? [tps[0]] : [])
    const timer = setInterval(() => setSecondsLeft(prev => {
      if (prev <= 1) { clearInterval(timer); return 0 }
      return prev - 1
    }), 1000)
    return () => clearInterval(timer)
  }, [activeAnnouncement])

  if (!activeAnnouncement) return null

  const handleClose = async () => {
    try { await api.post(`/api/announcements/${activeAnnouncement.id}/dismiss`) } catch {}
    setActiveAnnouncement(null)
  }

  const ct = activeAnnouncement.content_type || 'announcement'
  const isFeedback = ct === 'feedback' || ct === 'mixed'
  const isPoll = ct === 'poll' || ct === 'mixed'
  const ratingRequired = activeAnnouncement.feedback_template?.rating_required !== false
  const providedTopics = topics

  const canSubmit = isFeedback
    ? (providedTopics.length > 0 ? selectedTopics.length > 0 : title.trim().length > 0)
      && text.trim().length > 0
      && (!ratingRequired || rating > 0)
    : true

  const handleRespond = async () => {
    try {
      await api.post(`/api/announcements/${activeAnnouncement.id}/respond`, {
        title: isFeedback && providedTopics.length === 0 ? title : null,
        topics: isFeedback ? selectedTopics : [],
        rating: isFeedback ? (rating > 0 ? rating : null) : null,
        text: isFeedback ? text : null,
        answers: isPoll ? answers : []
      })
      showToast('Ответ отправлен')
      setActiveAnnouncement(null)
    } catch (e) {
      showToast(e.response?.data?.detail || 'Ошибка')
    }
  }

  const canRespond = isFeedback || isPoll

  return (
    <div className="modal-backdrop">
      <div className="glass-card modal-card" style={{ textAlign: 'center' }}>
        <h3 style={{ marginBottom: 12 }}>{activeAnnouncement.title}</h3>
        {activeAnnouncement.text && (
          <p style={{ marginBottom: 16, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{activeAnnouncement.text}</p>
        )}

        {canRespond && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left', marginBottom: 16 }}>
            {isFeedback && (
              <>
                {providedTopics.length > 0 ? (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {providedTopics.map(tp => (
                      <label key={tp} className="badge" style={{ cursor: 'pointer' }}>
                        <input type="checkbox"
                          checked={selectedTopics.includes(tp)}
                          onChange={() => setSelectedTopics(prev => prev.includes(tp) ? prev.filter(x => x !== tp) : [...prev, tp])} /> {tp}
                      </label>
                    ))}
                  </div>
                ) : (
                  <input className="input" maxLength={70} placeholder="Введите тему" value={title} onChange={(e) => setTitle(e.target.value)} />
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {[1, 2, 3, 4, 5].map(star => (
                    <button key={star} type="button" onClick={() => setRating(star)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 28,
                               color: star <= rating ? '#eab308' : 'var(--text-muted)' }}>
                      {star <= rating ? '★' : '☆'}
                    </button>
                  ))}
                  {!ratingRequired && <span className="muted">(необязательно)</span>}
                </div>
                <textarea className="textarea" rows={3} maxLength={999} placeholder="Текст отзыва(до 999 Символов)" value={text} onChange={(e) => setText(e.target.value)} />
              </>
            )}
            {isPoll && (activeAnnouncement.poll_data || []).map((q, i) => (
              <input key={i} className="input"
                placeholder={typeof q === 'string' ? q : (q.text || `Вопрос ${i + 1}`)}
                value={answers[i] || ''}
                onChange={(e) => { const a = [...answers]; a[i] = e.target.value; setAnswers(a) }} />
            ))}
            <button className="btn btn-primary" disabled={!canSubmit} onClick={handleRespond}>Отправить</button>
          </div>
        )}

        <button className="btn btn-primary" disabled={secondsLeft > 0} onClick={handleClose}>
          {secondsLeft > 0 ? `Закрыть (${secondsLeft})` : 'Закрыть'}
        </button>
      </div>
    </div>
  )
}