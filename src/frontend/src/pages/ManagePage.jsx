import React, { useEffect, useState } from 'react'
import api, { API_BASE } from '../api'
import { useApp } from '../context/AppContext'
import StatsChart from '../components/StatsChart'

const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']

const Stars = ({ rating }) => {
  if (rating == null) return null
  return <span style={{ color: '#eab308' }}>{'★'.repeat(rating)}{'☆'.repeat(5 - rating)}</span>
}

const questionText = (q) => typeof q === 'string' ? q : (q?.text || '')

function InfoTip({ text }) {
  const [open, setOpen] = useState(false)
  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', cursor: 'help', fontSize: 14 }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(v => !v) }}
    >
      ⓘ
      {open && (
        <span
          style={{
            position: 'absolute',
            bottom: '100%',
            left: 0,
            marginBottom: 8,
            padding: '8px 10px',
            borderRadius: 8,
            background: 'var(--surface-solid)',
            border: '1px solid var(--border)',
            color: 'var(--text)',
            fontSize: 12,
            lineHeight: 1.4,
            width: 260,
            boxShadow: 'var(--shadow)',
            zIndex: 100,
            whiteSpace: 'normal',
            textAlign: 'left',
            pointerEvents: 'none'
          }}
        >
          {text}
        </span>
      )}
    </span>
  )
}

