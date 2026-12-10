import '../src/app/styles/fonts.js'
import './styles.css'
import { HeroComponent } from './components/hero_component.js'
import { startPage } from './lib/start_page.js'

startPage(() => HeroComponent.render({ id: 'hero' }))
