// Sleep Dashboard (/sleep):
// Health Connect (Health Sync / Samsung Health) 30-day sync with full Deep/REM/Light/Awake stages,
// main sleep + daytime nap tracking, 7d/14d/30d trend chart, sleep debt, goal setting & manual entry.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { todayISO } from '../lib/format.ts'
import { t } from '../lib/i18n.js'
import { MOBILE } from '../lib/mobile.js'
import {
  computeSleepScore, deleteSleepRecord, fmtClock, fmtSleepDuration, importHcSleepSessions,
  setSleepGoalMin, sleepDailyTotals, sleepGoalMinOf, sleepRecordsOf,
  sleepSummaryStats, upsertSleepRecord,
} from '../lib/sleep.ts'
import LineChart from '../components/LineChart.jsx'
import Icon from '../components/Icon.jsx'
import { Button, NumberField, Segmented, TextField } from '../components/ui.jsx'
import './Sleep.css'

function StageBar({ deepMin, remMin, lightMin, awakeMin, small = false }) {
  const total = Math.max(1, (deepMin || 0) + (remMin || 0) + (lightMin || 0) + (awakeMin || 0))
  const pct = v => `${Math.round(((v || 0) / total) * 1000) / 10}%`
  return (
    <div className={'slp-stage-bar' + (small ? ' sm' : '')} aria-hidden="true">
      {deepMin > 0 && <div className="slp-st-deep" style={{ width: pct(deepMin) }} />}
      {remMin > 0 && <div className="slp-st-rem" style={{ width: pct(remMin) }} />}
      {lightMin > 0 && <div className="slp-st-light" style={{ width: pct(lightMin) }} />}
      {awakeMin > 0 && <div className="slp-st-awake" style={{ width: pct(awakeMin) }} />}
    </div>
  )
}

