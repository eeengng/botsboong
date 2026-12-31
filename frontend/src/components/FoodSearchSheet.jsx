// Food search, Korean MFDS + Open Food Facts lookup, barcode scan, recent foods,
// custom foods, and recipe logging sheet (opened from views/Nutrition.jsx).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { scaleMacros } from '../lib/nutrition/macros.ts'
import {
  MEAL_SLOT_LABEL, addMealEntry, amountPresetsOf, customFoodsOf, deleteCustomFood,
  deleteRecipe, favoriteFoodsOf, isFavoriteFood, mealSlotsOf, recentFoodsOf, recipesOf,
  recipeToFoodItem, saveCustomFood, saveRecipe, setAmountPresets, toggleFavoriteFood,
} from '../lib/nutrition/diary.ts'
import { getVisionApiKey, proteinInventoryOf, proteinToFoodItem, setVisionApiKey } from '../lib/nutrition/protein.ts'
import { getMfdsApiKey, lookupBarcode, parseFoodImages, searchFoods, setMfdsApiKey } from '../lib/nutrition/food-client.ts'
import { searchKoreanCoreFoods } from '../lib/nutrition/kr-core-foods.ts'
import { scanCode, webScanner } from '../lib/scan.js'
import { usePhotoList } from '../lib/use-photo-list.js'
import CameraScan from './CameraScan.jsx'
import { GeminiKeyButton, GeminiKeyPanel } from './GeminiKeyControls.jsx'
import { PhotoThumbStrip } from './PhotoThumbStrip.jsx'
import Icon from './Icon.jsx'
import { MfdsConfigBox } from './MfdsConfigBox.jsx'
import { Button, NumberField, Segmented, TextField } from './ui.jsx'

