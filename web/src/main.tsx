import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App'
import './gen/tokens.css'
import './styles.css'
import './components.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
