// Nutrition × Body Weight correlation card inside Stats -> Body.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fmtNum, todayISO } from '../lib/format.ts'
import { t } from '../lib/i18n.js'
import { buildWeightIntakeSeries } from '../lib/nutrition/analytics.ts'
import LineChart from './LineChart.jsx'
import { Button, Segmented } from './ui.jsx'

export function WeightIntakeCard({ S }) {
  const nav = useNavigate()
  const [metric, setMetric] = useState('kcal')
  const stats = buildWeightIntakeSeries(S, 30, todayISO())
  const isKcal = metric === 'kcal'
  const points = isKcal ? stats.kcalPoints : stats.proteinPoints
  const goal = isKcal ? stats.targetKcal : stats.targetProtein

  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>{t('Nutrition (30d)')}</h2>
        <Button size="sm" variant="ghost" trailingIcon="chevronRight" onClick={() => nav('/nutrition')}>
          {t('Open')}
        </Button>
      </div>

      {stats.loggedDays > 0 ? (
        <>
          <Segmented
            of={t('Nutrition (30d)')}
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'kcal', label: t('Calories') },
              { value: 'protein', label: t('Protein') },
            ]}
          />
          <div className="chart" style={{ marginTop: 8 }}>
            <LineChart
              points={points}
              h={145}
              unit={isKcal ? 'kcal' : 'g'}
              goal={goal}
              color={isKcal ? 'var(--green)' : 'var(--teal)'}
              ariaLabel={isKcal ? t('Calories') : t('Protein')}
            />
          </div>
          <div className="nut-macros" style={{ marginTop: 10 }}>
            <div className="nut-macro">
              <div className="nut-macro-lbl">{t('Avg kcal')}</div>
              <div className="nut-macro-val">{stats.avgKcal}</div>
            </div>
            <div className="nut-macro">
              <div className="nut-macro-lbl">{t('Avg protein')}</div>
              <div className="nut-macro-val">{stats.avgProtein}g</div>
            </div>
            <div className="nut-macro">
              <div className="nut-macro-lbl">{t('Protein hit')}</div>
              <div className="nut-macro-val">{stats.proteinAdherencePct}%</div>
            </div>
          </div>
          {stats.weightDelta !== null && (
            <div className="small muted" style={{ marginTop: 8 }}>
              {t('30-day weight change: {0} ({1} days logged)', (stats.weightDelta > 0 ? '+' : '') + fmtNum(stats.weightDelta) + ' ' + S.unit, String(stats.loggedDays))}
            </div>
          )}
        </>
      ) : (
        <div className="small muted">
          {t('Log meals in Nutrition to see your 30-day calorie and protein curve alongside body weight.')}
        </div>
      )}
    </div>
  )
}
