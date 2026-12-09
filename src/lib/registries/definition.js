import { BaseDefinition, duplicatesIn } from '../declarations/index.js'

/** A root folder a registry declares: its path under `src/`, and the namespace its top-level files belong to. */
class DeclaredRoot {
  /** @type {string} */
  #folder
  /** @type {string | null} */
  #namespace

  /**
   * @param {object} options
   * @param {string} options.folder its path under `src/` (`app/components`)
   * @param {string | null} options.namespace `Ui`; null for a root whose folders are the namespaces
   */
  constructor ({ folder, namespace }) {
    this.#folder = folder
    this.#namespace = namespace
    Object.freeze(this)
  }

  /** @returns {string} its path under `src/` */
  get folder () {
    return this.#folder
  }

  /** @returns {string | null} the namespace its top-level files belong to */
  get namespace () {
    return this.#namespace
  }

  /** @returns {boolean} whether its top-level files belong to a namespace of its own */
  get hasNamespace () {
    return this.#namespace !== null
  }
}

/**
 * Everything a registry declares in its static block: the suffix of its
 * entry files and its root folders. The DSL (RegistryDefinitionDsl) writes
 * it; BaseRegistry reads it. `validate()` enforces its rules, once.
 *
 * @example
 * const definition = new RegistryDefinition(ComponentsRegistry)
 * definition.declareSuffix('_controller.js')
 * definition.declareRoot({ folder: 'app/components', namespace: null })
 * definition.declareRoot({ folder: 'lib/ui_framework/components', namespace: 'Ui' })
 */
export class RegistryDefinition extends BaseDefinition {
  /** @type {string | null} */
  #suffix = null
  /** @type {DeclaredRoot[]} */
  #roots = []

  /**
   * @param {Function} registry the subclass the copy belongs to
   * @returns {RegistryDefinition} a copy to add to without changing this one, not validated yet
   */
  copy (registry) {
    const copy = new RegistryDefinition(registry)
    copy.#suffix = this.#suffix
    copy.#roots = [...this.#roots]
    return copy
  }

  /** @param {string} suffix what the name of every entry file ends with (`_controller.js`) */
  declareSuffix (suffix) {
    this.#suffix = suffix
  }

  /**
   * @param {object} options
   * @param {string} options.folder its path under `src/`
   * @param {string | null} options.namespace
   */
  declareRoot ({ folder, namespace }) {
    this.#roots.push(new DeclaredRoot({ folder, namespace }))
  }

  /** @returns {string | null} what the name of every entry file ends with */
  get suffix () {
    return this.#suffix
  }

  /** @returns {DeclaredRoot[]} its root folders, in declared order */
  get roots () {
    return this.#roots
  }

  /** Refuses a registry with no files declared, or with two roots of one namespace, or two without one. */
  validateDeclarations () {
    if (this.#suffix === null) this.raiseDslDeclarationErrorWith('declares no files(…)')
    if (this.#roots.length === 0) this.raiseDslDeclarationErrorWith('declares no root(…)')
    duplicatesIn(this.#roots.map(({ namespace }) => namespace)).forEach((namespace) => {
      this.raiseDslDeclarationErrorWith(`declares ${namespace ?? 'a root without a namespace'} twice`)
    })
  }
}
