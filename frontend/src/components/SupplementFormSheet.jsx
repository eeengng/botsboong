// Shared sheet for adding/editing a dietary supplement in Inventory or Cost Comparison.
// Supports US NIH DSLD search (Life Extension, Sports Research, etc.) and Gemini multi-photo OCR.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { todayISO } from '../lib/format.ts'
import { getVisionApiKey, setVisionApiKey } from '../lib/nutrition/protein.ts'
import { usePhotoList } from '../lib/use-photo-list.js'
import {
  RDA_TABLE, SCHEDULE_SLOTS, SUPPLEMENT_CATEGORIES, categoryMetaOf,
  deleteSupplementCompare, deleteSupplementItem, fetchDsldLabel, parseSupplementImages,
  saveSupplementCompare, saveSupplementItem, scaleNutrientsForRda,
  searchDsldSupplements, supplementDoseCost, supplementUnitCost, syncSupplementNotifications,
} from '../lib/nutrition/supplements.ts'
import {
  KR_DRUG_PORTAL_URL, krDrugHitToDraft, searchKrDrugs,
} from '../lib/nutrition/kr-drugs.ts'
import { GeminiKeyButton, GeminiKeyPanel } from './GeminiKeyControls.jsx'
import { PhotoThumbStrip } from './PhotoThumbStrip.jsx'
import Icon from './Icon.jsx'
import { Button, NumberField, Segmented, Switch, TextField } from './ui.jsx'

const fmtWon = n => (n == null ? '-' : Number(n).toLocaleString('ko-KR') + '₩')

