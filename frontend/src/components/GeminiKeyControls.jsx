// Reusable Gemini API key button (with direct key-issue redirect when unregistered)
// and key input panel shared across all OCR / AI photo sheets.
import { t } from '../lib/i18n.js'
import { Button, TextField } from './ui.jsx'

export const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey'

export function GeminiKeyButton({ hasKey, onClick, style }) {
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        icon="key"
        onClick={onClick}
        style={{ ...(hasKey ? { color: 'var(--green)' } : {}), ...style }}
      >
        {hasKey ? t('Gemini OK') : t('Gemini key')}
      </Button>
      {!hasKey && (
        <a
          href={GEMINI_KEY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="btn sm ghost"
          style={{
            color: 'var(--blue)',
            textDecoration: 'none',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            ...(style?.flex ? { flex: style.flex } : {}),
          }}
        >
          {t('Get API key')} ↗
        </a>
      )}
    </>
  )
}

export function GeminiKeyPanel({ hasKey, draft, onDraftChange, onSave, style, borderTop = false }) {
  const wrapStyle = borderTop
    ? { marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--sep)', ...style }
    : { borderStyle: 'solid', ...style }

  return (
    <div className={borderTop ? undefined : 'nut-upload-box'} style={wrapStyle}>
      <div className="row between" style={{ marginBottom: 4, gap: 6 }}>
        <span className="small" style={{ fontWeight: 600 }}>{t('Free Gemini API key (on this device only)')}</span>
        <a
          href={GEMINI_KEY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="small"
          style={{ color: 'var(--blue)', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}
        >
          {t('Get API key')} ↗
        </a>
      </div>
      <div className="small muted" style={{ marginBottom: 6 }}>
        {t('Get a free key at aistudio.google.com to auto-read screenshots without a server.')}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <TextField
          type="password"
          value={draft}
          onChange={e => onDraftChange(e.target.value)}
          placeholder={hasKey ? t('Enter new key or leave blank to clear') : 'AIza...'}
          style={{ flex: 1 }}
        />
        <Button size="sm" variant="primary" onClick={onSave}>{t('Save')}</Button>
      </div>
    </div>
  )
}
