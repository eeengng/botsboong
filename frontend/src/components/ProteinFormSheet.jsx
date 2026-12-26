// Shared sheet for adding a protein supplement to Inventory or Cost Comparison ("단성비").
// Supports purchase/price/nutrition screenshot upload (AI vision on server + local text parser fallback)
// and displays live cost-per-20g-protein preview as values change.
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { todayISO } from '../lib/format.ts'
import {
  getVisionApiKey, parseProteinImage, parseProteinText, proteinMetrics,
  saveCompareItem, saveProteinItem, setVisionApiKey,
} from '../lib/nutrition/protein.ts'
import Icon from './Icon.jsx'
import { Button, NumberField, Switch, TextField } from './ui.jsx'

const fmtWon = n => (n == null ? '-' : Number(n).toLocaleString('ko-KR') + '₩')

export function ProteinFormSheet({ mode = 'inventory', close }) {
  const fileRef = useRef(null)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [parsing, setParsing] = useState(false)
  const [parseNote, setParseNote] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [keyOpen, setKeyOpen] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  const [keyDraft, setKeyDraft] = useState('')
  const [lastFile, setLastFile] = useState(null)

  useEffect(() => {
    getVisionApiKey().then(k => setHasKey(!!k)).catch(() => {})
  }, [])

  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [flavor, setFlavor] = useState('')
  const [totalGrams, setTotalGrams] = useState(2000)
  const [servingG, setServingG] = useState(30)
  const [proteinPerServingG, setProteinPerServingG] = useState(22)
  const [kcalPerServing, setKcalPerServing] = useState(120)
  const [carbsPerServingG, setCarbsPerServingG] = useState(3)
  const [fatPerServingG, setFatPerServingG] = useState(1.5)
  const [price, setPrice] = useState(55000)
  const [alsoCompare, setAlsoCompare] = useState(mode === 'inventory')

  const applyParsed = p => {
    if (!p) return
    if (p.name) setName(p.name)
    if (p.brand) setBrand(p.brand)
    if (p.flavor) setFlavor(p.flavor)
    if (p.totalGrams) setTotalGrams(p.totalGrams)
    if (p.servingG) setServingG(p.servingG)
    if (p.proteinPerServingG) setProteinPerServingG(p.proteinPerServingG)
    if (p.kcalPerServing) setKcalPerServing(p.kcalPerServing)
    if (p.carbsPerServingG != null) setCarbsPerServingG(p.carbsPerServingG)
    if (p.fatPerServingG != null) setFatPerServingG(p.fatPerServingG)
    if (p.price) setPrice(p.price)
  }

  const runImageParse = async (file, overrideKey) => {
    if (!file) return
    setParsing(true)
    setParseNote('')
    try {
      const res = await parseProteinImage(file, overrideKey ? { geminiApiKey: overrideKey } : {})
      if (res.mode === 'ai' && Object.keys(res.parsed || {}).length > 0) {
        applyParsed(res.parsed)
        setParseNote(t('Extracted details from screenshot. Review and save.'))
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
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setLastFile(file)
    try {
      const url = URL.createObjectURL(file)
      setPreviewUrl(url)
    } catch { /* test env without URL.createObjectURL */ }
    await runImageParse(file)
  }

  const saveGeminiKey = async () => {
    const trimmed = keyDraft.trim()
    await setVisionApiKey(trimmed)
    setHasKey(!!trimmed)
    setKeyDraft('')
    setKeyOpen(false)
    useUI.getState().toast(trimmed ? t('Gemini API key saved on this device') : t('Gemini API key removed'))
    if (trimmed && lastFile) await runImageParse(lastFile, trimmed)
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

  const save = () => {
    const cleanName = name.trim()
    if (!cleanName) {
      useUI.getState().toast(t('Enter a product name'))
      return
    }
    useStore.getState().update(s => {
      if (mode === 'inventory') {
        saveProteinItem(s, {
          name: cleanName,
          brand: brand.trim() || undefined,
          flavor: flavor.trim() || undefined,
          totalGrams,
          servingG,
          proteinPerServingG,
          kcalPerServing,
          carbsPerServingG,
          fatPerServingG,
          price,
          purchasedDate: todayISO(),
        })
        if (alsoCompare && price > 0) {
          saveCompareItem(s, {
            name: cleanName,
            brand: brand.trim() || undefined,
            totalGrams,
            servingG,
            proteinPerServingG,
            kcalPerServing,
            carbsPerServingG,
            fatPerServingG,
            price,
          })
        }
      } else {
        saveCompareItem(s, {
          name: cleanName,
          brand: brand.trim() || undefined,
          totalGrams,
          servingG,
          proteinPerServingG,
          kcalPerServing,
          carbsPerServingG,
          fatPerServingG,
          price,
        })
      }
    })
    useUI.getState().toast(mode === 'inventory' ? t('Added to protein stock') : t('Added to cost comparison'))
    close()
  }

  return (
    <>
      <h3>{mode === 'inventory' ? t('Add protein stock') : t('Add protein to compare')}</h3>

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFilePick} />
      <div className="nut-upload-box">
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <Button size="sm" variant="tinted" icon="camera" onClick={() => fileRef.current?.click()} disabled={parsing} style={{ flex: 1 }}>
            {parsing ? t('Analyzing screenshot...') : t('Upload receipt / nutrition screenshot')}
          </Button>
          <Button size="sm" variant="ghost" icon="key" onClick={() => setKeyOpen(o => !o)} style={hasKey ? { color: 'var(--green)' } : undefined}>
            {hasKey ? t('Gemini OK') : t('Gemini key')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPasteOpen(o => !o)}>
            {t('Paste text')}
          </Button>
        </div>
        {previewUrl && (
          <img src={previewUrl} alt="" className="nut-upload-preview" />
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

      <div className="nut-cost-banner">
        <div>
          <div className="small muted">{t('Cost per 20g protein')}</div>
          <div className="nut-cost-big">{fmtWon(metrics.pricePer20gProtein)}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="small muted">{t('Protein %')} · {metrics.proteinPct}%</div>
          <div className="small dim">{metrics.servingsTotal} {t('scoops')} · {fmtWon(metrics.pricePerServing)} / {t('scoop')}</div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label className="nut-field">
          <span>{t('Product name')}</span>
          <TextField value={name} onChange={e => setName(e.target.value)} placeholder={t('e.g. Impact Whey Protein')} />
        </label>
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
              <NumberField decimal={false} value={price} onChange={v => setPrice(v || 0)} />
            </label>
          )}
        </div>

        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Total weight (g)')}</span>
            <NumberField decimal={false} value={totalGrams} onChange={v => setTotalGrams(v || 0)} />
          </label>
          {mode === 'inventory' ? (
            <label className="nut-field">
              <span>{t('Price (KRW)')}</span>
              <NumberField decimal={false} value={price} onChange={v => setPrice(v || 0)} />
            </label>
          ) : (
            <label className="nut-field">
              <span>{t('Calories per scoop')}</span>
              <NumberField decimal={false} value={kcalPerServing} onChange={v => setKcalPerServing(v || 0)} />
            </label>
          )}
        </div>

        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Serving size (g)')}</span>
            <NumberField decimal value={servingG} onChange={v => setServingG(v || 0)} />
          </label>
          <label className="nut-field">
            <span>{t('Protein per scoop (g)')}</span>
            <NumberField decimal value={proteinPerServingG} onChange={v => setProteinPerServingG(v || 0)} />
          </label>
        </div>

        {mode === 'inventory' && (
          <div className="nut-grid2">
            <label className="nut-field">
              <span>{t('Calories per scoop')}</span>
              <NumberField decimal={false} value={kcalPerServing} onChange={v => setKcalPerServing(v || 0)} />
            </label>
            <label className="nut-field">
              <span>{t('Carbs (g)')}</span>
              <NumberField decimal value={carbsPerServingG} onChange={v => setCarbsPerServingG(v || 0)} />
            </label>
          </div>
        )}

        {mode === 'inventory' && (
          <label className="row between" style={{ padding: '4px 0' }}>
            <span className="small">{t('Also add to cost comparison tab')}</span>
            <Switch checked={alsoCompare} onChange={setAlsoCompare} aria-label={t('Also add to cost comparison tab')} />
          </label>
        )}
      </div>

      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}
