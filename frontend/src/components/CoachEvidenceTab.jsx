// Academic Evidence Reference & Update Schedule tab inside AI Coach (CoachChat.jsx).
// Shows current pack version, semiannual review schedule, manual GitHub Raw refresh,
// version changelog, concise summaries of every authoritative reference, and custom rules.
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import {
  addCustomEvidenceRule, getCustomEvidenceRules, getEvidencePack,
  refreshEvidencePack, removeCustomEvidenceRule,
} from '../lib/coach-evidence.ts'
import Icon from './Icon.jsx'
import { Button, Switch, TextField } from './ui.jsx'

export function CoachEvidenceTab() {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const toast = useUI(s => s.toast)

  const [pack, setPack] = useState(() => getEvidencePack())
  const [customs, setCustoms] = useState(() => getCustomEvidenceRules())
  const [domain, setDomain] = useState('all')
  const [checking, setChecking] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [cDomain, setCDomain] = useState('strength')
  const [cSource, setCSource] = useState('')
  const [cRule, setCRule] = useState('')

  const enabled = S.coach?.evidence !== false

  const toggleEnabled = v => {
    update(s => {
      s.coach = s.coach || {}
      s.coach.evidence = v
    })
  }

  const onCheckUpdate = async () => {
    setChecking(true)
    try {
      const res = await refreshEvidencePack({ force: true })
      if (res.status === 'updated') {
        setPack(getEvidencePack())
        toast(t('Evidence pack updated to v{0}', res.version))
      } else if (res.status === 'current') {
        toast(t('Evidence pack is up to date (v{0})', res.version))
      } else {
        toast(t('Could not check evidence updates right now.'))
      }
    } finally {
      setChecking(false)
    }
  }

  const onAddCustom = () => {
    if (!cRule.trim()) {
      toast(t('Enter a rule summary'))
      return
    }
    setCustoms(addCustomEvidenceRule({ domain: cDomain, source: cSource.trim() || t('My study note'), rule: cRule.trim() }))
    setCSource('')
    setCRule('')
    setAddOpen(false)
    toast(t('Added custom reference rule'))
  }

  const visibleDomains = domain === 'all' ? pack.domains : pack.domains.filter(d => d.id === domain)
  const totalRefs = pack.domains.reduce((a, d) => a + (d.refs?.length || 0), 0)

  return (
    <div className="ev-wrap">
      {/* Status & update schedule card */}
      <div className="ev-card">
        <div className="row between" style={{ gap: 8, alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: 'var(--fs-callout)' }}>{t('Evidence reference pack')}</span>
              <span className="ev-badge">v{pack.version}</span>
            </div>
            <div className="small muted" style={{ marginTop: 3 }}>
              {pack.schedule?.label || t('Semiannual review (Jan & Jul)')} · {t('Next review')}: {pack.schedule?.nextReview || '-'}
            </div>
            <div className="small dim" style={{ marginTop: 2 }}>
              {t('{0} authoritative references · Updated {1}', String(totalRefs), pack.updatedAt)}
            </div>
          </div>
          <Button size="sm" variant="tinted" disabled={checking} onClick={onCheckUpdate} style={{ flexShrink: 0 }}>
            {checking ? t('Checking...') : t('Check updates')}
          </Button>
        </div>

        <label className="row between" style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--sep)', gap: 10 }}>
          <div>
            <div className="small" style={{ fontWeight: 600 }}>{t('Cite evidence & prevent hallucinations')}</div>
            <div className="small muted">{t('Injects only 1–2 relevant domains per question (~500 tokens) and requires source citations.')}</div>
          </div>
          <Switch checked={enabled} onChange={toggleEnabled} aria-label={t('Cite evidence & prevent hallucinations')} />
        </label>
      </div>

      {/* Version changelog */}
      {Array.isArray(pack.changelog) && pack.changelog.length > 0 && (
        <div className="ev-card">
          <button
            type="button"
            className="row between"
            onClick={() => setLogOpen(o => !o)}
            style={{ width: '100%', background: 'none', border: 'none', padding: 0, color: 'inherit', cursor: 'pointer', textAlign: 'left' }}
          >
            <span className="small" style={{ fontWeight: 600 }}>{t('Version update history')} ({pack.changelog.length})</span>
            <Icon name={logOpen ? 'chevronUp' : 'chevronDown'} />
          </button>
          {logOpen && (
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {pack.changelog.map(entry => (
                <div key={entry.version} style={{ paddingTop: 6, borderTop: '1px solid var(--sep)' }}>
                  <div className="small" style={{ fontWeight: 600 }}>v{entry.version} · <span className="muted">{entry.date}</span></div>
                  <ul className="ev-log-list">
                    {(entry.highlights || []).map((h, i) => <li key={i}>{h}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Domain filter chips */}
      <div className="ev-chips">
        <button type="button" className={'chip' + (domain === 'all' ? ' on' : '')} onClick={() => setDomain('all')}>
          {t('All')} ({totalRefs})
        </button>
        {pack.domains.map(d => (
          <button key={d.id} type="button" className={'chip' + (domain === d.id ? ' on' : '')} onClick={() => setDomain(d.id)}>
            {d.title} ({d.refs.length})
          </button>
        ))}
      </div>

      {/* Authoritative references by domain */}
      {visibleDomains.map(d => (
        <div key={d.id} className="ev-domain">
          <div className="small dim" style={{ fontWeight: 600, marginBottom: 6, paddingInline: 2 }}>{d.title}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {d.refs.map(ref => (
              <div key={ref.id} className="ev-ref">
                <div className="row between" style={{ gap: 6, marginBottom: 3 }}>
                  <span className="ev-src">{ref.source}</span>
                  <span className="ev-year">{ref.year}</span>
                </div>
                <div className="ev-ref-t">{ref.title}</div>
                <div className="small muted" style={{ lineHeight: 1.45, marginTop: 3 }}>{ref.summary}</div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* User custom study rules (e.g. distilled from NotebookLM) */}
      <div className="ev-card">
        <div className="row between" style={{ gap: 6 }}>
          <div>
            <div className="small" style={{ fontWeight: 600 }}>{t('My custom study rules')} ({customs.length})</div>
            <div className="small dim">{t('Add concise rules from your NotebookLM notes to include alongside official guidelines.')}</div>
          </div>
          <Button size="xs" variant="ghost" icon="plus" onClick={() => setAddOpen(o => !o)}>{t('Add')}</Button>
        </div>

        {addOpen && (
          <div style={{ marginTop: 8, padding: 8, borderRadius: 10, background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div className="ev-chips" style={{ margin: 0 }}>
              {pack.domains.map(d => (
                <button key={d.id} type="button" className={'chip' + (cDomain === d.id ? ' on' : '')} onClick={() => setCDomain(d.id)}>
                  {d.title}
                </button>
              ))}
            </div>
            <TextField value={cSource} onChange={e => setCSource(e.target.value)} placeholder={t('Source (e.g. Schoenfeld 2024)')} />
            <TextField value={cRule} onChange={e => setCRule(e.target.value)} placeholder={t('Concise coaching rule (1–2 lines)')} />
            <div className="row" style={{ gap: 6 }}>
              <Button size="sm" variant="tinted" onClick={() => setAddOpen(false)} style={{ flex: 1 }}>{t('Cancel')}</Button>
              <Button size="sm" variant="primary" onClick={onAddCustom} style={{ flex: 1 }}>{t('Save')}</Button>
            </div>
          </div>
        )}

        {customs.length > 0 && (
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {customs.map(cr => (
              <div key={cr.id} className="row between" style={{ gap: 6, padding: '6px 8px', borderRadius: 8, background: 'var(--surface-2)', alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="small" style={{ fontWeight: 600 }}>{cr.source}</div>
                  <div className="small muted" style={{ lineHeight: 1.4 }}>{cr.rule}</div>
                </div>
                <button
                  type="button"
                  className="iconbtn"
                  aria-label={t('Delete')}
                  onClick={() => setCustoms(removeCustomEvidenceRule(cr.id))}
                  style={{ width: 24, height: 24, flexShrink: 0 }}
                >
                  <Icon name="xmark" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
