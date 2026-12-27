// Nutrition goals & TDEE settings sheet (opened from views/Nutrition.jsx).
import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { todayISO } from '../lib/format.ts'
import { computeNutritionTarget } from '../lib/nutrition/tdee.ts'
import { getMfdsApiKey, setMfdsApiKey } from '../lib/nutrition/food-client.ts'
import { Button, NumberField, Segmented, Switch, TextField } from './ui.jsx'

export function NutritionSettingsSheet({ close }) {
  const S = useStore(st => st.S)
  const p0 = S.nutritionProfile || {}
  const [sex, setSex] = useState(p0.sex === 'f' ? 'f' : (S.body === 'female' ? 'f' : 'm'))
  const [birthYear, setBirthYear] = useState(p0.birthYear ?? null)
  const [heightCm, setHeightCm] = useState(p0.heightCm ?? null)
  const [pal, setPal] = useState(p0.pal || 'moderate')
  const [goal, setGoal] = useState(p0.goal || 'maintain')
  const [proteinPerKg, setProteinPerKg] = useState(p0.proteinPerKg ?? 1.8)
  const [workoutBonus, setWorkoutBonus] = useState(p0.workoutBonus !== false)
  const [manualKcal, setManualKcal] = useState(p0.manualTarget?.kcal ?? null)
  const [manualProtein, setManualProtein] = useState(p0.manualTarget?.protein ?? null)
  const [hasMfdsKey, setHasMfdsKey] = useState(false)
  const [mfdsDraft, setMfdsDraft] = useState('')

  useEffect(() => {
    getMfdsApiKey().then(k => setHasMfdsKey(!!k)).catch(() => {})
  }, [])

  const saveMfds = async () => {
    const k = mfdsDraft.trim()
    await setMfdsApiKey(k)
    setHasMfdsKey(!!k)
    setMfdsDraft('')
    useUI.getState().toast(k ? t('MFDS API key saved on this device') : t('MFDS API key removed'))
  }

  const draftProfile = {
    sex,
    ...(birthYear ? { birthYear } : {}),
    ...(heightCm ? { heightCm } : {}),
    pal,
    goal,
    ...(proteinPerKg ? { proteinPerKg } : {}),
    workoutBonus,
    manualTarget: (manualKcal || manualProtein) ? { kcal: manualKcal, protein: manualProtein } : null,
  }
  const preview = computeNutritionTarget({ ...S, nutritionProfile: draftProfile }, todayISO())

  const save = () => {
    useStore.getState().update(s => {
      s.nutritionProfile = draftProfile
    })
    useUI.getState().toast(t('Nutrition goals saved'))
    close()
  }

  return (
    <>
      <h3>{t('Nutrition goals')}</h3>
      <div className="muted small" style={{ marginBottom: 12 }}>
        {t('Estimated target: {0} kcal (BMR {1}, TDEE {2})', String(preview.kcal), String(preview.bmr), String(preview.tdee))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="nut-field">
          <span>{t('Goal')}</span>
          <Segmented
            of={t('Goal')}
            value={goal}
            onChange={setGoal}
            options={[
              { value: 'cut', label: t('Lose weight') },
              { value: 'maintain', label: t('Maintain') },
              { value: 'bulk', label: t('Gain muscle') },
            ]}
          />
        </div>

        <div className="nut-field">
          <span>{t('Activity level')}</span>
          <Segmented
            of={t('Activity level')}
            value={pal}
            onChange={setPal}
            options={[
              { value: 'sedentary', label: t('Low') },
              { value: 'light', label: t('Light') },
              { value: 'moderate', label: t('Moderate') },
              { value: 'active', label: t('High') },
            ]}
          />
        </div>

        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Height (cm)')}</span>
            <NumberField nullable decimal={false} value={heightCm} placeholder="172" onChange={setHeightCm} />
          </label>
          <label className="nut-field">
            <span>{t('Birth year')}</span>
            <NumberField nullable decimal={false} value={birthYear} placeholder="1996" onChange={setBirthYear} />
          </label>
        </div>

        <div className="nut-grid2">
          <div className="nut-field">
            <span>{t('Sex')}</span>
            <Segmented
              of={t('Sex')}
              value={sex}
              onChange={setSex}
              options={[
                { value: 'm', label: t('Male') },
                { value: 'f', label: t('Female') },
              ]}
            />
          </div>
          <label className="nut-field">
            <span>{t('Protein (g/kg)')}</span>
            <NumberField nullable decimal value={proteinPerKg} placeholder="1.8" onChange={setProteinPerKg} />
          </label>
        </div>

        <label className="row between" style={{ padding: '6px 0' }}>
          <div>
            <div style={{ fontWeight: 500, fontSize: 'var(--fs-subhead)' }}>{t('Add workout calories')}</div>
            <div className="small muted">{t('Automatically increases daily target on training days')}</div>
          </div>
          <Switch checked={workoutBonus} onChange={setWorkoutBonus} aria-label={t('Add workout calories')} />
        </label>

        <div className="nut-grid2">
          <label className="nut-field">
            <span>{t('Manual kcal override')}</span>
            <NumberField nullable decimal={false} value={manualKcal} placeholder={String(preview.kcal)} onChange={setManualKcal} />
          </label>
          <label className="nut-field">
            <span>{t('Manual protein override (g)')}</span>
            <NumberField nullable decimal={false} value={manualProtein} placeholder={String(preview.protein)} onChange={setManualProtein} />
          </label>
        </div>

        <div className="nut-upload-box" style={{ marginBottom: 0 }}>
          <div className="row between" style={{ marginBottom: 4, gap: 6 }}>
            <span className="small" style={{ fontWeight: 600 }}>{t('Korean MFDS API key (on this device only)')}</span>
            <span className="row" style={{ gap: 8 }}>
              {hasMfdsKey && <span className="small" style={{ color: 'var(--green)', fontWeight: 600 }}>{t('MFDS OK')}</span>}
              <a
                href="https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EC%8B%9D%ED%92%88%EC%98%81%EC%96%91%EC%84%B1%EB%B6%84DB%EC%A0%95%EB%B3%B4"
                target="_blank"
                rel="noopener noreferrer"
                className="small"
                style={{ color: 'var(--blue)', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}
              >
                {t('Get API key')} ↗
              </a>
            </span>
          </div>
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
            <Button size="sm" variant="tinted" onClick={saveMfds}>{t('Save')}</Button>
          </div>
        </div>
      </div>

      <div className="row" style={{ gap: 8, marginTop: 16 }}>
        <Button variant="tinted" onClick={close} style={{ flex: 1 }}>{t('Cancel')}</Button>
        <Button variant="primary" onClick={save} style={{ flex: 1 }}>{t('Save')}</Button>
      </div>
    </>
  )
}
