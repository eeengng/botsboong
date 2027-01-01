// Smart Shopping Share Import sheet:
// Opened when sharing a product link/screenshot from Coupang, Naver, iHerb, or Gallery.
// Combines 0-token text/NIH-DSLD parsing + In-App WebView 1-2 tap viewport scanner + existing Gemini OCR
// + live cost-value rank preview against existing Protein / Supplement comparisons.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { todayISO } from '../lib/format.ts'
import { MOBILE } from '../lib/mobile.js'
import {
  detectProteinType, getVisionApiKey, parseProteinImages, saveCompareItem, saveProteinItem, setVisionApiKey,
} from '../lib/nutrition/protein.ts'
import {
  SUPPLEMENT_CATEGORIES, categoryMetaOf, fetchDsldLabel, parseSupplementImages,
  saveSupplementCompare, saveSupplementItem, searchDsldSupplements,
} from '../lib/nutrition/supplements.ts'
import {
  dataUrlToFile, parseSharedProductText, previewProteinRank, previewSupplementRank,
} from '../lib/nutrition/share-import.ts'
import { usePhotoList } from '../lib/use-photo-list.js'
import { GeminiKeyButton, GeminiKeyPanel } from './GeminiKeyControls.jsx'
import { PhotoThumbStrip } from './PhotoThumbStrip.jsx'
import Icon from './Icon.jsx'
import { Button, NumberField, Segmented, Switch, TextField } from './ui.jsx'

const fmtWon = n => (n == null ? '-' : Number(n).toLocaleString('ko-KR') + '₩')

