// Protein Stock tab inside /nutrition: tracks purchased protein tubs, estimates remaining stock
// automatically from linked diet logs, and lets the user log 1 scoop with one tap or calibrate remaining grams.
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtDate, todayISO } from '../lib/format.ts'
import { addMealEntry } from '../lib/nutrition/diary.ts'
import {
  calibrateProteinRemaining, consolidateDuplicateProteins, deleteProteinItem,
  detectProteinType, estimateProteinStock, proteinInventoryOf, proteinMetrics,
  proteinStockSummary, proteinToFoodItem,
} from '../lib/nutrition/protein.ts'
import { ProteinFormSheet } from './ProteinFormSheet.jsx'
import Icon from './Icon.jsx'
import { Button, NumberField } from './ui.jsx'

const TYPE_SECTIONS = [
  { key: 'whey', label: 'Whey protein' },
  { key: 'soy', label: 'Soy protein' },
  { key: 'other', label: 'Other' },
]

const showFlavor = (name, flavor) => {
  if (!flavor) return false
  const clean = s => String(s || '').toLowerCase().replace(/(?:풍미|맛|향|flavor|taste|\s+)/gi, '')
  const f = clean(flavor)
  return Boolean(f) && !clean(name).includes(f)
}

function CalibrateSheet({ item, currentRemaining, close }) {
  const [grams, setGrams] = useState(currentRemaining)
  const save = () => {
    useStore.getState().update(s => {
      calibrateProteinRemaining(s, item.id, Math.max(0, grams || 0), todayISO())
    })
    useUI.getState().toast(t('Updated remaining stock'))
    close()
  }
  return (
    <>
      <h3>{t('Calibrate stock')}</h3>
      <div className="small muted" style={{ marginBottom: 10 }}>{item.name}</div>
      <label className="nut-field" style={{ marginBottom: 14 }}>
        <span>{t('Actual remaining weight (g)')}</span>
        <NumberField decimal={false} value={grams} onChange={v => setGrams(v || 0)} />
      </label>
      <div className="row" style={{ gap: 8 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}

export function ProteinInventoryTab({ iso }) {
  const S = useStore(st => st.S)
  const items = proteinInventoryOf(S)
  const today = todayISO()
  const summary = proteinStockSummary(S, today)
  const [collapsed, setCollapsed] = useState({})

  const toggleSec = key => setCollapsed(prev => ({ ...prev, [key]: !prev[key] }))

  const openAdd = () => {
    useUI.getState().openSheet(close => <ProteinFormSheet mode="inventory" close={close} />)
  }

  const openEdit = item => {
    useUI.getState().openSheet(close => <ProteinFormSheet mode="inventory" editItem={item} close={close} />)
  }

  const mergeDuplicates = () => {
    let n = 0
    useStore.getState().update(s => {
      n = consolidateDuplicateProteins(s)
    })
    if (n > 0) useUI.getState().toast(t('Merged {0} duplicate stock item(s)', String(n)))
  }

  const logOneScoop = item => {
    const food = proteinToFoodItem(item)
    if (!food) return
    const g = item.servingG || 30
    useStore.getState().update(s => {
      addMealEntry(s, iso, 'snack', food, g)
    })
    useUI.getState().toast(t('Logged 1 scoop of {0} ({1}g)', item.name, String(g)))
  }

  const openCalibrate = (item, remainingGrams) => {
    useUI.getState().openSheet(close => (
      <CalibrateSheet item={item} currentRemaining={remainingGrams} close={close} />
    ))
  }

  const grouped = TYPE_SECTIONS
    .map(sec => ({
      ...sec,
      list: items.filter(it => detectProteinType(it) === sec.key),
      weightG: summary.byType[sec.key] || 0,
    }))
    .filter(sec => sec.list.length > 0)

  return (
    <>
      <div className="card">
        <div className="row between" style={{ gap: 8 }}>
          <div>
            <div style={{ fontWeight: 600 }}>{t('Protein stock')}</div>
            <div className="small muted">{t('Remaining stock updates automatically as you log shakes in your diary.')}</div>
          </div>
          <Button size="sm" variant="primary" icon="plus" onClick={openAdd}>{t('Add')}</Button>
        </div>

        {items.length > 0 && (
          <div className="nut-total-bar">
            <div className="row between" style={{ gap: 8 }}>
              <span className="small muted">{t('Total stock weight')}</span>
              <span className="small" style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {summary.totalRemainingGrams.toLocaleString('ko-KR')}g
                <span className="muted" style={{ fontWeight: 500 }}> · {summary.totalServingsLeft} {t('scoops')}</span>
              </span>
            </div>
            <div className="row between" style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
              <div className="row small dim" style={{ gap: 8 }}>
                {summary.byType.whey > 0 && <span>{t('Whey protein')} {summary.byType.whey.toLocaleString('ko-KR')}g</span>}
                {summary.byType.soy > 0 && <span>{t('Soy protein')} {summary.byType.soy.toLocaleString('ko-KR')}g</span>}
                {summary.byType.other > 0 && <span>{t('Other')} {summary.byType.other.toLocaleString('ko-KR')}g</span>}
              </div>
              {summary.duplicateCount > 0 && (
                <Button size="sm" variant="tinted" onClick={mergeDuplicates}>
                  {t('Merge duplicates ({0})', String(summary.duplicateCount))}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '24px 16px' }}>
          <div className="muted small" style={{ marginBottom: 12 }}>
            {t('No protein supplements in stock yet. Upload a purchase screenshot or add one manually.')}
          </div>
          <Button variant="primary" icon="camera" onClick={openAdd}>{t('Add protein stock')}</Button>
        </div>
      ) : (
        grouped.map(sec => {
          const isClosed = !!collapsed[sec.key]
          return (
          <div key={sec.key}>
            <button type="button" className="nut-sec-head" onClick={() => toggleSec(sec.key)} aria-expanded={!isClosed}>
              <span className="row" style={{ gap: 4 }}>
                <Icon name={isClosed ? 'chevronRight' : 'chevronDown'} size={14} />
                <span>{t(sec.label)} ({sec.list.length})</span>
              </span>
              <span>{sec.weightG.toLocaleString('ko-KR')}g</span>
            </button>
            {!isClosed && sec.list.map(item => {
              const est = estimateProteinStock(S, item, today)
              const met = proteinMetrics(item)
              return (
                <div className="card" key={item.id}>
                  <div className="row between" style={{ alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>
                        {item.name}
                        {showFlavor(item.name, item.flavor) ? <span className="muted"> · {item.flavor}</span> : null}
                      </div>
                      <div className="small muted">
                        {item.brand ? item.brand + ' · ' : ''}
                        {item.purchasedDate ? fmtDate(item.purchasedDate, true) : ''}
                        {met.pricePer20gProtein != null ? ` · 20g/${met.pricePer20gProtein.toLocaleString('ko-KR')}₩` : ''}
                      </div>
                    </div>
                    {est.lowStock && (
                      <span className="tag nut-tag-nowrap" style={{ color: 'var(--orange)', background: 'color-mix(in srgb, var(--orange) 16%, transparent)' }}>
                        {t('Low stock')}
                      </span>
                    )}
                  </div>

                  <div className="nut-kcal-row" style={{ marginTop: 10 }}>
                    <div>
                      <span style={{ fontSize: 'var(--fs-title2)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {est.currentPackRemainingG.toLocaleString('ko-KR')}g
                      </span>
                      <span className="small muted"> / {est.packGrams.toLocaleString('ko-KR')}g ({est.currentPackPct}%)</span>
                    </div>
                    <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                      {est.unopenedPacks > 0 && (
                        <span className="tag nut-tag-nowrap" style={{ color: 'var(--blue)', background: 'color-mix(in srgb, var(--blue) 16%, transparent)' }}>
                          {t('+{0} unopened', String(est.unopenedPacks))}
                        </span>
                      )}
                      <span className="small nut-tag-nowrap" style={{ fontWeight: 600 }}>
                        {t('{0} scoops left', String(est.currentPackServingsLeft))}
                      </span>
                    </div>
                  </div>

                  <div className="nut-bar-track" aria-hidden="true">
                    <div
                      className="nut-bar-fill"
                      style={{
                        width: `${est.currentPackPct}%`,
                        background: est.lowStock ? 'var(--orange)' : 'var(--teal)',
                      }}
                    />
                  </div>

                  <div className="row between small muted" style={{ marginTop: 8, flexWrap: 'wrap', gap: 6 }}>
                    <span>{t('Logged from diet: {0}g ({1} scoops)', String(est.consumedGrams), String(est.consumedServings))}</span>
                    <span>
                      {est.estimatedDaysLeft != null
                        ? t('Est. {0} days left', String(est.estimatedDaysLeft))
                        : t('Log a scoop to estimate run-out')}
                    </span>
                  </div>

                  <div className="row" style={{ gap: 6, marginTop: 12 }}>
                    <Button size="sm" variant="primary" icon="plus" onClick={() => logOneScoop(item)} style={{ flex: 1 }}>
                      {t('Log 1 scoop')} ({item.servingG || 30}g)
                    </Button>
                    <Button size="sm" variant="tinted" onClick={() => openCalibrate(item, est.remainingGrams)}>
                      {t('Calibrate')}
                    </Button>
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={t('Edit')}
                      onClick={() => openEdit(item)}
                    >
                      <Icon name="pencil" />
                    </button>
                    <button
                      type="button"
                      className="iconbtn"
                      aria-label={t('Delete')}
                      onClick={() => useStore.getState().update(s => deleteProteinItem(s, item.id))}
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
  )
}
