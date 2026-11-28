import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.tsx'
import { ConfirmarProvider } from './confirmar/ConfirmarProvider.tsx'
import { AuthProvider } from './auth/AuthProvider.tsx'
import { ToastProvider } from './toast/ToastProvider.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <ConfirmarProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ConfirmarProvider>
    </ToastProvider>
  </StrictMode>,
)