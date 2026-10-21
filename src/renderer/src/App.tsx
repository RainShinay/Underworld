import { useEffect } from 'react'
import { useRoutes } from 'react-router-dom'
import { Toaster } from 'sonner'
import routes from '@renderer/routes'
import AppSidebar from '@renderer/components/app-sidebar'
import WindowControls from '@renderer/components/window-controls'
import { attachTgwsStore } from '@renderer/store/tgws-store'
import { attachZapretStore } from '@renderer/store/zapret-store'
import { attachWarpStore } from '@renderer/store/warp-store'

const App: React.FC = () => {
  const page = useRoutes(routes)

  useEffect(() => {
    const d1 = attachTgwsStore()
    const d2 = attachZapretStore()
    const d3 = attachWarpStore()
    return () => {
      d1()
      d2()
      d3()
    }
  }, [])

  useEffect(() => {
    const handleShowError = (_e: unknown, title: string, message: string): void => {
      console.error(`[showError] ${title}: ${message}`)
    }
    window.electron.ipcRenderer.on('showError', handleShowError)
    return () => {
      window.electron.ipcRenderer.removeAllListeners('showError')
    }
  }, [])

  return (
    <div className="flex w-full h-screen overflow-hidden bg-black text-white">
      <div className="fixed top-0 left-0 right-0 h-8 z-50 flex items-center justify-end app-drag">
        <WindowControls />
      </div>
      <AppSidebar />
      <div className="flex-1 h-full overflow-y-auto pt-8">
        {page}
      </div>
      <Toaster position="bottom-right" theme="dark" />
    </div>
  )
}

export default App