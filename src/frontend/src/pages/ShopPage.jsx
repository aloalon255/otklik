import React, { useEffect, useState } from 'react'
import api from '../api'
import { useApp } from '../context/AppContext'

const TARIFF_COLORS = {
  month: { bg: 'rgba(239,68,68,0.85)', border: '#ef4444' },
  halfyear: { bg: 'rgba(234,179,8,0.85)', border: '#eab308' },
  year: { bg: 'rgba(139,92,246,0.85)', border: '#8b5cf6' },
}

export default function ShopPage() {
  const { t, showToast, setUser } = useApp()
  const [tariffs, setTariffs] = useState([])
  const [selected, setSelected] = useState(null)
  const [promo, setPromo] = useState('')
  const [calc, setCalc] = useState({ price: 0, discount: 0, total: 0, promo_applied: false })
  const [paid, setPaid] = useState(false)

  useEffect(() => { api.get('/api/shop/tariffs').then(r => setTariffs(r.data.items)).catch(() => {}) }, [])

  useEffect(() => {
    if (!selected) return
    let active = true
    api.get('/api/shop/validate-promo', { params: { code: promo || '', tariff: selected.code } })
      .then(r => { if (active) setCalc(r.data) })
      .catch(() => { if (active) setCalc({ price: selected.price, discount: 0, total: selected.price, promo_applied: false }) })
    return () => { active = false }
  }, [selected, promo])

  const choose = (tf) => {
    setSelected(tf); setPromo(''); setPaid(false)
    setCalc({ price: tf.price, discount: 0, total: tf.price, promo_applied: false })
  }

  const pay = async () => {
    if (!selected) return
    try {
      const res = await api.post('/api/shop/purchase', { tariff: selected.code, promo_code: promo || null })
      setUser(res.data.user); setPaid(true)
      showToast('Оплата прошла, роль Партнера выдана')
    } catch (e) { showToast(e.response?.data?.detail || 'Ошибка') }
  }

  return (
    <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h3>Тарифы</h3>
      <div className="grid-3">
        {tariffs.map(tf => {
          const col = TARIFF_COLORS[tf.code] || { bg: 'var(--surface-solid)', border: 'var(--border)' }
          const active = selected?.code === tf.code
          return (
            <div key={tf.code} onClick={() => choose(tf)} style={{
              cursor: 'pointer', padding: 16, borderRadius: 16, border: `2px solid ${col.border}`,
              background: active ? col.bg : 'transparent', color: active ? '#fff' : 'var(--text)',
              transition: 'all 0.2s'
            }}>
              <strong>{tf.label}</strong>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{tf.price} ₽</div>
              <div style={{ fontSize: 12, opacity: 0.8 }}>{tf.days} дней</div>
            </div>
          )
        })}
      </div>
      {selected && (
        <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>Тариф: <strong>{selected.label}</strong></div>
          <input className="input" placeholder="Промокод" value={promo} onChange={e => setPromo(e.target.value)} />
          <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div>Цена: <strong>{calc.price} ₽</strong></div>
            {calc.discount > 0 && (
              <div style={{ color: 'var(--success)' }}>
                Скидка {calc.discount}%: −{calc.price - calc.total} ₽
              </div>
            )}
            <div style={{ fontSize: 20, fontWeight: 800 }}>К оплате: {calc.total} ₽</div>
          </div>
          <button className="btn btn-primary" style={{ marginTop: 4 }} onClick={pay}>Оплатить</button>
          {paid && <div style={{ color: 'var(--success)' }}>Оплачено! Роль Партнера активирована.</div>}
        </div>
      )}
    </div>
  )
}