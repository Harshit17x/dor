import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/anek-latin/wdth.css'
import '@fontsource-variable/anek-devanagari/index.css'
import '@fontsource-variable/martian-mono/index.css'
import './styles.css'
import { App } from './App.tsx'
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
