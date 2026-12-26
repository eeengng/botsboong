// Food search, Korean MFDS + Open Food Facts lookup, barcode scan, recent foods,
// custom foods, and recipe logging sheet (opened from views/Nutrition.jsx).
import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { scaleMacros } from '../lib/nutrition/macros.ts'
import {
  MEAL_SLOTS, MEAL_SLOT_LABEL, addMealEntry, customFoodsOf, deleteCustomFood,
  deleteRecipe, recentFoodsOf, recipesOf, recipeToFoodItem, saveCustomFood, saveRecipe,
} from '../lib/nutrition/diary.ts'
import { proteinInventoryOf, proteinToFoodItem } from '../lib/nutrition/protein.ts'
import { getMfdsApiKey, lookupBarcode, searchFoods, setMfdsApiKey } from '../lib/nutrition/food-client.ts'
import { scanCode, webScanner } from '../lib/scan.js'
import CameraScan from './CameraScan.jsx'
import Icon from './Icon.jsx'
import { Button, NumberField, Segmented, TextField } from './ui.jsx'

export function FoodSearchSheet({ iso, initialSlot = 'lunch', close }) {
  const S = useStore(st => st.S)
  const [tab, setTab] = useState('search')
  const [slot, setSlot] = useState(initialSlot)
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('all')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [mfdsOpen, setMfdsOpen] = useState(false)
  const [hasMfdsKey, setHasMfdsKey] = useState(false)
  const [mfdsDraft, setMfdsDraft] = useState('')

  useEffect(() => {
    getMfdsApiKey().then(k => setHasMfdsKey(!!k)).catch(() => {})
  }, [])

  const [picked, setPicked] = useState(null)
  const [grams, setGrams] = useState(100)

  const [creating, setCreating] = useState(false)
  const [cfName, setCfName] = useState('')
  const [cfBrand, setCfBrand] = useState('')
  const [cfServing, setCfServing] = useState(100)
  const [cfKcal, setCfKcal] = useState(0)
  const [cfPro, setCfPro] = useState(0)
  const [cfCarb, setCfCarb] = useState(0)
  const [cfFat, setCfFat] = useState(0)

  const [creatingRecipe, setCreatingRecipe] = useState(false)
  const [recName, setRecName] = useState('')
  const [recServings, setRecServings] = useState(1)
  const [recItems, setRecItems] = useState([])

  const recents = useMemo(() => recentFoodsOf(S, 20), [S.nutritionDays])
  const customs = useMemo(() => customFoodsOf(S), [S.customFoods])
  const stockedProteins = useMemo(() => proteinInventoryOf(S).map(proteinToFoodItem).filter(Boolean), [S.proteinInventory])
  const recipes = useMemo(() => recipesOf(S).map(recipeToFoodItem).filter(Boolean), [S.nutritionRecipes])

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

  const runSearch = async e => {
    e?.preventDefault()
    const q = query.trim()
    if (!q) return
    setLoading(true)
    try {
      const res = await searchFoods(q, { source })
      setResult(res)
    } finally {
      setLoading(false)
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
    const presetGrams = [...new Set([50, 100, picked.servingG || 100, 150, 200])].sort((a, b) => a - b)
    return (
      <>
        <div className="row between" style={{ marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>{picked.name}</h3>
          <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>{t('Back')}</Button>
        </div>
        {picked.brand && <div className="small muted" style={{ marginBottom: 10 }}>{picked.brand}</div>}

        <div className="nut-field" style={{ marginBottom: 10 }}>
          <span>{t('Meal')}</span>
          <Segmented
            of={t('Meal')}
            value={slot}
            onChange={setSlot}
            options={MEAL_SLOTS.map(k => ({ value: k, label: t(MEAL_SLOT_LABEL[k]) }))}
          />
        </div>

        <label className="nut-field">
          <span>{t('Amount (g)')}</span>
          <NumberField decimal value={grams} onChange={v => setGrams(v || 0)} />
        </label>
        <div className="nut-chips">
          {presetGrams.map(g => (
            <button key={g} type="button" className={'chip' + (grams === g ? ' on' : '')} onClick={() => setGrams(g)}>
              {g}g
            </button>
          ))}
        </div>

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
            <Button type="button" variant="tinted" size="sm" onClick={startBarcodeScan} aria-label={t('Scan barcode')}>
              <Icon name="qr" />
            </Button>
          </form>

          <div className="nut-chips" style={{ alignItems: 'center' }}>
            {[
              ['all', t('All')],
              ['kr', t('Korean DB (MFDS)')],
              ['off', t('Open Food Facts')],
            ].map(([k, lbl]) => (
              <button key={k} type="button" className={'chip' + (source === k ? ' on' : '')} onClick={() => setSource(k)}>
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
            <div className="nut-upload-box" style={{ marginBottom: 8 }}>
              <div className="small" style={{ fontWeight: 600, marginBottom: 4 }}>{t('Korean MFDS API key (on this device only)')}</div>
              <div className="small muted" style={{ marginBottom: 6 }}>
                {t('Get a free key at data.go.kr (식품영양성분DB) to search Korean foods without a server.')}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <TextField
                  type="password"
                  value={mfdsDraft}
                  onChange={e => setMfdsDraft(e.target.value)}
                  placeholder={hasMfdsKey ? t('Enter new key or leave blank to clear') : t('Paste data.go.kr service key')}
                  style={{ flex: 1 }}
                />
                <Button size="sm" variant="primary" onClick={saveMfdsKey}>{t('Save')}</Button>
              </div>
            </div>
          )}

          {result?.sources.kr === 'unconfigured' && (source === 'kr' || source === 'all') && !mfdsOpen && (
            <div className="row between small muted" style={{ marginBottom: 8, gap: 6 }}>
              <span>{t('Add your free MFDS API key to enable Korean food DB search.')}</span>
              <Button size="sm" variant="ghost" onClick={() => setMfdsOpen(true)}>{t('MFDS key')}</Button>
            </div>
          )}

          {loading ? (
            <div className="small muted" style={{ padding: '16px 0', textAlign: 'center' }}>{t('Searching...')}</div>
          ) : result ? (
            result.items.length ? (
              <div className="nut-results">
                {result.items.map(item => (
                  <button key={item.id} type="button" className="nut-res-row" onClick={() => selectFood(item)}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="nut-entry-name">
                        <span className={'nut-src-badge ' + (item.source || '')}>
                          {item.source === 'kr' ? 'MFDS' : 'OFF'}
                        </span>
                        {item.name}
                      </div>
                      <div className="nut-entry-meta">
                        {item.brand ? item.brand + ' · ' : ''}
                        P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g / 100g
                      </div>
                    </div>
                    <span className="nut-entry-kcal">{item.per100g?.kcal ?? 0} kcal</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="small muted" style={{ padding: '16px 0', textAlign: 'center' }}>
                {t('No foods found. Try another term or create a custom food.')}
              </div>
            )
          ) : (
            <div className="small muted" style={{ padding: '12px 0' }}>
              {t('Search by food name (Korean or English) or scan a barcode.')}
            </div>
          )}
        </>
      )}

      {tab === 'recent' && (
        recents.length ? (
          <div className="nut-results">
            {recents.map(item => (
              <button key={item.id + item.name} type="button" className="nut-res-row" onClick={() => selectFood(item)}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="nut-entry-name">{item.name}</div>
                  <div className="nut-entry-meta">
                    {item.servingG || 100}g · P {item.per100g?.protein ?? 0}g · C {item.per100g?.carbs ?? 0}g · F {item.per100g?.fat ?? 0}g
                  </div>
                </div>
                <span className="nut-entry-kcal">{item.per100g?.kcal ?? 0} kcal</span>
              </button>
            ))}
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
                <NumberField decimal={false} value={cfServing} onChange={v => setCfServing(v || 100)} />
              </label>
            </div>
            <div className="small dim" style={{ marginTop: 4 }}>{t('Nutrition per 100g')}</div>
            <div className="nut-grid2">
              <label className="nut-field">
                <span>{t('Calories (kcal)')}</span>
                <NumberField decimal={false} value={cfKcal} onChange={v => setCfKcal(v || 0)} />
              </label>
              <label className="nut-field">
                <span>{t('Protein (g)')}</span>
                <NumberField decimal value={cfPro} onChange={v => setCfPro(v || 0)} />
              </label>
              <label className="nut-field">
                <span>{t('Carbs (g)')}</span>
                <NumberField decimal value={cfCarb} onChange={v => setCfCarb(v || 0)} />
              </label>
              <label className="nut-field">
                <span>{t('Fat (g)')}</span>
                <NumberField decimal value={cfFat} onChange={v => setCfFat(v || 0)} />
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
              <>
                <div className="small dim" style={{ margin: '4px 0 6px' }}>{t('In-stock protein (auto-deducts stock)')}</div>
                <div className="nut-results" style={{ maxHeight: '22vh', marginBottom: 8 }}>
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
              </>
            )}
            {customs.length ? (
              <div className="nut-results">
                {customs.map(item => (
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
                      aria-label={t('Delete')}
                      onClick={() => useStore.getState().update(s => deleteCustomFood(s, item.id))}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                ))}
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
