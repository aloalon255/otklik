import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../api'
import { useApp } from '../context/AppContext'

export default function AuthPage() {
  const { t, theme, setTheme, lang, setLang, completeAuth, showToast } = useApp()
  const navigate = useNavigate()
  const [mode, setMode] = useState('login')
  const [contact, setContact] = useState('')
  const [contactConfirmed, setContactConfirmed] = useState(false)
  const [contactPrompt, setContactPrompt] = useState(false)
  const [resendTimer, setResendTimer] = useState(0)
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [showConfirmPass, setShowConfirmPass] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (resendTimer <= 0) return; const id = setInterval(() => setResendTimer(v => v - 1), 1000); return () => clearInterval(id) }, [resendTimer])
  const isEmail = contact.includes('@')
  const isLoginDisabled = !contact.trim() || !password.trim()
  const isRegDisabled = !contact.trim() || !contactConfirmed || !login.trim() || !password.trim() || !confirmPassword.trim()
  const handleContactKeyDown = (e) => { if (mode === 'register' && e.key === 'Enter') { e.preventDefault(); if (contact.trim()) setContactPrompt(true) } }
  const handleSendCode = () => { showToast(isEmail ? 'Письмо отправлено' : 'СМС отправлено'); setResendTimer(60) }
  const handleSubmit = async (e) => {
    e.preventDefault(); setError('')
    try {
      if (mode === 'login') { const res = await api.post('/api/auth/login', { identifier: contact, password }); navigate('/', { replace: true }); completeAuth(res.data.token, res.data.user) }
      else { if (!contactConfirmed) { setError('Необходимо подтвердить почту или номер телефона'); return } const res = await api.post('/api/auth/register', { contact, login, password, confirm_password: confirmPassword }); navigate('/', { replace: true }); completeAuth(res.data.token, res.data.user) }
    } catch (err) { setError(err.response?.data?.detail || 'Ошибка запроса') }
  }
  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginBottom: 8 }}>
          <button className="btn btn-secondary" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}><img src={theme === 'light' ? '/images/moon.png' : '/images/sun.png'} alt="theme" className="icon-img" /></button>
          <button className="btn btn-secondary" onClick={() => setLang(lang === 'ru' ? 'en' : 'ru')}>{lang.toUpperCase()}</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 18 }}>
          <button className="logo-btn" style={{ flexDirection: 'column', gap: 8 }} onClick={() => window.location.reload()}>
            <img src="/logo.png" alt="logo" style={{ height: 312, width: 'auto', borderRadius: 14, objectFit: 'contain' }} />
            <span style={{ fontWeight: 800, fontSize: 24 }}>{t.appName}</span>
          </button>
          <p style={{ color: 'var(--text-muted)', marginTop: 4, fontSize: 13 }}>{t.slogan}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}`} style={{ flex: 1 }} onClick={() => { setMode('login'); setError(''); setContactPrompt(false) }}>{t.login}</button>
          <button className={`btn ${mode === 'register' ? 'btn-primary' : 'btn-secondary'}`} style={{ flex: 1 }} onClick={() => { setMode('register'); setError(''); setContactPrompt(false) }}>{t.register}</button>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <input className="input" placeholder={mode === 'login' ? t.identifierPlaceholder : t.contactPlaceholder} value={contact} onChange={(e) => { setContact(e.target.value); setContactConfirmed(false) }} onKeyDown={handleContactKeyDown} />
            {mode === 'register' && contactPrompt && (
              <div style={{ marginTop: 8, padding: 10, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface-solid)' }}>
                <div className="muted" style={{ marginBottom: 8 }}>{isEmail ? 'Требует подтверждения почты.' : 'Требует подтверждения номера.'}</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={() => { setContactConfirmed(true); setContactPrompt(false) }}>{t.confirm}</button>
                  <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => { setContact(''); setContactConfirmed(false); setContactPrompt(false) }}>{t.cancel}</button>
                  <button type="button" className="btn btn-secondary" style={{ flex: 1 }} disabled={resendTimer > 0} onClick={handleSendCode}>{isEmail ? 'Отправить письмо' : 'Отправить СМС'}</button>
                </div>
              </div>
            )}
            {mode === 'register' && contactConfirmed && <div style={{ fontSize: 12, color: 'var(--success)', marginTop: 4 }}>✓ {contact}</div>}
          </div>
          {mode === 'register' && <input className="input" maxLength={35} placeholder={t.loginPlaceholder} value={login} onChange={(e) => setLogin(e.target.value)} />}
          <div className="password-field">
            <input className="input" type={showPass ? 'text' : 'password'} placeholder={t.passwordPlaceholder} value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" className="eye-btn" onClick={() => setShowPass(!showPass)}><img src={showPass ? '/images/close.png' : '/images/eye.png'} alt="eye" className="icon-img" /></button>
          </div>
          {mode === 'register' && (
            <div className="password-field">
              <input className="input" type={showConfirmPass ? 'text' : 'password'} placeholder={t.confirmPasswordPlaceholder} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              <button type="button" className="eye-btn" onClick={() => setShowConfirmPass(!showConfirmPass)}><img src={showConfirmPass ? '/images/close.png' : '/images/eye.png'} alt="eye" className="icon-img" /></button>
            </div>
          )}
          {error && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</div>}
          <button type="submit" className="btn btn-primary" disabled={mode === 'login' ? isLoginDisabled : isRegDisabled}>{mode === 'login' ? t.submitLogin : t.submitRegister}</button>
        </form>
      </div>
    </div>
  )
}