export function FoodSearchSheet({ iso, initialSlot = 'lunch', close }) {
  const S = useStore(st => st.S)
  const [tab, setTab] = useState('search')
  const [slot, setSlot] = useState(initialSlot)
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('all')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const reqIdRef = useRef(0)
  const [scanning, setScanning] = useState(false)
  const [mfdsOpen, setMfdsOpen] = useState(false)
  const [hasMfdsKey, setHasMfdsKey] = useState(false)
  const [mfdsDraft, setMfdsDraft] = useState('')
  const [editPresets, setEditPresets] = useState(false)
  const [newPresetVal, setNewPresetVal] = useState(null)
  const [showStockProteins, setShowStockProteins] = useState(false)
  const [showSavedFavs, setShowSavedFavs] = useState(false)

  useEffect(() => {
    getMfdsApiKey().then(k => setHasMfdsKey(!!k)).catch(() => {})
  }, [])

  const [picked, setPicked] = useState(null)
  const [grams, setGrams] = useState(100)

  const [creating, setCreating] = useState(false)
  const cfFileRef = useRef(null)
  const { photos: cfPhotos, addFiles: addCfFiles, removeAt: removeCfPhoto, clear: clearCfPhotos } = usePhotoList([], 4)
  const [cfParsing, setCfParsing] = useState(false)
  const [cfNote, setCfNote] = useState('')
  const [cfKeyOpen, setCfKeyOpen] = useState(false)
  const [hasGeminiKey, setHasGeminiKey] = useState(false)
  const [geminiDraft, setGeminiDraft] = useState('')
  const [cfName, setCfName] = useState('')
  const [cfBrand, setCfBrand] = useState('')
  const [cfServing, setCfServing] = useState(100)
  const [cfKcal, setCfKcal] = useState(0)
  const [cfPro, setCfPro] = useState(0)
  const [cfCarb, setCfCarb] = useState(0)
  const [cfFat, setCfFat] = useState(0)

  useEffect(() => {
    getVisionApiKey().then(k => setHasGeminiKey(!!k)).catch(() => {})
  }, [])

  const [creatingRecipe, setCreatingRecipe] = useState(false)
  const [recName, setRecName] = useState('')
  const [recServings, setRecServings] = useState(1)
  const [recItems, setRecItems] = useState([])

  const recents = useMemo(() => recentFoodsOf(S, 20), [S.nutritionDays])
  const customs = useMemo(() => customFoodsOf(S), [S.customFoods])
  const ownCustoms = useMemo(
    () => customs.filter(item => !item.favorite || String(item.id || '').startsWith('custom:')),
    [customs],
  )
  const savedFavCustoms = useMemo(
    () => customs.filter(item => !!item.favorite && !String(item.id || '').startsWith('custom:')),
    [customs],
  )
  const favorites = useMemo(() => favoriteFoodsOf(S), [S.customFoods])
  const instantCore = useMemo(
    () => (source !== 'off' && query.trim() ? searchKoreanCoreFoods(query.trim(), 8) : []),
    [query, source],
  )
  const stockedProteins = useMemo(() => proteinInventoryOf(S).map(proteinToFoodItem).filter(Boolean), [S.proteinInventory])
  const recipes = useMemo(() => recipesOf(S).map(recipeToFoodItem).filter(Boolean), [S.nutritionRecipes])

  const onToggleFav = (food, e) => {
    e?.stopPropagation()
    let nowFav = false
    useStore.getState().update(s => {
      nowFav = toggleFavoriteFood(s, food)
    })
    useUI.getState().toast(nowFav ? t('Added to favorites') : t('Removed from favorites'))
  }

  const runCustomFoodParse = async (files, overrideKey) => {
    if (!files.length) return
    setCfParsing(true)
    setCfNote('')
    try {
      const res = await parseFoodImages(files, overrideKey ? { geminiApiKey: overrideKey } : {})
      if (res.mode === 'ai' && Object.keys(res.parsed || {}).length > 0) {
        const p = res.parsed
        if (p.name) setCfName(p.name)
        if (p.brand) setCfBrand(p.brand)
        if (p.servingG) setCfServing(p.servingG)
        if (p.kcalPer100g != null) setCfKcal(p.kcalPer100g)
        if (p.proteinPer100g != null) setCfPro(p.proteinPer100g)
        if (p.carbsPer100g != null) setCfCarb(p.carbsPer100g)
        if (p.fatPer100g != null) setCfFat(p.fatPer100g)
        setCfNote(t('Extracted details from {0} screenshot(s). Review and save.', String(files.length)))
      } else if (res.mode === 'error') {
        const reason = res.message ? ` (${res.message})` : ''
        setCfNote(t('Could not analyze screenshot with Gemini API key. Check your key or paste text below.') + reason)
        setCfKeyOpen(true)
      } else {
        setCfNote(t('Add a free Gemini API key to auto-fill food name and nutrition from photos.'))
        setCfKeyOpen(true)
      }
    } finally {
      setCfParsing(false)
    }
  }

  const onCustomPhotoPick = async e => {
    const pickedFiles = [...(e.target.files || [])]
    e.target.value = ''
    if (!pickedFiles.length) return
    setTab('custom')
    setCreating(true)
    const next = addCfFiles(pickedFiles)
    await runCustomFoodParse(next.map(p => p.file))
  }

  const saveGeminiKey = async () => {
    const k = geminiDraft.trim()
    await setVisionApiKey(k)
    setHasGeminiKey(!!k)
    setGeminiDraft('')
    setCfKeyOpen(false)
    useUI.getState().toast(k ? t('Gemini API key saved on this device') : t('Gemini API key removed'))
    if (k && cfPhotos.length) await runCustomFoodParse(cfPhotos.map(p => p.file), k)
  }

  const selectFood = food => {
    setPicked(food)
    setGrams(food.servingG && food.servingG > 0 ? food.servingG : 100)
  }

  const saveMfdsKey = async () => {
    const k = mfdsDraft.trim()
    await setMfdsApiKey(k)
    setHasMfdsKey(!!k)
    setMfdsDraft('')
    setMfdsOpen(false)
    useUI.getState().toast(k ? t('MFDS API key saved on this device') : t('MFDS API key removed'))
    if (k && query.trim()) {
      setLoading(true)
      try {
        setResult(await searchFoods(query.trim(), { source, mfdsApiKey: k }))
      } finally {
        setLoading(false)
      }
    }
  }

  const runSearch = async (e, { noCache = false, overrideSource } = {}) => {
    e?.preventDefault()
    const q = query.trim()
    if (!q) return
    const src = overrideSource || source
    const rid = ++reqIdRef.current
    setLoading(true)
    try {
      const res = await searchFoods(q, { source: src, noCache })
      if (rid === reqIdRef.current) setResult(res)
    } finally {
      if (rid === reqIdRef.current) setLoading(false)
    }
  }

  const handleBarcodeValue = async code => {
    setScanning(false)
    const clean = String(code || '').trim()
    if (!clean) return
    setLoading(true)
    try {
      const item = await lookupBarcode(clean)
      if (item) {
        selectFood(item)
      } else {
        useUI.getState().toast(t('No product found for barcode {0}', clean))
        setQuery(clean)
      }
    } finally {
      setLoading(false)
    }
  }

  const startBarcodeScan = async () => {
    if (await webScanner()) {
      setScanning(true)
      return
    }
    try {
      const found = await scanCode()
      if (found?.value) await handleBarcodeValue(found.value)
    } catch {
      setScanning(true)
    }
  }

  const logPicked = () => {
    if (!picked) return
    const g = Math.max(1, grams || 100)
    useStore.getState().update(s => {
      addMealEntry(s, iso, slot, picked, g)
    })
    useUI.getState().toast(t('Added {0}', picked.name || ''))
    close()
  }

  const saveNewCustom = () => {
    const name = cfName.trim()
    if (!name) {
      useUI.getState().toast(t('Enter a food name'))
      return
    }
    let created = null
    useStore.getState().update(s => {
      created = saveCustomFood(s, {
        name,
        brand: cfBrand.trim() || undefined,
        servingG: cfServing || 100,
        per100g: { kcal: cfKcal || 0, protein: cfPro || 0, carbs: cfCarb || 0, fat: cfFat || 0 },
      })
    })
    setCreating(false)
    clearCfPhotos(); setCfNote('')
    setCfName(''); setCfBrand(''); setCfKcal(0); setCfPro(0); setCfCarb(0); setCfFat(0)
    if (created) selectFood(created)
  }

  const addRecipeIngredient = food => {
    setRecItems(list => [...list, { foodId: food.id, name: food.name, grams: food.servingG || 100, per100g: food.per100g }])
  }

  const saveNewRecipe = () => {
    const name = recName.trim()
    if (!name || !recItems.length) {
      useUI.getState().toast(t('Enter a recipe name and at least one ingredient'))
      return
    }
    let created = null
    useStore.getState().update(s => {
      created = saveRecipe(s, { name, servings: recServings || 1, ingredients: recItems })
    })
    setCreatingRecipe(false)
    setRecName(''); setRecServings(1); setRecItems([])
    if (created) {
      const asFood = recipeToFoodItem(created)
      if (asFood) selectFood(asFood)
    }
  }

  if (scanning) {
    return (
      <CameraScan
        importPhoto
        onFound={c => { if (c?.value) void handleBarcodeValue(c.value) }}
        onCancel={() => setScanning(false)}
        onImportError={msg => useUI.getState().toast(msg)}
      />
    )
  }

  if (picked) {
    const scaled = scaleMacros(picked.per100g, grams || 0)
    const userPresets = amountPresetsOf(S)
    const servingPreset = picked.servingG && picked.servingG > 0 ? Math.round(picked.servingG * 10) / 10 : null
    const presetGrams = editPresets
      ? userPresets
      : [...new Set([...userPresets, ...(servingPreset ? [servingPreset] : [])])].sort((a, b) => a - b)
    const pickedFav = isFavoriteFood(S, picked)
    const slots = mealSlotsOf(S)
    const slotLabel = sc => (sc.label ? sc.label : t(MEAL_SLOT_LABEL[sc.id] || sc.id))

    const removePreset = val => {
      useStore.getState().update(s => {
        setAmountPresets(s, userPresets.filter(g => g !== val))
      })
    }
    const addPreset = () => {
      const v = Math.round(Number(newPresetVal) * 10) / 10
      if (!Number.isFinite(v) || v < 1 || v > 5000) return
      useStore.getState().update(s => {
        setAmountPresets(s, [...userPresets, v])
      })
      setNewPresetVal(null)
    }
    return (
      <>
        <div className="row between" style={{ marginBottom: 8, gap: 6 }}>
          <h3 style={{ margin: 0, minWidth: 0, flex: 1 }}>{picked.name}</h3>
          <button
            type="button"
            className="iconbtn"
            aria-label={t('Favorites')}
            onClick={e => onToggleFav(picked, e)}
            style={{ color: pickedFav ? 'var(--gold-ink, var(--orange))' : 'var(--label-2)', fontSize: 18 }}
          >
            {pickedFav ? '★' : '☆'}
          </button>
          <Button size="sm" variant="ghost" onClick={() => { setPicked(null); setEditPresets(false) }}>{t('Back')}</Button>
        </div>
        {picked.brand && <div className="small muted" style={{ marginBottom: 10 }}>{picked.brand}</div>}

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

        <label className="nut-field">
          <span>{t('Amount (g)')}</span>
          <NumberField className="field" decimal value={grams} onChange={v => setGrams(v || 0)} />
        </label>
        <div className="nut-chips" style={{ alignItems: 'center' }}>
          {presetGrams.map(g => (
            <button
              key={g}
              type="button"
              className={'chip' + (!editPresets && grams === g ? ' on' : '')}
              onClick={() => (editPresets ? removePreset(g) : setGrams(g))}
              style={editPresets ? { borderColor: 'var(--red)', color: 'var(--red)' } : undefined}
            >
              {g}g{editPresets ? ' ×' : ''}
            </button>
          ))}
          <button
            type="button"
            className={'chip' + (editPresets ? ' on' : '')}
            onClick={() => setEditPresets(v => !v)}
            aria-label={t('Edit')}
            style={{ marginInlineStart: 'auto' }}
          >
            {editPresets ? t('Done') : t('Edit')}
          </button>
        </div>
        {editPresets && (
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            <NumberField
              className="field"
              nullable
              decimal
              value={newPresetVal}
              onChange={setNewPresetVal}
              placeholder={t('e.g. 30, 120, 250')}
              style={{ flex: 1 }}
            />
            <Button size="sm" variant="primary" icon="plus" onClick={addPreset}>{t('Add')}</Button>
          </div>
        )}

        <div className="nut-macros" style={{ marginTop: 10 }}>
          <div className="nut-macro">
            <div className="nut-macro-lbl">{t('Calories')}</div>
            <div className="nut-macro-val">{scaled.kcal}</div>
          </div>
          <div className="nut-macro">
            <div className="nut-macro-lbl">{t('Protein')}</div>
            <div className="nut-macro-val">{scaled.protein}g</div>
          </div>
          <div className="nut-macro">
            <div className="nut-macro-lbl">{t('Carbs')} / {t('Fat')}</div>
            <div className="nut-macro-val">{scaled.carbs} / {scaled.fat}g</div>
          </div>
        </div>

        <div className="row" style={{ gap: 8, marginTop: 16 }}>
          <Button variant="tinted" onClick={() => setPicked(null)} style={{ flex: 1 }}>{t('Cancel')}</Button>
          <Button variant="primary" icon="plus" onClick={logPicked} style={{ flex: 1 }}>{t('Add meal')}</Button>
        </div>
      </>
    )
  }

  return (
    <>
      <input ref={cfFileRef} type="file" accept="image/*" multiple hidden onChange={onCustomPhotoPick} />
      <h3>{t('Add food')}</h3>
      <div style={{ marginBottom: 10 }}>
        <Segmented
          of={t('Add food')}
          value={tab}
          onChange={v => { setTab(v); setCreating(false) }}
          options={[
            { value: 'search', label: t('Search') },
            { value: 'recent', label: t('Recent') },
            { value: 'custom', label: t('My foods') },
            { value: 'recipes', label: t('Recipes') },
          ]}
        />
      </div>

      {tab === 'search' && (
        <>
          <form className="nut-search-bar" onSubmit={runSearch}>
            <TextField
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('Search Korean MFDS or global foods')}
              aria-label={t('Search foods')}
            />
            <Button type="submit" variant="primary" size="sm" disabled={loading}>
              <Icon name="magnifier" />
            </Button>
            <Button
              type="button"
              variant="tinted"
              size="sm"
              onClick={() => cfFileRef.current?.click()}
              aria-label={t('Scan nutrition label (OCR)')}
              title={t('Scan nutrition label (OCR)')}
            >
              <Icon name="camera" />
            </Button>
          </form>

          <div className="nut-chips" style={{ alignItems: 'center' }}>
            {[
              ['all', t('All')],
              ['kr', t('Korean DB (MFDS)')],
              ['off', t('Open Food Facts')],
            ].map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={'chip' + (source === k ? ' on' : '')}
                onClick={() => { setSource(k); if (query.trim()) void runSearch(null, { overrideSource: k }) }}
              >
                {lbl}
              </button>
            ))}
            <button
              type="button"
              className={'chip' + (mfdsOpen ? ' on' : '')}
              onClick={() => setMfdsOpen(o => !o)}
              style={{ marginInlineStart: 'auto', ...(hasMfdsKey ? { color: 'var(--green)' } : {}) }}
            >
              {hasMfdsKey ? t('MFDS OK') : t('MFDS key')}
            </button>
          </div>

          {mfdsOpen && (
            <MfdsConfigBox
              hasMfdsKey={hasMfdsKey}
              mfdsDraft={mfdsDraft}
              onDraftChange={setMfdsDraft}
              onSaveKey={saveMfdsKey}
              style={{ marginBottom: 8 }}
            />
          )}

          {result?.sources.kr === 'unconfigured' && (source === 'kr' || source === 'all') && !mfdsOpen && (
            <div className="row between small muted" style={{ marginBottom: 8, gap: 6 }}>
              <span>{t('Add your free MFDS API key to enable Korean food DB search.')}</span>
              <Button size="sm" variant="ghost" onClick={() => setMfdsOpen(true)}>{t('MFDS key')}</Button>
            </div>
          )}

          {((result?.sources.kr === 'error' && source !== 'off')
            || (result?.sources.off === 'error' && (source === 'off' || result.items.length === 0))) && !loading && (
            <div className="row between small" style={{ marginBottom: 8, gap: 6, color: 'var(--orange)' }}>
              <span>
                {result.sources.kr === 'error'
                  ? `MFDS: ${result.sources.krError || 'error'}`
                  : `OFF: ${result.sources.offError || 'error'}`}
              </span>
              <Button size="sm" variant="ghost" onClick={() => runSearch(null, { noCache: true })}>
                {t('Retry')}
              </Button>
            </div>
          )}

          {loading ? (
            <>
              <div className="small muted" style={{ padding: '6px 0' }}>{t('Searching...')}</div>
              {instantCore.length > 0 && (
                <div className="nut-results">
                  {instantCore.map(item => {
                    const fav = isFavoriteFood(S, item)
                    return (
                      <div key={item.id} className="nut-entry">
                        <button type="button" className="nut-entry-main" onClick={() => selectFood(item)}>
                          <div className="nut-entry-name">
                            <span className="nut-src-badge kr">KR</span>
                            {item.name}
                          </div>
                          <div className="nut-entry-meta">
                            P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g / 100g
                          </div>
                        </button>
                        <span className="nut-entry-kcal">{item.per100g?.kcal ?? 0} kcal</span>
                        <button
                          type="button"
                          className="iconbtn"
                          aria-label={t('Favorites')}
                          onClick={e => onToggleFav(item, e)}
                          style={{ color: fav ? 'var(--gold-ink, var(--orange))' : 'var(--label-2)', fontSize: 16 }}
                        >
                          {fav ? '★' : '☆'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          ) : result ? (
            result.items.length ? (
              <div className="nut-results">
                {result.items.map(item => {
                  const fav = isFavoriteFood(S, item)
                  return (
                    <div key={item.id} className="nut-entry">
                      <button type="button" className="nut-entry-main" onClick={() => selectFood(item)}>
                        <div className="nut-entry-name">
                          <span className={'nut-src-badge ' + (item.source || '')}>
                            {item.id?.startsWith('kr-core:') ? 'KR' : item.source === 'kr' ? 'MFDS' : 'OFF'}
                          </span>
                          {item.name}
                        </div>
                        <div className="nut-entry-meta">
                          {item.brand ? item.brand + ' · ' : ''}
                          P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g / 100g
                        </div>
                      </button>
                      <span className="nut-entry-kcal">{item.per100g?.kcal ?? 0} kcal</span>
                      <button
                        type="button"
                        className="iconbtn"
                        aria-label={t('Favorites')}
                        onClick={e => onToggleFav(item, e)}
                        style={{ color: fav ? 'var(--gold-ink, var(--orange))' : 'var(--label-2)', fontSize: 16 }}
                      >
                        {fav ? '★' : '☆'}
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="small muted" style={{ padding: '16px 0', textAlign: 'center' }}>
                {t('No foods found. Try another term or create a custom food.')}
              </div>
            )
          ) : instantCore.length > 0 ? (
            <div className="nut-results">
              {instantCore.map(item => {
                const fav = isFavoriteFood(S, item)
                return (
                  <div key={item.id} className="nut-entry">
                    <button type="button" className="nut-entry-main" onClick={() => selectFood(item)}>
                      <div className="nut-entry-name">
                        <span className="nut-src-badge kr">KR</span>
                        {item.name}
                      </div>
                      <div className="nut-entry-meta">
                        P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g / 100g
                      </div>
                    </button>
                    <span className="nut-entry-kcal">{item.per100g?.kcal ?? 0} kcal</span>
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={t('Favorites')}
                      onClick={e => onToggleFav(item, e)}
                      style={{ color: fav ? 'var(--gold-ink, var(--orange))' : 'var(--label-2)', fontSize: 16 }}
                    >
                      {fav ? '★' : '☆'}
                    </button>
                  </div>
                )
              })}
            </div>
          ) : favorites.length > 0 ? (
            <>
              <div className="small dim" style={{ margin: '2px 0 6px' }}>★ {t('Favorites')} ({favorites.length})</div>
              <div className="nut-results">
                {favorites.map(item => (
                  <div key={item.id} className="nut-entry">
                    <button type="button" className="nut-entry-main" onClick={() => selectFood(item)}>
                      <div className="nut-entry-name">{item.name}</div>
                      <div className="nut-entry-meta">
                        {item.servingG || 100}g · P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g
                      </div>
                    </button>
                    <span className="nut-entry-kcal">{item.per100g?.kcal ?? 0} kcal</span>
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={t('Favorites')}
                      onClick={e => onToggleFav(item, e)}
                      style={{ color: 'var(--gold-ink, var(--orange))', fontSize: 16 }}
                    >
                      ★
                    </button>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="small muted" style={{ padding: '12px 0' }}>
              {t('Search by food name (Korean or English) or scan a barcode.')}
            </div>
          )}
        </>
      )}

      {tab === 'recent' && (
        favorites.length > 0 || recents.length > 0 ? (
          <div className="nut-results">
            {favorites.length > 0 && (
              <>
                <div className="small dim" style={{ padding: '2px 2px 0' }}>★ {t('Favorites')} ({favorites.length})</div>
                {favorites.map(item => (
                  <div key={'fav-' + item.id} className="nut-entry">
                    <button type="button" className="nut-entry-main" onClick={() => selectFood(item)}>
                      <div className="nut-entry-name">{item.name}</div>
                      <div className="nut-entry-meta">
                        {item.servingG || 100}g · P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g
                      </div>
                    </button>
                    <span className="nut-entry-kcal">{item.per100g?.kcal ?? 0} kcal</span>
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={t('Favorites')}
                      onClick={e => onToggleFav(item, e)}
                      style={{ color: 'var(--gold-ink, var(--orange))', fontSize: 16 }}
                    >
                      ★
                    </button>
                  </div>
                ))}
              </>
            )}
            {recents.length > 0 && (
              <>
                {favorites.length > 0 && <div className="small dim" style={{ padding: '6px 2px 0' }}>{t('Recent')}</div>}
                {recents.map(item => {
                  const fav = isFavoriteFood(S, item)
                  return (
                    <div key={item.id + item.name} className="nut-entry">
                      <button type="button" className="nut-entry-main" onClick={() => selectFood(item)}>
                        <div className="nut-entry-name">{item.name}</div>
                        <div className="nut-entry-meta">
                          {item.servingG || 100}g · P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g
                        </div>
                      </button>
                      <span className="nut-entry-kcal">{item.per100g?.kcal ?? 0} kcal</span>
                      <button
                        type="button"
                        className="iconbtn"
                        aria-label={t('Favorites')}
                        onClick={e => onToggleFav(item, e)}
                        style={{ color: fav ? 'var(--gold-ink, var(--orange))' : 'var(--label-2)', fontSize: 16 }}
                      >
                        {fav ? '★' : '☆'}
                      </button>
                    </div>
                  )
                })}
              </>
            )}
          </div>
        ) : (
          <div className="small muted" style={{ padding: '16px 0', textAlign: 'center' }}>
            {t('No recent foods yet.')}
          </div>
        )
      )}

      {tab === 'custom' && (
        creating ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="nut-upload-box" style={{ marginBottom: 2 }}>
              <div className="nut-action-bar">
                <Button size="sm" variant="tinted" icon="camera" onClick={() => cfFileRef.current?.click()} disabled={cfParsing} style={{ width: '100%' }}>
                  {cfParsing
                    ? t('Analyzing screenshot...')
                    : cfPhotos.length > 0
                      ? t('Add more screenshots ({0})', String(cfPhotos.length))
                      : t('Upload nutrition label photo')}
                </Button>
                <div className="nut-action-row">
                  <GeminiKeyButton hasKey={hasGeminiKey} onClick={() => setCfKeyOpen(o => !o)} style={{ flex: 1 }} />
                </div>
              </div>
              <PhotoThumbStrip photos={cfPhotos} onRemove={removeCfPhoto} />
              {cfNote && <div className="small muted" style={{ marginTop: 6 }}>{cfNote}</div>}
            </div>
            {cfKeyOpen && (
              <GeminiKeyPanel
                hasKey={hasGeminiKey}
                draft={geminiDraft}
                onDraftChange={setGeminiDraft}
                onSave={saveGeminiKey}
                style={{ marginBottom: 2 }}
              />
            )}
            <label className="nut-field">
              <span>{t('Food name')}</span>
              <TextField value={cfName} onChange={e => setCfName(e.target.value)} placeholder={t('e.g. Chicken breast')} />
            </label>
            <div className="nut-grid2">
              <label className="nut-field">
                <span>{t('Brand (optional)')}</span>
                <TextField value={cfBrand} onChange={e => setCfBrand(e.target.value)} />
              </label>
              <label className="nut-field">
                <span>{t('Serving size (g)')}</span>
                <NumberField className="field" decimal={false} value={cfServing} onChange={v => setCfServing(v || 100)} />
              </label>
            </div>
            <div className="small dim" style={{ marginTop: 4 }}>{t('Nutrition per 100g')}</div>
            <div className="nut-grid2">
              <label className="nut-field">
                <span>{t('Calories (kcal)')}</span>
                <NumberField className="field" decimal={false} value={cfKcal} onChange={v => setCfKcal(v || 0)} />
              </label>
              <label className="nut-field">
                <span>{t('Protein (g)')}</span>
                <NumberField className="field" decimal value={cfPro} onChange={v => setCfPro(v || 0)} />
              </label>
              <label className="nut-field">
                <span>{t('Carbs (g)')}</span>
                <NumberField className="field" decimal value={cfCarb} onChange={v => setCfCarb(v || 0)} />
              </label>
              <label className="nut-field">
                <span>{t('Fat (g)')}</span>
                <NumberField className="field" decimal value={cfFat} onChange={v => setCfFat(v || 0)} />
              </label>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 8 }}>
              <Button variant="tinted" onClick={() => setCreating(false)} style={{ flex: 1 }}>{t('Cancel')}</Button>
              <Button variant="primary" onClick={saveNewCustom} style={{ flex: 1 }}>{t('Save food')}</Button>
            </div>
          </div>
        ) : (
          <>
            <Button variant="tinted" icon="plus" onClick={() => setCreating(true)} style={{ width: '100%', marginBottom: 8 }}>
              {t('Create custom food')}
            </Button>
            {stockedProteins.length > 0 && (
              <div style={{ marginBottom: 6 }}>
                <button
                  type="button"
                  className="nut-sec-head"
                  onClick={() => setShowStockProteins(v => !v)}
                  aria-expanded={showStockProteins}
                  style={{ marginTop: 0 }}
                >
                  <span className="row" style={{ gap: 4 }}>
                    <Icon name={showStockProteins ? 'chevronDown' : 'chevronRight'} size={14} />
                    <span>{t('In-stock protein (auto-deducts stock)')} ({stockedProteins.length})</span>
                  </span>
                </button>
                {showStockProteins && (
                  <div className="nut-results" style={{ maxHeight: '24vh', marginTop: 4 }}>
                    {stockedProteins.map(item => (
                      <button key={item.id} type="button" className="nut-res-row" onClick={() => selectFood(item)}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="nut-entry-name">
                            <span className="nut-src-badge kr">{t('Stock')}</span>
                            {item.name}
                          </div>
                          <div className="nut-entry-meta">
                            {item.servingG || 30}g · P {Math.round((item.per100g?.protein ?? 0) * (item.servingG || 30) / 10) / 10}g / {t('scoop')}
                          </div>
                        </div>
                        <span className="nut-entry-kcal">{item.per100g?.kcal ?? 0} kcal</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {savedFavCustoms.length > 0 && (
              <div style={{ marginBottom: 6 }}>
                <button
                  type="button"
                  className="nut-sec-head"
                  onClick={() => setShowSavedFavs(v => !v)}
                  aria-expanded={showSavedFavs}
                  style={{ marginTop: 0 }}
                >
                  <span className="row" style={{ gap: 4 }}>
                    <Icon name={showSavedFavs ? 'chevronDown' : 'chevronRight'} size={14} />
                    <span>★ {t('Favorites')} ({savedFavCustoms.length})</span>
                  </span>
                </button>
                {showSavedFavs && (
                  <div className="nut-results" style={{ maxHeight: '26vh', marginTop: 4 }}>
                    {savedFavCustoms.map(item => (
                      <div key={item.id} className="nut-entry">
                        <button type="button" className="nut-entry-main" onClick={() => selectFood(item)}>
                          <div className="nut-entry-name">{item.name}</div>
                          <div className="nut-entry-meta">
                            {item.per100g?.kcal ?? 0} kcal · P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g / 100g
                          </div>
                        </button>
                        <button
                          type="button"
                          className="iconbtn"
                          aria-label={t('Favorites')}
                          onClick={e => onToggleFav(item, e)}
                          style={{ color: 'var(--gold-ink, var(--orange))', fontSize: 16 }}
                        >
                          ★
                        </button>
                        <button
                          type="button"
                          className="iconbtn"
                          aria-label={t('Delete')}
                          onClick={() => useStore.getState().update(s => deleteCustomFood(s, item.id))}
                        >
                          <Icon name="trash" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {ownCustoms.length ? (
              <div className="nut-results">
                {ownCustoms.map(item => {
                  const fav = !!item.favorite
                  return (
                    <div key={item.id} className="nut-entry">
                      <button type="button" className="nut-entry-main" onClick={() => selectFood(item)}>
                        <div className="nut-entry-name">{item.name}</div>
                        <div className="nut-entry-meta">
                          {item.per100g?.kcal ?? 0} kcal · P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g / 100g
                        </div>
                      </button>
                      <button
                        type="button"
                        className="iconbtn"
                        aria-label={t('Favorites')}
                        onClick={e => onToggleFav(item, e)}
                        style={{ color: fav ? 'var(--gold-ink, var(--orange))' : 'var(--label-2)', fontSize: 16 }}
                      >
                        {fav ? '★' : '☆'}
                      </button>
                      <button
                        type="button"
                        className="iconbtn"
                        aria-label={t('Delete')}
                        onClick={() => useStore.getState().update(s => deleteCustomFood(s, item.id))}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="small muted" style={{ padding: '12px 0', textAlign: 'center' }}>
                {t('No custom foods yet.')}
              </div>
            )}
          </>
        )
      )}

      {tab === 'recipes' && (
        creatingRecipe ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="nut-grid2">
              <label className="nut-field">
                <span>{t('Recipe name')}</span>
                <TextField value={recName} onChange={e => setRecName(e.target.value)} placeholder={t('e.g. Protein oatmeal')} />
              </label>
              <label className="nut-field">
                <span>{t('Servings')}</span>
                <NumberField decimal={false} value={recServings} onChange={v => setRecServings(v || 1)} />
              </label>
            </div>
            {recItems.length > 0 && (
              <div className="nut-slot-list">
                {recItems.map((ing, idx) => (
                  <div key={idx} className="nut-entry">
                    <span className="nut-entry-name" style={{ flex: 1 }}>{ing.name}</span>
                    <NumberField
                      decimal={false}
                      value={ing.grams}
                      style={{ width: 64 }}
                      onChange={v => setRecItems(ls => ls.map((x, i) => i === idx ? { ...x, grams: v || 0 } : x))}
                    />
                    <span className="small muted">g</span>
                    <button type="button" className="iconbtn" aria-label={t('Delete')} onClick={() => setRecItems(ls => ls.filter((_, i) => i !== idx))}>
                      <Icon name="xmark" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="small dim">{t('Tap to add ingredients from recent or custom foods')}</div>
            <div className="nut-results" style={{ maxHeight: '22vh' }}>
              {[...stockedProteins, ...customs, ...recents].slice(0, 15).map((f, i) => (
                <button key={f.id + i} type="button" className="nut-res-row" onClick={() => addRecipeIngredient(f)}>
                  <span className="nut-entry-name">{f.name}</span>
                  <span className="small muted">+{f.servingG || 100}g</span>
                </button>
              ))}
            </div>
            <div className="row" style={{ gap: 8, marginTop: 6 }}>
              <Button variant="tinted" onClick={() => setCreatingRecipe(false)} style={{ flex: 1 }}>{t('Cancel')}</Button>
              <Button variant="primary" onClick={saveNewRecipe} style={{ flex: 1 }}>{t('Save recipe')}</Button>
            </div>
          </div>
        ) : (
          <>
            <Button variant="tinted" icon="plus" onClick={() => setCreatingRecipe(true)} style={{ width: '100%', marginBottom: 8 }}>
              {t('Create recipe')}
            </Button>
            {recipes.length ? (
              <div className="nut-results">
                {recipes.map(item => (
                  <div key={item.id} className="nut-entry">
                    <button type="button" className="nut-entry-main" onClick={() => selectFood(item)}>
                      <div className="nut-entry-name">{item.name}</div>
                      <div className="nut-entry-meta">
                        {item.servingG || 100}g · P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g
                      </div>
                    </button>
                    <button type="button" className="iconbtn" aria-label={t('Delete')} onClick={() => useStore.getState().update(s => deleteRecipe(s, item.id))}>
                      <Icon name="trash" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="small muted" style={{ padding: '16px 0', textAlign: 'center' }}>
                {t('No recipes saved yet.')}
              </div>
            )}
          </>
        )
      )}

      <div style={{ marginTop: 12 }}>
        <Button variant="tinted" onClick={close} style={{ width: '100%' }}>{t('Close')}</Button>
      </div>
    </>
  )
}
