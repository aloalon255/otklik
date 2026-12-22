import React from 'react'

export default function StatsChart({ data, weekNumber = 1, weekRange = '', totalWeeks = 1, onPrev, onNext, onWeekChange }) {
  if (!data || data.length === 0) return null
  const maxVal = Math.max(...data.map(d => d.count), 1)
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Moscow' })
  const formatDate = (dateStr) => {
    const d = new Date(dateStr + 'T12:00:00')
    const dayName = d.toLocaleDateString('ru-RU', { weekday: 'short' })
    const dateNum = d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
    return { dayName: dayName.charAt(0).toUpperCase() + dayName.slice(1), dateNum }
  }
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginBottom: 8 }}>
        <button className="btn btn-secondary" onClick={onPrev} disabled={weekNumber <= 1}>←</button>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 700 }}>{weekNumber} Неделя</div>
          <div className="muted">{weekRange}</div>
        </div>
        <button className="btn btn-secondary" onClick={onNext} disabled={weekNumber >= totalWeeks}>→</button>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, height: 150, paddingTop: 16 }}>
        {data.map((d) => {
          const heightPct = Math.round((d.count / maxVal) * 100)
          const { dayName, dateNum } = formatDate(d.date)
          const isToday = d.date === todayStr
          return (
            <div key={d.date} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: isToday ? 800 : 600, color: isToday ? 'var(--accent)' : 'var(--text)' }}>{d.count}</span>
              <div style={{ width: '100%', maxWidth: 42, height: `${Math.max(heightPct, 6)}px`, background: isToday ? 'var(--accent)' : 'var(--surface-solid)', border: isToday ? '2px solid var(--accent)' : '1px solid var(--border)', borderBottom: 'none', borderRadius: '8px 8px 0 0' }} />
              <span style={{ fontSize: 11, color: isToday ? 'var(--accent)' : 'var(--text-muted)', fontWeight: isToday ? 700 : 400, textAlign: 'center', lineHeight: 1.2 }}>{dayName}<br/>{dateNum}</span>
            </div>
          )
        })}
      </div>
      <input type="range" min={1} max={totalWeeks} value={weekNumber} onChange={(e) => onWeekChange(Number(e.target.value))} style={{ width: '100%', marginTop: 10 }} />
    </div>
  )
}