export default function ManagePage() {
  const { activeRole, t, showToast, askConfirm, user } = useApp()
  const [tab, setTab] = useState(activeRole === 'feedback' ? 'feedbackRole' : 'feedbacks')

  const [stats, setStats] = useState(null)
  const [statsYear, setStatsYear] = useState(new Date().getFullYear())
  const [statsMonth, setStatsMonth] = useState(new Date().getMonth() + 1)
  const [statsWeek, setStatsWeek] = useState(1)

  const [feedbacks, setFeedbacks] = useState([])
  const [fbTotal, setFbTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortFilter, setSortFilter] = useState('newest')
  const [search, setSearch] = useState('')

  const [users, setUsers] = useState([])
  const [userSearch, setUserSearch] = useState('')
  const [userPage, setUserPage] = useState(1)
  const [userPages, setUserPages] = useState(1)
  const [userTotal, setUserTotal] = useState(0)
  const [durationMap, setDurationMap] = useState({})

  const [announcements, setAnnouncements] = useState([])
  const [annPage, setAnnPage] = useState(1)
  const [annPages, setAnnPages] = useState(1)
  const [annTotal, setAnnTotal] = useState(0)
  const [annSearch, setAnnSearch] = useState('')
  const [annSort, setAnnSort] = useState('newest')
  const [annStatus, setAnnStatus] = useState('all')

  const [annTitle, setAnnTitle] = useState('')
  const [annText, setAnnText] = useState('')
  const [annTarget, setAnnTarget] = useState('')
  const [annSchedule, setAnnSchedule] = useState('now')
  const [annDelay, setAnnDelay] = useState(5)
  const [annDatetime, setAnnDatetime] = useState('')
  const [annDuration, setAnnDuration] = useState('1d')
  const [editingAnnId, setEditingAnnId] = useState(null)
  const [annContentType, setAnnContentType] = useState('announcement')
  const [annPollQuestions, setAnnPollQuestions] = useState('')
  const [annFeedbackTopics, setAnnFeedbackTopics] = useState('')
  const [annRatingRequired, setAnnRatingRequired] = useState(true)

  const [answersAnn, setAnswersAnn] = useState(null)
  const [answers, setAnswers] = useState([])
  const [ansPage, setAnsPage] = useState(1)
  const [ansPages, setAnsPages] = useState(1)
  const [ansTotal, setAnsTotal] = useState(0)

  const [repeatAnn, setRepeatAnn] = useState(null)
  const [repeatTitle, setRepeatTitle] = useState('')
  const [repeatText, setRepeatText] = useState('')
  const [repeatTarget, setRepeatTarget] = useState('')
  const [repeatMode, setRepeatMode] = useState('now')
  const [repeatDelay, setRepeatDelay] = useState(5)
  const [repeatDatetime, setRepeatDatetime] = useState('')
  const [repeatDuration, setRepeatDuration] = useState('1d')

  const [logs, setLogs] = useState([])
  const [logSearch, setLogSearch] = useState('')

  const [promoCodes, setPromoCodes] = useState([])
  const [promoCode, setPromoCode] = useState('')
  const [promoDiscount, setPromoDiscount] = useState(0)
  const [promoUntil, setPromoUntil] = useState('')
  const [editingPromoId, setEditingPromoId] = useState(null)

  const [siteFeedbacks, setSiteFeedbacks] = useState([])
  const [sfPage, setSfPage] = useState(1)
  const [sfPages, setSfPages] = useState(1)
  const [sfTotal, setSfTotal] = useState(0)
  const [sfSearch, setSfSearch] = useState('')

  const [profile, setProfile] = useState(null)
  const [profileName, setProfileName] = useState('')
  const [profileSlogan, setProfileSlogan] = useState('')
  const [profileAvatar, setProfileAvatar] = useState(null)

  const [campaigns, setCampaigns] = useState([])
  const [campKind, setCampKind] = useState('feedback')
  const [campTitle, setCampTitle] = useState('')
  const [campDesc, setCampDesc] = useState('')
  const [campTopics, setCampTopics] = useState('')
  const [campQuestions, setCampQuestions] = useState('')
  const [campAnon, setCampAnon] = useState(false)
  const [campRatingRequired, setCampRatingRequired] = useState(true)

  const [profileResponses, setProfileResponses] = useState([])

  const [campResp, setCampResp] = useState(null)
  const [campRespItems, setCampRespItems] = useState([])

  const statusLabel = (s) => t[`status_${s}`] || s

  const formatLocalTime = (dateStr) => {
    if (!dateStr) return '—'
    let iso = dateStr
    if (!iso.endsWith('Z') && !iso.includes('+')) iso += 'Z'
    return new Date(iso).toLocaleString('ru-RU', {
      day: '2-digit', month: '2-digit', year: '2-digit',
      hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow'
    })
  }

  const formatDuration = (startStr, endStr) => {
    if (!startStr || !endStr) return '—'
    const diff = new Date(endStr) - new Date(startStr)
    if (diff <= 0) return '—'
    const mins = Math.floor(diff / 60000)
    if (mins < 60) return `${mins} мин`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} ч`
    return `${Math.floor(hours / 24)} дн`
  }

  const timeLeft = (endStr) => {
    if (!endStr) return '—'
    const diff = new Date(endStr) - new Date()
    if (diff <= 0) return 'Завершено'
    const mins = Math.floor(diff / 60000)
    if (mins < 60) return `${mins} мин`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} ч`
    return `${Math.floor(hours / 24)} дн`
  }

  const loadStats = async () => {
    try {
      const res = await api.get('/api/stats', { params: { year: statsYear, month: statsMonth, week: statsWeek } })
      setStats(res.data)
    } catch {}
  }

  const loadFeedbacks = async () => {
    try {
      const res = await api.get('/api/feedbacks', {
        params: { scope: 'all', status: statusFilter, sort: sortFilter, search, page, per_page: 5 }
      })
      setFeedbacks(res.data.items || [])
      setFbTotal(res.data.total || 0)
      setPages(res.data.pages || 1)
    } catch {}
  }

  const loadUsers = async () => {
    if (activeRole !== 'admin') return
    try {
      const res = await api.get('/api/admin/users', { params: { search: userSearch, page: userPage, per_page: 10 } })
      setUsers(res.data.items || [])
      setUserTotal(res.data.total || 0)
      setUserPages(res.data.pages || 1)
    } catch {}
  }

  const loadAnnouncements = async () => {
    if (activeRole !== 'admin') return
    try {
      const res = await api.get('/api/admin/announcements', {
        params: { search: annSearch, sort: annSort, status: annStatus, page: annPage, per_page: 5 }
      })
      setAnnouncements(res.data.items || [])
      setAnnTotal(res.data.total || 0)
      setAnnPages(res.data.pages || 1)
    } catch {}
  }

  const loadLogs = async () => {
    if (activeRole !== 'admin') return
    try {
      const res = await api.get('/api/admin/logs', { params: { search: logSearch } })
      setLogs(res.data || [])
    } catch {}
  }

  const loadPromos = async () => {
    if (activeRole !== 'admin') return
    try {
      const res = await api.get('/api/admin/promocodes')
      setPromoCodes(res.data.items || [])
    } catch {}
  }

  const loadSiteFeedbacks = async () => {
    if (activeRole !== 'admin') return
    try {
      const res = await api.get('/api/admin/site-feedback', { params: { search: sfSearch, page: sfPage, per_page: 5 } })
      setSiteFeedbacks(res.data.items || [])
      setSfTotal(res.data.total || 0)
      setSfPages(res.data.pages || 1)
    } catch {}
  }

  const loadProfile = async () => {
    try {
      const res = await api.get('/api/feedback-profiles/me')
      setProfile(res.data.profile)
      if (res.data.profile) {
        setProfileName(res.data.profile.name || '')
        setProfileSlogan(res.data.profile.slogan || '')
      }
    } catch {}
  }

  const loadCampaigns = async () => {
    try {
      const res = await api.get('/api/feedback-profiles/me/campaigns')
      setCampaigns(res.data.items || [])
    } catch {}
  }

  const loadProfileResponses = async () => {
    try {
      const res = await api.get('/api/feedback-profiles/me/responses')
      setProfileResponses(res.data.items || [])
    } catch {}
  }

  useEffect(() => {
    loadStats()
    loadFeedbacks()
  }, [activeRole, page, statusFilter, sortFilter, search, statsYear, statsMonth, statsWeek])

  useEffect(() => {
    if (activeRole === 'admin') {
      loadUsers()
      loadAnnouncements()
      loadLogs()
      loadPromos()
      loadSiteFeedbacks()
    }
  }, [activeRole, userPage, userSearch, annPage, annSearch, annSort, annStatus, logSearch, sfPage, sfSearch])

  useEffect(() => {
    if (activeRole === 'feedback') {
      loadProfile()
      loadCampaigns()
      loadProfileResponses()
    }
  }, [activeRole])

  const changeStatus = async (item, uiStatus, reason = null) => {
    let finalReason = reason
    if (uiStatus === 'rejected' && !finalReason) {
      finalReason = window.prompt('Причина отклонения:') || ''
      if (!finalReason.trim()) return
    }
    try {
      if (item.source === 'campaign') {
        const apiStatus = uiStatus === 'in_review' ? 'pending' : uiStatus
        await api.patch(`/api/campaign-responses/${item.id}/status`, { status: apiStatus, rejection_reason: finalReason })
      } else {
        await api.patch(`/api/feedbacks/${item.id}/status`, { status: uiStatus, rejection_reason: finalReason })
      }
      showToast(`Статус: ${statusLabel(uiStatus)}`)
      loadFeedbacks()
      loadStats()
    } catch (e) {
      showToast(e.response?.data?.detail || 'Ошибка')
    }
  }

  const deleteItem = (item) => {
    askConfirm('Удалить отзыв?', async () => {
      try {
        if (item.source === 'campaign') {
          await api.delete(`/api/campaign-responses/${item.id}`)
        } else {
          await api.delete(`/api/feedbacks/${item.id}`)
        }
        showToast('Удалён')
        loadFeedbacks()
        loadStats()
      } catch (e) {
        showToast(e.response?.data?.detail || 'Ошибка')
      }
    })
  }

  const updateUser = async (id, patch) => {
    try {
      await api.patch(`/api/admin/users/${id}`, patch)
      showToast('Обновлено')
      loadUsers()
      loadLogs()
    } catch (e) {
      showToast(e.response?.data?.detail || 'Ошибка')
    }
  }

  const deleteUser = (id) => {
    askConfirm('Удалить пользователя?', async () => {
      try {
        await api.delete(`/api/admin/users/${id}`)
        showToast('Удалён')
        loadUsers()
      } catch (e) {
        showToast(e.response?.data?.detail || 'Ошибка')
      }
    })
  }

  const submitAnnouncement = async (e) => {
    e.preventDefault()
    const poll_questions = annPollQuestions.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 25)
    const feedback_topics = annFeedbackTopics.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 10)
    const isAnn = annContentType === 'announcement' || annContentType === 'mixed'
    const isFb = annContentType === 'feedback' || annContentType === 'mixed'
    const isPoll = annContentType === 'poll' || annContentType === 'mixed'
    const payload = {
      title: annTitle,
      text: isAnn ? annText : '',
      content_type: annContentType,
      poll_questions: isPoll ? poll_questions : null,
      feedback_topics: isFb ? feedback_topics : null,
      rating_required: annRatingRequired
    }
    try {
      if (editingAnnId) {
        await api.put(`/api/admin/announcements/${editingAnnId}`, payload)
        showToast('Обновлено')
        setEditingAnnId(null)
      } else {
        await api.post('/api/admin/announcements', {
          ...payload,
          target_unique_id: annTarget || null,
          schedule_mode: annSchedule,
          delay_minutes: Number(annDelay),
          scheduled_at: annDatetime || null,
          duration: annDuration
        })
        showToast('Объявление отправлено')
      }
      setAnnTitle(''); setAnnText(''); setAnnTarget(''); setAnnPollQuestions(''); setAnnFeedbackTopics('')
      loadAnnouncements()
      loadLogs()
    } catch (err) {
      showToast(err.response?.data?.detail || 'Ошибка')
    }
  }

  const startEditAnnouncement = (a) => {
    setEditingAnnId(a.id)
    setAnnTitle(a.title)
    setAnnText(a.text || '')
    setAnnContentType(a.content_type || 'announcement')
    setAnnPollQuestions((a.poll_data || []).map(q => questionText(q)).join('\n'))
    const ft = a.feedback_template || {}
    setAnnFeedbackTopics((ft.topics || []).join('\n'))
    setAnnRatingRequired(ft.rating_required !== false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openRepeat = (a) => {
    setRepeatAnn(a)
    setRepeatTitle(a.title)
    setRepeatText(a.text)
    setRepeatTarget(a.target_unique_id || '')
    setRepeatMode('now')
    setRepeatDelay(5)
    setRepeatDatetime('')
    setRepeatDuration('1d')
  }

  const submitRepeat = async (e) => {
    e.preventDefault()
    if (!repeatAnn) return
    try {
      await api.post('/api/admin/announcements', {
        title: repeatTitle,
        text: repeatText,
        target_unique_id: repeatTarget || null,
        schedule_mode: repeatMode,
        delay_minutes: Number(repeatDelay),
        scheduled_at: repeatDatetime || null,
        duration: repeatDuration,
        content_type: repeatAnn.content_type || 'announcement',
        poll_questions: repeatAnn.poll_data || null,
        feedback_topics: repeatAnn.feedback_template?.topics || null,
        rating_required: repeatAnn.feedback_template?.rating_required !== false
      })
      showToast('Повтор отправлен')
      setRepeatAnn(null)
      loadAnnouncements()
      loadLogs()
    } catch (err) {
      showToast(err.response?.data?.detail || 'Ошибка')
    }
  }

  const deleteAnnouncement = (id) => {
    askConfirm('Удалить объявление?', async () => {
      await api.delete(`/api/admin/announcements/${id}`)
      showToast('Удалено')
      loadAnnouncements()
    })
  }

  const openAnswers = async (ann) => {
    setAnswersAnn(ann)
    setAnsPage(1)
    const res = await api.get(`/api/admin/announcements/${ann.id}/responses`, { params: { page: 1, per_page: 5 } })
    setAnswers(res.data.items || [])
    setAnsTotal(res.data.total || 0)
    setAnsPages(res.data.pages || 1)
  }

  const loadAnswersPage = async (p) => {
    if (!answersAnn) return
    const res = await api.get(`/api/admin/announcements/${answersAnn.id}/responses`, { params: { page: p, per_page: 5 } })
    setAnswers(res.data.items || [])
    setAnsPage(p)
    setAnsPages(res.data.pages || 1)
    setAnsTotal(res.data.total || 0)
  }

  const saveProfile = async (e) => {
    e.preventDefault()
    const fd = new FormData()
    fd.append('name', profileName)
    fd.append('slogan', profileSlogan)
    if (profileAvatar) fd.append('avatar', profileAvatar)
    try {
      const res = await api.post('/api/feedback-profiles', fd)
      setProfile(res.data.profile)
      setProfileAvatar(null)
      showToast('Профиль сохранён')
      loadProfile()
    } catch (e) {
      showToast(e.response?.data?.detail || 'Ошибка')
    }
  }

  const resetProfileCode = async () => {
    try {
      const res = await api.post('/api/feedback-profiles/reset-code')
      setProfile(res.data.profile)
      showToast('Код обновлён')
    } catch {}
  }

  const createCampaign = async (e) => {
    e.preventDefault()
    const topics = campTopics.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 10)
    const questions = campQuestions.split('\n').map(s => s.trim()).filter(Boolean).map(q => ({ text: q }))
    try {
      await api.post('/api/feedback-profiles/me/campaigns', {
        kind: campKind,
        title: campTitle,
        description: campDesc,
        topics,
        questions,
        anonymous: campAnon,
        rating_required: campRatingRequired
      })
      showToast('Создано')
      setCampTitle(''); setCampDesc(''); setCampTopics(''); setCampQuestions('')
      loadCampaigns()
    } catch (e) {
      showToast(e.response?.data?.detail || 'Ошибка')
    }
  }

  const copy = (text) => {
    navigator.clipboard.writeText(text)
    showToast('Скопировано')
  }

  const campaignLink = (c) => `${window.location.origin}/?campaign=${c.code}`

  const openCampaignResponses = async (c) => {
    try {
      const res = await api.get(`/api/feedback-profiles/me/campaign-responses/${c.id}`)
      setCampResp(c)
      setCampRespItems(res.data.responses || [])
    } catch (e) {
      showToast(e.response?.data?.detail || 'Ошибка')
    }
  }

  const submitPromo = async (e) => {
    e.preventDefault()
    const payload = {
      code: promoCode,
      discount_percent: Math.max(0, Math.min(100, Number(promoDiscount))),
      valid_until: promoUntil || null
    }
    try {
      if (editingPromoId) {
        await api.put(`/api/admin/promocodes/${editingPromoId}`, payload)
        showToast('Промокод обновлён')
        setEditingPromoId(null)
      } else {
        await api.post('/api/admin/promocodes', payload)
        showToast('Промокод создан')
      }
      setPromoCode(''); setPromoDiscount(0); setPromoUntil('')
      loadPromos()
    } catch (e) {
      showToast(e.response?.data?.detail || 'Ошибка')
    }
  }

  const startEditPromo = (p) => {
    setEditingPromoId(p.id)
    setPromoCode(p.code)
    setPromoDiscount(p.discount_percent)
    setPromoUntil(p.valid_until ? p.valid_until.slice(0, 16) : '')
  }

  const deletePromo = (id) => {
    askConfirm('Удалить промокод?', async () => {
      try {
        await api.delete(`/api/admin/promocodes/${id}`)
        showToast('Удалён')
        loadPromos()
      } catch (e) {
        showToast(e.response?.data?.detail || 'Ошибка')
      }
    })
  }

  if (activeRole === 'feedback') {
    const isAdmin = user?.role === 'admin' || user?.is_protected_admin
    let fbDaysLeft = 0
    if (!isAdmin && user?.feedback_until) {
      const diff = new Date(user.feedback_until) - new Date()
      fbDaysLeft = Math.max(0, Math.ceil(diff / 86400000))
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="glass-card">
          <div className="row-between" style={{ marginBottom: 18 }}>
            <div>
              <h3 style={{ margin: 0 }}>{t.feedbackRole}</h3>
              <div className="muted" style={{ marginTop: 4 }}>
                Профиль для сбора отзывов и опросов
              </div>
            </div>
            <span className="badge role-feedback" style={{ padding: '6px 12px', fontSize: 13 }}>
              Осталось дней: {isAdmin ? '∞' : fbDaysLeft}
            </span>
          </div>

          <form onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              {profile?.avatar_url ? (
                <img src={`${API_BASE}${profile.avatar_url}`} alt="avatar"
                  style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover',
                           border: '2px solid var(--accent)' }} />
              ) : (
                <div style={{ width: 72, height: 72, borderRadius: '50%',
                  background: 'var(--surface-solid)', border: '2px dashed var(--border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28 }}>
                  👤
                </div>
              )}
              <input type="file" accept="image/*" onChange={e => setProfileAvatar(e.target.files[0])} />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Название профиля
              </label>
              <input className="input" placeholder="Например, «Отзывы о сервисе»"
                value={profileName} onChange={e => setProfileName(e.target.value)} />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Слоган
              </label>
              <input className="input" placeholder="Короткая подпись под названием"
                value={profileSlogan} onChange={e => setProfileSlogan(e.target.value)} />
            </div>

            <button type="submit" className="btn btn-primary">Сохранить профиль</button>
          </form>
        </div>

        <div className="glass-card">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h4 style={{ margin: 0 }}>Лента отзывов</h4>
            <span className="muted">Всего: {profileResponses.length}</span>
          </div>
          {profileResponses.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 16 }}>
              Отзывов пока нет — поделитесь ссылкой или кодом, чтобы начать собирать обратную связь
            </p>
          ) : (
            profileResponses.map(r => (
              <div key={r.id} className="glass-card" style={{ marginBottom: 8 }}>
                <div className="row-between">
                  <strong>{r.title || (r.topics && r.topics.length > 0 ? r.topics.join(', ') : 'Отзыв')}</strong>
                  <Stars rating={r.rating} />
                </div>
                {r.topics && r.topics.length > 0 && r.title && (
                  <div style={{ marginTop: 4 }}>
                    {r.topics.map(tp => <span key={tp} className="badge" style={{ marginRight: 4 }}>{tp}</span>)}
                  </div>
                )}
                <p style={{ margin: '6px 0' }}>{r.text}</p>
                <div className="muted">{formatLocalTime(r.created_at)}</div>
              </div>
            ))
          )}
        </div>

        {profile && (
          <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h4 style={{ margin: 0 }}>Ваши ссылки</h4>

            <div style={{ padding: 10, borderRadius: 10, background: 'var(--surface-solid)' }}>
              <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>API для встраивания</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <code style={{ fontSize: 12, wordBreak: 'break-all' }}>
                  {`${API_BASE}/api/feedback-profiles/public/${profile.code}`}
                </code>
                <button className="btn btn-secondary"
                  onClick={() => copy(`${API_BASE}/api/feedback-profiles/public/${profile.code}`)}>
                  Копировать API
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="glass-card">
          <h4 style={{ margin: 0, marginBottom: 12 }}>Создать кампанию</h4>
          <form onSubmit={createCampaign} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <select className="select" value={campKind} onChange={e => setCampKind(e.target.value)}>
              <option value="feedback">Отзыв</option>
              <option value="poll">Опрос</option>
            </select>
            <input className="input" placeholder="Название" value={campTitle} onChange={e => setCampTitle(e.target.value)} />
            <textarea className="textarea" placeholder="Описание" value={campDesc} onChange={e => setCampDesc(e.target.value)} />

            {campKind === 'feedback' ? (
              <>
                <textarea className="textarea" placeholder="Темы (по одной в строке, до 10)" value={campTopics} onChange={e => setCampTopics(e.target.value)} />

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={campRatingRequired}
                      onChange={e => setCampRatingRequired(e.target.checked)} />
                    <span>Оценка обязательна</span>
                  </label>
                  <InfoTip text="Добавляет в форму отзыва звёзды. Пользователь обязан указать оценку от 1 до 5 — это эквивалент оценки." />
                </div>
              </>
            ) : (
              <textarea className="textarea" placeholder="Вопросы (по одному в строке, до 25)" value={campQuestions} onChange={e => setCampQuestions(e.target.value)} />
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={campAnon}
                  onChange={e => setCampAnon(e.target.checked)} />
                <span>Не показывать в ленте отзывов</span>
              </label>
              <InfoTip text="Отзывы по этой кампании не отображаются в ленте отзывов профиля. Они доступны только в ответах на кампанию и по API. Такие отзывы не проходят модерацию." />
            </div>

            <button className="btn btn-primary">Создать</button>
          </form>
        </div>

        <div className="glass-card">
          <h4 style={{ margin: 0, marginBottom: 12 }}>Ваши кампании</h4>
          {campaigns.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 16 }}>Кампаний пока нет</p>
          ) : (
            campaigns.map(c => (
              <div key={c.id} className="glass-card" style={{ marginBottom: 8 }}>
                <div className="row-between">
                  <div>
                    <strong>{c.title}</strong>{' '}
                    <span className="badge">{c.kind === 'poll' ? 'Опрос' : 'Отзыв'}</span>
                    {c.anonymous && <span className="badge" style={{ marginLeft: 4 }}>Не показывать в ленте</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-secondary" onClick={() => openCampaignResponses(c)}>Ответы</button>
                    <a className="btn btn-secondary"
                      href={`${API_BASE}/api/feedback-campaigns/${c.id}/public-responses`}
                      target="_blank" rel="noreferrer">
                      API ответов
                    </a>
                  </div>
                </div>

                {c.description && (
                  <p className="muted" style={{ margin: '8px 0 0 0', fontSize: 13, lineHeight: 1.4 }}>
                    {c.description}
                  </p>
                )}

                {c.kind === 'feedback' && c.topics && c.topics.length > 0 && (
                  <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="muted" style={{ fontSize: 12 }}>Темы:</span>
                    {c.topics.map(tp => <span key={tp} className="badge">{tp}</span>)}
                  </div>
                )}

                {c.kind === 'poll' && c.questions && c.questions.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <span className="muted" style={{ fontSize: 12 }}>
                      Вопросов: {c.questions.length}
                    </span>
                  </div>
                )}

                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="row-between" style={{ padding: 8, borderRadius: 8, background: 'var(--surface-solid)' }}>
                    <div>
                      <div className="muted" style={{ fontSize: 11 }}>Код</div>
                      <strong>{c.code}</strong>
                    </div>
                    <button className="btn btn-secondary" onClick={() => copy(c.code)}>Копировать код</button>
                  </div>

                  <div style={{ padding: 8, borderRadius: 8, background: 'var(--surface-solid)' }}>
                    <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Ссылка для отзыва</div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <a href={campaignLink(c)} style={{ fontSize: 12, wordBreak: 'break-all' }}>
                        {campaignLink(c)}
                      </a>
                      <button className="btn btn-secondary" onClick={() => copy(campaignLink(c))}>
                        Копировать ссылку
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {campResp && (
          <div className="modal-backdrop" onClick={() => setCampResp(null)}>
            <div className="glass-card modal-card" onClick={e => e.stopPropagation()}>
              <div className="row-between" style={{ marginBottom: 12 }}>
                <h3>Ответы: {campResp.title}</h3>
                <button className="btn btn-secondary" onClick={() => setCampResp(null)}>Закрыть</button>
              </div>
              {campRespItems.length === 0 ? (
                <p className="muted" style={{ textAlign: 'center', padding: 16 }}>Ответов пока нет</p>
              ) : (
                campRespItems.map(r => {
                  const ansList = Array.isArray(r.answers) ? r.answers : []
                  const questions = (campResp.questions || []).map(q => questionText(q))
                  return (
                    <div key={r.id} className="glass-card" style={{ marginBottom: 8 }}>
                      <div className="row-between">
                        <div>
                          <strong>{r.title || (r.topics && r.topics.length > 0 ? r.topics.join(', ') : 'Ответ')}</strong>{' '}
                          <Stars rating={r.rating} />
                          {r.anonymous && <span className="badge" style={{ marginLeft: 6 }}>Анонимно</span>}
                        </div>
                        <span className="badge">{r.status}</span>
                      </div>
                      {r.topics && r.topics.length > 0 && r.title && (
                        <div style={{ marginTop: 4 }}>
                          {r.topics.map(tp => <span key={tp} className="badge" style={{ marginRight: 4 }}>{tp}</span>)}
                        </div>
                      )}
                      {r.text && <p style={{ margin: '6px 0' }}>{r.text}</p>}
                      {ansList.length > 0 && (
                        <div style={{ marginTop: 8 }}>
                          {ansList.map((a, i) => (
                            <div key={i} style={{ marginTop: 4, padding: 8, borderRadius: 8, background: 'var(--surface)' }}>
                              <div className="muted">{questions[i] || `Вопрос ${i + 1}`}</div>
                              <div>{String(a || '—')}</div>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="muted" style={{ marginTop: 6 }}>{formatLocalTime(r.created_at)}</div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {stats && (
        <div className="glass-card">
          <div className="row-between" style={{ marginBottom: 14 }}>
            <h3>{t.stats}</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <select className="select" style={{ width: 'auto' }} value={statsMonth}
                onChange={e => { setStatsMonth(Number(e.target.value)); setStatsWeek(1) }}>
                {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
              </select>
              <select className="select" style={{ width: 'auto' }} value={statsYear}
                onChange={e => { setStatsYear(Number(e.target.value)); setStatsWeek(1) }}>
                {[2023, 2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </div>

          <div className="grid-3" style={{ marginBottom: 12 }}>
            <div className="glass-card">
              <div className="muted">Одобрено</div>
              <div style={{ fontSize: 28, fontWeight: 800 }}>{stats.approved_rate}%</div>
            </div>
            <div className="glass-card">
              <div className="muted">На рассмотрении</div>
              <div style={{ fontSize: 28, fontWeight: 800 }}>{stats.in_review_rate}%</div>
            </div>
            <div className="glass-card">
              <div className="muted">Отклонено</div>
              <div style={{ fontSize: 28, fontWeight: 800 }}>{stats.rejected_rate}%</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
            <div className="glass-card" style={{ minWidth: 220, textAlign: 'center' }}>
              <div className="muted">Всего отзывов</div>
              <div style={{ fontSize: 28, fontWeight: 800 }}>{stats.total_feedbacks}</div>
            </div>
          </div>

          <StatsChart
            data={stats.by_day}
            weekNumber={stats.week_number}
            weekRange={stats.week_range}
            totalWeeks={stats.total_weeks}
            onPrev={() => setStatsWeek(Math.max(1, statsWeek - 1))}
            onNext={() => setStatsWeek(Math.min(stats.total_weeks, statsWeek + 1))}
            onWeekChange={setStatsWeek}
          />
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className={`btn ${tab === 'feedbacks' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('feedbacks')}>{t.feedbacks}</button>
        {activeRole === 'admin' && (
          <>
            <button className={`btn ${tab === 'users' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('users')}>{t.users}</button>
            <button className={`btn ${tab === 'announcements' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('announcements')}>{t.announcements}</button>
            <button className={`btn ${tab === 'promo' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('promo')}>{t.promo}</button>
            <button className={`btn ${tab === 'siteFeedback' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('siteFeedback')}>{t.siteFeedback}</button>
            <button className={`btn ${tab === 'logs' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab('logs')}>{t.logs}</button>
          </>
        )}
      </div>

      {tab === 'feedbacks' && (
        <div className="glass-card">
          <div className="grid-3" style={{ marginBottom: 14 }}>
            <input className="input" placeholder={t.search} value={search}
              onChange={e => { setPage(1); setSearch(e.target.value) }} />
            <select className="select" value={statusFilter}
              onChange={e => { setPage(1); setStatusFilter(e.target.value) }}>
              <option value="all">{t.all}</option>
              <option value="new">{t.status_new}</option>
              <option value="in_review">{t.status_in_review}</option>
              <option value="approved">{t.status_approved}</option>
              <option value="rejected">{t.status_rejected}</option>
            </select>
            <select className="select" value={sortFilter}
              onChange={e => { setPage(1); setSortFilter(e.target.value) }}>
              <option value="newest">{t.newest}</option>
              <option value="oldest">{t.oldest}</option>
            </select>
          </div>

          {feedbacks.map(fb => (
            <div key={`${fb.source}-${fb.id}`} style={{ padding: 14, borderRadius: 14,
              border: '1px solid var(--border)', background: 'var(--surface-solid)', marginBottom: 10 }}>
              <div className="row-between">
                <div>
                  <strong>{fb.source === 'campaign' && fb.campaign_title ? fb.campaign_title : (fb.title || (fb.topics && fb.topics.length > 0 ? fb.topics.join(', ') : 'Отзыв'))}</strong>{' '}
                  <Stars rating={fb.rating} />{' '}
                  <span className="badge">ID: {fb.anonymous ? 'Анонимно' : fb.author_unique_id}</span>
                  {fb.source === 'campaign' && (
                    <span className="badge" style={{ marginLeft: 4 }}>По коду</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select className="select" style={{ width: 'auto' }} value={fb.status}
                    onChange={e => changeStatus(fb, e.target.value, fb.rejection_reason)}>
                    {fb.source === 'feedback' && <option value="new">{t.status_new}</option>}
                    <option value="in_review">{t.status_in_review}</option>
                    <option value="approved">{t.status_approved}</option>
                    <option value="rejected">{t.status_rejected}</option>
                  </select>
                  {activeRole === 'admin' && (
                    <button className="btn btn-danger" onClick={() => deleteItem(fb)}>{t.delete}</button>
                  )}
                </div>
              </div>

              {fb.source === 'campaign' && fb.user_title && (
                <div style={{ marginTop: 4, fontSize: 13 }}>
                  <span className="muted">Тема: </span>
                  <strong>{fb.user_title}</strong>
                </div>
              )}

              {fb.topics && fb.topics.length > 0 && fb.title && (
                <div style={{ marginTop: 4 }}>
                  {fb.topics.map(tp => <span key={tp} className="badge" style={{ marginRight: 4 }}>{tp}</span>)}
                </div>
              )}

              <p style={{ margin: '8px 0', fontSize: 14 }}>{fb.text}</p>

              {fb.media_url && (
                <img src={`${API_BASE}${fb.media_url}`} alt="media"
                  style={{ maxHeight: 160, borderRadius: 8 }} />
              )}

              {fb.status === 'rejected' && (
                <div style={{ marginTop: 6 }}>
                  <input
                    className="input"
                    placeholder="Причина отклонения"
                    defaultValue={fb.rejection_reason || ''}
                    onBlur={e => {
                      if (e.target.value.trim() && e.target.value !== fb.rejection_reason) {
                        changeStatus(fb, 'rejected', e.target.value)
                      }
                    }}
                  />
                  {fb.rejection_reason_edited && (
                    <span className="muted">Причина была отредактирована</span>
                  )}
                </div>
              )}

              <div className="muted" style={{ marginTop: 6 }}>{formatLocalTime(fb.created_at)} (МСК)</div>
            </div>
          ))}

          <div className="row-between" style={{ marginTop: 14 }}>
            <span className="muted">Всего отзывов: {fbTotal}</span>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>←</button>
              <span>{page}/{pages}</span>
              <button className="btn btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>→</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && activeRole === 'admin' && (
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input
            className="input"
            placeholder="Поиск по Уникальному ID"
            value={userSearch}
            onChange={e => { setUserPage(1); setUserSearch(e.target.value) }}
          />

          {users.map(u => {
            const dur = durationMap[u.id] || 'permanent'
            return (
              <div key={u.id} className="row-between"
                style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border)' }}>
                <div>
                  <strong>{u.unique_id}</strong> (@{u.login}) {u.name}
                  {u.is_protected_admin && <span className="badge" style={{ marginLeft: 8 }}>Protected</span>}
                  {u.is_blocked && (
                    <span className="badge role-moderator" style={{ marginLeft: 8 }}>
                      Заблокирован до {formatLocalTime(u.blocked_until)}
                    </span>
                  )}
                  {u.is_muted && (
                    <span className="badge" style={{ marginLeft: 8 }}>
                      Мут до {formatLocalTime(u.muted_until)}
                    </span>
                  )}
                </div>
                {!u.is_protected_admin && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <select className="select" style={{ width: 'auto' }} value={u.role}
                      onChange={e => updateUser(u.id, { role: e.target.value })}>
                      <option value="user">user</option>
                      <option value="feedback">feedback</option>
                      <option value="moderator">moderator</option>
                      <option value="admin">admin</option>
                    </select>
                    <select className="select" style={{ width: 'auto' }} value={dur}
                      onChange={e => setDurationMap({ ...durationMap, [u.id]: e.target.value })}>
                      <option value="permanent">Бессрочно</option>
                      <option value="5m">5 мин</option>
                      <option value="15m">15 мин</option>
                      <option value="1h">1 час</option>
                      <option value="1d">День</option>
                      <option value="1w">Неделя</option>
                      <option value="1m">Месяц</option>
                      <option value="1y">Год</option>
                    </select>
                    <button className="btn btn-secondary"
                      onClick={() => updateUser(u.id, { is_muted: !u.is_muted, mute_duration: dur })}>
                      {u.is_muted ? 'Снять мут' : t.mute}
                    </button>
                    <button className="btn btn-secondary"
                      onClick={() => updateUser(u.id, { is_blocked: !u.is_blocked, block_duration: dur })}>
                      {u.is_blocked ? 'Разблок.' : t.block}
                    </button>
                    <button className="btn btn-danger" onClick={() => deleteUser(u.id)}>{t.delete}</button>
                  </div>
                )}
              </div>
            )
          })}

          <div className="row-between">
            <span className="muted">Всего пользователей: {userTotal}</span>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button className="btn btn-secondary" disabled={userPage <= 1} onClick={() => setUserPage(userPage - 1)}>←</button>
              <span>{userPage}/{userPages}</span>
              <button className="btn btn-secondary" disabled={userPage >= userPages} onClick={() => setUserPage(userPage + 1)}>→</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'announcements' && activeRole === 'admin' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="glass-card">
            <h3>{editingAnnId ? 'Редактировать объявление' : 'Создать объявление'}</h3>
            <form onSubmit={submitAnnouncement} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input className="input" placeholder="Заголовок объявления" value={annTitle}
                onChange={e => setAnnTitle(e.target.value)} />
              {(annContentType === 'announcement' || annContentType === 'mixed') && (
                <textarea className="textarea" rows={3} placeholder="Текст объявления" value={annText}
                  onChange={e => setAnnText(e.target.value)} />
              )}

              <select className="select" value={annContentType}
                onChange={e => setAnnContentType(e.target.value)}>
                <option value="announcement">Только объявление</option>
                <option value="feedback">Только отзыв</option>
                <option value="poll">Только опрос</option>
                <option value="mixed">Объявление + отзыв/опрос</option>
              </select>

              {(annContentType === 'poll' || annContentType === 'mixed') && (
                <textarea className="textarea"
                  placeholder="Вопросы опроса (по одному в строке, до 25)"
                  value={annPollQuestions} onChange={e => setAnnPollQuestions(e.target.value)} />
              )}

              {(annContentType === 'feedback' || annContentType === 'mixed') && (
                <>
                  <textarea className="textarea"
                    placeholder="Темы отзыва (по одной в строке, до 10)"
                    value={annFeedbackTopics} onChange={e => setAnnFeedbackTopics(e.target.value)} />
                  <label>
                    <input type="checkbox" checked={annRatingRequired}
                      onChange={e => setAnnRatingRequired(e.target.checked)} /> Оценка обязательна
                  </label>
                </>
              )}

              {!editingAnnId && (
                <>
                  <div className="grid-3">
                    <input className="input" placeholder="ID Получателя(Пусто = Всем)"
                      value={annTarget} onChange={e => setAnnTarget(e.target.value)} />
                    <select className="select" value={annSchedule}
                      onChange={e => setAnnSchedule(e.target.value)}>
                      <option value="now">Отправить сейчас</option>
                      <option value="timer">Через таймер</option>
                      <option value="datetime">По дате</option>
                    </select>
                    <select className="select" value={annDuration}
                      onChange={e => setAnnDuration(e.target.value)}>
                      <option value="1h">1 час</option>
                      <option value="12h">12 часов</option>
                      <option value="1d">День</option>
                      <option value="1w">Неделя</option>
                      <option value="1m">Месяц</option>
                      <option value="1y">Год</option>
                    </select>
                  </div>

                  {annSchedule === 'timer' && (
                    <input className="input" type="number" min={1} max={60} value={annDelay}
                      onChange={e => setAnnDelay(e.target.value)} />
                  )}
                  {annSchedule === 'datetime' && (
                    <input className="input" type="datetime-local" value={annDatetime}
                      onChange={e => setAnnDatetime(e.target.value)} />
                  )}
                </>
              )}

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="btn btn-primary"
                  disabled={!annTitle.trim() || ((annContentType === 'announcement' || annContentType === 'mixed') && !annText.trim())}>
                  {editingAnnId ? t.save : t.send}
                </button>
                {editingAnnId && (
                  <button type="button" className="btn btn-secondary"
                    onClick={() => { setEditingAnnId(null); setAnnTitle(''); setAnnText(''); setAnnPollQuestions(''); setAnnFeedbackTopics('') }}>
                    {t.cancel}
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="glass-card">
            <div className="grid-3" style={{ marginBottom: 12 }}>
              <input className="input" placeholder={t.search} value={annSearch}
                onChange={e => { setAnnPage(1); setAnnSearch(e.target.value) }} />
              <select className="select" value={annSort} onChange={e => setAnnSort(e.target.value)}>
                <option value="newest">{t.newest}</option>
                <option value="oldest">{t.oldest}</option>
              </select>
              <select className="select" value={annStatus} onChange={e => setAnnStatus(e.target.value)}>
                <option value="all">Все</option>
                <option value="active">Действующие</option>
                <option value="expired">Завершённые</option>
                <option value="scheduled">Запланированные</option>
              </select>
            </div>

            {announcements.map(a => {
              const now = new Date()
              const start = new Date(a.starts_at)
              const end = new Date(a.expires_at)
              const isFuture = start > now
              const isExpired = end < now
              return (
                <div key={a.id} className="glass-card" style={{ marginBottom: 10 }}>
                  <div className="row-between">
                    <div>
                      <strong>{a.title}</strong> ({a.target_unique_id ? `ID: ${a.target_unique_id}` : 'Всем'}){' '}
                      <span className="badge">{a.content_type}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn btn-secondary" onClick={() => openAnswers(a)}>Ответы</button>
                      <button className="btn btn-secondary" onClick={() => openRepeat(a)}>Повторить</button>
                      <button className="btn btn-secondary" onClick={() => startEditAnnouncement(a)}>Редактировать</button>
                      <button className="btn btn-danger" onClick={() => deleteAnnouncement(a.id)}>{t.delete}</button>
                    </div>
                  </div>

                  <p style={{ margin: '6px 0' }}>{a.text}</p>

                  <div className="muted" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <span>{isFuture ? 'Запланировано' : 'Отправлено'}: {formatLocalTime(a.starts_at)}</span>
                    <span>•</span>
                    <span>Длительность: {formatDuration(a.starts_at, a.expires_at)}</span>
                    <span>•</span>
                    <span>{isExpired ? 'Завершено' : isFuture ? 'Ожидает отправки' : `Осталось: ${timeLeft(a.expires_at)}`}</span>
                  </div>
                </div>
              )
            })}

            <div className="row-between" style={{ marginTop: 8 }}>
              <span className="muted">Всего объявлений: {annTotal}</span>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <button className="btn btn-secondary" disabled={annPage <= 1} onClick={() => setAnnPage(annPage - 1)}>←</button>
                <span>{annPage}/{annPages}</span>
                <button className="btn btn-secondary" disabled={annPage >= annPages} onClick={() => setAnnPage(annPage + 1)}>→</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'promo' && activeRole === 'admin' && (
        <div className="glass-card">
          <h3>Промокоды</h3>
          <form onSubmit={submitPromo} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <input className="input" placeholder="Название" value={promoCode}
              onChange={e => setPromoCode(e.target.value)} />
            <input className="input" type="number" min={0} max={100} placeholder="%"
              value={promoDiscount}
              onChange={e => {
                const v = Number(e.target.value)
                setPromoDiscount(Math.max(0, Math.min(100, isNaN(v) ? 0 : v)))
              }} />
            <input className="input" type="datetime-local" value={promoUntil}
              onChange={e => setPromoUntil(e.target.value)} />
            <button className="btn btn-primary">{editingPromoId ? 'Сохранить' : 'Создать'}</button>
            {editingPromoId && (
              <button type="button" className="btn btn-secondary"
                onClick={() => { setEditingPromoId(null); setPromoCode(''); setPromoDiscount(0); setPromoUntil('') }}>
                Отмена
              </button>
            )}
          </form>
          {promoCodes.map(p => (
            <div key={p.id} className="glass-card" style={{ marginBottom: 6 }}>
              <div className="row-between">
                <div>
                  <strong>{p.code}</strong> · {p.discount_percent}% · до {p.valid_until ? formatLocalTime(p.valid_until) : 'бессрочно'} · {p.active ? 'активен' : 'выкл'}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-secondary" onClick={() => startEditPromo(p)}>Редактировать</button>
                  <button className="btn btn-danger" onClick={() => deletePromo(p.id)}>Удалить</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'siteFeedback' && activeRole === 'admin' && (
        <div className="glass-card">
          <h3>Отклики</h3>
          <input className="input" style={{ marginBottom: 12 }} placeholder={t.search}
            value={sfSearch} onChange={e => { setSfPage(1); setSfSearch(e.target.value) }} />
          {siteFeedbacks.map(f => (
            <div key={f.id} className="glass-card" style={{ marginBottom: 6 }}>
              <div className="row-between">
                <strong>{f.user_unique_id}</strong>
                <Stars rating={f.rating} />
              </div>
              <p>{f.text}</p>
            </div>
          ))}
          <div className="row-between">
            <span className="muted">Всего: {sfTotal}</span>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button className="btn btn-secondary" disabled={sfPage <= 1} onClick={() => setSfPage(sfPage - 1)}>←</button>
              <span>{sfPage}/{sfPages}</span>
              <button className="btn btn-secondary" disabled={sfPage >= sfPages} onClick={() => setSfPage(sfPage + 1)}>→</button>
            </div>
          </div>
        </div>
      )}

      {tab === 'logs' && activeRole === 'admin' && (
        <div className="glass-card">
          <input className="input" style={{ marginBottom: 12 }}
            placeholder="Поиск по логам(ID, Ключевые слова)"
            value={logSearch} onChange={e => setLogSearch(e.target.value)} />
          {logs.map(l => (
            <div key={l.id} style={{ fontSize: 13, borderBottom: '1px solid var(--border)',
              paddingBottom: 6, marginBottom: 6 }}>
              <strong>{l.actor_unique_id}</strong> — {l.action} ({l.details}) ·{' '}
              <span className="muted">{formatLocalTime(l.created_at)} (МСК)</span>
            </div>
          ))}
        </div>
      )}

      {answersAnn && (
        <div className="modal-backdrop" onClick={() => setAnswersAnn(null)}>
          <div className="glass-card modal-card" onClick={e => e.stopPropagation()}>
            <div className="row-between">
              <h3>Ответы: {answersAnn.title}</h3>
              <button className="btn btn-secondary" onClick={() => setAnswersAnn(null)}>Закрыть</button>
            </div>

            {(() => {
              const ct = answersAnn.content_type || 'announcement'
              const isFeedback = ct === 'feedback' || ct === 'mixed'
              const isPoll = ct === 'poll' || ct === 'mixed'
              const questions = (answersAnn.poll_data || []).map(q => questionText(q))
              return answers.map(r => {
                const ansList = Array.isArray(r.answers) ? r.answers : []
                return (
                  <div key={r.id} className="glass-card" style={{ marginBottom: 8 }}>
                    {isFeedback && (
                      <div>
                        {r.topics && r.topics.length > 0 ? (
                          <div>
                            <strong>Темы:</strong>{' '}
                            {r.topics.map(tp => <span key={tp} className="badge" style={{ marginRight: 4 }}>{tp}</span>)}
                          </div>
                        ) : r.title ? (
                          <div><strong>Тема:</strong> {r.title}</div>
                        ) : null}
                        {r.rating != null && (
                          <div><strong>Оценка:</strong> <Stars rating={r.rating} /></div>
                        )}
                        {r.text && <p style={{ margin: '6px 0' }}>{r.text}</p>}
                      </div>
                    )}
                    {isPoll && ansList.length > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <strong>Ответы на опрос:</strong>
                        {ansList.map((a, i) => (
                          <div key={i} style={{ marginTop: 4, padding: 8, borderRadius: 8, background: 'var(--surface)' }}>
                            <div className="muted">{questions[i] || `Вопрос ${i + 1}`}</div>
                            <div>{String(a || '—')}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="muted" style={{ marginTop: 6 }}>{formatLocalTime(r.created_at)}</div>
                  </div>
                )
              })
            })()}

            <div className="row-between">
              <span className="muted">Всего ответов: {ansTotal}</span>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <button className="btn btn-secondary" disabled={ansPage <= 1} onClick={() => loadAnswersPage(ansPage - 1)}>←</button>
                <span>{ansPage}/{ansPages}</span>
                <button className="btn btn-secondary" disabled={ansPage >= ansPages} onClick={() => loadAnswersPage(ansPage + 1)}>→</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {repeatAnn && (
        <div className="modal-backdrop" onClick={() => setRepeatAnn(null)}>
          <div className="glass-card modal-card" onClick={e => e.stopPropagation()}>
            <div className="row-between" style={{ marginBottom: 12 }}>
              <h3>Повторить объявление</h3>
              <button className="btn btn-secondary" onClick={() => setRepeatAnn(null)}>Закрыть</button>
            </div>
            <form onSubmit={submitRepeat} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input className="input" placeholder="Заголовок" value={repeatTitle}
                onChange={e => setRepeatTitle(e.target.value)} />
              <textarea className="textarea" rows={3} placeholder="Текст" value={repeatText}
                onChange={e => setRepeatText(e.target.value)} />
              <input className="input" placeholder="ID Получателя(Пусто = Всем)" value={repeatTarget}
                onChange={e => setRepeatTarget(e.target.value)} />
              <select className="select" value={repeatMode} onChange={e => setRepeatMode(e.target.value)}>
                <option value="now">Отправить сейчас</option>
                <option value="timer">Через таймер</option>
                <option value="datetime">По дате и времени</option>
              </select>
              {repeatMode === 'timer' && (
                <input className="input" type="number" min={1} max={60} value={repeatDelay}
                  onChange={e => setRepeatDelay(e.target.value)} />
              )}
              {repeatMode === 'datetime' && (
                <input className="input" type="datetime-local" value={repeatDatetime}
                  onChange={e => setRepeatDatetime(e.target.value)} />
              )}
              <select className="select" value={repeatDuration}
                onChange={e => setRepeatDuration(e.target.value)}>
                <option value="1h">Длительность: 1 час</option>
                <option value="12h">Длительность: 12 часов</option>
                <option value="1d">Длительность: День</option>
                <option value="1w">Длительность: Неделя</option>
                <option value="1m">Длительность: Месяц</option>
                <option value="1y">Длительность: Год</option>
              </select>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="submit" className="btn btn-primary"
                  disabled={!repeatTitle.trim() || !repeatText.trim()}>Повторить</button>
                <button type="button" className="btn btn-secondary"
                  onClick={() => setRepeatAnn(null)}>Отмена</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}