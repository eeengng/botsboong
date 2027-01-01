// Supplements & Medication Schedule tab inside /nutrition:
//   1. Schedule: Today's RDA/UL micronutrient gauges + time-slot supplement checklist + GLP-1 weekly med tracker
//   2. Stock: Per-bottle supplement inventory with remaining days & auto-deduct
//   3. Compare: Active-ingredient unit-cost comparison grouped by category
import { useMemo, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { todayISO } from '../lib/format.ts'
import {
  SCHEDULE_SLOTS, SUPPLEMENT_CATEGORIES, calibrateSupplementStock, categoryMetaOf,
  dailyMicronutrientSummary, deleteSupplementCompare, deleteSupplementItem,
  supplementCompareOf, supplementDayOf, supplementDoseCost, supplementInventoryOf, supplementStockEstimate,
  supplementUnitCost, syncSupplementNotifications, toggleSupplementTaken,
} from '../lib/nutrition/supplements.ts'
import {
  INJECTION_SITES, MED_CONDITION_TAGS, MEDICATION_PRESETS, deleteMedication,
  deleteMedicationDose, logMedicationDose, medicationLogsOf, medicationsOf, nextDoseInfo,
  saveMedication, syncMedicationNotifications,
} from '../lib/nutrition/medications.ts'
import { SupplementFormSheet } from './SupplementFormSheet.jsx'
import Icon from './Icon.jsx'
import { Button, NumberField, Segmented, TextField } from './ui.jsx'

const fmtWon = n => (n == null ? '-' : Number(n).toLocaleString('ko-KR') + '₩')

function SupplementCalibrateSheet({ item, est, close }) {
  const [openRem, setOpenRem] = useState(est.openBottleRemaining)
  const [spares, setSpares] = useState(est.unopenedBottles)
  const save = () => {
    useStore.getState().update(s => {
      calibrateSupplementStock(s, item.id, Math.max(0, openRem || 0), Math.max(0, spares || 0))
    })
    useUI.getState().toast(t('Updated remaining stock'))
    close()
  }
  return (
    <>
      <h3>{t('Calibrate stock')}</h3>
      <div className="small muted" style={{ marginBottom: 10 }}>{item.name}</div>
      <div className="nut-grid2" style={{ marginBottom: 14 }}>
        <label className="nut-field">
          <span>{t('Open bottle remaining ({0})', t('units'))}</span>
          <NumberField className="field" decimal value={openRem} onChange={v => setOpenRem(v || 0)} />
        </label>
        <label className="nut-field">
          <span>{t('Unopened bottles')}</span>
          <NumberField className="field" decimal={false} value={spares} onChange={v => setSpares(Math.max(0, v || 0))} />
        </label>
      </div>
      <div className="row" style={{ gap: 8 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}

function MedicationFormSheet({ editMed = null, close }) {
  const isEdit = Boolean(editMed?.id)
  const [preset, setPreset] = useState(editMed?.preset || 'mounjaro')
  const [name, setName] = useState(editMed?.name || 'Mounjaro')
  const [doseMg, setDoseMg] = useState(editMed?.currentDoseMg ?? 2.5)
  const [intervalDays, setIntervalDays] = useState(editMed?.intervalDays ?? 7)
  const [reminderTime, setReminderTime] = useState(editMed?.reminderTime || '09:00')
  const [remainingDoses, setRemainingDoses] = useState(editMed?.remainingDoses ?? 4)
  const [dosesPerPen, setDosesPerPen] = useState(editMed?.dosesPerPen ?? 4)
  const [pricePerPen, setPricePerPen] = useState(editMed?.pricePerPen ?? 0)

  const onPreset = k => {
    setPreset(k)
    const meta = MEDICATION_PRESETS.find(p => p.key === k)
    if (!meta) return
    if (k === 'mounjaro') { setName('Mounjaro'); setDoseMg(2.5) }
    else if (k === 'wegovy') { setName('Wegovy'); setDoseMg(0.25) }
    setIntervalDays(meta.defaultInterval)
    setDosesPerPen(meta.defaultDosesPerPen)
  }

  const presetMeta = MEDICATION_PRESETS.find(p => p.key === preset)

  const save = () => {
    if (!name.trim()) return
    useStore.getState().update(s => {
      saveMedication(s, {
        ...(isEdit ? { id: editMed.id } : {}),
        name: name.trim(),
        preset,
        currentDoseMg: doseMg,
        intervalDays,
        reminderTime: reminderTime || undefined,
        remainingDoses,
        dosesPerPen,
        pricePerPen: pricePerPen || undefined,
      })
    })
    void syncMedicationNotifications(useStore.getState().S)
    useUI.getState().toast(t('Saved'))
    close()
  }

  return (
    <>
      <h3>{isEdit ? t('Edit medication') : t('Add medication')}</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="nut-field">
          <span>{t('Preset')}</span>
          <Segmented
            of={t('Preset')}
            value={preset}
            onChange={onPreset}
            options={[
              { value: 'mounjaro', label: 'Mounjaro' },
              { value: 'wegovy', label: 'Wegovy' },
              { value: 'custom', label: t('Custom') },
            ]}
          />
        </div>
        <label className="nut-field">
          <span>{t('Medication name')}</span>
          <TextField value={name} onChange={e => setName(e.target.value)} />
        </label>
        <div className="nut-field">
          <span>{t('Current dose (mg)')}</span>
          <NumberField className="field" decimal value={doseMg} onChange={v => setDoseMg(v || 0)} />
          {presetMeta?.doses?.length > 0 && (
            <div className="nut-chips" style={{ marginTop: 4 }}>
              {presetMeta.doses.map(d => (
                <button key={d} type="button" className={'chip' + (doseMg === d ? ' on' : '')} onClick={() => setDoseMg(d)}>
                  {d} mg
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Interval (days)')}</span>
            <NumberField className="field" decimal={false} value={intervalDays} onChange={v => setIntervalDays(Math.max(1, v || 7))} />
          </label>
          <label className="nut-field">
            <span>{t('Reminder time')}</span>
            <TextField type="time" value={reminderTime} onChange={e => setReminderTime(e.target.value)} />
          </label>
        </div>
        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Remaining doses')}</span>
            <NumberField className="field" decimal={false} value={remainingDoses} onChange={v => setRemainingDoses(Math.max(0, v || 0))} />
          </label>
          <label className="nut-field">
            <span>{t('Price per pen (KRW)')}</span>
            <NumberField className="field" decimal={false} value={pricePerPen} onChange={v => setPricePerPen(Math.max(0, v || 0))} />
          </label>
        </div>
      </div>
      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}

function LogDoseSheet({ med, recommendedSite, close }) {
  const presetMeta = MEDICATION_PRESETS.find(p => p.key === med.preset)
  const [date, setDate] = useState(todayISO())
  const [doseMg, setDoseMg] = useState(med.currentDoseMg || 2.5)
  const [site, setSite] = useState(recommendedSite || 'abdomen_l')
  const [tags, setTags] = useState([])
  const [note, setNote] = useState('')

  const toggleTag = k => setTags(list => (list.includes(k) ? list.filter(x => x !== k) : [...list, k]))

  const save = () => {
    useStore.getState().update(s => {
      logMedicationDose(s, { medId: med.id, d: date, doseMg, site, tags, note })
    })
    void syncMedicationNotifications(useStore.getState().S)
    useUI.getState().toast(t('Dose logged'))
    close()
  }

  return (
    <>
      <h3>{med.name} · {t('Log dose')}</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Date')}</span>
            <TextField type="date" value={date} onChange={e => setDate(e.target.value)} />
          </label>
          <label className="nut-field">
            <span>{t('Dose (mg)')}</span>
            <NumberField className="field" decimal value={doseMg} onChange={v => setDoseMg(v || 0)} />
          </label>
        </div>
        {presetMeta?.doses?.length > 0 && (
          <div className="nut-chips">
            {presetMeta.doses.map(d => (
              <button key={d} type="button" className={'chip' + (doseMg === d ? ' on' : '')} onClick={() => setDoseMg(d)}>
                {d} mg
              </button>
            ))}
          </div>
        )}
        <div className="nut-field">
          <span>{t('Injection site')}</span>
          <div className="nut-chips" style={{ marginTop: 2 }}>
            {INJECTION_SITES.map(s => (
              <button key={s.key} type="button" className={'chip' + (site === s.key ? ' on' : '')} onClick={() => setSite(s.key)}>
                {t(s.label)}{s.key === recommendedSite ? ' ★' : ''}
              </button>
            ))}
          </div>
        </div>
        <div className="nut-field">
          <span>{t('Condition / side effects')}</span>
          <div className="nut-chips" style={{ marginTop: 2 }}>
            {MED_CONDITION_TAGS.map(tg => (
              <button key={tg.key} type="button" className={'chip' + (tags.includes(tg.key) ? ' on' : '')} onClick={() => toggleTag(tg.key)}>
                {t(tg.label)}
              </button>
            ))}
          </div>
        </div>
        <label className="nut-field">
          <span>{t('Note (optional)')}</span>
          <TextField value={note} onChange={e => setNote(e.target.value)} placeholder={t('e.g. Appetite low on day 2')} />
        </label>
      </div>
      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}

export function SupplementsTab({ iso }) {
  const S = useStore(st => st.S)
  const [sub, setSub] = useState('schedule')
  const [collapsed, setCollapsed] = useState({})

  const inv = useMemo(() => supplementInventoryOf(S), [S.supplementInventory])
  const cmp = useMemo(() => supplementCompareOf(S), [S.supplementCompare])
  const day = useMemo(() => supplementDayOf(S, iso), [S.supplementDays, iso])
  const rdaList = useMemo(() => dailyMicronutrientSummary(S, iso), [S.supplementInventory, S.supplementDays, iso])
  const meds = useMemo(() => medicationsOf(S), [S.medications])
  const medLogs = useMemo(() => medicationLogsOf(S), [S.medicationLogs])

  const openAddSupp = (mode = 'inventory', editItem = null) => {
    useUI.getState().openSheet(close => <SupplementFormSheet mode={mode} editItem={editItem} close={close} />)
  }
  const openMedForm = (editMed = null) => {
    useUI.getState().openSheet(close => <MedicationFormSheet editMed={editMed} close={close} />)
  }
  const openLogDose = (med, recSite) => {
    useUI.getState().openSheet(close => <LogDoseSheet med={med} recommendedSite={recSite} close={close} />)
  }
  const openCalibrate = (item, est) => {
    useUI.getState().openSheet(close => <SupplementCalibrateSheet item={item} est={est} close={close} />)
  }

  const toggleTaken = id => {
    useStore.getState().update(s => { toggleSupplementTaken(s, iso, id) })
  }

  const toggleCat = key => setCollapsed(c => ({ ...c, [key]: !c[key] }))

  const activeInvCats = SUPPLEMENT_CATEGORIES.filter(c => inv.some(it => (it.category || 'other') === c.key))
  const activeCmpCats = SUPPLEMENT_CATEGORIES.filter(c => cmp.some(it => (it.category || 'other') === c.key))

  return (
    <>
      <div style={{ marginBottom: 10 }}>
        <Segmented
          of={t('Supplements')}
          value={sub}
          onChange={setSub}
          options={[
            { value: 'schedule', label: t('Schedule & Meds') },
            { value: 'stock', label: t('Stock') },
            { value: 'compare', label: t('Cost value') },
          ]}
        />
      </div>

      {sub === 'schedule' && (
        <>
          {/* 1. Daily Supplement Schedule Checklist (always stays anchored at top) */}
          <div className="card">
            <div className="row between" style={{ marginBottom: 8, gap: 8 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{t('Supplement schedule')}</div>
                <div className="small muted">{t('Tap to check off — auto-deducts stock.')}</div>
              </div>
              <Button size="sm" variant="primary" icon="plus" onClick={() => openAddSupp('inventory')}>
                {t('Add')}
              </Button>
            </div>

            {inv.length === 0 ? (
              <div className="small muted" style={{ padding: '12px 0', textAlign: 'center' }}>
                {t('Add your supplements via NIH DSLD search or screenshot OCR.')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {SCHEDULE_SLOTS.map(sl => {
                  const list = inv.filter(it => (it.scheduleSlot || 'breakfast') === sl.key)
                  if (!list.length) return null
                  return (
                    <div key={sl.key}>
                      <div className="small dim" style={{ fontWeight: 600, marginBottom: 4 }}>{t(sl.label)}</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {list.map(it => {
                          const checked = Number(day.taken?.[it.id]) > 0
                          const est = supplementStockEstimate(S, it)
                          return (
                            <div
                              key={it.id}
                              className="row between"
                              style={{
                                width: '100%', padding: '10px 10px 10px 12px', borderRadius: 10,
                                border: '1px solid ' + (checked ? 'var(--green)' : 'var(--sep)'),
                                background: checked ? 'color-mix(in srgb, var(--green) 12%, var(--surface-2))' : 'var(--surface-2)',
                                gap: 6, boxSizing: 'border-box',
                              }}
                            >
                              <button
                                type="button"
                                onClick={() => toggleTaken(it.id)}
                                style={{
                                  flex: 1, minWidth: 0, textAlign: 'left', background: 'none',
                                  border: 'none', color: 'inherit', padding: 0, cursor: 'pointer',
                                }}
                              >
                                <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                  <span style={{ fontWeight: 600, textDecoration: checked ? 'line-through' : 'none', opacity: checked ? 0.75 : 1 }}>
                                    {it.name}
                                  </span>
                                  {it.category === 'medicine' && (
                                    <span className="tag" style={{ fontSize: 10, padding: '1px 6px', color: 'var(--blue)', background: 'color-mix(in srgb, var(--blue) 14%, transparent)' }}>
                                      {t('Medicine')}
                                    </span>
                                  )}
                                </div>
                                <div className="small muted">
                                  {it.servingCount || 1} {t('units')}
                                  {it.reminderTime ? ` · ⏰ ${it.reminderTime}` : ''}
                                  {est.daysLeft != null ? ` · D-${est.daysLeft}` : ''}
                                </div>
                              </button>
                              <button
                                type="button"
                                className="tag"
                                onClick={() => toggleTaken(it.id)}
                                style={{
                                  color: checked ? 'var(--green)' : 'var(--label-2)',
                                  background: 'var(--surface)',
                                  border: 'none',
                                  cursor: 'pointer',
                                  flexShrink: 0,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {checked ? '✓ ' + t('Taken') : t('Take')}
                              </button>
                              <button type="button" className="iconbtn" aria-label={t('Edit')} onClick={() => openAddSupp('inventory', it)} style={{ width: 28, height: 28 }}>
                                <Icon name="pencil" />
                              </button>
                              <button
                                type="button"
                                className="iconbtn"
                                aria-label={t('Delete')}
                                onClick={() => {
                                  useStore.getState().update(s => deleteSupplementItem(s, it.id))
                                  void syncSupplementNotifications(useStore.getState().S)
                                }}
                                style={{ width: 28, height: 28 }}
                              >
                                <Icon name="trash" />
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* 2. GLP-1 / Weekly Medication Schedule (Mounjaro, Wegovy, etc.) */}
          <div className="card">
            <div className="row between" style={{ marginBottom: 8, gap: 8 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{t('Medication schedule (GLP-1)')}</div>
                <div className="small muted">{t('Track weekly doses, site rotation & pen stock.')}</div>
              </div>
              <Button size="sm" variant="tinted" icon="plus" onClick={() => openMedForm()}>
                {t('Add')}
              </Button>
            </div>

            {meds.length === 0 ? (
              <div className="small muted" style={{ padding: '10px 0', textAlign: 'center' }}>
                {t('No medications scheduled (e.g. Mounjaro, Wegovy).')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {meds.map(m => {
                  const info = nextDoseInfo(m, medLogs)
                  const recSiteLbl = INJECTION_SITES.find(x => x.key === info.recommendedSite)?.label || ''
                  const myLogs = medLogs.filter(l => l.medId === m.id).slice(0, 4)
                  return (
                    <div key={m.id} style={{ padding: 10, borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--sep)' }}>
                      <div className="row between" style={{ gap: 6, marginBottom: 6 }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 700 }}>{m.name} · {m.currentDoseMg} mg</div>
                          <div className="small muted">
                            {t('Next')}: <b>{info.nextDate}</b> ({info.daysUntil <= 0 ? t('Due today') : `D-${info.daysUntil}`})
                            {m.reminderTime ? ` · ⏰ ${m.reminderTime}` : ''}
                          </div>
                          <div className="small dim">
                            {t('Suggested site')}: {t(recSiteLbl)} · {t('Remaining doses')}: {m.remainingDoses ?? 0}
                          </div>
                        </div>
                        <div className="row" style={{ gap: 4 }}>
                          <button type="button" className="iconbtn" aria-label={t('Edit')} onClick={() => openMedForm(m)}>
                            <Icon name="pencil" />
                          </button>
                          <button
                            type="button"
                            className="iconbtn"
                            aria-label={t('Delete')}
                            onClick={() => {
                              useStore.getState().update(s => deleteMedication(s, m.id))
                              void syncMedicationNotifications(useStore.getState().S)
                            }}
                          >
                            <Icon name="trash" />
                          </button>
                        </div>
                      </div>
                      <Button size="sm" variant="primary" onClick={() => openLogDose(m, info.recommendedSite)} style={{ width: '100%' }}>
                        {t('Log dose')} ({m.currentDoseMg} mg)
                      </Button>
                      {myLogs.length > 0 && (
                        <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--sep)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {myLogs.map(lg => {
                            const sLbl = INJECTION_SITES.find(x => x.key === lg.site)?.label
                            return (
                              <div key={lg.id} className="row between small muted">
                                <span>
                                  <b>{lg.d}</b> · {lg.doseMg} mg{sLbl ? ` · ${t(sLbl)}` : ''}
                                  {lg.note ? ` · ${lg.note}` : ''}
                                </span>
                                <button
                                  type="button"
                                  className="iconbtn"
                                  aria-label={t('Delete')}
                                  onClick={() => useStore.getState().update(s => deleteMedicationDose(s, lg.id))}
                                  style={{ width: 22, height: 22 }}
                                >
                                  <Icon name="xmark" />
                                </button>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* 3. Daily Micronutrient RDA / UL Gauge (placed below schedule so toggling never shifts buttons) */}
          {rdaList.length > 0 && (
            <div className="card">
              <div className="row between" style={{ marginBottom: 8 }}>
                <span style={{ fontWeight: 600 }}>{t('Daily micronutrient intake')}</span>
                <span className="small dim">{t('RDA / UL')}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {rdaList.map(r => (
                  <div key={r.key}>
                    <div className="row between small" style={{ marginBottom: 3 }}>
                      <span style={{ fontWeight: 600 }}>
                        {t(r.label)}
                        {r.overUl && (
                          <span className="tag" style={{ marginLeft: 6, color: 'var(--red)', background: 'color-mix(in srgb, var(--red) 15%, transparent)' }}>
                            {t('Over UL')}
                          </span>
                        )}
                      </span>
                      <span className="muted" style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {r.amount}{r.unit} / {r.rda}{r.unit} ({r.pctRda}%)
                      </span>
                    </div>
                    <div className="nut-macro-track">
                      <div
                        className="nut-bar-fill"
                        style={{
                          width: Math.min(100, r.pctRda) + '%',
                          background: r.overUl ? 'var(--red)' : r.pctRda >= 100 ? 'var(--green)' : 'var(--blue)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {sub === 'stock' && (
        <>
          <div className="card">
            <div className="row between">
              <div>
                <div style={{ fontWeight: 600 }}>{t('Supplement stock')}</div>
                <div className="small muted">{t('Remaining capsules update automatically as you check off doses.')}</div>
              </div>
              <Button size="sm" variant="primary" icon="plus" onClick={() => openAddSupp('inventory')}>
                {t('Add')}
              </Button>
            </div>
          </div>

          {inv.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '22px 16px' }}>
              <div className="small muted">{t('No supplements in stock yet.')}</div>
            </div>
          ) : (
            activeInvCats.map(cat => {
              const items = inv.filter(it => (it.category || 'other') === cat.key)
              const isCollapsed = !!collapsed['inv_' + cat.key]
              return (
                <div key={cat.key} style={{ marginBottom: 10 }}>
                  <button
                    type="button"
                    className="row between"
                    onClick={() => toggleCat('inv_' + cat.key)}
                    style={{ width: '100%', background: 'none', border: 'none', color: 'inherit', padding: '4px 2px 6px', cursor: 'pointer' }}
                  >
                    <span className="small" style={{ fontWeight: 700 }}>{t(cat.label)} ({items.length})</span>
                    <Icon name={isCollapsed ? 'chevronDown' : 'chevronUp'} />
                  </button>
                  {!isCollapsed && items.map(item => {
                    const est = supplementStockEstimate(S, item)
                    const unitCost = supplementUnitCost(item)
                    const low = est.openBottlePct <= 20 && est.unopenedBottles === 0
                    return (
                      <div className="card" key={item.id}>
                        <div className="row between" style={{ marginBottom: 6, gap: 6 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontWeight: 700 }}>{item.name}</div>
                            <div className="small muted">
                              {item.brand ? `${item.brand} · ` : ''}
                              {unitCost != null ? `${fmtWon(unitCost)} / ${cat.unitLabel}` : ''}
                            </div>
                          </div>
                          <div className="row" style={{ gap: 4 }}>
                            <button type="button" className="iconbtn" aria-label={t('Edit')} onClick={() => openAddSupp('inventory', item)}>
                              <Icon name="pencil" />
                            </button>
                            <button
                              type="button"
                              className="iconbtn"
                              aria-label={t('Delete')}
                              onClick={() => {
                                useStore.getState().update(s => deleteSupplementItem(s, item.id))
                                void syncSupplementNotifications(useStore.getState().S)
                              }}
                            >
                              <Icon name="trash" />
                            </button>
                          </div>
                        </div>
                        <div className="row between" style={{ marginBottom: 4, gap: 6 }}>
                          <div>
                            <span style={{ fontSize: 'var(--fs-title3)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                              {est.openBottleRemaining}
                            </span>
                            <span className="small muted"> / {est.countPerBottle} {t('units')} ({est.openBottlePct}%)</span>
                          </div>
                          <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                            {est.unopenedBottles > 0 && (
                              <span className="tag" style={{ background: 'color-mix(in srgb, var(--blue) 16%, var(--surface-2))', color: 'var(--blue)' }}>
                                {t('+{0} unopened', String(est.unopenedBottles))}
                              </span>
                            )}
                            <span className="small" style={{ color: low ? 'var(--orange)' : 'var(--label-2)', fontWeight: 600 }}>
                              {est.daysLeft != null ? `D-${est.daysLeft}` : `${est.remainingServings} ${t('servings')}`}
                            </span>
                          </div>
                        </div>
                        <div className="nut-bar-track" aria-hidden="true">
                          <div className="nut-bar-fill" style={{ width: est.openBottlePct + '%', background: low ? 'var(--orange)' : 'var(--teal)' }} />
                        </div>
                        <div className="row" style={{ gap: 6, marginTop: 8 }}>
                          <Button size="sm" variant="tinted" onClick={() => openCalibrate(item, est)} style={{ flex: 1 }}>
                            {t('Calibrate')}
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })
          )}
        </>
      )}

      {sub === 'compare' && (
        <>
          <div className="card">
            <div className="row between">
              <div>
                <div style={{ fontWeight: 600 }}>{t('Supplement value compare')}</div>
                <div className="small muted">{t('Compare price per active ingredient unit across brands.')}</div>
              </div>
              <Button size="sm" variant="primary" icon="plus" onClick={() => openAddSupp('compare')}>
                {t('Add')}
              </Button>
            </div>
          </div>

          {cmp.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: '22px 16px' }}>
              <div className="small muted">{t('No supplements in comparison yet.')}</div>
            </div>
          ) : (
            activeCmpCats.map(cat => {
              const items = cmp.filter(it => (it.category || 'other') === cat.key)
              const isCollapsed = !!collapsed['cmp_' + cat.key]
              return (
                <div key={cat.key} style={{ marginBottom: 10 }}>
                  <button
                    type="button"
                    className="row between"
                    onClick={() => toggleCat('cmp_' + cat.key)}
                    style={{ width: '100%', background: 'none', border: 'none', color: 'inherit', padding: '4px 2px 6px', cursor: 'pointer' }}
                  >
                    <span className="small" style={{ fontWeight: 700 }}>{t(cat.label)} · {cat.unitLabel} ({items.length})</span>
                    <Icon name={isCollapsed ? 'chevronDown' : 'chevronUp'} />
                  </button>
                  {!isCollapsed && items.map((item, idx) => {
                    const unitCost = supplementUnitCost(item)
                    const doseCost = supplementDoseCost(item)
                    return (
                      <div className={'card' + (idx === 0 ? ' nut-rank-best' : '')} key={item.id}>
                        <div className="row between" style={{ gap: 8 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                              <span className="nut-rank-num">#{idx + 1}</span>
                              <span style={{ fontWeight: 700 }}>{item.name}</span>
                              {idx === 0 && (
                                <span className="tag" style={{ color: 'var(--green)', background: 'color-mix(in srgb, var(--green) 16%, transparent)' }}>
                                  {t('Best')}
                                </span>
                              )}
                            </div>
                            <div className="small muted" style={{ marginTop: 2 }}>
                              {item.brand ? `${item.brand} · ` : ''}
                              {fmtWon(item.price)} · {item.totalCount} {t('units')}
                              {item.purchasedDate ? ` · ${item.purchasedDate}` : ''}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: 'var(--fs-title3)', color: idx === 0 ? 'var(--green)' : 'inherit', fontVariantNumeric: 'tabular-nums' }}>
                              {fmtWon(unitCost)}
                            </div>
                            <div className="small dim">/ {cat.unitLabel}</div>
                            {doseCost != null && (
                              <div className="small muted" style={{ marginTop: 2 }}>
                                {t('Per dose ({0})', `${item.servingCount || 1} ${t('units')}`)} {fmtWon(doseCost)}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="row" style={{ justifyContent: 'flex-end', gap: 4, marginTop: 6 }}>
                          <button type="button" className="iconbtn" aria-label={t('Edit')} onClick={() => openAddSupp('compare', item)}>
                            <Icon name="pencil" />
                          </button>
                          <button
                            type="button"
                            className="iconbtn"
                            aria-label={t('Delete')}
                            onClick={() => useStore.getState().update(s => deleteSupplementCompare(s, item.id))}
                          >
                            <Icon name="trash" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })
          )}
        </>
      )}
    </>
  )
}
