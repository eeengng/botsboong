// Shared sheet for adding a protein supplement to Inventory or Cost Comparison ("단성비").
// Supports uploading multiple screenshots at once (e.g. price page + nutrition facts),
// tracks single-tub weight x pack count separately, and auto-merges duplicate inventory purchases.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { todayISO } from '../lib/format.ts'
import {
  detectProteinType, findMatchingProteinItem, getVisionApiKey, mergeProteinItems,
  parseProteinImages, parseProteinText, proteinInventoryOf, proteinMetrics,
  saveCompareItem, saveProteinItem, setVisionApiKey,
} from '../lib/nutrition/protein.ts'
import Icon from './Icon.jsx'
import { Button, NumberField, Segmented, Switch, TextField } from './ui.jsx'

const fmtWon = n => (n == null ? '-' : Number(n).toLocaleString('ko-KR') + '₩')

export function ProteinFormSheet({ mode = 'inventory', editItem = null, close }) {
  const S = useStore(st => st.S)
  const isEdit = Boolean(editItem?.id)
  const fileRef = useRef(null)
  const [photos, setPhotos] = useState([]) // [{ file, url }]
  const [parsing, setParsing] = useState(false)
  const [parseNote, setParseNote] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [keyOpen, setKeyOpen] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  const [keyDraft, setKeyDraft] = useState('')

  const initPackCount = Math.max(1, Math.round(Number(editItem?.packCount) || 1))
  const initPackGrams = Math.max(1, Math.round(Number(editItem?.packGrams) || (Number(editItem?.totalGrams) || 1000) / initPackCount))

  const [name, setName] = useState(editItem?.name || '')
  const [brand, setBrand] = useState(editItem?.brand || '')
  const [flavor, setFlavor] = useState(editItem?.flavor || '')
  const [proteinType, setProteinType] = useState(editItem ? detectProteinType(editItem) : 'whey')
  const [packGrams, setPackGrams] = useState(editItem ? initPackGrams : 1000)
  const [packCount, setPackCount] = useState(editItem ? initPackCount : 1)
  const [servingG, setServingG] = useState(editItem?.servingG || 30)
  const [proteinPerServingG, setProteinPerServingG] = useState(editItem?.proteinPerServingG ?? 22)
  const [kcalPerServing, setKcalPerServing] = useState(editItem?.kcalPerServing ?? 120)
  const [carbsPerServingG, setCarbsPerServingG] = useState(editItem?.carbsPerServingG ?? 3)
  const [fatPerServingG, setFatPerServingG] = useState(editItem?.fatPerServingG ?? 1.5)
  const [price, setPrice] = useState(editItem?.price ?? 55000)
  const [alsoCompare, setAlsoCompare] = useState(!isEdit && mode === 'inventory')
  const [mergeTargetId, setMergeTargetId] = useState('')

  useEffect(() => {
    getVisionApiKey().then(k => setHasKey(!!k)).catch(() => {})
  }, [])

  const otherInventory = useMemo(
    () => (isEdit && mode === 'inventory' ? proteinInventoryOf(S).filter(it => it.id !== editItem.id) : []),
    [isEdit, mode, S, editItem],
  )
  const totalGrams = Math.max(1, (packGrams || 0) * Math.max(1, packCount || 1))
  const duplicateMatch = useMemo(
    () => (!isEdit && mode === 'inventory' && name.trim() ? findMatchingProteinItem(S, { name, brand, flavor }) : null),
    [isEdit, mode, S, name, brand, flavor],
  )

  const applyParsed = p => {
    if (!p) return
    if (p.name) setName(p.name)
    if (p.brand) setBrand(p.brand)
    if (p.flavor) setFlavor(p.flavor)
    if (p.proteinType) setProteinType(p.proteinType)
    else if (p.name) setProteinType(detectProteinType(p))
    if (p.packGrams) setPackGrams(p.packGrams)
    else if (p.totalGrams) setPackGrams(Math.round(p.totalGrams / Math.max(1, p.packCount || 1)))
    if (p.packCount) setPackCount(p.packCount)
    if (p.servingG) setServingG(p.servingG)
    if (p.proteinPerServingG) setProteinPerServingG(p.proteinPerServingG)
    if (p.kcalPerServing) setKcalPerServing(p.kcalPerServing)
    if (p.carbsPerServingG != null) setCarbsPerServingG(p.carbsPerServingG)
    if (p.fatPerServingG != null) setFatPerServingG(p.fatPerServingG)
    if (p.price) setPrice(p.price)
  }

  const runImageParse = async (files, overrideKey) => {
    if (!files.length) return
    setParsing(true)
    setParseNote('')
    try {
      const res = await parseProteinImages(files, overrideKey ? { geminiApiKey: overrideKey } : {})
      if (res.mode === 'ai' && Object.keys(res.parsed || {}).length > 0) {
        applyParsed(res.parsed)
        setParseNote(t('Extracted details from {0} screenshot(s). Review and save.', String(files.length)))
      } else if (res.mode === 'error') {
        const reason = res.message ? ` (${res.message})` : ''
        setParseNote(t('Could not analyze screenshot with Gemini API key. Check your key or paste text below.') + reason)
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
    const added = picked.map(file => {
      let url = null
      try { url = URL.createObjectURL(file) } catch { /* test env */ }
      return { file, url }
    })
    const nextPhotos = [...photos, ...added].slice(0, 6)
    setPhotos(nextPhotos)
    await runImageParse(nextPhotos.map(p => p.file))
  }

  const removePhoto = idx => {
    setPhotos(list => {
      const removed = list[idx]
      if (removed?.url) try { URL.revokeObjectURL(removed.url) } catch { /* */ }
      return list.filter((_, i) => i !== idx)
    })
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

  const runTextParse = () => {
    const p = parseProteinText(pasteText)
    if (!Object.keys(p).length) {
      useUI.getState().toast(t('Could not detect price or nutrition values in that text'))
      return
    }
    applyParsed(p)
    useUI.getState().toast(t('Extracted fields from text'))
    setPasteOpen(false)
  }

  const metrics = proteinMetrics({ totalGrams, servingG, proteinPerServingG, price })

  const doManualMerge = () => {
    if (!isEdit || !mergeTargetId) return
    const target = otherInventory.find(it => it.id === mergeTargetId)
    if (!target) return
    useStore.getState().update(s => {
      mergeProteinItems(s, editItem.id, mergeTargetId)
    })
    useUI.getState().toast(t('Merged into "{0}"', target.name || ''))
    close()
  }

  const save = () => {
    const cleanName = name.trim()
    if (!cleanName) {
      useUI.getState().toast(t('Enter a product name'))
      return
    }
    const willMerge = !isEdit && !!duplicateMatch
    const count = Math.max(1, packCount || 1)
    useStore.getState().update(s => {
      if (mode === 'inventory') {
        saveProteinItem(s, {
          ...(isEdit ? { id: editItem.id, mergeDuplicate: false } : {}),
          name: cleanName,
          brand: brand.trim() || undefined,
          flavor: flavor.trim() || undefined,
          proteinType,
          packGrams: Math.max(1, packGrams || 1000),
          packCount: count,
          totalGrams,
          servingG,
          proteinPerServingG,
          kcalPerServing,
          carbsPerServingG,
          fatPerServingG,
          price,
          purchasedDate: editItem?.purchasedDate || todayISO(),
        })
        if (!isEdit && alsoCompare && price > 0) {
          saveCompareItem(s, {
            name: cleanName,
            brand: brand.trim() || undefined,
            proteinType,
            totalGrams,
            servingG,
            proteinPerServingG,
            kcalPerServing,
            carbsPerServingG,
            fatPerServingG,
            price,
            purchasedDate: todayISO(),
          })
        }
      } else {
        saveCompareItem(s, {
          ...(isEdit ? { id: editItem.id } : {}),
          name: cleanName,
          brand: brand.trim() || undefined,
          proteinType,
          totalGrams,
          servingG,
          proteinPerServingG,
          kcalPerServing,
          carbsPerServingG,
          fatPerServingG,
          price,
          purchasedDate: editItem?.purchasedDate || todayISO(),
        })
      }
    })
    if (isEdit) {
      useUI.getState().toast(t('Saved'))
    } else if (mode === 'inventory' && willMerge) {
      useUI.getState().toast(t('Added {0} tub(s) to existing "{1}" stock', String(count), duplicateMatch.name))
    } else {
      useUI.getState().toast(mode === 'inventory' ? t('Added to protein stock') : t('Added to cost comparison'))
    }
    close()
  }

  return (
    <>
      <h3>{isEdit ? (mode === 'compare' ? t('Edit comparison item') : t('Edit protein stock')) : mode === 'inventory' ? t('Add protein stock') : t('Add protein to compare')}</h3>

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
            <Button size="sm" variant="ghost" icon="key" onClick={() => setKeyOpen(o => !o)} style={{ flex: 1, ...(hasKey ? { color: 'var(--green)' } : {}) }}>
              {hasKey ? t('Gemini OK') : t('Gemini key')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPasteOpen(o => !o)} style={{ flex: 1 }}>
              {t('Paste text')}
            </Button>
          </div>
        </div>

        {photos.length > 0 && (
          <div className="nut-thumb-strip">
            {photos.map((p, idx) => (
              <div className="nut-thumb" key={idx}>
                {p.url && <img src={p.url} alt="" />}
                <button type="button" className="nut-thumb-x" aria-label={t('Delete')} onClick={() => removePhoto(idx)}>
                  <Icon name="xmark" />
                </button>
              </div>
            ))}
          </div>
        )}
        {photos.length > 1 && !parsing && (
          <Button size="sm" variant="ghost" onClick={() => runImageParse(photos.map(p => p.file))} style={{ marginTop: 6, width: '100%' }}>
            {t('Re-analyze all {0} screenshots', String(photos.length))}
          </Button>
        )}
        {parseNote && <div className="small muted" style={{ marginTop: 6 }}>{parseNote}</div>}
      </div>

      {keyOpen && (
        <div className="nut-upload-box" style={{ borderStyle: 'solid' }}>
          <div className="small" style={{ fontWeight: 600, marginBottom: 4 }}>{t('Free Gemini API key (on this device only)')}</div>
          <div className="small muted" style={{ marginBottom: 8 }}>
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

      {pasteOpen && (
        <div style={{ marginBottom: 10 }}>
          <textarea
            className="nut-textarea"
            rows={4}
            value={pasteText}
            onChange={e => setPasteText(e.target.value)}
            placeholder={t('Paste order or nutrition text (e.g. Myprotein 2.5kg 64,900원 1회 제공량 30g 단백질 21g)')}
          />
          <Button size="sm" variant="tinted" onClick={runTextParse} style={{ marginTop: 6, width: '100%' }}>
            {t('Auto-fill from text')}
          </Button>
        </div>
      )}

      {duplicateMatch && (
        <div className="small" style={{ padding: '8px 10px', borderRadius: 10, background: 'color-mix(in srgb, var(--blue) 14%, var(--surface-2))', color: 'var(--blue)', marginBottom: 10 }}>
          {t('Matches existing "{0}" — saving will add {1} tub(s) to its stock automatically.', duplicateMatch.name, String(Math.max(1, packCount || 1)))}
        </div>
      )}

      <div className="nut-cost-banner">
        <div>
          <div className="small muted">{t('Cost per 20g protein')}</div>
          <div className="nut-cost-big">{fmtWon(metrics.pricePer20gProtein)}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="small muted">{t('Protein %')} · {metrics.proteinPct}%</div>
          <div className="small dim">
            {totalGrams.toLocaleString('ko-KR')}g · {metrics.servingsTotal} {t('scoops')}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="nut-field">
          <span>{t('Product name')}</span>
          <TextField value={name} onChange={e => setName(e.target.value)} placeholder={t('e.g. Impact Whey Protein')} />
        </label>
        <div className="nut-field">
          <span>{t('Protein type')}</span>
          <Segmented
            of={t('Protein type')}
            value={proteinType}
            onChange={setProteinType}
            options={[
              { value: 'whey', label: t('Whey protein') },
              { value: 'soy', label: t('Soy protein') },
              { value: 'other', label: t('Other') },
            ]}
          />
        </div>
        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Brand (optional)')}</span>
            <TextField value={brand} onChange={e => setBrand(e.target.value)} />
          </label>
          {mode === 'inventory' ? (
            <label className="nut-field">
              <span>{t('Flavor (optional)')}</span>
              <TextField value={flavor} onChange={e => setFlavor(e.target.value)} />
            </label>
          ) : (
            <label className="nut-field">
              <span>{t('Price (KRW)')}</span>
              <NumberField className="field" decimal={false} value={price} onChange={v => setPrice(v || 0)} />
            </label>
          )}
        </div>

        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Weight per tub (g)')}</span>
            <NumberField className="field" decimal={false} value={packGrams} onChange={v => setPackGrams(v || 0)} />
          </label>
          <label className="nut-field">
            <span>{t('Tubs / packs')}</span>
            <NumberField className="field" decimal={false} value={packCount} onChange={v => setPackCount(Math.max(1, v || 1))} />
          </label>
        </div>

        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Serving size (g)')}</span>
            <NumberField className="field" decimal value={servingG} onChange={v => setServingG(v || 0)} />
          </label>
          <label className="nut-field">
            <span>{t('Protein per scoop (g)')}</span>
            <NumberField className="field" decimal value={proteinPerServingG} onChange={v => setProteinPerServingG(v || 0)} />
          </label>
        </div>

        {mode === 'inventory' && (
          <div className="nut-grid2">
            <label className="nut-field">
              <span>{t('Price (KRW)')}</span>
              <NumberField className="field" decimal={false} value={price} onChange={v => setPrice(v || 0)} />
            </label>
            <label className="nut-field">
              <span>{t('Calories per scoop')}</span>
              <NumberField className="field" decimal={false} value={kcalPerServing} onChange={v => setKcalPerServing(v || 0)} />
            </label>
          </div>
        )}

        {!isEdit && mode === 'inventory' && (
          <label className="row between" style={{ padding: '4px 0' }}>
            <span className="small">{t('Also add to cost comparison tab')}</span>
            <Switch checked={alsoCompare} onChange={setAlsoCompare} aria-label={t('Also add to cost comparison tab')} />
          </label>
        )}

        {isEdit && otherInventory.length > 0 && (
          <div className="nut-upload-box" style={{ marginTop: 4, marginBottom: 0 }}>
            <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>{t('Merge into existing item')}</div>
            <div className="row" style={{ gap: 6 }}>
              <select
                className="nut-select"
                value={mergeTargetId}
                onChange={e => setMergeTargetId(e.target.value)}
                style={{ flex: 1, minWidth: 0 }}
              >
                <option value="">{t('Select target product')}</option>
                {otherInventory.map(it => (
                  <option key={it.id} value={it.id}>
                    {it.name}{it.brand ? ` (${it.brand})` : ''}
                  </option>
                ))}
              </select>
              <Button size="sm" variant="tinted" disabled={!mergeTargetId} onClick={doManualMerge}>
                {t('Merge')}
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}
