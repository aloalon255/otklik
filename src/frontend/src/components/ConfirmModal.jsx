import React from 'react'
import { useApp } from '../context/AppContext'

export default function ConfirmModal() {
  const { confirmState, setConfirmState, t } = useApp()
  if (!confirmState) return null

  return (
    <div className="modal-backdrop">
      <div className="glass-card" style={{ maxWidth: 400, width: '100%', textAlign: 'center' }}>
        <p style={{ marginBottom: 20, fontWeight: 500 }}>{confirmState.message}</p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
          <button className="btn btn-secondary" onClick={() => setConfirmState(null)}>
            {t.cancel}
          </button>
          <button
            className="btn btn-danger"
            onClick={() => {
              const fn = confirmState.onConfirm
              setConfirmState(null)
              fn()
            }}
          >
            {t.confirm}
          </button>
        </div>
      </div>
    </div>
  )
}