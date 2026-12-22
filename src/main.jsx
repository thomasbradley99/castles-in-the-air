import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import './lib/analytics.js'
import * as proof from './game/proof.js'
import * as euclid from './euclid/anam.js'
import { play } from './lib/sfx.js'

proof.onSfx(play)

if (new URLSearchParams(location.search).has('dev')) Object.assign(window, { proof, euclid })

createRoot(document.getElementById('root')).render(<App />)
