import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { initLocale } from './i18n'
import { syncAdaptiveDensity } from './lib/adaptive-layout'
import './assets/main.css'

// Плотность до первого кадра: иначе на узком окне успевает мигнуть полный сайдбар.
syncAdaptiveDensity()

// Язык из config.yaml подхватывается до первого кадра с данными.
void initLocale()

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
)