export function SupplementFormSheet({ mode = 'inventory', editItem = null, close }) {
  const isEdit = Boolean(editItem?.id)
  const fileRef = useRef(null)

  const [searchDb, setSearchDb] = useState(editItem?.category === 'medicine' ? 'krdrug' : 'dsld')
  const [dsldQ, setDsldQ] = useState('')
  const [dsldBusy, setDsldBusy] = useState(false)
  const [dsldHits, setDsldHits] = useState([])
  const [dsldErr, setDsldErr] = useState('')

  const { photos, addFiles, removeAt: removePhoto } = usePhotoList([], 6)
  const [parsing, setParsing] = useState(false)
  const [parseNote, setParseNote] = useState('')
  const [keyOpen, setKeyOpen] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  const [keyDraft, setKeyDraft] = useState('')

  const initBottles = Math.max(1, Math.round(Number(editItem?.bottleCount) || 1))
  const initPerBottle = Math.max(1, Math.round(Number(editItem?.countPerBottle) || (Number(editItem?.totalCount) || 60) / initBottles))

  const [name, setName] = useState(editItem?.name || '')
  const [brand, setBrand] = useState(editItem?.brand || '')
  const [category, setCategory] = useState(editItem?.category || 'omega3')
  const [countPerBottle, setCountPerBottle] = useState(initPerBottle)
  const [bottleCount, setBottleCount] = useState(initBottles)
  const [labelServingCount, setLabelServingCount] = useState(editItem?.labelServingCount || editItem?.servingCount || 1)
  const [servingCount, setServingCount] = useState(editItem?.servingCount || 1)
  const [daysPerWeek, setDaysPerWeek] = useState(editItem?.daysPerWeek || 7)
  const [scheduleSlot, setScheduleSlot] = useState(editItem?.scheduleSlot || 'breakfast')
  const [reminderTime, setReminderTime] = useState(editItem?.reminderTime || '')
  const [primaryActiveAmount, setPrimaryActiveAmount] = useState(editItem?.primaryActiveAmount ?? 1000)
  const [price, setPrice] = useState(editItem?.price ?? 30000)
  const [nutrients, setNutrients] = useState(Array.isArray(editItem?.nutrients) ? editItem.nutrients : [])
  const [addNutKey, setAddNutKey] = useState('vitaminD')
  const [addNutAmt, setAddNutAmt] = useState(null)
  const [alsoCompare, setAlsoCompare] = useState(!isEdit && mode === 'inventory')

  useEffect(() => {
    getVisionApiKey().then(k => setHasKey(!!k)).catch(() => {})
  }, [])

  const applyParsed = p => {
    if (!p) return
    if (p.name) setName(p.name)
    if (p.brand) setBrand(p.brand)
    if (p.category) setCategory(p.category)
    if (p.countPerBottle) setCountPerBottle(p.countPerBottle)
    if (p.bottleCount) setBottleCount(p.bottleCount)
    if (p.labelServingCount) {
      setLabelServingCount(p.labelServingCount)
      setServingCount(p.servingCount || p.labelServingCount)
    } else if (p.servingCount) {
      setLabelServingCount(p.servingCount)
      setServingCount(p.servingCount)
    }
    if (p.primaryActiveAmount) setPrimaryActiveAmount(p.primaryActiveAmount)
    if (p.price) setPrice(p.price)
    if (Array.isArray(p.nutrients) && p.nutrients.length) setNutrients(p.nutrients)
  }

  const runDsldSearch = async e => {
    e?.preventDefault()
    const q = dsldQ.trim()
    if (!q && searchDb === 'dsld') return
    setDsldBusy(true)
    setDsldErr('')
    try {
      if (searchDb === 'krdrug') {
        const res = await searchKrDrugs(q)
        setDsldHits(res.hits)
        if (!res.hits.length) {
          setDsldErr(t('No matching drugs found. Apply for MFDS Drug API on data.go.kr or enter manually.'))
        }
      } else {
        const hits = await searchDsldSupplements(q)
        setDsldHits(hits)
        if (!hits.length) setDsldErr(t('No matching supplements found in NIH DSLD.'))
      }
    } catch {
      setDsldErr(t('Could not reach NIH DSLD right now. Try screenshot OCR instead.'))
    } finally {
      setDsldBusy(false)
    }
  }

  const pickDsldHit = async hit => {
    if (searchDb === 'krdrug') {
      applyParsed(krDrugHitToDraft(hit))
      setDsldHits([])
      useUI.getState().toast(t('Loaded medication info'))
      return
    }
    setDsldBusy(true)
    setDsldErr('')
    try {
      const parsed = await fetchDsldLabel(hit.id)
      if (parsed) {
        applyParsed(parsed)
        setDsldHits([])
        useUI.getState().toast(t('Loaded label from NIH DSLD'))
      } else {
        setName(hit.name)
        setBrand(hit.brand)
        setCategory(hit.category)
        setDsldHits([])
      }
    } finally {
      setDsldBusy(false)
    }
  }

  const runImageParse = async (files, overrideKey) => {
    if (!files.length) return
    setParsing(true)
    setParseNote('')
    try {
      const res = await parseSupplementImages(files, overrideKey ? { geminiApiKey: overrideKey } : {})
      if (res.mode === 'ai' && res.parsed) {
        applyParsed(res.parsed)
        setParseNote(t('Extracted details from {0} screenshot(s). Review and save.', String(files.length)))
      } else if (res.mode === 'error') {
        setParseNote(t('Could not analyze screenshot with Gemini API key. Check your key or paste text below.') + (res.message ? ` (${res.message})` : ''))
        setKeyOpen(true)
      } else {
        setParseNote(t('Screenshot loaded. Add a free Gemini API key for automatic OCR, or paste receipt text below.'))
        setKeyOpen(true)
      }
    } finally {
      setParsing(false)
    }
  }

  const onFilePick = async e => {
    const picked = [...(e.target.files || [])]
    e.target.value = ''
    if (!picked.length) return
    const next = addFiles(picked)
    await runImageParse(next.map(p => p.file))
  }

  const saveGeminiKey = async () => {
    const trimmed = keyDraft.trim()
    await setVisionApiKey(trimmed)
    setHasKey(!!trimmed)
    setKeyDraft('')
    setKeyOpen(false)
    useUI.getState().toast(trimmed ? t('Gemini API key saved on this device') : t('Gemini API key removed'))
    if (trimmed && photos.length) await runImageParse(photos.map(p => p.file), trimmed)
  }

  const addNutrientRow = () => {
    const amt = Number(addNutAmt)
    if (!(amt > 0)) return
    const meta = RDA_TABLE.find(x => x.key === addNutKey)
    setNutrients(list => {
      const rest = list.filter(x => x.key !== addNutKey)
      return [...rest, { key: addNutKey, amount: amt, unit: meta?.unit }]
    })
    setAddNutAmt(null)
  }

  const totalCount = Math.max(1, (countPerBottle || 60) * Math.max(1, bottleCount || 1))
  const catMeta = categoryMetaOf(category)
  const unitCost = supplementUnitCost({ category, totalCount, labelServingCount, servingCount, primaryActiveAmount, price, name })
  const doseCost = supplementDoseCost({ totalCount, labelServingCount, servingCount, price })
  const rdaPreview = scaleNutrientsForRda(nutrients, labelServingCount, servingCount)

  const removeThis = () => {
    if (!isEdit) return
    useStore.getState().update(s => {
      if (mode === 'inventory') deleteSupplementItem(s, editItem.id)
      else deleteSupplementCompare(s, editItem.id)
    })
    if (mode === 'inventory') void syncSupplementNotifications(useStore.getState().S)
    useUI.getState().toast(t('Deleted'))
    close()
  }

  const save = () => {
    const cleanName = name.trim()
    if (!cleanName) {
      useUI.getState().toast(t('Enter a product name'))
      return
    }
    const effNutrients = nutrients.length
      ? nutrients
      : (catMeta.nutrientKey && Number(primaryActiveAmount) > 0
        ? [{ key: catMeta.nutrientKey, amount: Number(primaryActiveAmount), unit: RDA_TABLE.find(x => x.key === catMeta.nutrientKey)?.unit }]
        : [])

    useStore.getState().update(s => {
      if (mode === 'inventory') {
        saveSupplementItem(s, {
          ...(isEdit ? { id: editItem.id, mergeDuplicate: false } : {}),
          name: cleanName,
          brand: brand.trim() || undefined,
          category,
          countPerBottle,
          bottleCount,
          totalCount,
          labelServingCount,
          servingCount,
          daysPerWeek,
          scheduleSlot,
          reminderTime: reminderTime || undefined,
          primaryActiveAmount,
          nutrients: effNutrients,
          price,
          purchasedDate: editItem?.purchasedDate || todayISO(),
        })
        if (!isEdit && alsoCompare && price > 0) {
          saveSupplementCompare(s, {
            name: cleanName,
            brand: brand.trim() || undefined,
            category,
            totalCount,
            servingCount,
            primaryActiveAmount,
            price,
            purchasedDate: todayISO(),
          })
        }
      } else {
        saveSupplementCompare(s, {
          ...(isEdit ? { id: editItem.id } : {}),
          name: cleanName,
          brand: brand.trim() || undefined,
          category,
          totalCount,
          labelServingCount,
          servingCount,
          primaryActiveAmount,
          price,
          purchasedDate: editItem?.purchasedDate || todayISO(),
        })
      }
    })
    if (mode === 'inventory') void syncSupplementNotifications(useStore.getState().S)
    useUI.getState().toast(t('Saved'))
    close()
  }

  return (
    <>
      <h3>{isEdit ? t('Edit supplement') : mode === 'inventory' ? t('Add supplement') : t('Add supplement to compare')}</h3>

      {/* DB switcher: NIH DSLD (overseas supplements) vs KR MFDS Drug DB (medications like Finawin) */}
      <div style={{ marginBottom: 8 }}>
        <Segmented
          of={t('Search')}
          value={searchDb}
          onChange={v => { setSearchDb(v); setDsldHits([]); setDsldErr('') }}
          options={[
            { value: 'dsld', label: 'NIH DSLD' },
            { value: 'krdrug', label: t('KR Drug DB') },
          ]}
        />
      </div>
      <form className="nut-search-bar" onSubmit={runDsldSearch} style={{ marginBottom: 6 }}>
        <TextField
          value={dsldQ}
          onChange={e => setDsldQ(e.target.value)}
          placeholder={searchDb === 'krdrug'
            ? t('Search KR Drug DB (e.g. Finawin, Avodart)')
            : t('Search NIH DSLD (e.g. Life Extension, Sports Research)')}
        />
        <Button type="submit" variant="primary" size="sm" disabled={dsldBusy}>
          <Icon name="magnifier" />
        </Button>
      </form>
      {searchDb === 'krdrug' && (
        <div className="row between" style={{ marginBottom: 8 }}>
          <span className="small dim">{t('Shares your MFDS API key')}</span>
          <a href={KR_DRUG_PORTAL_URL} target="_blank" rel="noopener noreferrer" className="small" style={{ color: 'var(--blue)', textDecoration: 'none' }}>
            {t('MFDS Drug API portal ↗')}
          </a>
        </div>
      )}
      {dsldErr && <div className="small muted" style={{ marginBottom: 8 }}>{dsldErr}</div>}
      {dsldHits.length > 0 && (
        <div className="nut-upload-box" style={{ maxHeight: 170, overflowY: 'auto' }}>
          {dsldHits.map(h => (
            <button
              key={h.id}
              type="button"
              onClick={() => pickDsldHit(h)}
              style={{
                display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none',
                borderBottom: '1px solid var(--sep)', padding: '6px 2px', color: 'inherit', cursor: 'pointer',
              }}
            >
              <div className="small" style={{ fontWeight: 600 }}>{h.name}</div>
              {(h.brand || h.ingredient) && (
                <div className="small dim">{[h.brand, h.ingredient].filter(Boolean).join(' · ')}</div>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Multi-photo OCR */}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFilePick} />
      <div className="nut-upload-box">
        <div className="nut-action-bar">
          <Button size="sm" variant="tinted" icon="camera" onClick={() => fileRef.current?.click()} disabled={parsing} style={{ width: '100%' }}>
            {parsing
              ? t('Analyzing screenshot...')
              : photos.length > 0
                ? t('Add more screenshots ({0})', String(photos.length))
                : t('Upload screenshots (price + nutrition)')}
          </Button>
          <div className="nut-action-row">
            <GeminiKeyButton hasKey={hasKey} onClick={() => setKeyOpen(o => !o)} style={{ flex: 1 }} />
          </div>
        </div>
        <PhotoThumbStrip photos={photos} onRemove={removePhoto} />
        {photos.length > 1 && !parsing && (
          <Button size="sm" variant="ghost" onClick={() => runImageParse(photos.map(p => p.file))} style={{ marginTop: 6, width: '100%' }}>
            {t('Re-analyze all {0} screenshots', String(photos.length))}
          </Button>
        )}
        {parseNote && <div className="small muted" style={{ marginTop: 6 }}>{parseNote}</div>}
      </div>

      {keyOpen && (
        <GeminiKeyPanel hasKey={hasKey} draft={keyDraft} onDraftChange={setKeyDraft} onSave={saveGeminiKey} />
      )}

      {/* Live active-ingredient cost banner */}
      <div className="nut-cost-banner">
        <div>
          <div className="small muted">{t('Cost per {0}', catMeta.unitLabel)}</div>
          <div className="nut-cost-big">{fmtWon(unitCost)}</div>
          {doseCost != null && (
            <div className="small muted" style={{ marginTop: 2 }}>
              {t('Per dose ({0})', `${servingCount || 1} ${t('units')}`)}: <strong>{fmtWon(doseCost)}</strong>
            </div>
          )}
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="small muted">{totalCount} {t('units')}</div>
          <div className="small dim">{Math.round((totalCount / Math.max(0.5, servingCount)) * 10) / 10} {t('servings')}</div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="nut-field">
          <span>{t('Product name')}</span>
          <TextField value={name} onChange={e => setName(e.target.value)} placeholder={t('e.g. Sports Research Omega-3')} />
        </label>
        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Brand (optional)')}</span>
            <TextField value={brand} onChange={e => setBrand(e.target.value)} />
          </label>
          <label className="nut-field">
            <span>{t('Category')}</span>
            <select className="nut-select" value={category} onChange={e => setCategory(e.target.value)}>
              {SUPPLEMENT_CATEGORIES.map(c => (
                <option key={c.key} value={c.key}>{t(c.label)}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Count per bottle')}</span>
            <NumberField className="field" decimal={false} value={countPerBottle} onChange={v => setCountPerBottle(v || 60)} />
          </label>
          <label className="nut-field">
            <span>{t('Bottles')}</span>
            <NumberField className="field" decimal={false} value={bottleCount} onChange={v => setBottleCount(Math.max(1, v || 1))} />
          </label>
        </div>

        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Label serving size')}</span>
            <NumberField className="field" decimal value={labelServingCount} onChange={v => setLabelServingCount(Math.max(0.5, v || 1))} />
          </label>
          <label className="nut-field">
            <span>{t('My dose (units)')}</span>
            <NumberField className="field" decimal value={servingCount} onChange={v => setServingCount(Math.max(0.5, v || 1))} />
          </label>
        </div>

        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Price (KRW)')}</span>
            <NumberField className="field" decimal={false} value={price} onChange={v => setPrice(v || 0)} />
          </label>
          <label className="nut-field">
            <span>{t('Active dose ({0})', catMeta.unitLabel)}</span>
            <NumberField className="field" decimal value={primaryActiveAmount} onChange={v => setPrimaryActiveAmount(v || 0)} />
          </label>
        </div>

        {mode === 'inventory' && (
          <div className="nut-grid2">
            <label className="nut-field">
              <span>{t('Days / week')}</span>
              <NumberField className="field" decimal={false} value={daysPerWeek} onChange={v => setDaysPerWeek(Math.max(1, Math.min(7, v || 7)))} />
            </label>
            <label className="nut-field">
              <span>{t('Reminder time')}</span>
              <TextField type="time" value={reminderTime} onChange={e => setReminderTime(e.target.value)} />
            </label>
          </div>
        )}

        {mode === 'inventory' && (
          <>
            <label className="nut-field">
              <span>{t('Schedule slot')}</span>
              <select className="nut-select" value={scheduleSlot} onChange={e => setScheduleSlot(e.target.value)}>
                {SCHEDULE_SLOTS.map(sl => (
                  <option key={sl.key} value={sl.key}>{t(sl.label)}</option>
                ))}
              </select>
            </label>

            {/* Live RDA / UL preview scaled by My dose / Label serving */}
            <div className="nut-upload-box" style={{ marginBottom: 0 }}>
              <div className="row between" style={{ marginBottom: 6 }}>
                <span className="small" style={{ fontWeight: 600 }}>
                  {t('Nutrients per serving (RDA tracking)')}
                </span>
                {rdaPreview.length > 0 && (
                  <span className="small dim">
                    {servingCount} / {labelServingCount} {t('units')}
                  </span>
                )}
              </div>
              {rdaPreview.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8, maxHeight: 200, overflowY: 'auto' }}>
                  {rdaPreview.map(r => (
                    <div key={r.key}>
                      <div className="row between small" style={{ marginBottom: 2, gap: 4 }}>
                        <span style={{ fontWeight: 600 }}>
                          {t(r.label)}
                          {r.overUl && (
                            <span className="tag" style={{ marginLeft: 4, color: 'var(--red)', background: 'color-mix(in srgb, var(--red) 15%, transparent)' }}>
                              {t('Over UL')}
                            </span>
                          )}
                        </span>
                        <span className="row" style={{ gap: 6 }}>
                          <span className="muted" style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {r.amount}{r.unit} ({r.pctRda}%)
                          </span>
                          <button
                            type="button"
                            onClick={() => setNutrients(list => list.filter(x => x.key !== r.key))}
                            aria-label={t('Delete')}
                            style={{ background: 'none', border: 'none', color: 'var(--label-3)', cursor: 'pointer', padding: 0, fontSize: 13 }}
                          >
                            ×
                          </button>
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
              )}
              <div className="row" style={{ gap: 6 }}>
                <select className="nut-select" value={addNutKey} onChange={e => setAddNutKey(e.target.value)} style={{ flex: 1 }}>
                  {RDA_TABLE.map(r => (
                    <option key={r.key} value={r.key}>{t(r.label)} ({r.unit})</option>
                  ))}
                </select>
                <NumberField className="field" nullable decimal value={addNutAmt} onChange={setAddNutAmt} placeholder="0" style={{ width: 84 }} />
                <Button size="sm" variant="tinted" onClick={addNutrientRow}>{t('Add')}</Button>
              </div>
            </div>

            {!isEdit && (
              <label className="row between" style={{ padding: '4px 0' }}>
                <span className="small">{t('Also add to cost comparison tab')}</span>
                <Switch checked={alsoCompare} onChange={setAlsoCompare} aria-label={t('Also add to cost comparison tab')} />
              </label>
            )}
          </>
        )}
      </div>

      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        {isEdit && (
          <Button variant="ghost" onClick={removeThis} style={{ color: 'var(--red)' }}>{t('Delete')}</Button>
        )}
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}
