import '../styles/fonts.js'
import './styles.css'
import { Application } from '@hotwired/stimulus'
import { register } from '../../lib/ui_framework/registry.js'
import * as Components from '../../components/index.js'

register(Application.start(), Components)
