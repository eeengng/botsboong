// Health Connect cardio import sheet & compact telemetry display strip for Workout / History.
import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fetchHcCardioSessions, hcSessionLabel, linkedHcSessionIds } from '../lib/cardio-hc.ts'
import { Button } from './ui.jsx'

const ZONE_COLORS = ['#64748b', '#22c55e', '#3b82f6', '#f59e0b', '#ef4444']

export function CardioTelemetryStrip({ set }) {
  if (!set) return null
  const hasAny = set.hrAvg || set.hrMax || set.cadence || set.kcal || set.speedMax
  if (!hasAny) return null
  const zones = Array.isArray(set.hrZones) && set.hrZones.length === 5 ? set.hrZones : null
  return (
    <div style={{ marginTop: 4, padding: '6px 8px', borderRadius: 8, background: 'var(--surface-2)', fontSize: 12, lineHeight: 1.45 }}>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', color: 'var(--label-2)' }}>
        {set.hrAvg > 0 && (
          <span>❤️ <b>{set.hrAvg}</b> bpm{set.hrMax > 0 ? ` (${t('max')} ${set.hrMax})` : ''}</span>
        )}
        {set.speedMax > 0 && <span>⚡ {t('max')} {set.speedMax} km/h</span>}
        {set.cadence > 0 && <span>👣 {set.cadence} spm</span>}
        {set.kcal > 0 && <span>🔥 {set.kcal} kcal</span>}
      </div>
      {zones && zones.some(v => v > 0) && (
        <div style={{ marginTop: 5 }}>
          <div style={{ display: 'flex', height: 6, borderRadius: 99, overflow: 'hidden', gap: 1 }}>
            {zones.map((pct, i) => (
              pct > 0 ? <div key={i} style={{ width: pct + '%', background: ZONE_COLORS[i] }} title={`Z${i + 1}: ${pct}%`} /> : null
            ))}
          </div>
          <div className="row" style={{ gap: 6, marginTop: 3, fontSize: 10, color: 'var(--label-3)' }}>
            {zones.map((pct, i) => (pct >= 5 ? <span key={i} style={{ color: ZONE_COLORS[i] }}>Z{i + 1} {pct}%</span> : null))}
          </div>
        </div>
      )}
    </div>
  )
}

function CardioHcSheetContent({ onPick, close }) {
  const S = useStore(st => st.S)
  const [busy, setBusy] = useState(true)
  const [err, setErr] = useState('')
  const [sessions, setSessions] = useState([])
  const linked = linkedHcSessionIds(S)

  const load = async () => {
    setBusy(true)
    setErr('')
    try {
      const res = await fetchHcCardioSessions(48)
      setSessions(res.sessions)
    } catch (e) {
      setErr(String(e?.message || e || 'error'))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { void load() }, [])

  return (
    <>
      <div className="row between" style={{ marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>{t('Import from Health Connect')}</h3>
        <Button size="xs" variant="ghost" onClick={load} disabled={busy}>{t('Refresh')}</Button>
      </div>
      <div className="small muted" style={{ marginBottom: 10 }}>
        {t('Select a Galaxy Fit / Samsung Health cardio session from the last 48 hours.')}
      </div>

      {busy && <div className="small muted" style={{ padding: '16px 0', textAlign: 'center' }}>{t('Checking...')}</div>}
      {err && <div className="small" style={{ color: 'var(--red)', marginBottom: 8 }}>{err}</div>}
      {!busy && !err && sessions.length === 0 && (
        <div className="small muted" style={{ padding: '16px 0', textAlign: 'center' }}>
          {t('No external exercise sessions found in the last 48 hours.')}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 340, overflowY: 'auto' }}>
        {sessions.map(sess => {
          const already = linked.has(sess.id)
          const cad = sess.cadenceAvgSpm || sess.stepsPerMin
          const kcal = sess.totalKcal || sess.activeKcal
          return (
            <button
              key={sess.id}
              type="button"
              disabled={already}
              onClick={() => { onPick(sess); close() }}
              style={{
                width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 12,
                border: '1px solid var(--sep)', background: 'var(--surface-2)',
                color: 'inherit', cursor: already ? 'default' : 'pointer', opacity: already ? 0.55 : 1,
              }}
            >
              <div className="row between" style={{ marginBottom: 3, gap: 6 }}>
                <b style={{ fontSize: 14 }}>{t(hcSessionLabel(sess))}</b>
                <span className="tag" style={{ background: 'var(--surface)', color: already ? 'var(--label-3)' : 'var(--green)' }}>
                  {already ? t('Already linked') : `${sess.durationMin} min`}
                </span>
              </div>
              <div className="small muted" style={{ marginBottom: 4 }}>
                {new Date(sess.start).toLocaleString()}
              </div>
              <div className="small" style={{ color: 'var(--label-2)' }}>
                {sess.distanceKm != null ? `📏 ${sess.distanceKm} km · ` : ''}
                {sess.speedAvgKmh != null ? `⚡ ${sess.speedAvgKmh} km/h · ` : ''}
                {sess.hrAvg != null ? `❤️ ${sess.hrAvg} bpm` : ''}
                {sess.hrMax != null ? ` (${t('max')} ${sess.hrMax})` : ''}
                {cad ? ` · 👣 ${cad} spm` : ''}
                {kcal ? ` · 🔥 ${kcal} kcal` : ''}
              </div>
            </button>
          )
        })}
      </div>

      <div style={{ marginTop: 12 }}>
        <Button variant="tinted" onClick={close}>{t('Close')}</Button>
      </div>
    </>
  )
}

export function openCardioHcSheet(onPick) {
  useUI.getState().openSheet(close => <CardioHcSheetContent onPick={onPick} close={close} />)
}
