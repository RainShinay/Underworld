import React from 'react'
import BackArrow from '@renderer/components/back-arrow'
import StatusPill from '@renderer/components/status-pill'

type Accent = 'cyan' | 'violet' | 'indigo' | 'white'

interface PageHeaderProps {
  icon: React.ReactNode
  accent: Accent
  title: string
  subtitle: string
  right?: React.ReactNode
  className?: string
  /** Категория в надзаголовке: «Рабочее пространство», «Инструменты». */
  eyebrow?: string
  /** Куда ведёт стрелка назад. Без значения стрелки нет. */
  back?: string
  /** Состояние сервиса: превращается в чип справа, как на Главной. */
  state?: CoreStatusState
  pillLabel?: string
}

/**
 * Заголовок страницы категории в ритме Главной: акцентная линия надзаголовка,
 * крупный титул без градиента и плитки, подзаголовок и приглушённый чип
 * состояния справа. Стрелка «назад» живёт здесь же — отдельной верхней
 * панели со своей рамкой больше нет.
 */
const PageHeader: React.FC<PageHeaderProps> = ({
  icon,
  accent,
  title,
  subtitle,
  right,
  className = '',
  eyebrow,
  back,
  state,
  pillLabel
}) => (
  <header className={`page-head ${className}`} data-accent={accent}>
    <div className="page-head-lead">
      <div className="eyebrow">
        {back && <BackArrow to={back} size={14} className="back-chip" />}
        <span className="eyebrow-glyph">{icon}</span>
        <span className="eyebrow-line" />
        {eyebrow && <span>{eyebrow}</span>}
      </div>
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </div>
    {(state || right) && (
      <div className="page-head-side">
        {state && <StatusPill state={state} label={pillLabel} />}
        {right}
      </div>
    )}
  </header>
)

export default PageHeader
