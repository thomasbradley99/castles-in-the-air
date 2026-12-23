import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Editor from './Editor.jsx'
import './styles.css'
import './lib/analytics.js'
import * as proof from './game/proof.js'
import * as euclid from './euclid/anam.js'
import { play } from './lib/sfx.js'

proof.onSfx(play)

if (new URLSearchParams(location.search).has('dev')) Object.assign(window, { proof, euclid })

const editing = new URLSearchParams(location.search).has('edit')
createRoot(document.getElementById('root')).render(editing ? <Editor /> : <App />)
