import React, { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api, { API_BASE } from '../api'
import { useApp } from '../context/AppContext'

export default function HomePage() {
  const { t, showToast, askConfirm, user } = useApp()
  const [searchParams] = useSearchParams()
  const [code, setCode] = useState('')
  const [campaign, setCampaign] = useState(null)
  const [profile, setProfile] = useState(null)
  const [title, setTitle] = useState('')
  const [topics, setTopics] = useState([])
  const [selectedTopics, setSelectedTopics] = useState([])
  const [rating, setRating] = useState(0)
  const [text, setText] = useState('')
  const [answers, setAnswers] = useState([])
  const [media, setMedia] = useState(null)
  const fileInputRef = useRef(null)

  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('newest')
  const [search, setSearch] = useState('')

  const statusLabel = (s) => t[`status_${s}`] || s
  const loadFeedbacks = async () => {
    try { const res = await api.get('/api/feedbacks', { params: { scope: 'my', status, sort, search, page, per_page: 5 } }); setItems(res.data.items || []); setPages(res.data.pages || 1) } catch {}
  }
  useEffect(() => { loadFeedbacks() }, [page, status, sort, search])

  const findCampaignByCode = async (rawCode) => {
    const cVal = (rawCode || code).trim()
    if (!cVal) return
    try {
      const res = await api.get(`/api/feedback-campaigns/by-code/${cVal}`)
      const c = res.data.campaign
      setCampaign(c); setProfile(res.data.profile)
      const tps = c.topics || []
      setTopics(tps)
      setSelectedTopics(tps[0] ? [tps[0]] : [])
      setAnswers((c.questions || []).map(() => ''))
      setTitle(''); setText(''); setRating(0); setMedia(null)
    } catch (e) { showToast(e.response?.data?.detail || 'Код не найден') }
  }

  const findCampaign = () => findCampaignByCode()

  useEffect(() => {
    const cParam = searchParams.get('campaign')
    if (cParam) {
      setCode(cParam)
      findCampaignByCode(cParam)
    }
  }, [])

  const isFeedback = campaign?.kind === 'feedback'
  const providedTopics = topics || []
  const ratingRequired = campaign?.rating_required !== false

  const canSubmit = isFeedback
    ? (providedTopics.length > 0 ? selectedTopics.length > 0 : title.trim().length > 0)
      && text.trim().length > 0
      && (!ratingRequired || rating > 0)
    : true

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!campaign) return
    try {
      await api.post(`/api/feedback-campaigns/${campaign.id}/respond`, {
        title: isFeedback && providedTopics.length === 0 ? title : null,
        topics: isFeedback ? selectedTopics : [],
        rating: isFeedback ? (rating > 0 ? rating : null) : null,
        text: isFeedback ? text : null,
        answers: campaign.kind === 'poll' ? answers : []
      })
      showToast('Отправлено')
      setCampaign(null); setCode('')
      setPage(1)
      loadFeedbacks()
    } catch (err) { showToast(err.response?.data?.detail || 'Ошибка') }
  }

  const handleDelete = (item) => {
    askConfirm('Удалить этот отзыв?', async () => {
      try {
        if (item.source === 'campaign') {
          await api.delete(`/api/campaign-responses/${item.id}`)
        } else {
          await api.delete(`/api/feedbacks/${item.id}`)
        }
        showToast('Отзыв удалён')
        loadFeedbacks()
      } catch {}
    })
  }

  const displayTitle = (it) => {
    if (it.source === 'campaign' && it.campaign_title) return it.campaign_title
    return it.title || 'Отзыв'
  }

  return (
    <>
      <div className="glass-card">
        <h3 style={{ marginBottom: 14 }}>Оставить Отзыв / Опрос</h3>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input className="input" placeholder="Введите специальный код" value={code} onChange={(e) => setCode(e.target.value)} />
          <button className="btn btn-primary" onClick={findCampaign}>Найти</button>
        </div>
        {campaign && (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><strong>{campaign.title}</strong>{profile && <span className="muted"> · {profile.name}</span>}</div>
            {campaign.description && <p className="muted">{campaign.description}</p>}
            {isFeedback ? (
              <>
                {providedTopics.length > 0 ? (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {providedTopics.map(tp => (
                      <label key={tp} className="badge" style={{ cursor: 'pointer' }}>
                        <input type="checkbox" checked={selectedTopics.includes(tp)} onChange={() => setSelectedTopics(prev => prev.includes(tp) ? prev.filter(x => x !== tp) : [...prev, tp])} /> {tp}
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
                <textarea className="textarea" rows={3} maxLength={999} placeholder={t.text} value={text} onChange={(e) => setText(e.target.value)} />
              </>
            ) : (
              (campaign.questions || []).map((q, i) => (
                <input key={i} className="input" placeholder={typeof q === 'string' ? q : (q.text || `Вопрос ${i+1}`)} value={answers[i] || ''} onChange={(e) => { const a = [...answers]; a[i] = e.target.value; setAnswers(a) }} />
              ))
            )}
            <button type="submit" className="btn btn-primary" disabled={!canSubmit}>{t.send}</button>
          </form>
        )}
      </div>

      <div className="glass-card">
        <h3 style={{ marginBottom: 14 }}>{t.myFeedbacks}</h3>
        <div className="grid-3" style={{ marginBottom: 16 }}>
          <input className="input" placeholder={t.search} value={search} onChange={(e) => { setPage(1); setSearch(e.target.value) }} />
          <select className="select" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value) }}>
            <option value="all">{t.all} (статус)</option><option value="new">{t.status_new}</option><option value="in_review">{t.status_in_review}</option><option value="approved">{t.status_approved}</option><option value="rejected">{t.status_rejected}</option>
          </select>
          <select className="select" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="newest">{t.newest}</option><option value="oldest">{t.oldest}</option>
          </select>
        </div>
        {items.length === 0 ? (
          <p style={{ textAlign: 'center', padding: 24, fontSize: 26, color: 'var(--text-muted)' }}>{t.emptyFeedbacks}</p>
        ) : (
          items.map(fb => {
            const isCampaign = fb.source === 'campaign'
            return (
              <div key={`${fb.source || 'feedback'}-${fb.id}`} style={{ padding: 14, borderRadius: 14, border: '1px solid var(--border)', background: 'var(--surface-solid)', marginBottom: 10 }}>
                <div className="row-between">
                  <div style={{ flex: 1 }}>
                    <strong>{displayTitle(fb)}</strong>{' '}
                    {fb.rating != null && <span style={{ color: '#eab308' }}>{'★'.repeat(fb.rating)}{'☆'.repeat(5 - fb.rating)}</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <span className="badge">{statusLabel(fb.status)}</span>
                    <button className="btn btn-danger" style={{ padding: '4px 10px' }} onClick={() => handleDelete(fb)}>{t.delete}</button>
                  </div>
                </div>

                {isCampaign && fb.user_title && (
                  <div style={{ marginTop: 6, fontSize: 14 }}>
                    <span className="muted">Тема: </span>
                    <strong>{fb.user_title}</strong>
                  </div>
                )}

                {fb.topics && fb.topics.length > 0 && (
                  <div style={{ marginTop: 6 }}>
                    {fb.topics.map(tp => <span key={tp} className="badge" style={{ marginRight: 4 }}>{tp}</span>)}
                  </div>
                )}

                <p style={{ margin: '8px 0', fontSize: 14 }}>{fb.text}</p>
                {fb.media_url && <img src={`${API_BASE}${fb.media_url}`} alt="media" style={{ maxHeight: 200, borderRadius: 10 }} />}
                <div className="muted" style={{ marginTop: 6 }}>{fb.created_at?.slice(0, 16).replace('T', ' ')}</div>
              </div>
            )
          })
        )}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 16 }}>
          <button className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>←</button>
          <span style={{ alignSelf: 'center' }}>{page} / {pages}</span>
          <button className="btn btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>→</button>
        </div>
      </div>
    </>
  )
}