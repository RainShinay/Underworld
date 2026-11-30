import { lazy } from 'react'
import { Navigate } from 'react-router-dom'
import type { RouteObject } from 'react-router-dom'

// Каждый экран — отдельный chunk. Стартовый бандл больше не тащит настройки,
// диагностику и аккаунт до того, как пользователь хотя бы раз их откроет.
const Home = lazy(() => import('@renderer/pages/home'))
const TgwsPage = lazy(() => import('@renderer/pages/tgws'))
const ZapretPage = lazy(() => import('@renderer/pages/zapret'))
const WarpPage = lazy(() => import('@renderer/pages/warp'))
const HostsPage = lazy(() => import('@renderer/pages/hosts'))
const DiagnosticsPage = lazy(() => import('@renderer/pages/diagnostics'))
const SettingsPage = lazy(() => import('@renderer/pages/settings'))
const SubscriptionsPage = lazy(() => import('@renderer/pages/subscriptions'))
const ProPage = lazy(() => import('@renderer/pages/pro'))
const AccountPage = lazy(() => import('@renderer/pages/account'))

const routes: RouteObject[] = [
  { path: '/', element: <Navigate to="/home" replace /> },
  { path: '/home', element: <Home /> },
  { path: '/tgws', element: <TgwsPage /> },
  { path: '/zapret', element: <ZapretPage /> },
  { path: '/warp', element: <WarpPage /> },
  { path: '/hosts', element: <HostsPage /> },
  { path: '/diagnostics', element: <DiagnosticsPage /> },
  { path: '/subscriptions', element: <SubscriptionsPage /> },
  { path: '/pro', element: <ProPage /> },
  { path: '/account', element: <AccountPage /> },
  { path: '/settings', element: <SettingsPage /> }
]

export default routes