export default function Sleep() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const toast = useUI(s => s.toast)

  const [syncing, setSyncing] = useState(false)
  const [range, setRange] = useState('14')
  const [toolsOpen, setToolsOpen] = useState(false)

  // Manual entry fields
  const [mDate, setMDate] = useState(todayISO())
  const [mStart, setMStart] = useState('23:30')
  const [mEnd, setMEnd] = useState('07:00')
  const [mDeep, setMDeep] = useState(null)
  const [mRem, setMRem] = useState(null)
  const [mAwake, setMAwake] = useState(null)
  const [mNote, setMNote] = useState('')

  const goalMin = sleepGoalMinOf(S)
  const records = useMemo(() => sleepRecordsOf(S), [S.sleepSessions])
  const daily = useMemo(() => sleepDailyTotals(records), [records])
  const stats = useMemo(() => sleepSummaryStats(records, goalMin, 7), [records, goalMin])
  const latestDay = daily[daily.length - 1] || null
  const latestScore = useMemo(() => (latestDay ? computeSleepScore(latestDay, goalMin) : null), [latestDay, goalMin])
  const scoreColor = g => (g === 'excellent' ? 'var(--green)' : g === 'good' ? 'var(--blue)' : g === 'fair' ? 'var(--orange)' : 'var(--red)')
  const gradeLabel = g => (g === 'excellent' ? t('Excellent') : g === 'good' ? t('Good') : g === 'fair' ? t('Fair') : t('Poor'))

  const chartPoints = useMemo(() => {
    const n = range === '7' ? 7 : range === '14' ? 14 : 30
    return daily.slice(-n).map(d => ({
      t: Date.parse(d.d + 'T12:00:00Z'),
      y: Math.round((d.totalAsleepMin / 60) * 100) / 100,
      d: d.d,
    }))
  }, [daily, range])

  const syncHealthConnect = async () => {
    setSyncing(true)
    try {
      const { registerPlugin } = await import('@capacitor/core')
      const HC = registerPlugin('HealthConnect')
      await HC.requestPermissions({ read: ['sleep'], write: [] })
      const out = await HC.readSleepSessions({ since: Date.now() - 30 * 24 * 3600 * 1000 })
      const list = Array.isArray(out?.sessions) ? out.sessions : []
      if (!list.length) {
        toast(t('No sleep sessions found in Health Connect (30d).'))
        return
      }
      let summary = { added: 0, updated: 0, total: 0 }
      update(s => {
        summary = importHcSleepSessions(s, list)
      })
      toast(t('Synced {0} sleep session(s) from Health Connect', String(summary.total)))
    } catch (e) {
      toast(String(e?.message || t('Could not read sleep from Health Connect')))
    } finally {
      setSyncing(false)
    }
  }

  const saveManual = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(mDate) || !/^\d{2}:\d{2}$/.test(mStart) || !/^\d{2}:\d{2}$/.test(mEnd)) {
      toast(t('Enter a valid date and bedtime/wake time'))
      return
    }
    const endMs = new Date(`${mDate}T${mEnd}:00`).getTime()
    let startMs = new Date(`${mDate}T${mStart}:00`).getTime()
    if (startMs >= endMs) startMs -= 24 * 3600 * 1000
    const durMin = Math.round((endMs - startMs) / 60000)
    if (durMin < 10 || durMin > 18 * 60) {
      toast(t('Enter a valid date and bedtime/wake time'))
      return
    }
    const deep = Math.max(0, Number(mDeep) || 0)
    const rem = Math.max(0, Number(mRem) || 0)
    const awake = Math.max(0, Number(mAwake) || 0)
    const light = (deep > 0 || rem > 0) ? Math.max(0, durMin - deep - rem - awake) : 0
    update(s => {
      upsertSleepRecord(s, {
        d: mDate,
        start: startMs,
        end: endMs,
        deepMin: deep,
        remMin: rem,
        lightMin: light,
        awakeMin: awake,
        source: 'manual',
        ...(mNote.trim() ? { note: mNote.trim() } : {}),
      })
    })
    setMDeep(null); setMRem(null); setMAwake(null); setMNote('')
    toast(t('Sleep session saved'))
  }

  const descRecords = useMemo(() => [...records].reverse(), [records])
  const debtColor = !stats ? 'var(--label-2)' : stats.weeklyDebtMin >= 0 ? 'var(--green)' : 'var(--orange)'

  return (
    <div className="narrow">
      <div className="hdr">
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="iconbtn" onClick={() => nav(-1)} aria-label={t('Back')}>
            <Icon name="chevronLeft" />
          </button>
          <div>
            <h1>{t('Sleep')}</h1>
            <div className="sub">
              {latestDay ? `${latestDay.d} · ${t('Goal')} ${fmtSleepDuration(goalMin)}` : t('Track sleep stages, efficiency and sleep debt')}
            </div>
          </div>
        </div>
        {MOBILE && (
          <Button size="sm" variant="primary" disabled={syncing} onClick={syncHealthConnect} style={{ flexShrink: 0 }}>
            {syncing ? t('Syncing...') : t('HC sync')}
          </Button>
        )}
      </div>

      {/* 1. Latest night summary + stages */}
      {latestDay ? (
        <div className="card">
          <div className="slp-hero">
            <div>
              <div className="small muted">{t('Latest sleep')} · {latestDay.d}</div>
              <div className="slp-big">{fmtSleepDuration(latestDay.totalAsleepMin)}</div>
              <div className="small dim" style={{ marginTop: 2 }}>
                {fmtClock(latestDay.mainSession.start)} → {fmtClock(latestDay.mainSession.end)}
                {latestDay.napMin > 0 ? ` · +${t('Nap')} ${fmtSleepDuration(latestDay.napMin)}` : ''}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              {latestScore && (
                <span className="tag" style={{ color: scoreColor(latestScore.grade), background: `color-mix(in srgb, ${scoreColor(latestScore.grade)} 16%, var(--surface-2))`, fontWeight: 700 }}>
                  {t('{0} pts', String(latestScore.score))} · {gradeLabel(latestScore.grade)}
                </span>
              )}
              <div className="small dim" style={{ marginTop: 4 }}>
                {t('Efficiency')} {latestDay.efficiencyPct}% · {Math.round((latestDay.totalAsleepMin / goalMin) * 100)}% {t('of goal')}
              </div>
            </div>
          </div>

          <StageBar
            deepMin={latestDay.deepMin}
            remMin={latestDay.remMin}
            lightMin={latestDay.lightMin}
            awakeMin={latestDay.awakeMin}
          />

          <div className="slp-legend">
            <div className="slp-leg-item">
              <span className="row" style={{ gap: 6 }}><i className="slp-dot slp-st-deep" />{t('Deep')}</span>
              <b>{fmtSleepDuration(latestDay.deepMin)}</b>
            </div>
            <div className="slp-leg-item">
              <span className="row" style={{ gap: 6 }}><i className="slp-dot slp-st-rem" />REM</span>
              <b>{fmtSleepDuration(latestDay.remMin)}</b>
            </div>
            <div className="slp-leg-item">
              <span className="row" style={{ gap: 6 }}><i className="slp-dot slp-st-light" />{t('Light')}</span>
              <b>{fmtSleepDuration(latestDay.lightMin)}</b>
            </div>
            <div className="slp-leg-item">
              <span className="row" style={{ gap: 6 }}><i className="slp-dot slp-st-awake" />{t('Awake')}</span>
              <b>{fmtSleepDuration(latestDay.awakeMin)}</b>
            </div>
          </div>

          {latestScore && latestScore.adviceKeys.length > 0 && (
            <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 12, background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div className="small" style={{ fontWeight: 700, color: scoreColor(latestScore.grade) }}>
                💡 {t('Sleep advice')}
              </div>
              {latestScore.adviceKeys.map((a, i) => (
                <div key={i} className="small muted" style={{ lineHeight: 1.45 }}>
                  {a.args?.length ? t(a.key, ...a.args) : t(a.key)}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="card" style={{ textAlign: 'center', padding: '22px 16px' }}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{t('No sleep records yet')}</div>
          <div className="small muted" style={{ marginBottom: 12 }}>
            {t('Tap HC sync to import sleep stages from Health Connect, or log manually below.')}
          </div>
          {MOBILE && (
            <Button size="sm" variant="primary" disabled={syncing} onClick={syncHealthConnect}>
              {syncing ? t('Syncing...') : t('Import from Health Connect')}
            </Button>
          )}
        </div>
      )}

      {/* 2. 7-day summary KPIs */}
      {stats && (
        <div className="slp-kpis">
          <div className="slp-kpi">
            <div className="small muted">{t('7d avg sleep')}</div>
            <div className="slp-kpi-v">{fmtSleepDuration(stats.avgAsleepMin)}</div>
          </div>
          <div className="slp-kpi">
            <div className="small muted">{t('Avg efficiency')}</div>
            <div className="slp-kpi-v">{stats.avgEfficiencyPct}%</div>
          </div>
          <div className="slp-kpi">
            <div className="small muted">{t('Deep + REM share')}</div>
            <div className="slp-kpi-v">{stats.avgDeepRemPct != null ? `${stats.avgDeepRemPct}%` : '–'}</div>
          </div>
          <div className="slp-kpi">
            <div className="small muted">{t('7d sleep balance')}</div>
            <div className="slp-kpi-v" style={{ color: debtColor }}>
              {stats.weeklyDebtMin >= 0 ? '+' : '-'}{fmtSleepDuration(Math.abs(stats.weeklyDebtMin))}
            </div>
          </div>
        </div>
      )}

      {/* 3. Trend chart */}
      {chartPoints.length >= 2 && (
        <div className="card">
          <div className="row between" style={{ marginBottom: 8, gap: 8 }}>
            <span className="small" style={{ fontWeight: 600 }}>{t('Sleep duration trend (h)')}</span>
            <Segmented
              of={t('Range')}
              value={range}
              onChange={setRange}
              options={[
                { value: '7', label: '7d' },
                { value: '14', label: '14d' },
                { value: '30', label: '30d' },
              ]}
            />
          </div>
          <LineChart points={chartPoints} h={140} unit="h" goal={Math.round((goalMin / 60) * 10) / 10} ariaLabel={t('Sleep duration trend (h)')} />
        </div>
      )}

      {/* 4. Manual log & sleep goal */}
      <div className="card">
        <button
          type="button"
          className="row between"
          onClick={() => setToolsOpen(o => !o)}
          style={{ width: '100%', background: 'none', border: 'none', padding: 0, color: 'inherit', cursor: 'pointer', textAlign: 'left' }}
        >
          <span style={{ fontWeight: 600 }}>{t('Manual entry & sleep goal')}</span>
          <Icon name={toolsOpen ? 'chevronUp' : 'chevronDown'} />
        </button>

        {toolsOpen && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <div className="small muted" style={{ marginBottom: 6 }}>{t('Daily sleep goal')}: <b>{fmtSleepDuration(goalMin)}</b></div>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {[360, 420, 450, 480, 510, 540].map(m => (
                  <button
                    key={m}
                    type="button"
                    className={'chip' + (goalMin === m ? ' on' : '')}
                    onClick={() => update(s => setSleepGoalMin(s, m))}
                  >
                    {fmtSleepDuration(m)}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--sep)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="small" style={{ fontWeight: 600 }}>{t('Add sleep manually')}</div>
              <div className="nut-grid2">
                <label className="nut-field">
                  <span>{t('Wake date')}</span>
                  <TextField type="date" value={mDate} onChange={e => setMDate(e.target.value)} />
                </label>
                <label className="nut-field">
                  <span>{t('Note (optional)')}</span>
                  <TextField value={mNote} onChange={e => setMNote(e.target.value)} placeholder={t('e.g. Late caffeine')} />
                </label>
                <label className="nut-field">
                  <span>{t('Bedtime')}</span>
                  <TextField type="time" value={mStart} onChange={e => setMStart(e.target.value)} />
                </label>
                <label className="nut-field">
                  <span>{t('Wake time')}</span>
                  <TextField type="time" value={mEnd} onChange={e => setMEnd(e.target.value)} />
                </label>
              </div>
              <div className="nut-grid2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                <label className="nut-field">
                  <span>{t('Deep')} (m)</span>
                  <NumberField className="field" nullable decimal={false} value={mDeep} onChange={setMDeep} placeholder="0" />
                </label>
                <label className="nut-field">
                  <span>REM (m)</span>
                  <NumberField className="field" nullable decimal={false} value={mRem} onChange={setMRem} placeholder="0" />
                </label>
                <label className="nut-field">
                  <span>{t('Awake')} (m)</span>
                  <NumberField className="field" nullable decimal={false} value={mAwake} onChange={setMAwake} placeholder="0" />
                </label>
              </div>
              <Button size="sm" variant="primary" onClick={saveManual}>{t('Save sleep')}</Button>
            </div>
          </div>
        )}
      </div>

      {/* 5. Recent sleep sessions */}
      {descRecords.length > 0 && (
        <div className="card">
          <div className="row between" style={{ marginBottom: 8 }}>
            <span className="small" style={{ fontWeight: 600 }}>{t('Sleep history')} ({descRecords.length})</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {descRecords.slice(0, 30).map(r => (
              <div key={r.id} className="slp-row">
                <div className="row between" style={{ gap: 6 }}>
                  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <b style={{ fontSize: 'var(--fs-subhead)' }}>{r.d}</b>
                    {r.isNap && <span className="slp-nap-tag">{t('Nap')}</span>}
                    <span className="small muted">{fmtClock(r.start)} → {fmtClock(r.end)}</span>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <b style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtSleepDuration(r.asleepMin)}</b>
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={t('Delete')}
                      onClick={() => update(s => deleteSleepRecord(s, r.id))}
                      style={{ width: 24, height: 24 }}
                    >
                      <Icon name="xmark" />
                    </button>
                  </div>
                </div>
                {(r.deepMin > 0 || r.remMin > 0 || r.lightMin > 0) && (
                  <>
                    <StageBar deepMin={r.deepMin} remMin={r.remMin} lightMin={r.lightMin} awakeMin={r.awakeMin} small />
                    <div className="small dim">
                      {t('Deep')} {Math.round(r.deepMin)}m · REM {Math.round(r.remMin)}m · {t('Light')} {Math.round(r.lightMin)}m · {t('Awake')} {Math.round(r.awakeMin)}m · {r.efficiencyPct}%
                    </div>
                  </>
                )}
                {r.note && <div className="small muted">{r.note}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
