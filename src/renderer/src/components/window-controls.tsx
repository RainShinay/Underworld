import React from 'react'
import { Minus, Square, X } from 'lucide-react'

const WindowControls: React.FC = () => {
  const minimize = (): void => {
    window.electron.ipcRenderer.invoke('windowMinimize')
  }
  const maximize = (): void => {
    window.electron.ipcRenderer.invoke('windowMaximize')
  }
  const close = (): void => {
    window.electron.ipcRenderer.invoke('windowClose')
  }

  return (
    <div className="flex h-8 no-drag">
      <button
        onClick={minimize}
        className="w-11 h-8 flex items-center justify-center hover:bg-white/10 transition-colors"
      >
        <Minus size={14} />
      </button>
      <button
        onClick={maximize}
        className="w-11 h-8 flex items-center justify-center hover:bg-white/10 transition-colors"
      >
        <Square size={12} />
      </button>
      <button
        onClick={close}
        className="w-11 h-8 flex items-center justify-center hover:bg-white/20 transition-colors"
      >
        <X size={14} />
      </button>
    </div>
  )
}

export default WindowControls