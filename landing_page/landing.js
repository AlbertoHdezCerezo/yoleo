import '../src/app/styles/fonts.js'
import './styles.css'
import { AboutComponent } from './components/about_component.js'
import { startPage } from './lib/start_page.js'

// The landing page's sections, in order; the header's links lead to their ids.
startPage(() => AboutComponent.render({ id: 'about' }))
