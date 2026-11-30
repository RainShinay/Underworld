import React from 'react'

export interface OverviewMetric {
  value: string
  label: string
}

interface ServiceOverviewProps {
  icon: React.ReactNode
  /** Надпись над состоянием, как .overview-label на Главной. */
  label: string
  title: string
  note?: React.ReactNode
  tone?: 'ok' | 'idle' | 'error'
  metrics?: OverviewMetric[]
  actions?: React.ReactNode
}

const TONE_CLASS: Record<NonNullable<ServiceOverviewProps['tone']>, string> = {
  ok: '',
  idle: '',
  error: 'has-error'
}

/**
 * Верхняя карточка страницы сервиса — та же .overview-card, что на Главной:
 * иконка в акцентном орбе, состояние, метрики и действия справа.
 * Заменяет прежнюю связку «панель действий + карточка состояния».
 */
const ServiceOverview: React.FC<ServiceOverviewProps> = ({
  icon,
  label,
  title,
  note,
  tone = 'idle',
  metrics,
  actions
}) => (
  <section className={`overview-card ${TONE_CLASS[tone]}`}>
    <div className="overview-main">
      <div className="overview-orb">{icon}</div>
      <div>
        <span className="overview-label">{label}</span>
        <h2>{title}</h2>
        {note && <p className={tone === 'error' ? 'overview-note is-warn' : 'overview-note'}>{note}</p>}
      </div>
    </div>
    {metrics && metrics.length > 0 && (
      <div className="overview-metrics">
        {metrics.map((metric) => (
          <div key={metric.label}>
            <strong>{metric.value}</strong>
            <span>{metric.label}</span>
          </div>
        ))}
      </div>
    )}
    {actions && <div className="overview-actions">{actions}</div>}
  </section>
)

export default ServiceOverview
