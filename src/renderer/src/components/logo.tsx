import React from 'react'

interface LogoMarkProps {
  size?: number
  className?: string
}

/**
 * Фирменный знак Underworld — Mesh 04.
 *
 * Треугольник с тремя узлами читается как маршрут между точками: это не
 * буква, а схема соединения. Контур наследует акцент темы, а системные
 * иконки собираются из той же геометрии отдельно — с поправкой на 16 px.
 */
export const LogoMark: React.FC<LogoMarkProps> = ({ size = 48, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    className={'logo-neon ' + className}
    aria-hidden="true"
  >
    <path
      d="M32 12 16 46h32Z"
      stroke="currentColor"
      strokeWidth={5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="12" r="4.4" fill="currentColor" />
    <circle cx="16" cy="46" r="4.4" fill="currentColor" />
    <circle cx="48" cy="46" r="4.4" fill="currentColor" />
  </svg>
)

export const LogoFull: React.FC = () => (
  <div className="flex flex-col items-center gap-6 select-none">
    <LogoMark size={120} />
    <span className="font-display text-xl tracking-[0.45em] pl-[0.45em] logo-neon-text">Underworld</span>
  </div>
)

export default LogoMark
