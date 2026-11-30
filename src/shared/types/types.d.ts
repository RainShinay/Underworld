type AppTheme = 'light' | 'dark'

/** Пресеты оформления: меняют акцент, подложку и атмосферный оттенок. */
type AppThemePreset =
  | 'graphite'
  | 'nord'
  | 'ember'
  | 'violet'
  | 'ocean'
  | 'sakura'
  | 'solar'
  | 'cyber'
  | 'aurora'
  | 'holo'

/** Полная анимация или щадящий режим для слабых машин. */
type MotionLevel = 'full' | 'reduced'

/** Характер неоновой обводки интерфейса. */
type NeonStyle = 'off' | 'line' | 'duo' | 'pulse'

type CoreSource = 'tgws' | 'zapret' | 'warp' | 'hosts' | 'app'

interface ControllerLog {
  time: number
  type: 'info' | 'warn' | 'error' | 'debug'
  source: CoreSource
  payload: string
}