export function ShareImportSheet({ share, close }) {
  const S = useStore(s => s.S)
  const fileRef = useRef(null)
  const initial = useMemo(() => parseSharedProductText(share?.text, share?.subject), [share])

  const [kind, setKind] = useState(initial.kind)
  const [url, setUrl] = useState(initial.url || '')
  const { photos, addFiles, addEntries, removeAt: removePhoto } = usePhotoList(() => {
    const arr = Array.isArray(share?.images) ? share.images : []
    return arr
      .map((dataUrl, i) => ({ file: dataUrlToFile(dataUrl, `shared-${i}.jpg`), url: dataUrl }))
      .filter(x => x.file)
  }, 6)
  const [parsing, setParsing] = useState(false)
  const [note, setNote] = useState('')
  const [keyOpen, setKeyOpen] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  const [keyDraft, setKeyDraft] = useState('')
  const [dsldBusy, setDsldBusy] = useState(false)
  const [dsldHits, setDsldHits] = useState([])

  // Shared product fields
  const [name, setName] = useState(initial.name || '')
  const [brand, setBrand] = useState('')
  const [price, setPrice] = useState(initial.price ?? null)
  const [packCount, setPackCount] = useState(initial.packCount || 1)
  const [alsoStock, setAlsoStock] = useState(false)

  // Protein fields
  const [proteinType, setProteinType] = useState(initial.proteinType || 'whey')
  const [packGrams, setPackGrams] = useState(initial.packGrams || 1000)
  const [servingG, setServingG] = useState(initial.servingG || 30)
  const [proteinPerServingG, setProteinPerServingG] = useState(initial.proteinPerServingG ?? 22)
  const [kcalPerServing, setKcalPerServing] = useState(120)

  // Supplement fields
  const [suppCategory, setSuppCategory] = useState(initial.supplementCategory || 'omega3')
  const [countPerBottle, setCountPerBottle] = useState(initial.countPerBottle || 60)
  const [labelServingCount, setLabelServingCount] = useState(1)
  const [servingCount, setServingCount] = useState(1)
  const [primaryActiveAmount, setPrimaryActiveAmount] = useState(1000)
  const [nutrients, setNutrients] = useState([])

  useEffect(() => {
    getVisionApiKey().then(k => setHasKey(!!k)).catch(() => {})
    // Auto-run OCR immediately if images were shared directly from Gallery/Shopping app
    if (photos.length > 0) void runOcr(photos.map(p => p.file), kind)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const runOcr = async (files, targetKind = kind, overrideKey) => {
    if (!files.length) return
    setParsing(true)
    setNote('')
    try {
      if (targetKind === 'protein') {
        const res = await parseProteinImages(files, overrideKey ? { geminiApiKey: overrideKey } : {})
        if (res.mode === 'ai' && res.parsed) {
          const p = res.parsed
          if (p.name) setName(p.name)
          if (p.brand) setBrand(p.brand)
          if (p.proteinType) setProteinType(p.proteinType)
          else if (p.name) setProteinType(detectProteinType(p))
          if (p.packGrams) setPackGrams(p.packGrams)
          else if (p.totalGrams) setPackGrams(Math.round(p.totalGrams / Math.max(1, p.packCount || 1)))
          if (p.packCount) setPackCount(p.packCount)
          if (p.servingG) setServingG(p.servingG)
          if (p.proteinPerServingG) setProteinPerServingG(p.proteinPerServingG)
          if (p.kcalPerServing) setKcalPerServing(p.kcalPerServing)
          if (p.price) setPrice(p.price)
          setNote(t('Extracted details from {0} screenshot(s). Review and save.', String(files.length)))
        } else if (res.mode === 'error') {
          setNote(t('Could not analyze screenshot with Gemini API key. Check your key or paste text below.') + (res.message ? ` (${res.message})` : ''))
          setKeyOpen(true)
        } else {
          setNote(t('Add a free Gemini API key to auto-extract price and nutrition from captures.'))
          setKeyOpen(true)
        }
      } else {
        const res = await parseSupplementImages(files, overrideKey ? { geminiApiKey: overrideKey } : {})
        if (res.mode === 'ai' && res.parsed) {
          const p = res.parsed
          if (p.name) setName(p.name)
          if (p.brand) setBrand(p.brand)
          if (p.category) setSuppCategory(p.category)
          if (p.countPerBottle) setCountPerBottle(p.countPerBottle)
          if (p.bottleCount) setPackCount(p.bottleCount)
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
          setNote(t('Extracted details from {0} screenshot(s). Review and save.', String(files.length)))
        } else if (res.mode === 'error') {
          setNote(t('Could not analyze screenshot with Gemini API key. Check your key or paste text below.') + (res.message ? ` (${res.message})` : ''))
          setKeyOpen(true)
        } else {
          setNote(t('Add a free Gemini API key to auto-extract price and nutrition from captures.'))
          setKeyOpen(true)
        }
      }
    } finally {
      setParsing(false)
    }
  }

  const openWebScanner = async () => {
    const targetUrl = url.trim()
    if (!/^https?:\/\//i.test(targetUrl)) {
      useUI.getState().toast(t('Enter a valid product URL (https://...)'))
      return
    }
    if (!MOBILE) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer')
      return
    }
    try {
      const { registerPlugin } = await import('@capacitor/core')
      const ShareImport = registerPlugin('ShareImport')
      const res = await ShareImport.openProductScanner({ url: targetUrl })
      if (res?.cancelled) return
      if (res?.title && !name.trim()) setName(String(res.title).slice(0, 100))
      if (Number(res?.pagePrice) > 0) setPrice(Math.round(Number(res.pagePrice)))
      const caps = Array.isArray(res?.captures) ? res.captures : []
      const added = caps
        .map((d, i) => ({ file: dataUrlToFile(d, `scan-${Date.now()}-${i}.jpg`), url: d }))
        .filter(x => x.file)
      if (added.length) {
        const next = addEntries(added)
        await runOcr(next.map(p => p.file), kind)
      }
    } catch (e) {
      useUI.getState().toast(String(e?.message || 'Scanner error'))
    }
  }

  const onFilePick = async e => {
    const picked = [...(e.target.files || [])]
    e.target.value = ''
    if (!picked.length) return
    const next = addFiles(picked)
    await runOcr(next.map(p => p.file), kind)
  }

  const runDsldMatch = async () => {
    const q = name.trim()
    if (!q) return
    setDsldBusy(true)
    try {
      const hits = await searchDsldSupplements(q)
      setDsldHits(hits.slice(0, 5))
      if (!hits.length) useUI.getState().toast(t('No matching supplements found in NIH DSLD.'))
    } catch {
      useUI.getState().toast(t('Could not reach NIH DSLD right now.'))
    } finally {
      setDsldBusy(false)
    }
  }

  const pickDsldHit = async hit => {
    setDsldBusy(true)
    try {
      const parsed = await fetchDsldLabel(hit.id)
      if (parsed) {
        if (parsed.name) setName(parsed.name)
        if (parsed.brand) setBrand(parsed.brand)
        if (parsed.category) setSuppCategory(parsed.category)
        if (parsed.countPerBottle) setCountPerBottle(parsed.countPerBottle)
        if (parsed.labelServingCount) {
          setLabelServingCount(parsed.labelServingCount)
          setServingCount(parsed.servingCount || parsed.labelServingCount)
        } else if (parsed.servingCount) {
          setLabelServingCount(parsed.servingCount)
          setServingCount(parsed.servingCount)
        }
        if (parsed.primaryActiveAmount) setPrimaryActiveAmount(parsed.primaryActiveAmount)
        if (Array.isArray(parsed.nutrients) && parsed.nutrients.length) setNutrients(parsed.nutrients)
        useUI.getState().toast(t('Loaded label from NIH DSLD'))
      }
      setDsldHits([])
    } finally {
      setDsldBusy(false)
    }
  }

  const saveGeminiKey = async () => {
    const trimmed = keyDraft.trim()
    await setVisionApiKey(trimmed)
    setHasKey(!!trimmed)
    setKeyDraft('')
    setKeyOpen(false)
    useUI.getState().toast(trimmed ? t('Gemini API key saved on this device') : t('Gemini API key removed'))
    if (trimmed && photos.length) await runOcr(photos.map(p => p.file), kind, trimmed)
  }

  const totalGrams = Math.max(1, (packGrams || 1000) * Math.max(1, packCount || 1))
  const totalCount = Math.max(1, (countPerBottle || 60) * Math.max(1, packCount || 1))
  const catMeta = categoryMetaOf(suppCategory)

  const pRank = useMemo(
    () => previewProteinRank(S, { totalGrams, servingG, proteinPerServingG, price: Number(price) || 0 }),
    [S, totalGrams, servingG, proteinPerServingG, price],
  )
  const sRank = useMemo(
    () => previewSupplementRank(S, {
      category: suppCategory,
      totalCount,
      labelServingCount: Math.max(0.5, labelServingCount || 1),
      servingCount: Math.max(0.5, servingCount || 1),
      primaryActiveAmount,
      price: Number(price) || 0,
      name,
    }),
    [S, suppCategory, totalCount, labelServingCount, servingCount, primaryActiveAmount, price, name],
  )

  const save = () => {
    const cleanName = name.trim()
    if (!cleanName) {
      useUI.getState().toast(t('Enter a product name'))
      return
    }
    useStore.getState().update(s => {
      if (kind === 'protein') {
        saveCompareItem(s, {
          name: cleanName,
          brand: brand.trim() || undefined,
          proteinType,
          totalGrams,
          servingG,
          proteinPerServingG,
          kcalPerServing,
          price: Number(price) || 0,
          purchasedDate: todayISO(),
        })
        if (alsoStock) {
          saveProteinItem(s, {
            name: cleanName,
            brand: brand.trim() || undefined,
            proteinType,
            packGrams: Math.max(1, packGrams || 1000),
            packCount: Math.max(1, packCount || 1),
            totalGrams,
            servingG,
            proteinPerServingG,
            kcalPerServing,
            price: Number(price) || 0,
            purchasedDate: todayISO(),
          })
        }
      } else {
        saveSupplementCompare(s, {
          name: cleanName,
          brand: brand.trim() || undefined,
          category: suppCategory,
          totalCount,
          labelServingCount: Math.max(0.5, labelServingCount || 1),
          servingCount: Math.max(0.5, servingCount || 1),
          primaryActiveAmount,
          price: Number(price) || 0,
          purchasedDate: todayISO(),
        })
        if (alsoStock) {
          saveSupplementItem(s, {
            name: cleanName,
            brand: brand.trim() || undefined,
            category: suppCategory,
            countPerBottle: Math.max(1, countPerBottle || 60),
            bottleCount: Math.max(1, packCount || 1),
            totalCount,
            labelServingCount: Math.max(0.5, labelServingCount || 1),
            servingCount: Math.max(0.5, servingCount || 1),
            primaryActiveAmount,
            nutrients,
            price: Number(price) || 0,
            purchasedDate: todayISO(),
          })
        }
      }
    })
    useUI.getState().toast(kind === 'protein' ? t('Added to cost comparison') : t('Saved'))
    close()
  }

  return (
    <>
      <h3>{t('Import shared product')}</h3>

      <div style={{ marginBottom: 10 }}>
        <Segmented
          of={t('Category')}
          value={kind}
          onChange={setKind}
          options={[
            { value: 'protein', label: t('Protein value') },
            { value: 'supplement', label: t('Supplement value') },
          ]}
        />
      </div>

      {/* Product link + In-App WebView Scanner (0% WAF block) */}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFilePick} />
      <div className="nut-upload-box">
        <div className="row" style={{ gap: 6, marginBottom: 6 }}>
          <TextField value={url} onChange={e => setUrl(e.target.value)} placeholder="https://link.coupang.com/..." style={{ flex: 1 }} />
        </div>
        <div className="nut-action-bar">
          {url.trim() && (
            <Button size="sm" variant="primary" icon="camera" disabled={parsing} onClick={openWebScanner} style={{ width: '100%' }}>
              {parsing ? t('Analyzing screenshot...') : t('Open in-app browser & scan')}
            </Button>
          )}
          <div className="nut-action-row">
            <Button size="sm" variant="tinted" icon="camera" disabled={parsing} onClick={() => fileRef.current?.click()} style={{ flex: 1 }}>
              {photos.length ? t('Add more screenshots ({0})', String(photos.length)) : t('Upload screenshots')}
            </Button>
            <GeminiKeyButton hasKey={hasKey} onClick={() => setKeyOpen(o => !o)} style={{ flex: 1 }} />
          </div>
          {kind === 'supplement' && name.trim() && (
            <Button size="sm" variant="ghost" disabled={dsldBusy} onClick={runDsldMatch} style={{ width: '100%' }}>
              {dsldBusy ? t('Searching...') : t('Match NIH DSLD label (0 tokens)')}
            </Button>
          )}
        </div>

        {dsldHits.length > 0 && (
          <div style={{ marginTop: 6, borderTop: '1px solid var(--sep)', paddingTop: 6, maxHeight: 140, overflowY: 'auto' }}>
            {dsldHits.map(h => (
              <button
                key={h.id}
                type="button"
                onClick={() => pickDsldHit(h)}
                style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', borderBottom: '1px solid var(--sep)', padding: '5px 2px', color: 'inherit', cursor: 'pointer' }}
              >
                <div className="small" style={{ fontWeight: 600 }}>{h.name}</div>
                {h.brand && <div className="small dim">{h.brand}</div>}
              </button>
            ))}
          </div>
        )}

        <PhotoThumbStrip photos={photos} onRemove={removePhoto} />
        {note && <div className="small muted" style={{ marginTop: 6 }}>{note}</div>}
      </div>

      {keyOpen && <GeminiKeyPanel hasKey={hasKey} draft={keyDraft} onDraftChange={setKeyDraft} onSave={saveGeminiKey} />}

      {/* Live Cost-Value Rank Preview Banner */}
      <div className="nut-cost-banner">
        <div>
          <div className="small muted">{kind === 'protein' ? t('Cost per 20g protein') : t('Cost per {0}', catMeta.unitLabel)}</div>
          <div className="nut-cost-big">{fmtWon(kind === 'protein' ? pRank.pricePer20gProtein : sRank.unitCost)}</div>
          {kind === 'supplement' && sRank.doseCost != null && (
            <div className="small muted" style={{ marginTop: 2 }}>
              {t('Per dose ({0})', `${servingCount || 1} ${t('units')}`)}: <strong>{fmtWon(sRank.doseCost)}</strong>
            </div>
          )}
        </div>
        <div style={{ textAlign: 'right' }}>
          {(kind === 'protein' ? pRank.rank : sRank.rank) != null && (
            <span className="tag" style={{ color: (kind === 'protein' ? pRank.rank : sRank.rank) === 1 ? 'var(--green)' : 'var(--blue)', background: 'var(--surface-2)' }}>
              {t('Rank #{0} of {1}', String(kind === 'protein' ? pRank.rank : sRank.rank), String(kind === 'protein' ? pRank.total : sRank.total))}
            </span>
          )}
        </div>
      </div>

      {/* Editable fields */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="nut-field">
          <span>{t('Product name')}</span>
          <TextField value={name} onChange={e => setName(e.target.value)} placeholder={t('Product name')} />
        </label>

        {kind === 'protein' ? (
          <>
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
                <span>{t('Weight per tub (g)')}</span>
                <NumberField className="field" decimal={false} value={packGrams} onChange={v => setPackGrams(v || 1000)} />
              </label>
              <label className="nut-field">
                <span>{t('Tubs / packs')}</span>
                <NumberField className="field" decimal={false} value={packCount} onChange={v => setPackCount(Math.max(1, v || 1))} />
              </label>
              <label className="nut-field">
                <span>{t('Serving size (g)')}</span>
                <NumberField className="field" decimal value={servingG} onChange={v => setServingG(v || 30)} />
              </label>
              <label className="nut-field">
                <span>{t('Protein per scoop (g)')}</span>
                <NumberField className="field" decimal value={proteinPerServingG} onChange={v => setProteinPerServingG(v || 20)} />
              </label>
            </div>
            <label className="nut-field">
              <span>{t('Price (KRW)')}</span>
              <NumberField className="field" nullable decimal={false} value={price} onChange={setPrice} placeholder="0" />
            </label>
          </>
        ) : (
          <>
            <div className="nut-chips" style={{ margin: 0 }}>
              {SUPPLEMENT_CATEGORIES.map(c => (
                <button key={c.key} type="button" className={'chip' + (suppCategory === c.key ? ' on' : '')} onClick={() => setSuppCategory(c.key)}>
                  {t(c.label)}
                </button>
              ))}
            </div>
            <div className="nut-grid2">
              <label className="nut-field">
                <span>{t('Count per bottle')}</span>
                <NumberField className="field" decimal={false} value={countPerBottle} onChange={v => setCountPerBottle(v || 60)} />
              </label>
              <label className="nut-field">
                <span>{t('Bottles')}</span>
                <NumberField className="field" decimal={false} value={packCount} onChange={v => setPackCount(Math.max(1, v || 1))} />
              </label>
              <label className="nut-field">
                <span>{t('Label serving (tablets)')}</span>
                <NumberField className="field" decimal value={labelServingCount} onChange={v => setLabelServingCount(v || 1)} />
              </label>
              <label className="nut-field">
                <span>{t('My dose (tablets)')}</span>
                <NumberField className="field" decimal value={servingCount} onChange={v => setServingCount(v || 1)} />
              </label>
              <label className="nut-field">
                <span>{t('Primary active')} ({catMeta.unitLabel})</span>
                <NumberField className="field" decimal value={primaryActiveAmount} onChange={v => setPrimaryActiveAmount(v || 0)} />
              </label>
              <label className="nut-field">
                <span>{t('Price (KRW)')}</span>
                <NumberField className="field" nullable decimal={false} value={price} onChange={setPrice} placeholder="0" />
              </label>
            </div>
          </>
        )}

        <label className="row between" style={{ padding: '4px 0' }}>
          <span className="small">{t('Also add to stock')}</span>
          <Switch checked={alsoStock} onChange={setAlsoStock} aria-label={t('Also add to stock')} />
        </label>
      </div>

      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}
