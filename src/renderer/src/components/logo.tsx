import React from 'react'

interface LogoMarkProps {
  size?: number
  className?: string
}

export const LogoMark: React.FC<LogoMarkProps> = ({ size = 48, className = '' }) => (
  <svg
    width={size}
    height={size * 1.1}
    viewBox="0 0 200 220"
    fill="none"
    className={`logo-neon ${className}`}
  >
    <path
      d="M40 20 L40 130 A60 60 0 0 0 160 130 L160 20 L130 20 L130 130 A30 30 0 0 1 70 130 L70 20 Z"
      stroke="white"
      strokeWidth={6}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  </svg>
)

export const LogoFull: React.FC = () => (
  <div className="flex flex-col items-center gap-6 select-none">
    <LogoMark size={120} />
    <span className="font-display text-xl tracking-[0.45em] pl-[0.45em] logo-neon-text">Underworld</span>
  </div>
)

export default LogoMark
