// Compact Home screen summary card for Sleep (/sleep).
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { t } from '../lib/i18n.js'
import {
  computeSleepScore, fmtClock, fmtSleepDuration, sleepDailyTotals, sleepGoalMinOf, sleepRecordsOf,
} from '../lib/sleep.ts'
import Icon from './Icon.jsx'

export function SleepHomeCard() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const goalMin = sleepGoalMinOf(S)
  const daily = useMemo(() => sleepDailyTotals(sleepRecordsOf(S)), [S.sleepSessions])
  const latest = daily[daily.length - 1] || null
  const score = useMemo(() => (latest ? computeSleepScore(latest, goalMin) : null), [latest, goalMin])
  const scoreColor = !score ? 'var(--label-2)' : score.grade === 'excellent' ? 'var(--green)' : score.grade === 'good' ? 'var(--blue)' : score.grade === 'fair' ? 'var(--orange)' : 'var(--red)'
  const totalStage = latest ? Math.max(1, latest.deepMin + latest.remMin + latest.lightMin + latest.awakeMin) : 1

  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      onClick={() => nav('/sleep')}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nav('/sleep') } }}
      style={{ cursor: 'pointer' }}
    >
      <div className="row between" style={{ marginBottom: latest ? 8 : 0, gap: 8 }}>
        <div className="row" style={{ gap: 8, minWidth: 0 }}>
          <span className="lrow-i" style={{ background: 'color-mix(in srgb, #5e5ce6 18%, var(--surface-2))', color: '#5e5ce6' }}>
            <Icon name="moon" />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 'var(--fs-callout)' }}>{t('Sleep')}</div>
            <div className="small muted">
              {latest
                ? `${latest.d} · ${fmtClock(latest.mainSession.start)} → ${fmtClock(latest.mainSession.end)}`
                : t('Sync Health Connect or log sleep')}
            </div>
          </div>
        </div>
        <div className="row" style={{ gap: 6, flexShrink: 0 }}>
          {latest && (
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 700, fontSize: 'var(--fs-callout)', fontVariantNumeric: 'tabular-nums' }}>
                {fmtSleepDuration(latest.totalAsleepMin)}
              </div>
              <div className="small dim">
                {score && <span style={{ color: scoreColor, fontWeight: 700 }}>{t('{0} pts', String(score.score))}</span>}
                {score ? ' · ' : ''}{latest.efficiencyPct}%
              </div>
            </div>
          )}
          <Icon name="chevronRight" />
        </div>
      </div>

      {latest && (latest.deepMin > 0 || latest.remMin > 0 || latest.lightMin > 0) && (
        <div style={{ height: 6, borderRadius: 99, overflow: 'hidden', display: 'flex', background: 'var(--surface-2)', gap: 1 }}>
          {latest.deepMin > 0 && <div style={{ width: `${(latest.deepMin / totalStage) * 100}%`, background: '#5e5ce6' }} />}
          {latest.remMin > 0 && <div style={{ width: `${(latest.remMin / totalStage) * 100}%`, background: '#32ade6' }} />}
          {latest.lightMin > 0 && <div style={{ width: `${(latest.lightMin / totalStage) * 100}%`, background: '#8e8e93' }} />}
          {latest.awakeMin > 0 && <div style={{ width: `${(latest.awakeMin / totalStage) * 100}%`, background: '#ff9f0a' }} />}
        </div>
      )}
    </div>
  )
}
