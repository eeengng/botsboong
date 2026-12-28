// Body Composition Dashboard (/body-composition):
// Weight-loss quality report, Xiaomi Home / InBody screenshot auto-import (free Gemini BYOK),
// 5 core KPI cards, interactive trend chart, weekly trajectory, detailed table, manual & CSV tools.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { fmtNum, todayISO } from '../lib/format.ts'
import { t } from '../lib/i18n.js'
import {
  BODY_COMP_METRICS, bodyCompRecordsOf, deleteBodyComp, exportBodyCompCsv, parseBodyCompCsv,
  parseBodyCompImage, upsertBodyComp, weeklyTrajectory, weightLossQuality,
} from '../lib/body-comp.ts'
import { getVisionApiKey, setVisionApiKey } from '../lib/nutrition/protein.ts'
import LineChart from '../components/LineChart.jsx'
import Icon from '../components/Icon.jsx'
import { Button, NumberField, Segmented, TextField } from '../components/ui.jsx'
import './BodyComp.css'

const fmtSigned = (v, unit = '') => {
  if (v == null) return '–'
  const sign = v > 0 ? '+' : ''
  return `${sign}${fmtNum(v)}${unit}`
}

const deltaColor = (delta, lowerIsBetter) => {
  if (!delta) return 'var(--label-2)'
  const good = lowerIsBetter ? delta < 0 : delta > 0
  return good ? 'var(--green)' : 'var(--orange)'
}

