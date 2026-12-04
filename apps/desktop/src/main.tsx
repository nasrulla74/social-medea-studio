import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { AppProviders } from '@/providers/AppProviders'
import { AuthGate } from '@/features/auth/components/AuthGate'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppProviders>
      <AuthGate>
        <App />
      </AuthGate>
    </AppProviders>
  </React.StrictMode>,
)
