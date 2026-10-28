import React from 'react'

interface ZapBoltProps {
  size?: number
  className?: string
}

/**
 * Zapret-молния: белая фигура с плавно переливающимся чёрно-белым градиентом.
 * Форма задаётся CSS-маской, заливка — анимированным градиентом.
 */
export const ZapBolt: React.FC<ZapBoltProps> = ({ size = 24, className = '' }) => (
  <span
    className={`zap-bolt ${className}`}
    style={{ width: size, height: size }}
    role="img"
    aria-label="Zapret"
  />
)

export default ZapBolt
