import '../styles/fonts.js'
import './styles.css'
import { Surfaces } from '../components/index.js'
import { startPage } from './start_page.js'

startPage({ Layout: Surfaces.SidePanel.Layout, sender: 'sidePanel' })
