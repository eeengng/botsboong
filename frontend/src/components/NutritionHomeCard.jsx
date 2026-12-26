// Nutrition summary card on Home: shows today's calories, macro progress, workout calorie bonus,
// and quick entry to /nutrition (and food logging). Gated by Settings -> Modules -> Nutrition.
import { useNavigate } from 'react-router-dom'
import { todayISO } from '../lib/format.ts'
import { t } from '../lib/i18n.js'
import { dayTotals } from '../lib/nutrition/macros.ts'
import { computeNutritionTarget } from '../lib/nutrition/tdee.ts'
import { dayOf } from '../lib/nutrition/diary.ts'
import { estimateProteinStock, proteinInventoryOf } from '../lib/nutrition/protein.ts'
import CardHead from './CardHead.jsx'
import { Button } from './ui.jsx'
import '../views/Nutrition.css'

const pct = (v, target) => {
  if (!(target > 0)) return '0%'
  return Math.min(100, Math.round((v / target) * 100)) + '%'
}

export function NutritionHomeCard({ S }) {
  const nav = useNavigate()
  const iso = todayISO()
  const day = dayOf(S, iso)
  const totals = dayTotals(day)
  const target = computeNutritionTarget(S, iso)
  const left = target.kcal - totals.kcal
  const over = left < 0
  const lowProtein = proteinInventoryOf(S).some(p => estimateProteinStock(S, p, iso).lowStock)

  const sub = target.workoutKcal > 0
    ? t('{0} / {1} kcal (+{2} workout)', String(totals.kcal), String(target.kcal), String(target.workoutKcal))
    : t('{0} / {1} kcal', String(totals.kcal), String(target.kcal))

  return (
    <div className="card tap-host nut-home">
      <CardHead
        icon="apple"
        tint="var(--green)"
        title={t('Nutrition')}
        sub={sub}
        open={{ onClick: () => nav('/nutrition') }}
        action={
          <Button size="sm" icon="plus" onClick={() => nav('/nutrition?add=1')}>
            {t('Log')}
          </Button>
        }
      />
      <div className="nut-bar-track" aria-hidden="true">
        <div
          className="nut-bar-fill"
          style={{
            width: pct(totals.kcal, target.kcal),
            background: over ? 'var(--orange)' : 'var(--green)',
          }}
        />
      </div>
      <div className="nut-home-macros">
        <div className="nut-home-m">
          <div>{t('Protein')}</div>
          <b>{totals.protein}</b> / {target.protein}g
          <div className="nut-macro-track">
            <div className="nut-bar-fill" style={{ width: pct(totals.protein, target.protein), background: 'var(--teal)' }} />
          </div>
        </div>
        <div className="nut-home-m">
          <div>{t('Carbs')}</div>
          <b>{totals.carbs}</b> / {target.carbs}g
          <div className="nut-macro-track">
            <div className="nut-bar-fill" style={{ width: pct(totals.carbs, target.carbs), background: 'var(--blue)' }} />
          </div>
        </div>
        <div className="nut-home-m">
          <div>{t('Fat')}</div>
          <b>{totals.fat}</b> / {target.fat}g
          <div className="nut-macro-track">
            <div className="nut-bar-fill" style={{ width: pct(totals.fat, target.fat), background: 'var(--orange)' }} />
          </div>
        </div>
      </div>
      <div className="row between" style={{ marginTop: 8 }}>
        <span className="small muted">
          {over
            ? t('{0} kcal over target', String(Math.abs(left)))
            : t('{0} kcal remaining', String(left))}
        </span>
        <span className="row" style={{ gap: 8 }}>
          {lowProtein && <span className="small" style={{ color: 'var(--orange)', fontWeight: 600 }}>{t('Low protein stock')}</span>}
          {totals.waterMl > 0 && <span className="small dim">{totals.waterMl} ml</span>}
        </span>
      </div>
    </div>
  )
}
