import '../styles/fonts.js'
import './styles.css'
import { Application } from '@hotwired/stimulus'
import { register } from '../lib/ui_framework/registry.js'

// Every *_controller.js under src/components/, found by Rspack at build time.
const components = import.meta.webpackContext('../components', { recursive: true, regExp: /_controller\.js$/ })

register(Application.start(), components.keys().map(path => ({ path, module: components(path) })))
