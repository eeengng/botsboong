// Shared photo thumbnail strip with tap-to-preview fullscreen lightbox (with 1x/2x zoom & multi-photo nav).
// Keeps the underlying OCR form state intact so users can inspect original label/receipt numbers and edit fields.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../lib/i18n.js'
import Icon from './Icon.jsx'
import './PhotoThumbStrip.css'

export function PhotoThumbStrip({ photos, onRemove }) {
  const [openIdx, setOpenIdx] = useState(null)
  const [zoomed, setZoomed] = useState(false)

  const list = Array.isArray(photos) ? photos : []
  const active = openIdx != null && openIdx >= 0 && openIdx < list.length ? list[openIdx] : null

  useEffect(() => {
    if (openIdx != null && openIdx >= list.length) {
      setOpenIdx(list.length ? list.length - 1 : null)
      setZoomed(false)
    }
  }, [list.length, openIdx])

  useEffect(() => {
    if (openIdx == null) return
    const onKey = e => {
      if (e.key === 'Escape') {
        setOpenIdx(null)
        setZoomed(false)
      } else if (e.key === 'ArrowLeft' && list.length > 1) {
        setOpenIdx(i => (i == null ? 0 : (i - 1 + list.length) % list.length))
        setZoomed(false)
      } else if (e.key === 'ArrowRight' && list.length > 1) {
        setOpenIdx(i => (i == null ? 0 : (i + 1) % list.length))
        setZoomed(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openIdx, list.length])

  if (!list.length) return null

  const close = () => {
    setOpenIdx(null)
    setZoomed(false)
  }

  const step = dir => {
    if (list.length < 2) return
    setOpenIdx(i => (i == null ? 0 : (i + dir + list.length) % list.length))
    setZoomed(false)
  }

  return (
    <>
      <div className="nut-thumb-strip">
        {list.map((p, idx) => (
          <div className="nut-thumb" key={idx}>
            {p?.url && (
              <button
                type="button"
                className="pts-thumb-btn"
                aria-label={`${idx + 1} / ${list.length}`}
                onClick={() => { setOpenIdx(idx); setZoomed(false) }}
              >
                <img src={p.url} alt="" />
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                className="nut-thumb-x"
                aria-label={t('Delete')}
                onClick={e => { e.stopPropagation(); onRemove(idx) }}
              >
                <Icon name="xmark" />
              </button>
            )}
          </div>
        ))}
      </div>

      {active?.url && typeof document !== 'undefined' && createPortal(
        <div
          className="pts-lightbox"
          role="dialog"
          aria-modal="true"
          onClick={close}
        >
          <div className="pts-bar" onClick={e => e.stopPropagation()}>
            <span className="pts-count">{openIdx + 1} / {list.length}</span>
            <div className="pts-bar-actions">
              <button
                type="button"
                className={'pts-btn' + (zoomed ? ' on' : '')}
                onClick={() => setZoomed(z => !z)}
              >
                {zoomed ? '1×' : '2×'}
              </button>
              <button
                type="button"
                className="pts-btn"
                aria-label={t('Close')}
                onClick={close}
              >
                <Icon name="xmark" />
              </button>
            </div>
          </div>

          <div
            className={'pts-stage' + (zoomed ? ' zoomed' : '')}
            onClick={e => e.stopPropagation()}
          >
            {list.length > 1 && !zoomed && (
              <button type="button" className="pts-nav prev" aria-label={t('Previous')} onClick={() => step(-1)}>
                <Icon name="chevronLeft" />
              </button>
            )}
            <img
              src={active.url}
              alt=""
              className={'pts-img' + (zoomed ? ' zoomed' : '')}
              onClick={() => setZoomed(z => !z)}
            />
            {list.length > 1 && !zoomed && (
              <button type="button" className="pts-nav next" aria-label={t('Next')} onClick={() => step(1)}>
                <Icon name="chevronRight" />
              </button>
            )}
          </div>

          {list.length > 1 && (
            <div className="pts-dots" onClick={e => e.stopPropagation()}>
              {list.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={'pts-mini' + (idx === openIdx ? ' on' : '')}
                  onClick={() => { setOpenIdx(idx); setZoomed(false) }}
                >
                  {p?.url && <img src={p.url} alt="" />}
                </button>
              ))}
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  )
}
