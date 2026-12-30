// Reusable MFDS (data.go.kr) API key + multi-DB source manager box.
// Verifies actual API connectivity before enabling or adding any DB source.
import { useEffect, useState } from 'react'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import {
  addCustomMfdsDbSource, getMfdsDbSources, inferMfdsQueryParam,
  removeMfdsDbSource, setMfdsDbEnabled, testMfdsDbConnection,
} from '../lib/nutrition/food-client.ts'
import Icon from './Icon.jsx'
import { Button, TextField } from './ui.jsx'

export const MFDS_PORTAL_URL = 'https://www.data.go.kr/tcs/dss/selectDataSetList.do?keyword=%EC%8B%9D%ED%92%88%EC%98%81%EC%96%91%EC%84%B1%EB%B6%84DB%EC%A0%95%EB%B3%B4'

function formatTestError(res) {
  if (res.reason === 'no_key') return t('Save your data.go.kr API key first.')
  if (res.reason === 'unapproved') return t('Approval required on data.go.kr (tap ↗ to apply).')
  if (res.reason === 'cors') return t('Blocked by browser CORS — verify in the mobile app.')
  return t('Connection failed: {0}', res.message || 'error')
}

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
  const [testingId, setTestingId] = useState(null)
  const [testErr, setTestErr] = useState(null) // { id, text }

  useEffect(() => {
    setDbs(getMfdsDbSources())
  }, [])

  const enabledCount = dbs.filter(d => d.enabled).length

  const onToggleDb = async db => {
    if (testingId) return
    if (db.enabled) {
      setDbs(setMfdsDbEnabled(db.id, false))
      if (testErr?.id === db.id) setTestErr(null)
      return
    }
    setTestingId(db.id)
    setTestErr(null)
    try {
      const overrideKey = mfdsDraft?.trim() || undefined
      const res = await testMfdsDbConnection(db, overrideKey ? { apiKey: overrideKey } : {})
      if (res.ok) {
        setDbs(setMfdsDbEnabled(db.id, true))
        useUI.getState().toast(t('Connected to {0}', db.name))
      } else {
        const msg = formatTestError(res)
        setTestErr({ id: db.id, text: msg })
        useUI.getState().toast(msg)
      }
    } finally {
      setTestingId(null)
    }
  }

  const onRemoveDb = id => {
    setDbs(removeMfdsDbSource(id))
    if (testErr?.id === id) setTestErr(null)
    useUI.getState().toast(t('Removed DB source'))
  }

  const onAddDb = async () => {
    if (testingId) return
    const ep = dbUrl.trim()
    if (!/^https?:\/\//i.test(ep)) {
      const msg = t('Enter a valid endpoint URL (https://...)')
      setTestErr({ id: '__new__', text: msg })
      useUI.getState().toast(msg)
      return
    }
    const qp = dbParam.trim() || inferMfdsQueryParam(ep)
    setTestingId('__new__')
    setTestErr(null)
    try {
      const overrideKey = mfdsDraft?.trim() || undefined
      const res = await testMfdsDbConnection(
        { id: 'custom', endpoint: ep, queryParam: qp },
        overrideKey ? { apiKey: overrideKey } : {},
      )
      if (!res.ok) {
        const msg = formatTestError(res)
        setTestErr({ id: '__new__', text: msg })
        useUI.getState().toast(msg)
        return
      }
      setDbs(addCustomMfdsDbSource({ name: dbName.trim(), endpoint: ep, queryParam: qp }))
      setDbName('')
      setDbUrl('')
      setDbParam('')
      setAddOpen(false)
      useUI.getState().toast(t('Added DB source'))
    } catch {
      const msg = t('Enter a valid endpoint URL (https://...)')
      setTestErr({ id: '__new__', text: msg })
      useUI.getState().toast(msg)
    } finally {
      setTestingId(null)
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
          {dbs.map(db => {
            const isTesting = testingId === db.id
            const rowErr = testErr?.id === db.id ? testErr.text : ''
            return (
              <div key={db.id} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div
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
                    disabled={!!testingId}
                    onClick={() => onToggleDb(db)}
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
                      cursor: testingId ? 'wait' : 'pointer',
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
                      {isTesting ? '…' : db.enabled ? '✓' : ''}
                    </span>
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <div className="small" style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {isTesting ? `${db.name} (${t('Testing...')})` : db.name}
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
                {rowErr && (
                  <div className="small" style={{ color: 'var(--orange)', paddingInline: 6 }}>
                    {rowErr}
                  </div>
                )}
              </div>
            )
          })}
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
              <Button size="sm" variant="primary" disabled={!!testingId} onClick={onAddDb}>
                {testingId === '__new__' ? t('Testing...') : t('Add')}
              </Button>
            </div>
            {testErr?.id === '__new__' && (
              <div className="small" style={{ color: 'var(--orange)' }}>{testErr.text}</div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
