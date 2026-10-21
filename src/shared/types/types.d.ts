type AppTheme = 'light' | 'dark'
type CoreSource = 'tgws' | 'zapret' | 'warp' | 'hosts' | 'app'

interface ControllerLog {
  time: number
  type: 'info' | 'warn' | 'error' | 'debug'
  source: CoreSource
  payload: string
}