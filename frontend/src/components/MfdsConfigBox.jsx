// Reusable MFDS (data.go.kr) API key + multi-DB source manager box.
// Lets users toggle built-in public nutrition DBs (기본 식약처 DB, 전국통합 표준데이터, 음식, 가공식품)
// and add/remove their own custom data.go.kr endpoints.
import { useEffect, useState } from 'react'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import {
  addCustomMfdsDbSource, getMfdsDbSources, inferMfdsQueryParam,
  removeMfdsDbSource, toggleMfdsDbSource,
} from '../lib/nutrition/food-client.ts'
import Icon from './Icon.jsx'
import { Button, TextField } from './ui.jsx'

export const MFDS_PORTAL_URL = 'https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EC%8B%9D%ED%92%88%EC%98%81%EC%96%91%EC%84%B1%EB%B6%84DB%EC%A0%95%EB%B3%B4'

export function MfdsConfigBox({
  hasMfdsKey,
  mfdsDraft,
  onDraftChange,
  onSaveKey,
  saveVariant = 'primary',
  style,
}) {
  const [dbs, setDbs] = useState(() => getMfdsDbSources())
  const [addOpen, setAddOpen] = useState(false)
  const [dbName, setDbName] = useState('')
  const [dbUrl, setDbUrl] = useState('')
  const [dbParam, setDbParam] = useState('')

  useEffect(() => {
    setDbs(getMfdsDbSources())
  }, [])

  const enabledCount = dbs.filter(d => d.enabled).length

  const onToggleDb = id => {
    setDbs(toggleMfdsDbSource(id))
  }

  const onRemoveDb = id => {
    setDbs(removeMfdsDbSource(id))
    useUI.getState().toast(t('Removed DB source'))
  }

  const onAddDb = () => {
    const ep = dbUrl.trim()
    if (!/^https?:\/\//i.test(ep)) {
      useUI.getState().toast(t('Enter a valid endpoint URL (https://...)'))
      return
    }
    try {
      setDbs(addCustomMfdsDbSource({
        name: dbName.trim(),
        endpoint: ep,
        queryParam: dbParam.trim() || inferMfdsQueryParam(ep),
      }))
      setDbName('')
      setDbUrl('')
      setDbParam('')
      setAddOpen(false)
      useUI.getState().toast(t('Added DB source'))
    } catch {
      useUI.getState().toast(t('Enter a valid endpoint URL (https://...)'))
    }
  }

  return (
    <div className="nut-upload-box" style={style}>
      <div className="row between" style={{ marginBottom: 4, gap: 6 }}>
        <span className="small" style={{ fontWeight: 600 }}>{t('Korean MFDS API key (on this device only)')}</span>
        <span className="row" style={{ gap: 8 }}>
          {hasMfdsKey && <span className="small" style={{ color: 'var(--green)', fontWeight: 600 }}>{t('MFDS OK')}</span>}
          <a
            href={MFDS_PORTAL_URL}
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
          onChange={e => onDraftChange(e.target.value)}
          placeholder={hasMfdsKey ? t('Enter new key or leave blank to clear') : t('Paste data.go.kr service key')}
          style={{ flex: 1 }}
        />
        <Button size="sm" variant={saveVariant} onClick={onSaveKey}>{t('Save')}</Button>
      </div>

      {/* Multi-DB source manager */}
      <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--sep)' }}>
        <div className="row between" style={{ marginBottom: 6, gap: 6 }}>
          <span className="small" style={{ fontWeight: 600 }}>
            {t('MFDS DB sources')} ({enabledCount})
          </span>
          <Button size="xs" variant="ghost" icon="plus" onClick={() => setAddOpen(o => !o)}>
            {t('Add DB')}
          </Button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {dbs.map(db => (
            <div
              key={db.id}
              className="row between"
              style={{
                gap: 6,
                padding: '5px 8px',
                borderRadius: 8,
                background: db.enabled ? 'color-mix(in srgb, var(--accent) 10%, var(--surface-2))' : 'var(--surface-2)',
              }}
            >
              <button
                type="button"
                onClick={() => onToggleDb(db.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  flex: 1,
                  minWidth: 0,
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: 'inherit',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <span
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    fontSize: 11,
                    fontWeight: 700,
                    background: db.enabled ? 'var(--accent)' : 'transparent',
                    color: db.enabled ? 'var(--on-accent, #000)' : 'var(--label-2)',
                    border: db.enabled ? '1px solid var(--accent)' : '1px solid var(--sep)',
                  }}
                >
                  {db.enabled ? '✓' : ''}
                </span>
                <span style={{ minWidth: 0, flex: 1 }}>
                  <div className="small" style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {db.name}
                  </div>
                  {!db.builtin && (
                    <div className="small dim" style={{ fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {db.endpoint} ({db.queryParam})
                    </div>
                  )}
                </span>
              </button>
              {db.portalUrl && (
                <a
                  href={db.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="small"
                  aria-label={t('Apply on data.go.kr')}
                  title={t('Apply on data.go.kr')}
                  style={{ color: 'var(--blue)', textDecoration: 'none', fontWeight: 600, flexShrink: 0, padding: '2px 4px' }}
                >
                  ↗
                </a>
              )}
              {!db.builtin && (
                <button
                  type="button"
                  className="iconbtn"
                  aria-label={t('Delete')}
                  onClick={() => onRemoveDb(db.id)}
                  style={{ width: 22, height: 22, flexShrink: 0 }}
                >
                  <Icon name="xmark" />
                </button>
              )}
            </div>
          ))}
        </div>

        {addOpen && (
          <div style={{ marginTop: 8, padding: 8, borderRadius: 8, background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <TextField
              value={dbName}
              onChange={e => setDbName(e.target.value)}
              placeholder={t('DB name (e.g. Processed food DB)')}
            />
            <TextField
              value={dbUrl}
              onChange={e => {
                const v = e.target.value
                setDbUrl(v)
                if (!dbParam) setDbParam(inferMfdsQueryParam(v))
              }}
              placeholder="https://api.data.go.kr/openapi/..."
            />
            <div className="row" style={{ gap: 6 }}>
              <TextField
                value={dbParam}
                onChange={e => setDbParam(e.target.value)}
                placeholder={t('Query param (foodNm or FOOD_NM_KR)')}
                style={{ flex: 1 }}
              />
              <Button size="sm" variant="primary" onClick={onAddDb}>{t('Add')}</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
