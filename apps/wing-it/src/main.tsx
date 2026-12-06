import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

const root = createRoot(document.getElementById('root')!)
if (new URLSearchParams(location.search).has('artlab')) {
  // The contact sheet for checking the birds' drawings; not part of the game.
  void import('./components/ArtLab.tsx').then(({ default: ArtLab }) => root.render(<ArtLab />))
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
