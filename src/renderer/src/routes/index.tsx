import { Navigate } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'
import Home from '@renderer/pages/home'
import TgwsPage from '@renderer/pages/tgws'
import ZapretPage from '@renderer/pages/zapret'
import WarpPage from '@renderer/pages/warp'
import HostsPage from '@renderer/pages/hosts'
import DiagnosticsPage from '@renderer/pages/diagnostics'
import SettingsPage from '@renderer/pages/settings'

const routes: RouteObject[] = [
  { path: '/', element: <Navigate to="/home" replace /> },
  { path: '/home', element: <Home /> },
  { path: '/tgws', element: <TgwsPage /> },
  { path: '/zapret', element: <ZapretPage /> },
  { path: '/warp', element: <WarpPage /> },
  { path: '/hosts', element: <HostsPage /> },
  { path: '/diagnostics', element: <DiagnosticsPage /> },
  { path: '/settings', element: <SettingsPage /> }
]

export default routes