// Built-in Nutrition diary screen (/nutrition): opened from the Home Nutrition card.
// Displays daily calorie & macro targets (integrated with openGym weight & workouts),
// water intake, and four meal slots with MFDS + Open Food Facts search & barcode logging.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { fmtDate, todayISO } from '../lib/format.ts'
import { t } from '../lib/i18n.js'
import { dayTotals, slotTotals } from '../lib/nutrition/macros.ts'
import { computeNutritionTarget } from '../lib/nutrition/tdee.ts'
import {
  MEAL_SLOT_LABEL, WATER_STEP_ML, addMealSlot, addWater, copyDayMealsIds,
  dayOf, mealSlotsOf, moveMealSlot, removeMealEntries, removeMealEntry, removeMealSlot,
  shiftISO, updateMealGrams,
} from '../lib/nutrition/diary.ts'
import { FoodSearchSheet } from '../components/FoodSearchSheet.jsx'
import { MealPhotoSheet } from '../components/MealPhotoSheet.jsx'
import { NutritionSettingsSheet } from '../components/NutritionSettingsSheet.jsx'
import { ProteinInventoryTab } from '../components/ProteinInventoryTab.jsx'
import { ProteinCompareTab } from '../components/ProteinCompareTab.jsx'
import { SupplementsTab } from '../components/SupplementsTab.jsx'
import Icon from '../components/Icon.jsx'
import { Button, NumberField, Segmented, TextField } from '../components/ui.jsx'
import './Nutrition.css'

const pct = (v, target) => {
  if (!(target > 0)) return '0%'
  return Math.min(100, Math.round((v / target) * 100)) + '%'
}

