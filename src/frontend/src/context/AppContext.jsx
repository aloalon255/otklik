import React, { createContext, useContext, useEffect, useState } from 'react'
import api from '../api'
import { translations } from '../i18n'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [theme, setThemeState] = useState(() => localStorage.getItem('otklik_theme') || 'dark')
  const [lang, setLangState] = useState(() => localStorage.getItem('otklik_lang') || 'ru')
  const [activeRole, setActiveRole] = useState(() => sessionStorage.getItem('otklik_session_role') || 'user')
  const [toast, setToast] = useState('')
  const [confirmState, setConfirmState] = useState(null)
  const [activeAnnouncement, setActiveAnnouncement] = useState(null)

  const t = translations[lang] || translations.ru

  const setTheme = (val) => {
    setThemeState(val)
    document.documentElement.setAttribute('data-theme', val)
    localStorage.setItem('otklik_theme', val)
  }

  const setLang = (val) => {
    setLangState(val)
    localStorage.setItem('otklik_lang', val)
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const askConfirm = (message, onConfirm) => {
    setConfirmState({ message, onConfirm })
  }

  const checkAnnouncements = async () => {
    try {
      const res = await api.get('/api/announcements/active')
      if (res.data && res.data.length > 0) {
        setActiveAnnouncement(res.data[0])
      }
    } catch {}
  }

  const loadUser = async () => {
    const token = localStorage.getItem('otklik_token')
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const res = await api.get('/api/auth/me')
      const u = res.data
      setUser(u)
      if (u.theme) setTheme(u.theme)
      if (u.language) setLang(u.language)

      const savedSessionRole = sessionStorage.getItem('otklik_session_role')
      if (savedSessionRole && u.available_roles.includes(savedSessionRole)) {
        setActiveRole(savedSessionRole)
      } else {
        const chosen = u.role_pref_mode === 'highest' ? u.role : (u.last_selected_role || u.role)
        const finalRole = u.available_roles.includes(chosen) ? chosen : u.role
        setActiveRole(finalRole)
        sessionStorage.setItem('otklik_session_role', finalRole)
      }
      checkAnnouncements()
    } catch {
      localStorage.removeItem('otklik_token')
      sessionStorage.removeItem('otklik_session_role')
      setUser(null)
    } finally {
      setTimeout(() => setLoading(false), 600)
    }
  }

  useEffect(() => {
    loadUser()
  }, [])

  const completeAuth = (token, u) => {
    setLoading(true)
    localStorage.setItem('otklik_token', token)
    const chosen = u.role_pref_mode === 'highest' ? u.role : (u.last_selected_role || u.role)
    const finalRole = u.available_roles.includes(chosen) ? chosen : u.role
    sessionStorage.setItem('otklik_session_role', finalRole)
    setActiveRole(finalRole)
    if (u.theme) setTheme(u.theme)
    if (u.language) setLang(u.language)
    setUser(u)
    setTimeout(() => {
      setLoading(false)
      checkAnnouncements()
    }, 650)
  }

  const switchRole = async (newRole) => {
    setActiveRole(newRole)
    sessionStorage.setItem('otklik_session_role', newRole)
    try {
      const res = await api.put('/api/settings', { last_selected_role: newRole })
      setUser(res.data)
      showToast(`${t.role}: ${newRole}`)
    } catch {}
  }

  const logout = () => {
    setLoading(true)
    localStorage.removeItem('otklik_token')
    sessionStorage.removeItem('otklik_session_role')
    setActiveAnnouncement(null)
    setUser(null)
    setTimeout(() => setLoading(false), 650)
  }

  return (
    <AppContext.Provider value={{
      user, setUser, loading, setLoading, theme, setTheme, lang, setLang,
      activeRole, switchRole, t, toast, showToast,
      confirmState, setConfirmState, askConfirm, logout, loadUser,
      completeAuth, activeAnnouncement, setActiveAnnouncement
    }}>
      {children}
    </AppContext.Provider>
  )
}

export const useApp = () => useContext(AppContext)