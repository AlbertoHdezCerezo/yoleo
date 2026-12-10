import '../src/app/styles/fonts.js'
import './styles.css'
import { html } from 'lit-html'
import { posts, releases } from 'virtual:bitacora/latest'
import { BitacoraComponent } from './components/bitacora_component.js'
import { HeroComponent } from './components/hero_component.js'
import { startPage } from './lib/start_page.js'

startPage(() => html`
  ${HeroComponent.render({ id: 'hero' })}
  ${BitacoraComponent.render({ id: 'bitacora', values: { posts, releases } })}`)
