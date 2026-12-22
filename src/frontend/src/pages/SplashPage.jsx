import React from 'react'
import { useApp } from '../context/AppContext'

export default function SplashPage() {
  const { t } = useApp()
  return (
    <div className="splash-screen">
      <img src="/logo.png" alt="logo" style={{ height: 64, borderRadius: 12 }} />
      <h1>{t.appName}</h1>
      <p style={{ color: 'var(--text-muted)' }}>{t.slogan}</p>
      <div className="spinner" />
    </div>
  )
}