export default function BodyComp() {
  const nav = useNavigate()
  const S = useStore(st => st.S)
  const fileRef = useRef(null)

  const [activeMetric, setActiveMetric] = useState('weight')
  const [range, setRange] = useState('all')
  const [showAll, setShowAll] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)

  // Gemini photo OCR state
  const [ocrBusy, setOcrBusy] = useState(false)
  const [ocrNote, setOcrNote] = useState('')
  const [ocrDrafts, setOcrDrafts] = useState([])
  const [keyOpen, setKeyOpen] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  const [keyDraft, setKeyDraft] = useState('')

  // Manual entry / record edit & CSV state
  const [editingDate, setEditingDate] = useState(null)
  const [inDate, setInDate] = useState(todayISO())
  const [inWeight, setInWeight] = useState(null)
  const [inBmi, setInBmi] = useState(null)
  const [inFatPct, setInFatPct] = useState(null)
  const [inMuscle, setInMuscle] = useState(null)
  const [inFatMass, setInFatMass] = useState(null)
  const [csvText, setCsvText] = useState('')
  const manualRef = useRef(null)

  useEffect(() => {
    getVisionApiKey().then(k => setHasKey(!!k)).catch(() => {})
  }, [])

  const records = useMemo(() => bodyCompRecordsOf(S), [S.bodyComp, S.bodyweight])
  const quality = useMemo(() => weightLossQuality(records), [records])
  const weeks = useMemo(() => weeklyTrajectory(records), [records])
  const first = records[0] || null
  const latest = records[records.length - 1] || null

  const metricMeta = BODY_COMP_METRICS.find(m => m.key === activeMetric) || BODY_COMP_METRICS[0]
  const chartPoints = useMemo(() => {
    const sliced = range === '7' ? records.slice(-7) : range === '14' ? records.slice(-14) : records
    return sliced
      .filter(r => r[activeMetric] != null)
      .map(r => ({ t: Date.parse(r.d + 'T12:00:00Z'), y: r[activeMetric], d: r.d }))
  }, [records, range, activeMetric])

  const onPhotoPick = async e => {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    if (!files.length) return
    setOcrBusy(true)
    setOcrNote('')
    const extracted = []
    let lastErr = ''
    try {
      for (const file of files) {
        const res = await parseBodyCompImage(file)
        if (res.mode === 'unconfigured') {
          setKeyOpen(true)
          setOcrNote(t('Add a free Gemini API key to auto-extract Xiaomi Home / InBody screenshots.'))
          return
        }
        if (res.mode === 'ai' && res.record) {
          extracted.push({
            d: res.record.d,
            weight: res.record.weight ?? null,
            bmi: res.record.bmi ?? null,
            fatPct: res.record.fatPct ?? null,
            muscle: res.record.muscle ?? null,
            fatMass: res.record.fatMass ?? null,
          })
        } else if (res.message) {
          lastErr = res.message
        }
      }
      if (extracted.length > 0) {
        setOcrDrafts(prev => [...prev, ...extracted])
        setOcrNote(t('Review extracted values below and tap Save.'))
      } else {
        setOcrNote(t('Could not extract measurements from that screenshot.') + (lastErr ? ` (${lastErr})` : ''))
      }
    } finally {
      setOcrBusy(false)
    }
  }

  const patchDraft = (idx, patch) => {
    setOcrDrafts(list => list.map((item, i) => (i === idx ? { ...item, ...patch } : item)))
  }

  const saveDraftAt = idx => {
    const item = ocrDrafts[idx]
    if (!item || !/^\d{4}-\d{2}-\d{2}$/.test(item.d)) {
      useUI.getState().toast(t('Choose a valid date'))
      return
    }
    let ok = null
    useStore.getState().update(s => {
      ok = upsertBodyComp(s, {
        d: item.d,
        ...(item.weight != null ? { weight: item.weight } : {}),
        ...(item.bmi != null ? { bmi: item.bmi } : {}),
        ...(item.fatPct != null ? { fatPct: item.fatPct } : {}),
        ...(item.muscle != null ? { muscle: item.muscle } : {}),
        ...(item.fatMass != null ? { fatMass: item.fatMass } : {}),
      })
    })
    if (!ok) {
      useUI.getState().toast(t('Enter at least one measurement'))
      return
    }
    setOcrDrafts(list => list.filter((_, i) => i !== idx))
    useUI.getState().toast(t('Body composition saved'))
  }

  const saveAllDrafts = () => {
    let saved = 0
    const remaining = []
    useStore.getState().update(s => {
      for (const item of ocrDrafts) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(item.d)) { remaining.push(item); continue }
        const ok = upsertBodyComp(s, {
          d: item.d,
          ...(item.weight != null ? { weight: item.weight } : {}),
          ...(item.bmi != null ? { bmi: item.bmi } : {}),
          ...(item.fatPct != null ? { fatPct: item.fatPct } : {}),
          ...(item.muscle != null ? { muscle: item.muscle } : {}),
          ...(item.fatMass != null ? { fatMass: item.fatMass } : {}),
        })
        if (ok) saved++
        else remaining.push(item)
      }
    })
    setOcrDrafts(remaining)
    if (saved > 0) {
      setOcrNote('')
      useUI.getState().toast(t('Imported {0} body composition report(s) from screenshot.', String(saved)))
    }
  }

  const startEditRecord = r => {
    setEditingDate(r.d)
    setInDate(r.d)
    setInWeight(r.weight ?? null)
    setInBmi(r.bmi ?? null)
    setInFatPct(r.fatPct ?? null)
    setInMuscle(r.muscle ?? null)
    setInFatMass(r.fatMass ?? null)
    setToolsOpen(true)
    setTimeout(() => manualRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }), 50)
  }

  const cancelEditRecord = () => {
    setEditingDate(null)
    setInDate(todayISO())
    setInWeight(null); setInBmi(null); setInFatPct(null); setInMuscle(null); setInFatMass(null)
  }

  const removeRecord = d => {
    useStore.getState().update(s => { deleteBodyComp(s, d) })
    if (editingDate === d) cancelEditRecord()
    useUI.getState().toast(t('Deleted'))
  }

  const saveGeminiKey = async () => {
    const k = keyDraft.trim()
    await setVisionApiKey(k)
    setHasKey(!!k)
    setKeyDraft('')
    setKeyOpen(false)
    useUI.getState().toast(k ? t('Gemini API key saved on this device') : t('Gemini API key removed'))
  }

  const saveSingle = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inDate)) {
      useUI.getState().toast(t('Choose a valid date'))
      return
    }
    let ok = null
    useStore.getState().update(s => {
      if (editingDate && editingDate !== inDate) deleteBodyComp(s, editingDate)
      ok = upsertBodyComp(s, {
        d: inDate,
        ...(inWeight != null ? { weight: inWeight } : {}),
        ...(inBmi != null ? { bmi: inBmi } : {}),
        ...(inFatPct != null ? { fatPct: inFatPct } : {}),
        ...(inMuscle != null ? { muscle: inMuscle } : {}),
        ...(inFatMass != null ? { fatMass: inFatMass } : {}),
      }, Date.now(), Boolean(editingDate))
    })
    if (!ok) {
      useUI.getState().toast(t('Enter at least one measurement'))
      return
    }
    setEditingDate(null)
    setInDate(todayISO())
    setInWeight(null); setInBmi(null); setInFatPct(null); setInMuscle(null); setInFatMass(null)
    useUI.getState().toast(t('Body composition saved'))
  }

  const mergeCsv = () => {
    const rows = parseBodyCompCsv(csvText)
    if (!rows.length) {
      useUI.getState().toast(t('No valid CSV rows found'))
      return
    }
    useStore.getState().update(s => {
      for (const r of rows) upsertBodyComp(s, r)
    })
    setCsvText('')
    useUI.getState().toast(t('Merged {0} body composition records', String(rows.length)))
  }

  const downloadCsv = () => {
    const csv = exportBodyCompCsv(records)
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `botsboong-body-comp-${todayISO()}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const descRecords = useMemo(() => [...records].reverse(), [records])
  const visibleRows = showAll ? descRecords : descRecords.slice(0, 8)

  return (
    <div className="narrow">
      <div className="hdr">
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="iconbtn" onClick={() => nav(-1)} aria-label={t('Back')}>
            <Icon name="chevronLeft" />
          </button>
          <div>
            <h1>{t('Body composition')}</h1>
            <div className="sub">
              {first && latest ? `${first.d} ~ ${latest.d} · ${records.length}` : t('Track weight, BMI, body fat and skeletal muscle')}
            </div>
          </div>
        </div>
        {quality && (
          <span className="tag" style={{ color: deltaColor(quality.weightDelta, true), background: 'var(--surface-2)' }}>
            {fmtSigned(quality.weightDelta, ' ' + S.unit)}
          </span>
        )}
      </div>

      {/* 1. Weight-loss quality report banner */}
      {quality && quality.fatSharePct != null && (
        <div className="card bc-quality">
          <div className="row between" style={{ marginBottom: 6 }}>
            <span className="small" style={{ fontWeight: 700, color: 'var(--green)' }}>{t('Weight-loss quality report')}</span>
            <span className="tag" style={{ color: 'var(--green)', background: 'color-mix(in srgb, var(--green) 16%, transparent)' }}>
              {t('Fat loss share {0}%', String(quality.fatSharePct))}
            </span>
          </div>
          <div className="small" style={{ lineHeight: 1.5 }}>
            {t(
              'Out of {0} kg weight change, pure body fat accounts for {1} kg ({2}%), while skeletal muscle changed by {3} kg.',
              fmtSigned(quality.weightDelta),
              fmtSigned(quality.fatMassDelta),
              String(quality.fatSharePct),
              fmtSigned(quality.muscleDelta ?? 0),
            )}
          </div>
          <div className="bc-q-bar" aria-hidden="true">
            <div style={{ width: `${quality.fatSharePct}%`, background: 'var(--green)' }} />
            <div style={{ width: `${Math.max(0, 100 - quality.fatSharePct)}%`, background: 'var(--blue)' }} />
          </div>
          <div className="row between small dim" style={{ marginTop: 4 }}>
            <span>{t('Pure fat')}: {fmtSigned(quality.fatMassDelta, ' kg')} ({quality.fatSharePct}%)</span>
            <span>{t('Water & muscle')}: {fmtSigned(quality.otherDelta, ' kg')}</span>
          </div>
        </div>
      )}

      {/* 2. Screenshot auto-import card (Xiaomi Home / InBody) */}
      <div className="card">
        <div className="row between" style={{ gap: 8, alignItems: 'center' }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 600 }}>{t('Report screenshot')}</div>
            <div className="small muted">{t('Xiaomi Home / InBody OCR')}</div>
          </div>
          <Button size="sm" variant="ghost" icon="key" onClick={() => setKeyOpen(o => !o)} style={{ flexShrink: 0, whiteSpace: 'nowrap', ...(hasKey ? { color: 'var(--green)' } : {}) }}>
            {hasKey ? t('Gemini OK') : t('Gemini key')}
          </Button>
        </div>
        <div style={{ marginTop: 8 }}>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onPhotoPick} />
          <Button size="sm" variant="primary" icon="camera" disabled={ocrBusy} onClick={() => fileRef.current?.click()} style={{ width: '100%' }}>
            {ocrBusy ? t('Analyzing screenshot...') : t('Select photos')}
          </Button>
        </div>
        {ocrNote && <div className="small muted" style={{ marginTop: 8 }}>{ocrNote}</div>}
        {ocrDrafts.length > 0 && (
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--sep)', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {ocrDrafts.map((dr, idx) => (
              <div key={idx} style={{ padding: 10, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--sep)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="row between" style={{ gap: 6 }}>
                  <span className="small" style={{ fontWeight: 600 }}>{t('Review OCR values')} {ocrDrafts.length > 1 ? `#${idx + 1}` : ''}</span>
                  <button type="button" className="iconbtn" style={{ width: 26, height: 26 }} aria-label={t('Cancel')} onClick={() => setOcrDrafts(l => l.filter((_, i) => i !== idx))}>
                    <Icon name="xmark" />
                  </button>
                </div>
                <div className="nut-grid2">
                  <label className="nut-field">
                    <span>{t('Date')}</span>
                    <TextField type="date" value={dr.d} onChange={e => patchDraft(idx, { d: e.target.value })} />
                  </label>
                  <label className="nut-field">
                    <span>{t('Body weight')} ({S.unit})</span>
                    <NumberField className="field" nullable decimal value={dr.weight} onChange={v => patchDraft(idx, { weight: v })} placeholder="75.0" />
                  </label>
                  <label className="nut-field">
                    <span>BMI</span>
                    <NumberField className="field" nullable decimal value={dr.bmi} onChange={v => patchDraft(idx, { bmi: v })} placeholder="23.5" />
                  </label>
                  <label className="nut-field">
                    <span>{t('Body fat %')}</span>
                    <NumberField className="field" nullable decimal value={dr.fatPct} onChange={v => patchDraft(idx, { fatPct: v })} placeholder="18.0" />
                  </label>
                  <label className="nut-field">
                    <span>{t('Skeletal muscle')} (kg)</span>
                    <NumberField className="field" nullable decimal value={dr.muscle} onChange={v => patchDraft(idx, { muscle: v })} placeholder="35.0" />
                  </label>
                  <label className="nut-field">
                    <span>{t('Body fat mass')} (kg)</span>
                    <NumberField className="field" nullable decimal value={dr.fatMass} onChange={v => patchDraft(idx, { fatMass: v })} placeholder="13.5" />
                  </label>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <Button size="sm" variant="tinted" onClick={() => setOcrDrafts(l => l.filter((_, i) => i !== idx))} style={{ flex: 1 }}>{t('Cancel')}</Button>
                  <Button size="sm" variant="primary" onClick={() => saveDraftAt(idx)} style={{ flex: 1 }}>{t('Save record')}</Button>
                </div>
              </div>
            ))}
            {ocrDrafts.length > 1 && (
              <Button size="sm" variant="primary" onClick={saveAllDrafts} style={{ width: '100%' }}>
                {t('Save all ({0})', String(ocrDrafts.length))}
              </Button>
            )}
          </div>
        )}
        {keyOpen && (
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--sep)' }}>
            <div className="small muted" style={{ marginBottom: 6 }}>
              {t('Get a free key at aistudio.google.com to auto-read screenshots without a server.')}
            </div>
            <div className="row" style={{ gap: 6 }}>
              <TextField
                type="password"
                value={keyDraft}
                onChange={e => setKeyDraft(e.target.value)}
                placeholder={hasKey ? t('Enter new key or leave blank to clear') : 'AIza...'}
                style={{ flex: 1 }}
              />
              <Button size="sm" variant="primary" onClick={saveGeminiKey}>{t('Save')}</Button>
            </div>
          </div>
        )}
      </div>

      {/* 3. 5 Core KPI Cards (tap to switch trend chart) */}
      <div className="card">
        <div className="row between" style={{ marginBottom: 8 }}>
          <span className="small muted" style={{ fontWeight: 600 }}>{t('Core metrics (tap to switch chart)')}</span>
          {latest && <span className="small dim">{latest.d}</span>}
        </div>
        {['top', 'bottom'].map(grp => (
          <div key={grp} className={grp === 'top' ? 'bc-kpi-top' : 'bc-kpi-bot'}>
            {BODY_COMP_METRICS.filter(m => m.group === grp).map(m => {
              const vals = records.filter(r => r[m.key] != null)
              const cur = vals[vals.length - 1]?.[m.key] ?? null
              const init = vals[0]?.[m.key] ?? null
              const delta = cur != null && init != null && vals.length >= 2 ? Math.round((cur - init) * 10) / 10 : null
              return (
                <button
                  key={m.key}
                  type="button"
                  className={'bc-kpi' + (activeMetric === m.key ? ' on' : '')}
                  onClick={() => setActiveMetric(m.key)}
                >
                  <div className="bc-kpi-lbl">{t(m.label)}</div>
                  <div className="bc-kpi-val">
                    {cur != null ? `${fmtNum(cur)}${m.unit ? ' ' + m.unit : ''}` : '–'}
                  </div>
                  <div className="bc-kpi-delta" style={{ color: deltaColor(delta, m.lowerIsBetter) }}>
                    {delta != null ? fmtSigned(delta, m.unit) : '–'}
                  </div>
                </button>
              )
            })}
          </div>
        ))}
      </div>

      {/* 4. Interactive Trend Chart */}
      <div className="card">
        <div className="row between" style={{ marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
          <div style={{ fontWeight: 600 }}>{t(metricMeta.label)} {metricMeta.unit ? `(${metricMeta.unit})` : ''}</div>
          <Segmented
            of={t('Range')}
            value={range}
            onChange={setRange}
            options={[
              { value: 'all', label: t('All') },
              { value: '14', label: '14' },
              { value: '7', label: '7' },
            ]}
          />
        </div>
        {chartPoints.length >= 2 ? (
          <div className="chart">
            <LineChart
              points={chartPoints}
              h={165}
              unit={metricMeta.unit}
              color={metricMeta.color}
              goal={activeMetric === 'weight' ? S.targetW : undefined}
              ariaLabel={t(metricMeta.label)}
            />
          </div>
        ) : (
          <div className="small muted" style={{ padding: '16px 0', textAlign: 'center' }}>
            {t('Log at least two records for this metric to see the trend curve.')}
          </div>
        )}
      </div>

      {/* 5. Weekly Trajectory */}
      {weeks.length > 0 && (
        <div className="card">
          <div className="row between" style={{ marginBottom: 8 }}>
            <div style={{ fontWeight: 600 }}>{t('Weekly trajectory')}</div>
            <span className="small dim">{t('Start → End')}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {weeks.slice(0, 8).map(w => (
              <div className="bc-week-row" key={w.weekStart}>
                <div>
                  <div style={{ fontWeight: 600 }}>{w.startDate.slice(5)} ~ {w.endDate.slice(5)}</div>
                  <div className="small dim">{w.count}x</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div>{fmtNum(w.startWeight)} → <b>{fmtNum(w.endWeight)}</b> {S.unit}</div>
                  <div className="small" style={{ color: deltaColor(w.weightDelta, true), fontWeight: 600 }}>
                    {fmtSigned(w.weightDelta, ' ' + S.unit)}
                    {w.fatPctDelta != null ? ` · ${fmtSigned(w.fatPctDelta, '%')}` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Detailed Records Table */}
      {records.length > 0 && (
        <div className="card">
          <div className="row between" style={{ marginBottom: 8 }}>
            <div style={{ fontWeight: 600 }}>{t('Detailed records')}</div>
            <span className="small dim">{records.length}</span>
          </div>
          <div className="bc-table-wrap">
            <table className="bc-table">
              <thead>
                <tr>
                  <th>{t('Date')}</th>
                  <th>{t('Body weight')}</th>
                  <th>BMI</th>
                  <th>{t('Body fat mass')}</th>
                  <th>{t('Body fat %')}</th>
                  <th>{t('Skeletal muscle')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map(r => (
                  <tr key={r.d}>
                    <td>{r.d}</td>
                    <td><b>{r.weight != null ? fmtNum(r.weight) : '–'}</b></td>
                    <td>{r.bmi != null ? fmtNum(r.bmi) : '–'}</td>
                    <td>{r.fatMass != null ? fmtNum(r.fatMass) : '–'}</td>
                    <td>{r.fatPct != null ? fmtNum(r.fatPct) + '%' : '–'}</td>
                    <td>{r.muscle != null ? fmtNum(r.muscle) : '–'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button type="button" className="iconbtn" style={{ width: 28, height: 28 }} aria-label={t('Edit')} onClick={() => startEditRecord(r)}>
                        <Icon name="pencil" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {records.length > 8 && (
            <Button variant="tinted" size="sm" onClick={() => setShowAll(v => !v)} style={{ width: '100%', marginTop: 10 }}>
              {showAll ? t('Show less') : t('Show all {0} records', String(records.length))}
            </Button>
          )}
        </div>
      )}

      {/* 7. Manual Entry + CSV Import / Export Accordion */}
      <div className="card" ref={manualRef}>
        <button type="button" className="row between" onClick={() => setToolsOpen(o => !o)} style={{ width: '100%', background: 'none', border: 'none', color: 'inherit', padding: 0, cursor: 'pointer' }}>
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontWeight: 600 }}>{editingDate ? `${t('Edit')} (${editingDate})` : t('Manual entry & CSV import/backup')}</div>
            <div className="small muted">{t('Add a single reading, paste CSV rows, or export CSV backup.')}</div>
          </div>
          <Icon name={toolsOpen ? 'chevronUp' : 'chevronDown'} />
        </button>

        {toolsOpen && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--sep)', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="nut-grid2">
              <label className="nut-field">
                <span>{t('Date')}</span>
                <TextField type="date" value={inDate} onChange={e => setInDate(e.target.value)} />
              </label>
              <label className="nut-field">
                <span>{t('Body weight')} ({S.unit})</span>
                <NumberField className="field" nullable decimal value={inWeight} onChange={setInWeight} placeholder="75.0" />
              </label>
              <label className="nut-field">
                <span>BMI</span>
                <NumberField className="field" nullable decimal value={inBmi} onChange={setInBmi} placeholder="23.5" />
              </label>
              <label className="nut-field">
                <span>{t('Body fat %')}</span>
                <NumberField className="field" nullable decimal value={inFatPct} onChange={setInFatPct} placeholder="18.0" />
              </label>
              <label className="nut-field">
                <span>{t('Skeletal muscle')} (kg)</span>
                <NumberField className="field" nullable decimal value={inMuscle} onChange={setInMuscle} placeholder="35.0" />
              </label>
              <label className="nut-field">
                <span>{t('Body fat mass')} (kg)</span>
                <NumberField className="field" nullable decimal value={inFatMass} onChange={setInFatMass} placeholder="13.5" />
              </label>
            </div>
            <div className="row" style={{ gap: 8 }}>
              {editingDate && (
                <Button variant="tinted" size="sm" onClick={cancelEditRecord}>{t('Cancel')}</Button>
              )}
              <Button variant="primary" size="sm" onClick={saveSingle} style={{ flex: 1 }}>{t('Save record')}</Button>
              {editingDate && (
                <Button variant="tinted" size="sm" icon="trash" onClick={() => removeRecord(editingDate)} aria-label={t('Delete')} />
              )}
            </div>

            <div style={{ paddingTop: 10, borderTop: '1px solid var(--sep)' }}>
              <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>{t('Bulk paste CSV')}</div>
              <textarea
                className="nut-textarea"
                rows={3}
                value={csvText}
                onChange={e => setCsvText(e.target.value)}
                placeholder="2026-12-27,75.0,23.5,18.0,35.0,13.5"
              />
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                <Button size="sm" variant="tinted" onClick={mergeCsv} style={{ flex: 1 }}>{t('Merge CSV')}</Button>
                <Button size="sm" variant="tinted" icon="download" onClick={downloadCsv} disabled={!records.length}>{t('Export CSV')}</Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
