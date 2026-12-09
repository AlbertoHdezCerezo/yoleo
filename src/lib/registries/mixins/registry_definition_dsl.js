import { definitionDsl } from '../../declarations/index.js'
import { RegistryDefinition } from '../definition.js'

/**
 * The DSL, as a mixin of static members for a registry class: the
 * declarations a registry makes in its `static {}` block, each written into
 * the class's definition (`this.definition`). BaseRegistry extends itself
 * with it.
 *
 * @example
 * class ComponentsRegistry extends BaseRegistry {
 *   static {
 *     this.files('_controller.js')
 *     this.root('lib/ui_framework/components', { namespace: 'Ui' })
 *     this.root('app/components')
 *   }
 * }
 */
export const RegistryDefinitionDsl = definitionDsl(RegistryDefinition, {
  /**
   * The files the registry exports: those whose name ends with the suffix,
   * each exporting one class named after the file. Required.
   *
   * @param {string} suffix `_controller.js`
   */
  files (suffix) {
    this.definition.declareSuffix(suffix)
  },

  /**
   * A folder the registry exports, its path under `src/`. With a namespace,
   * its top-level files belong to it (`Ui.Button`); without one, its folders
   * are the namespaces at the top, and its index re-exports the other roots.
   * At least one; at most one without a namespace.
   *
   * @param {string} folder `app/components`
   * @param {object} [options]
   * @param {string | null} [options.namespace] `Ui`; none by default
   */
  root (folder, { namespace = null } = {}) {
    this.definition.declareRoot({ folder, namespace })
  }
})
