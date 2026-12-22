import React, { useEffect, useRef, useState } from 'react'
import api, { API_BASE } from '../api'
import { useApp } from '../context/AppContext'

function EyeButton({ show, onClick }) {
  return (
    <button type="button" className="eye-btn" onClick={onClick}>
      <img
        src={show ? '/images/close.png' : '/images/eye.png'}
        alt="toggle password"
        className="icon-img"
      />
    </button>
  )
}

export default function SettingsPage() {
  const { user, setUser, theme, setTheme, lang, setLang, t, showToast, askConfirm, logout } = useApp()
  const [login, setLogin] = useState(user?.login || '')
  const [name, setName] = useState(user?.name || '')
  const [email, setEmail] = useState(user?.email || '')
  const [phone, setPhone] = useState(user?.phone || '')
  const [emailPrompt, setEmailPrompt] = useState(false)
  const [phonePrompt, setPhonePrompt] = useState(false)
  const [emailTimer, setEmailTimer] = useState(0)
  const [phoneTimer, setPhoneTimer] = useState(0)

  const [oldPassword, setOldPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showOld, setShowOld] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConf, setShowConf] = useState(false)

  const avatarInputRef = useRef(null)
  const hasMultipleRoles = (user?.available_roles?.length || 0) > 1

  useEffect(() => {
    if (emailTimer <= 0) return
    const id = setInterval(() => setEmailTimer((v) => v - 1), 1000)
    return () => clearInterval(id)
  }, [emailTimer])

  useEffect(() => {
    if (phoneTimer <= 0) return
    const id = setInterval(() => setPhoneTimer((v) => v - 1), 1000)
    return () => clearInterval(id)
  }, [phoneTimer])

  const hasUnconfirmedContact =
    email !== (user?.email || '') || phone !== (user?.phone || '')

  const saveProfile = async (e) => {
    e.preventDefault()
    if (hasUnconfirmedContact) {
      showToast('Подтвердите изменённую почту или номер телефона')
      return
    }
    if (password && !oldPassword.trim()) {
      showToast('Требуется ввести старый пароль')
      return
    }
    try {
      const payload = { login, name }
      if (password) {
        payload.old_password = oldPassword
        payload.password = password
        payload.confirm_password = confirmPassword
      }
      const res = await api.put('/api/profile', payload)
      setUser(res.data)
      setOldPassword('')
      setPassword('')
      setConfirmPassword('')
      showToast('Профиль обновлён')
    } catch (err) {
      showToast(err.response?.data?.detail || 'Ошибка')
    }
  }

  const confirmContactSave = async (field) => {
    try {
      const payload = field === 'email' ? { email } : { phone }
      const res = await api.put('/api/profile', payload)
      setUser(res.data)
      setEmail(res.data.email || '')
      setPhone(res.data.phone || '')
      if (field === 'email') setEmailPrompt(false)
      if (field === 'phone') setPhonePrompt(false)
      showToast('Данные сохранены')
    } catch (err) {
      showToast(err.response?.data?.detail || 'Ошибка')
    }
  }

  const updatePref = async (patch) => {
    try {
      const res = await api.put('/api/settings', patch)
      setUser(res.data)
      if (patch.theme) setTheme(patch.theme)
      if (patch.language) setLang(patch.language)
      showToast('Настройки сохранены')
    } catch {}
  }

  const uploadAvatar = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    const fd = new FormData()
    fd.append('file', file)
    try {
      const res = await api.post('/api/profile/avatar', fd)
      setUser(res.data)
      if (avatarInputRef.current) avatarInputRef.current.value = ''
      showToast('Фото обновлено')
    } catch {
      showToast('Ошибка загрузки фото')
    }
  }

  const deleteAvatar = async () => {
    const res = await api.delete('/api/profile/avatar')
    setUser(res.data)
    showToast('Фото удалено')
  }

  const deleteAccount = () => {
    askConfirm('Вы уверены, что хотите удалить профиль навсегда?', async () => {
      try {
        await api.delete('/api/profile')
        logout()
      } catch (err) {
        showToast(err.response?.data?.detail || 'Нельзя удалить')
      }
    })
  }

  return (
    <>
      <div className="grid-2">
        <div className="glass-card">
          <h3 style={{ marginBottom: 14 }}>{t.profile}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
            {user?.avatar_url ? (
              <img
                src={`${API_BASE}${user.avatar_url}`}
                alt="ava"
                style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--border)' }} />
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <input ref={avatarInputRef} type="file" accept="image/*" onChange={uploadAvatar} />
              {user?.avatar_url && (
                <button className="btn btn-secondary" onClick={deleteAvatar}>
                  {t.delete} фото
                </button>
              )}
            </div>
          </div>

          <form onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              className="input"
              maxLength={35}
              placeholder="Логин (до 35 символов)"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
            />
            <input
              className="input"
              maxLength={35}
              placeholder="Имя (до 35 символов)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />

            <div>
              <input
                className="input"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    setEmailPrompt(true)
                  }
                }}
              />
              {emailPrompt && (
                <div
                  style={{
                    marginTop: 6,
                    padding: 10,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-solid)'
                  }}
                >
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                    Требует подтверждения почты. Для подтверждения будет отправлено письмо на почту.
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ flex: 1, padding: '6px 8px', fontSize: 12 }}
                      onClick={() => confirmContactSave('email')}
                    >
                      {t.confirm}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ flex: 1, padding: '6px 8px', fontSize: 12 }}
                      onClick={() => {
                        setEmail(user?.email || '')
                        setEmailPrompt(false)
                      }}
                    >
                      {t.cancel}
                    </button>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: '100%', padding: '6px 8px', fontSize: 12 }}
                        disabled={emailTimer > 0}
                        onClick={() => {
                          showToast('Письмо отправлено')
                          setEmailTimer(60)
                        }}
                      >
                        Отправить письмо
                      </button>
                      {emailTimer > 0 && (
                        <span style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                          Отправить повторно через {emailTimer} сек
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <input
                className="input"
                placeholder="Телефон"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    setPhonePrompt(true)
                  }
                }}
              />
              {phonePrompt && (
                <div
                  style={{
                    marginTop: 6,
                    padding: 10,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--surface-solid)'
                  }}
                >
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                    Требует подтверждения номера. Для подтверждения будет отправлено СМС.
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ flex: 1, padding: '6px 8px', fontSize: 12 }}
                      onClick={() => confirmContactSave('phone')}
                    >
                      {t.confirm}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ flex: 1, padding: '6px 8px', fontSize: 12 }}
                      onClick={() => {
                        setPhone(user?.phone || '')
                        setPhonePrompt(false)
                      }}
                    >
                      {t.cancel}
                    </button>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: '100%', padding: '6px 8px', fontSize: 12 }}
                        disabled={phoneTimer > 0}
                        onClick={() => {
                          showToast('СМС отправлено')
                          setPhoneTimer(60)
                        }}
                      >
                        Отправить СМС
                      </button>
                      {phoneTimer > 0 && (
                        <span style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                          Отправить повторно через {phoneTimer} сек
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="password-field">
              <input
                className="input"
                type={showOld ? 'text' : 'password'}
                placeholder="Старый пароль"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
              />
              <EyeButton show={showOld} onClick={() => setShowOld(!showOld)} />
            </div>

            <div className="password-field">
              <input
                className="input"
                type={showNew ? 'text' : 'password'}
                placeholder="Новый пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <EyeButton show={showNew} onClick={() => setShowNew(!showNew)} />
            </div>

            <div className="password-field">
              <input
                className="input"
                type={showConf ? 'text' : 'password'}
                placeholder="Подтверждение Нового пароля"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <EyeButton show={showConf} onClick={() => setShowConf(!showConf)} />
            </div>

            <button type="submit" className="btn btn-primary" disabled={hasUnconfirmedContact}>
              {t.save}
            </button>
          </form>

          {!user?.is_protected_admin && (
            <button
              className="btn btn-danger"
              style={{ marginTop: 16, width: '100%' }}
              onClick={deleteAccount}
            >
              {t.deleteProfile}
            </button>
          )}
        </div>

        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3>{t.settings}</h3>

          <div>
            <label style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>{t.theme}</label>
            <select className="select" value={theme} onChange={(e) => updatePref({ theme: e.target.value })}>
              <option value="light">{t.light}</option>
              <option value="dark">{t.dark}</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>{t.language}</label>
            <select className="select" value={lang} onChange={(e) => updatePref({ language: e.target.value })}>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </div>

          {hasMultipleRoles && (
            <div>
              <label style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>{t.roleMode}</label>
              <select
                className="select"
                value={user?.role_pref_mode || 'highest'}
                onChange={(e) => updatePref({ role_pref_mode: e.target.value })}
              >
                <option value="highest">{t.highestRole}</option>
                <option value="last">{t.lastRole}</option>
              </select>
            </div>
          )}

          <div>
            <label style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>{t.notifSettings}</label>
            <select
              className="select"
              value={user?.notification_level || 'all'}
              onChange={(e) => updatePref({ notification_level: e.target.value })}
            >
              <option value="off">{t.notifOff}</option>
              <option value="personal">{t.notifPersonal}</option>
              <option value="all">{t.notifAll}</option>
            </select>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', opacity: 0.5 }}>
            <span>{t.emailNotif}</span>
            <input type="checkbox" disabled />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', opacity: 0.5 }}>
            <span>{t.phoneNotif}</span>
            <input type="checkbox" disabled />
          </label>
        </div>
      </div>

      <div style={{ textAlign: 'center', marginTop: 8, opacity: 0.5, fontSize: 13, color: 'var(--text)' }}>
        <div>Разработчик: BPI2303</div>
        <div>Версия: 1.0.0</div>
      </div>
    </>
  )
}