import React, { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import api, { API_BASE } from '../api'

export default function Layout({ children }) {
  const { user, activeRole, switchRole, t, lang, askConfirm, logout, setActiveAnnouncement } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifs, setNotifs] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const hasMultipleRoles = (user?.available_roles?.length || 0) > 1
  const canManage = activeRole === 'moderator' || activeRole === 'admin' || activeRole === 'feedback'
  const canModerate = activeRole === 'moderator' || activeRole === 'admin'

  const fetchNotifs = async () => {
    try { const res = await api.get('/api/notifications'); setNotifs(res.data.items || []); setUnreadCount(res.data.unread_count || 0) } catch {}
  }
  useEffect(() => { fetchNotifs(); const interval = setInterval(fetchNotifs, 20000); return () => clearInterval(interval) }, [])
  const toggleNotifs = async () => {
    const next = !notifOpen; setNotifOpen(next)
    if (next) { await fetchNotifs(); if (unreadCount > 0) { try { await api.post('/api/notifications/read'); setUnreadCount(0) } catch {} } }
  }
  const clearNotifs = async () => { try { await api.delete('/api/notifications'); setNotifs([]); setUnreadCount(0) } catch {} }
  const openFromNotif = async (n) => {
    if (!n.announcement_id) return
    try { const res = await api.get(`/api/announcements/${n.announcement_id}`); setActiveAnnouncement(res.data); setNotifOpen(false) } catch {}
  }
  const goTo = (path) => { navigate(path); setMenuOpen(false) }

  return (
    <div className="app-shell">
      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar-drawer ${menuOpen ? 'open' : ''}`}>
        <button className="logo-btn" onClick={() => window.location.reload()}>
          <img src="/logo.png" alt="logo" className="logo-img" />
          <span style={{ fontWeight: 800, fontSize: 18 }}>{t.appName}</span>
        </button>
        <button className={`btn ${location.pathname === '/' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => goTo('/')}>{t.home}</button>
        <button className={`btn ${location.pathname === '/shop' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => goTo('/shop')}>{t.shop}</button>
        {canManage && <button className={`btn ${location.pathname === '/manage' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => goTo('/manage')}>{t.manage}</button>}
        {canModerate && <button className={`btn ${location.pathname === '/appeals' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => goTo('/appeals')}>{t.appeals}</button>}
        <button className={`btn ${location.pathname === '/settings' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => goTo('/settings')}>{t.settings}</button>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className={`btn ${location.pathname === '/support' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => goTo('/support')}>{t.support}</button>
          <button className="btn btn-secondary" style={{ width: '100%' }} onClick={() => { setMenuOpen(false); askConfirm(`${t.logout}?`, logout) }}>{t.logout}</button>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button className="logo-btn" onClick={() => window.location.reload()}>
              <img src="/logo.png" alt="logo" className="logo-img" />
              <span style={{ fontWeight: 800, fontSize: 18 }}>{t.appName}</span>
            </button>
            <button className={`burger-btn ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen(!menuOpen)}>
              <span className="burger-line" /><span className="burger-line" /><span className="burger-line" />
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative' }}>
            {user?.avatar_url && <img src={`${API_BASE}${user.avatar_url}`} alt="avatar" style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover' }} />}
            <span style={{ fontWeight: 600 }}>{user?.name || user?.login}</span>
            {hasMultipleRoles && <span className={`badge role-${activeRole}`}>{activeRole}</span>}
            {hasMultipleRoles && (
              <select className="select" style={{ width: 'auto' }} value={activeRole} onChange={(e) => switchRole(e.target.value)}>
                {user.available_roles.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            )}
            <button className="btn btn-secondary" style={{ position: 'relative', padding: '8px 12px' }} onClick={toggleNotifs}>
              <img src="/images/bell.png" alt="bell" className="icon-img" />
              {unreadCount > 0 && <span style={{ position: 'absolute', top: 4, left: 6, width: 9, height: 9, borderRadius: '50%', background: '#ef4444' }} />}
            </button>
            {notifOpen && (
              <div className="glass-card" style={{ position: 'absolute', top: 48, right: 0, width: 310, maxHeight: 340, overflowY: 'auto', zIndex: 1000 }}>
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <h4>{t.notifications}</h4>
                  <button className="btn btn-secondary" style={{ padding: '4px 8px' }} onClick={clearNotifs}><img src="/images/trash.png" alt="trash" className="icon-img" /></button>
                </div>
                {notifs.length === 0 ? <p className="muted">{t.noNotifications}</p> :
                  notifs.map((n) => (
                    <div key={n.id} onClick={() => openFromNotif(n)} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 13, cursor: n.announcement_id ? 'pointer' : 'default' }}>
                      <div>{lang === 'en' ? n.message_en : n.message_ru}</div>
                      <div className="muted" style={{ marginTop: 4 }}>{n.created_at?.slice(0, 16).replace('T', ' ')}</div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  )
}