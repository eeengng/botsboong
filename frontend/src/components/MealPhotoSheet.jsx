// Meal photo AI analysis sheet (separate from nutrition label OCR):
// Uploads 1+ meal photos, infers dish names, estimated gram portions & macros via Gemini BYOK,
// lets the user review/edit/delete/add items, and logs them into the chosen meal slot.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { scaleMacros } from '../lib/nutrition/macros.ts'
import { MEAL_SLOT_LABEL, addMealEntry, mealSlotsOf } from '../lib/nutrition/diary.ts'
import { parseMealPhotoImages } from '../lib/nutrition/food-client.ts'
import { getVisionApiKey, setVisionApiKey } from '../lib/nutrition/protein.ts'
import Icon from './Icon.jsx'
import { Button, NumberField, Segmented, TextField } from './ui.jsx'

export function MealPhotoSheet({ iso, initialSlot = 'lunch', close }) {
  const S = useStore(st => st.S)
  const fileRef = useRef(null)
  const slots = mealSlotsOf(S)
  const slotLabel = sc => (sc.label ? sc.label : t(MEAL_SLOT_LABEL[sc.id] || sc.id))

  const [slot, setSlot] = useState(initialSlot)
  const [photos, setPhotos] = useState([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [drafts, setDrafts] = useState([])
  const [keyOpen, setKeyOpen] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  const [keyDraft, setKeyDraft] = useState('')

  useEffect(() => {
    getVisionApiKey().then(k => setHasKey(!!k)).catch(() => {})
    return () => {
      photos.forEach(p => { if (p.url) try { URL.revokeObjectURL(p.url) } catch { /* */ } })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const analyze = async (files, overrideKey) => {
    if (!files.length) return
    setBusy(true)
    setNote('')
    try {
      const res = await parseMealPhotoImages(files, overrideKey ? { geminiApiKey: overrideKey } : {})
      if (res.mode === 'ai' && res.items?.length) {
        setDrafts(res.items.map(it => ({
          name: it.name,
          grams: it.grams,
          kcal: it.per100g.kcal,
          protein: it.per100g.protein,
          carbs: it.per100g.carbs,
          fat: it.per100g.fat,
        })))
        setNote(t('Review estimated foods and weights below before logging.'))
      } else if (res.mode === 'unconfigured') {
        setKeyOpen(true)
        setNote(t('Add a free Gemini API key to estimate foods and weights from meal photos.'))
      } else {
        setNote(t('Could not analyze meal photo.') + (res.message ? ` (${res.message})` : ''))
      }
    } finally {
      setBusy(false)
    }
  }

  const onPick = async e => {
    const picked = [...(e.target.files || [])]
    e.target.value = ''
    if (!picked.length) return
    const added = picked.map(file => {
      let url = null
      try { url = URL.createObjectURL(file) } catch { /* */ }
      return { file, url }
    })
    const next = [...photos, ...added].slice(0, 4)
    setPhotos(next)
    await analyze(next.map(p => p.file))
  }

  const saveGeminiKey = async () => {
    const trimmed = keyDraft.trim()
    await setVisionApiKey(trimmed)
    setHasKey(!!trimmed)
    setKeyDraft('')
    setKeyOpen(false)
    useUI.getState().toast(trimmed ? t('Gemini API key saved on this device') : t('Gemini API key removed'))
    if (trimmed && photos.length) await analyze(photos.map(p => p.file), trimmed)
  }

  const patchDraft = (idx, key, val) => {
    setDrafts(list => list.map((d, i) => (i === idx ? { ...d, [key]: val } : d)))
  }

  const addEmptyDraft = () => {
    setDrafts(list => [...list, { name: '', grams: 100, kcal: 150, protein: 10, carbs: 15, fat: 5 }])
  }

  const totals = drafts.reduce((acc, d) => {
    const sc = scaleMacros({ kcal: d.kcal || 0, protein: d.protein || 0, carbs: d.carbs || 0, fat: d.fat || 0 }, d.grams || 0)
    return {
      kcal: Math.round(acc.kcal + sc.kcal),
      protein: Math.round((acc.protein + sc.protein) * 10) / 10,
      carbs: Math.round((acc.carbs + sc.carbs) * 10) / 10,
      fat: Math.round((acc.fat + sc.fat) * 10) / 10,
    }
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 })

  const saveAll = () => {
    const valid = drafts.filter(d => String(d.name || '').trim() && Number(d.grams) > 0)
    if (!valid.length) {
      useUI.getState().toast(t('Enter a food name'))
      return
    }
    useStore.getState().update(s => {
      for (const d of valid) {
        addMealEntry(
          s,
          iso,
          slot,
          {
            id: 'ai:' + Date.now() + Math.random().toString(36).slice(2, 6),
            name: String(d.name).trim(),
            servingG: d.grams,
            per100g: { kcal: d.kcal || 0, protein: d.protein || 0, carbs: d.carbs || 0, fat: d.fat || 0 },
            source: 'custom',
          },
          d.grams,
        )
      }
    })
    useUI.getState().toast(t('Logged {0} food item(s) from meal photo', String(valid.length)))
    close()
  }

  return (
    <>
      <h3>{t('Meal photo AI')}</h3>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onPick} />

      <div className="nut-field" style={{ marginBottom: 10 }}>
        <span>{t('Meal')}</span>
        {slots.length <= 4 ? (
          <Segmented
            of={t('Meal')}
            value={slot}
            onChange={setSlot}
            options={slots.map(sc => ({ value: sc.id, label: slotLabel(sc) }))}
          />
        ) : (
          <div className="nut-chips" style={{ marginTop: 2 }}>
            {slots.map(sc => (
              <button key={sc.id} type="button" className={'chip' + (slot === sc.id ? ' on' : '')} onClick={() => setSlot(sc.id)}>
                {slotLabel(sc)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="nut-upload-box">
        <div className="nut-action-bar">
          <Button size="sm" variant="tinted" icon="camera" disabled={busy} onClick={() => fileRef.current?.click()} style={{ width: '100%' }}>
            {busy ? t('Analyzing meal photo...') : photos.length ? t('Add more meal photos ({0})', String(photos.length)) : t('Upload meal photo')}
          </Button>
          <div className="nut-action-row">
            <Button size="sm" variant="ghost" icon="key" onClick={() => setKeyOpen(o => !o)} style={{ flex: 1, ...(hasKey ? { color: 'var(--green)' } : {}) }}>
              {hasKey ? t('Gemini OK') : t('Gemini key')}
            </Button>
          </div>
        </div>
        {photos.length > 0 && (
          <div className="nut-thumb-strip">
            {photos.map((p, idx) => (
              <div className="nut-thumb" key={idx}>
                {p.url && <img src={p.url} alt="" />}
                <button
                  type="button"
                  className="nut-thumb-x"
                  aria-label={t('Delete')}
                  onClick={() => setPhotos(list => {
                    const rm = list[idx]
                    if (rm?.url) try { URL.revokeObjectURL(rm.url) } catch { /* */ }
                    return list.filter((_, i) => i !== idx)
                  })}
                >
                  <Icon name="xmark" />
                </button>
              </div>
            ))}
          </div>
        )}
        {note && <div className="small muted" style={{ marginTop: 6 }}>{note}</div>}
      </div>

      {keyOpen && (
        <div className="nut-upload-box" style={{ borderStyle: 'solid' }}>
          <div className="small muted" style={{ marginBottom: 6 }}>
            {t('Get a free key at aistudio.google.com to auto-read screenshots without a server.')}
          </div>
          <div className="row" style={{ gap: 6 }}>
            <TextField type="password" value={keyDraft} onChange={e => setKeyDraft(e.target.value)} placeholder="AIza..." style={{ flex: 1 }} />
            <Button size="sm" variant="primary" onClick={saveGeminiKey}>{t('Save')}</Button>
          </div>
        </div>
      )}

      {drafts.length > 0 && (
        <>
          <div className="nut-cost-banner" style={{ marginBottom: 8 }}>
            <div>
              <div className="small muted">{t('Estimated meal total')}</div>
              <div className="nut-cost-big">{totals.kcal} kcal</div>
            </div>
            <div className="small" style={{ textAlign: 'right', color: 'var(--label-2)' }}>
              P {totals.protein}g · C {totals.carbs}g · F {totals.fat}g
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
            {drafts.map((d, idx) => {
              const sc = scaleMacros({ kcal: d.kcal || 0, protein: d.protein || 0, carbs: d.carbs || 0, fat: d.fat || 0 }, d.grams || 0)
              return (
                <div key={idx} style={{ padding: 10, borderRadius: 10, background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="row between" style={{ gap: 6 }}>
                    <TextField
                      value={d.name}
                      onChange={e => patchDraft(idx, 'name', e.target.value)}
                      placeholder={t('Food name')}
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={t('Delete')}
                      onClick={() => setDrafts(list => list.filter((_, i) => i !== idx))}
                    >
                      <Icon name="xmark" />
                    </button>
                  </div>
                  <div className="nut-grid2">
                    <label className="nut-field">
                      <span>{t('Amount (g)')}</span>
                      <NumberField className="field" decimal value={d.grams} onChange={v => patchDraft(idx, 'grams', v || 0)} />
                    </label>
                    <label className="nut-field">
                      <span>{t('Calories (kcal)')} / 100g</span>
                      <NumberField className="field" decimal={false} value={d.kcal} onChange={v => patchDraft(idx, 'kcal', v || 0)} />
                    </label>
                  </div>
                  <div className="small dim">
                    → {sc.kcal} kcal · P {sc.protein}g · C {sc.carbs}g · F {sc.fat}g
                  </div>
                </div>
              )
            })}
          </div>
          <Button size="sm" variant="ghost" icon="plus" onClick={addEmptyDraft} style={{ width: '100%', marginTop: 6 }}>
            {t('Add item')}
          </Button>
        </>
      )}

      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={saveAll} disabled={!drafts.length} style={{ flex: 1 }}>{t('Add meal')}</Button>
      </div>
    </>
  )
}