function EditGramsSheet({ iso, entry, close }) {
  const [grams, setGrams] = useState(entry.grams)
  const save = () => {
    useStore.getState().update(s => {
      updateMealGrams(s, iso, entry.id, Math.max(1, grams || 1))
    })
    close()
  }
  return (
    <>
      <h3>{entry.name}</h3>
      <label className="nut-field" style={{ marginBottom: 14 }}>
        <span>{t('Amount (g)')}</span>
        <NumberField className="field" decimal value={grams} onChange={v => setGrams(v || 0)} />
      </label>
      <div className="row" style={{ gap: 8 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}

export default function Nutrition() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const S = useStore(st => st.S)
  const rawTab = params.get('tab')
  const [iso, setIso] = useState(todayISO())
  const [viewTab, setViewTab] = useState(
    rawTab === 'stock' || rawTab === 'compare' || rawTab === 'protein' ? 'protein' : (rawTab || 'diary'),
  )
  const [proteinSub, setProteinSub] = useState(rawTab === 'compare' ? 'compare' : 'stock')
  const [editingSlots, setEditingSlots] = useState(false)
  const [addingSlot, setAddingSlot] = useState(false)
  const [newSlotName, setNewSlotName] = useState('')
  const [lastCopied, setLastCopied] = useState(null) // { iso, ids }
  const touchRef = useRef(null)

  const TAB_ORDER = ['diary', 'protein', 'supps']
  const onTouchStart = e => {
    if (e.touches?.length !== 1) return
    const target = e.target
    if (target?.closest?.('input, textarea, select, .nut-chips, .nut-thumb-strip')) return
    const t0 = e.touches[0]
    touchRef.current = { x: t0.clientX, y: t0.clientY }
  }
  const onTouchEnd = e => {
    const start = touchRef.current
    touchRef.current = null
    if (!start || !e.changedTouches?.length) return
    const t1 = e.changedTouches[0]
    const dx = t1.clientX - start.x
    const dy = t1.clientY - start.y
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return
    const curIdx = TAB_ORDER.indexOf(viewTab)
    if (curIdx < 0) return
    const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1
    if (nextIdx >= 0 && nextIdx < TAB_ORDER.length) setViewTab(TAB_ORDER[nextIdx])
  }

  const day = useMemo(() => dayOf(S, iso), [S.nutritionDays, iso])
  const slots = useMemo(() => mealSlotsOf(S), [S.nutritionProfile])
  const slotTitle = sc => (sc.label ? sc.label : t(MEAL_SLOT_LABEL[sc.id] || sc.id))
  const totals = useMemo(() => dayTotals(day), [day])
  const target = useMemo(() => computeNutritionTarget(S, iso), [S.nutritionProfile, S.bodyweight, S.workouts, iso])
  const left = target.kcal - totals.kcal
  const over = left < 0
  const isToday = iso === todayISO()

  const openAdd = (slot = 'lunch') => {
    useUI.getState().openSheet(close => (
      <FoodSearchSheet iso={iso} initialSlot={slot} close={close} />
    ))
  }

  const openMealPhoto = (slot = 'lunch') => {
    useUI.getState().openSheet(close => (
      <MealPhotoSheet iso={iso} initialSlot={slot} close={close} />
    ))
  }

  const openSettings = () => {
    useUI.getState().openSheet(close => <NutritionSettingsSheet close={close} />)
  }

  const openEdit = entry => {
    useUI.getState().openSheet(close => <EditGramsSheet iso={iso} entry={entry} close={close} />)
  }

  useEffect(() => {
    if (params.get('add') === '1') {
      setParams({}, { replace: true })
      openAdd('lunch')
    }
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  const copyYesterday = () => {
    const prev = shiftISO(iso, -1)
    let ids = []
    useStore.getState().update(s => {
      ids = copyDayMealsIds(s, prev, iso)
    })
    if (ids.length > 0) {
      setLastCopied({ iso, ids })
      useUI.getState().toast(t('Copied {0} items from yesterday', String(ids.length)))
    } else {
      useUI.getState().toast(t('Nothing logged yesterday'))
    }
  }

  const undoCopyYesterday = () => {
    if (!lastCopied || !lastCopied.ids?.length) return
    useStore.getState().update(s => {
      removeMealEntries(s, lastCopied.iso, lastCopied.ids)
    })
    setLastCopied(null)
    useUI.getState().toast(t('Undid copied meals'))
  }

  return (
    <div className="narrow" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="hdr">
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="iconbtn" onClick={() => nav('/home')} aria-label={t('Back')}>
            <Icon name="chevronLeft" />
          </button>
          <div>
            <h1>{t('Nutrition')}</h1>
            <div className="sub">{isToday ? t('Today') : fmtDate(iso, true)}</div>
          </div>
        </div>
        <button type="button" className="iconbtn" onClick={openSettings} aria-label={t('Nutrition goals')}>
          <Icon name="gear" />
        </button>
      </div>

      <div style={{ marginBottom: 12 }}>
        <Segmented
          of={t('Nutrition')}
          value={viewTab}
          onChange={setViewTab}
          options={[
            { value: 'diary', label: t('Diary') },
            { value: 'protein', label: t('Protein') },
            { value: 'supps', label: t('Supplements') },
          ]}
        />
      </div>

      {viewTab === 'protein' ? (
        <>
          <div style={{ marginBottom: 10 }}>
            <Segmented
              of={t('Protein')}
              value={proteinSub}
              onChange={setProteinSub}
              options={[
                { value: 'stock', label: t('Stock') },
                { value: 'compare', label: t('Value compare') },
              ]}
            />
          </div>
          {proteinSub === 'compare' ? <ProteinCompareTab /> : <ProteinInventoryTab iso={iso} />}
        </>
      ) : viewTab === 'supps' ? (
        <SupplementsTab iso={iso} />
      ) : (
        <>
      <div className="card">
        <div className="nut-head-date">
          <button type="button" className="iconbtn" onClick={() => setIso(d => shiftISO(d, -1))} aria-label={t('Previous day')}>
            <Icon name="chevronLeft" />
          </button>
          <div className="nut-date-label">
            <span>{isToday ? t('Today') : fmtDate(iso, true)}</span>
            {!isToday && (
              <Button size="sm" variant="ghost" onClick={() => setIso(todayISO())}>{t('Today')}</Button>
            )}
          </div>
          <button type="button" className="iconbtn" onClick={() => setIso(d => shiftISO(d, 1))} aria-label={t('Next day')}>
            <Icon name="chevronRight" />
          </button>
        </div>

        <div className="nut-kcal-row">
          <div>
            <span className="nut-kcal-big">{totals.kcal}</span>
            <span className="nut-kcal-sub"> / {target.kcal} kcal</span>
          </div>
          <span className="tag" style={{ color: over ? 'var(--orange)' : 'var(--green)', background: 'var(--surface-2)' }}>
            {over ? t('{0} kcal over target', String(Math.abs(left))) : t('{0} kcal remaining', String(left))}
          </span>
        </div>

        {target.workoutKcal > 0 && (
          <div className="small muted" style={{ marginTop: 4 }}>
            {t('Includes +{0} kcal from today’s training', String(target.workoutKcal))}
          </div>
        )}

        <div className="nut-bar-track" aria-hidden="true">
          <div
            className="nut-bar-fill"
            style={{ width: pct(totals.kcal, target.kcal), background: over ? 'var(--orange)' : 'var(--green)' }}
          />
        </div>

        <div className="nut-macros">
          <div className="nut-macro">
            <div className="nut-macro-lbl"><span>{t('Protein')}</span><span>{target.protein}g</span></div>
            <div className="nut-macro-val">{totals.protein}g</div>
            <div className="nut-macro-track">
              <div className="nut-bar-fill" style={{ width: pct(totals.protein, target.protein), background: 'var(--teal)' }} />
            </div>
          </div>
          <div className="nut-macro">
            <div className="nut-macro-lbl"><span>{t('Carbs')}</span><span>{target.carbs}g</span></div>
            <div className="nut-macro-val">{totals.carbs}g</div>
            <div className="nut-macro-track">
              <div className="nut-bar-fill" style={{ width: pct(totals.carbs, target.carbs), background: 'var(--blue)' }} />
            </div>
          </div>
          <div className="nut-macro">
            <div className="nut-macro-lbl"><span>{t('Fat')}</span><span>{target.fat}g</span></div>
            <div className="nut-macro-val">{totals.fat}g</div>
            <div className="nut-macro-track">
              <div className="nut-bar-fill" style={{ width: pct(totals.fat, target.fat), background: 'var(--orange)' }} />
            </div>
          </div>
        </div>

        <div className="nut-water">
          <div>
            <div className="small muted">{t('Water')}</div>
            <div style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{totals.waterMl} ml</div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <Button size="sm" variant="tinted" onClick={() => useStore.getState().update(s => addWater(s, iso, -WATER_STEP_ML))}>
              -{WATER_STEP_ML}
            </Button>
            <Button size="sm" variant="tinted" onClick={() => useStore.getState().update(s => addWater(s, iso, WATER_STEP_ML))}>
              +{WATER_STEP_ML} ml
            </Button>
            <Button size="sm" variant="tinted" onClick={() => useStore.getState().update(s => addWater(s, iso, 500))}>
              +500 ml
            </Button>
          </div>
        </div>

        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <Button variant="primary" icon="plus" onClick={() => openAdd('lunch')} style={{ flex: 1, whiteSpace: 'nowrap' }}>
            {t('Add food')}
          </Button>
          <Button variant="tinted" icon="camera" onClick={() => openMealPhoto('lunch')} style={{ width: 'auto', flexShrink: 0, whiteSpace: 'nowrap' }}>
            {t('Meal photo')}
          </Button>
        </div>
        <div style={{ marginTop: 6 }}>
          <Button size="sm" variant="ghost" onClick={copyYesterday} style={{ width: '100%' }}>
            {t('Copy yesterday')}
          </Button>
        </div>
        {lastCopied && lastCopied.iso === iso && (
          <div className="row between" style={{ marginTop: 8, padding: '8px 10px', borderRadius: 10, background: 'var(--surface-2)', gap: 8 }}>
            <span className="small muted">{t('Copied {0} items from yesterday', String(lastCopied.ids.length))}</span>
            <Button size="xs" variant="tinted" onClick={undoCopyYesterday}>{t('Undo')}</Button>
          </div>
        )}
      </div>

      <div className="row between" style={{ marginBottom: 8, gap: 6 }}>
        <Button size="sm" variant="ghost" icon="plus" onClick={() => setAddingSlot(v => !v)}>
          {t('Add snack')}
        </Button>
        <Button size="sm" variant={editingSlots ? 'tinted' : 'ghost'} onClick={() => setEditingSlots(v => !v)}>
          {editingSlots ? t('Done') : t('Reorder')}
        </Button>
      </div>

      {addingSlot && (
        <div className="card" style={{ padding: '10px 12px' }}>
          <div className="row" style={{ gap: 6 }}>
            <TextField
              value={newSlotName}
              onChange={e => setNewSlotName(e.target.value)}
              placeholder={t('e.g. Snack 2, Pre-workout')}
              style={{ flex: 1 }}
            />
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                useStore.getState().update(s => { addMealSlot(s, newSlotName) })
                setNewSlotName('')
                setAddingSlot(false)
              }}
            >
              {t('Add')}
            </Button>
          </div>
        </div>
      )}

      {slots.map((sc, idx) => {
        const slot = sc.id
        const entries = (day.entries || []).filter(e => e.slot === slot)
        const st = slotTotals(day, slot)
        return (
          <div className="card" key={slot}>
            <div className="row between" style={{ gap: 6 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{slotTitle(sc)}</div>
                <div className="small muted">
                  {st.kcal} kcal · P {st.protein}g · C {st.carbs}g · F {st.fat}g
                </div>
              </div>
              {editingSlots ? (
                <div className="row" style={{ gap: 4 }}>
                  <button
                    type="button"
                    className="iconbtn"
                    aria-label={t('Move up')}
                    disabled={idx === 0}
                    onClick={() => useStore.getState().update(s => { moveMealSlot(s, slot, -1) })}
                  >
                    <Icon name="chevronUp" />
                  </button>
                  <button
                    type="button"
                    className="iconbtn"
                    aria-label={t('Move down')}
                    disabled={idx === slots.length - 1}
                    onClick={() => useStore.getState().update(s => { moveMealSlot(s, slot, 1) })}
                  >
                    <Icon name="chevronDown" />
                  </button>
                  {sc.custom && (
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={t('Delete')}
                      onClick={() => useStore.getState().update(s => { removeMealSlot(s, slot) })}
                    >
                      <Icon name="trash" />
                    </button>
                  )}
                </div>
              ) : (
                <Button size="sm" variant="tinted" icon="plus" onClick={() => openAdd(slot)}>
                  {t('Add')}
                </Button>
              )}
            </div>

            {entries.length > 0 && (
              <div className="nut-slot-list">
                {entries.map(entry => (
                  <div className="nut-entry" key={entry.id}>
                    <button type="button" className="nut-entry-main" onClick={() => openEdit(entry)}>
                      <div className="nut-entry-name">{entry.name}</div>
                      <div className="nut-entry-meta">
                        {entry.grams}g · P {entry.macros.protein}g · C {entry.macros.carbs}g · F {entry.macros.fat}g
                      </div>
                    </button>
                    <span className="nut-entry-kcal">{entry.macros.kcal} kcal</span>
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={t('Delete')}
                      onClick={() => useStore.getState().update(s => removeMealEntry(s, iso, entry.id))}
                    >
                      <Icon name="xmark" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
        </>
      )}
    </div>
  )
}
