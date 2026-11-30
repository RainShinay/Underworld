import React from 'react'

interface ActionBarProps {
  /** Кнопки панели действий. */
  children: React.ReactNode
  className?: string
  /** Класс для внутреннего ряда кнопок. */
  rowClassName?: string
}

/**
 * Панель действий под заголовком. Навигация «назад» живёт в PageTopBar,
 * поэтому дублирующей выскакивающей стрелки здесь нет.
 */
const ActionBar: React.FC<ActionBarProps> = ({ children, className = '', rowClassName = '' }) => {
  return (
    <div className={`flex items-center ${className}`}>
      <div className={`flex items-center flex-wrap min-w-0 ${rowClassName}`}>{children}</div>
    </div>
  )
}

export default ActionBar
