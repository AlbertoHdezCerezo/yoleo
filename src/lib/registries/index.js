/**
 * What a registry declaration and scripts/registries.js import: the base
 * class a registry extends, and the error a misnamed file or folder raises. Runs in Node only, when the registries are
 * written; the extension never imports it. See docs/design/components.md.
 *
 * @example
 * import { BaseRegistry } from '../lib/registries/index.js'
 */
export { BaseRegistry } from './base_registry.js'
export { RegistryError } from './errors.js'
