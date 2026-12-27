// Protein Cost Comparison ("단성비": cost per 20g protein) tab inside /nutrition.
// Ranks supplements by price per 20g of pure protein, lets users upload price/nutrition screenshots,
// and promotes a chosen winner into active Protein Stock in one tap.
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { fmtDate } from '../lib/format.ts'
import {
  deleteCompareItem, detectProteinType, promoteCompareToInventory, proteinCompareOf,
} from '../lib/nutrition/protein.ts'
import { ProteinFormSheet } from './ProteinFormSheet.jsx'
import Icon from './Icon.jsx'
import { Button } from './ui.jsx'

const fmtWon = n => (n == null ? '-' : Number(n).toLocaleString('ko-KR') + '₩')

const TYPE_SECTIONS = [
  { key: 'whey', label: 'Whey protein' },
  { key: 'soy', label: 'Soy protein' },
  { key: 'other', label: 'Other' },
]

const GRADE_META = {
  great: { label: 'Best value', color: 'var(--green)' },
  good: { label: 'Fair value', color: 'var(--blue)' },
  premium: { label: 'Premium', color: 'var(--orange)' },
}

export function ProteinCompareTab() {
  const S = useStore(st => st.S)
  const ranked = proteinCompareOf(S)
  const [collapsed, setCollapsed] = useState({})
  const toggleSec = key => setCollapsed(prev => ({ ...prev, [key]: !prev[key] }))

  const openAdd = () => {
    useUI.getState().openSheet(close => <ProteinFormSheet mode="compare" close={close} />)
  }

  const openEdit = item => {
    useUI.getState().openSheet(close => <ProteinFormSheet mode="compare" editItem={item} close={close} />)
  }

  const buyAndStock = item => {
    useStore.getState().update(s => {
      promoteCompareToInventory(s, item)
    })
    useUI.getState().toast(t('Added {0} to protein stock', item.name))
  }

  const grouped = TYPE_SECTIONS
    .map(sec => ({
      ...sec,
      list: ranked.filter(it => detectProteinType(it) === sec.key),
    }))
    .filter(sec => sec.list.length > 0)

  return (
    <>
      <div className="card">
        <div className="row between" style={{ gap: 8 }}>
          <div>
            <div style={{ fontWeight: 600 }}>{t('Protein value compare')}</div>
            <div className="small muted">{t('Ranked by price per 20g of protein. Upload price or nutrition screenshots to compare.')}</div>
          </div>
          <Button size="sm" variant="primary" icon="plus" onClick={openAdd}>{t('Add')}</Button>
        </div>
      </div>

      {ranked.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '24px 16px' }}>
          <div className="muted small" style={{ marginBottom: 12 }}>
            {t('No products to compare yet. Add two or more protein supplements to see cost per 20g protein.')}
          </div>
          <Button variant="primary" icon="camera" onClick={openAdd}>{t('Add protein to compare')}</Button>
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
            </button>
            {!isClosed && sec.list.map((item, idx) => {
              const m = item.metrics
              const grade = m.grade ? GRADE_META[m.grade] : null
              return (
                <div className={'card' + (idx === 0 ? ' nut-rank-best' : '')} key={item.id}>
                  <div className="row between" style={{ alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>
                        <span className="nut-rank-num">#{idx + 1}</span>
                        {item.name}
                      </div>
                      <div className="small muted">
                        {item.brand ? item.brand + ' · ' : ''}
                        {item.purchasedDate ? fmtDate(item.purchasedDate, true) + ' · ' : ''}
                        {item.totalGrams ? `${Number(item.totalGrams).toLocaleString('ko-KR')}g` : ''}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                      {idx === 0 && (
                        <span className="tag nut-tag-nowrap" style={{ color: 'var(--green)', background: 'color-mix(in srgb, var(--green) 16%, transparent)' }}>
                          {t('Best value')}
                        </span>
                      )}
                      {idx > 0 && grade && (
                        <span className="tag nut-tag-nowrap" style={{ color: grade.color, background: 'var(--surface-2)' }}>
                          {t(grade.label)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="nut-kcal-row" style={{ marginTop: 10 }}>
                    <div>
                      <span className="small muted">{t('Per 20g protein')} </span>
                      <span style={{ fontSize: 'var(--fs-title2)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {fmtWon(m.pricePer20gProtein)}
                      </span>
                    </div>
                    <span className="small muted">{t('Price')}: {fmtWon(item.price)}</span>
                  </div>

                  <div className="nut-macros" style={{ marginTop: 10 }}>
                    <div className="nut-macro">
                      <div className="nut-macro-lbl">{t('Protein %')}</div>
                      <div className="nut-macro-val">{m.proteinPct}%</div>
                    </div>
                    <div className="nut-macro">
                      <div className="nut-macro-lbl">{t('Per scoop')}</div>
                      <div className="nut-macro-val">{fmtWon(m.pricePerServing)}</div>
                    </div>
                    <div className="nut-macro">
                      <div className="nut-macro-lbl">{t('Total')}</div>
                      <div className="nut-macro-val">{m.servingsTotal} {t('scoops')}</div>
                    </div>
                  </div>

                  <div className="row" style={{ gap: 6, marginTop: 10 }}>
                    <Button size="sm" variant="tinted" icon="plus" onClick={() => buyAndStock(item)} style={{ flex: 1 }}>
                      {t('Purchased → Add to stock')}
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
                      onClick={() => useStore.getState().update(s => deleteCompareItem(s, item.id))}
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
