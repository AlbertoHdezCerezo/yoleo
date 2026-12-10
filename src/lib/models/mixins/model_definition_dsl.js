import { definitionDsl, FieldDeclaration, ValidationsDsl } from '../../declarations/index.js'
import { CALLBACK_MOMENTS, CallbackDeclaration } from '../callback_declaration.js'
import { ModelDefinition } from '../definition.js'
import { EventDeclaration } from '../event_declaration.js'
import { HasManyDeclaration } from '../has_many_declaration.js'

/**
 * `beforeSave(method)`, `afterSave(method)`, `beforeCreate`, `afterCreate`,
 * `beforeUpdate`, `afterUpdate`, `beforeDestroy` and `afterDestroy`, one per
 * moment: each declares a callback, the name of a method of the model's own,
 * which may be async. `save()` and `destroy()` run them in declared order,
 * awaiting each.
 */
const CallbacksDsl = Object.fromEntries(CALLBACK_MOMENTS.map(moment => [moment, function (method) {
  this.definition.declareCallback(new CallbackDeclaration(moment, method))
}]))

/**
 * The DSL, as a mixin of static members for a model class: the declarations
 * a model makes in its `static {}` block (its store, attributes, rules,
 * callbacks, events and associations), each written into the class's
 * definition (`this.definition`). `validates` comes from the declarations
 * library's ValidationsDsl, and the callbacks from CallbacksDsl. BaseModel
 * extends itself with it.
 *
 * @example
 * class Download extends BaseModel {
 *   static {
 *     this.storedIn('downloads')
 *     this.attribute('name', String, { required: true })
 *     this.attribute('updatedAt', String)
 *     this.validates('nameHasNoSlash')
 *     this.beforeSave('stampUpdatedAt')
 *     this.publishes('DownloadUpdated', { after: 'update', fields: ['name'] })
 *   }
 *
 *   nameHasNoSlash (errors) { if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash') }
 *   stampUpdatedAt () { this.updatedAt = new Date().toISOString() }
 * }
 */
export const ModelDefinitionDsl = definitionDsl(ModelDefinition, ValidationsDsl, CallbacksDsl, {
  /**
   * Declares the vault store the model's records live in, by id. The model
   * gets an `id` attribute, a `String` that `save()` gives it the first time.
   *
   * @param {string} name one of the stores the database was opened with
   */
  storedIn (name) {
    this.definition.declareStore(name)
    this.definition.declareField(new FieldDeclaration('id', String))
  },

  /**
   * Declares one attribute, read and written as `model.<name>`.
   *
   * @param {string} name
   * @param {import('../../declarations/field_declaration.js').FieldType} type
   * @param {object} [options]
   * @param {boolean} [options.required] whether `null`, `undefined` and `''` break it
   * @param {unknown} [options.default] the value it starts with, or a function returning a fresh one each time;
   *   without it, `null`, or `[]` for `Array` and `{}` for `Object`
   * @param {unknown[]} [options.in] the only values allowed (an enum)
   * @param {(value: unknown) => unknown} [options.normalize] turns each value set into the one kept, when the model
   *   is built and when the attribute is assigned (`site => site.toLowerCase()`); never called with `null` or `undefined`
   */
  attribute (name, type, options) {
    this.definition.declareField(new FieldDeclaration(name, type, options))
  },

  /**
   * Declares an event the model publishes, through the publisher
   * `BaseModel.usePublisher` set, after it is created, updated or destroyed:
   * an after-callback, run in declared order with the others of its moment.
   * The event is `Model.Events.<name>`, named `<store>.<created|updated|destroyed>`;
   * its fields are the model's own attributes, and its payload is flat.
   * Subscribers read the model as `event.<subject>`.
   *
   * @example
   * this.publishes('NoticeCreated', { after: 'create' })                    // every attribute; event.notice
   * this.publishes('DownloadUpdated', { after: 'update', fields: ['status'] }) // id and status; event.download is partial
   *
   * @param {string} name `<Subject><Created|Updated|Destroyed>`, matching `after`
   * @param {object} options
   * @param {'create' | 'update' | 'destroy'} options.after
   * @param {string[]} [options.fields] the attributes it carries, `id` always among them; every attribute without it
   */
  publishes (name, { after, fields }) {
    this.definition.declareEvent(new EventDeclaration(name, { after, fields }))
  },

  /**
   * Declares the models that point at this one, read with the async method
   * `<name>()`: by a foreign key holding this model's id, or, for a model
   * that can belong to several kinds of model, by its `<as>Type` (this
   * model's store) and `<as>Id`. With `dependent: 'destroy'`, destroying
   * this model then destroys each of them, through their own `destroy()`.
   *
   * @example
   * this.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId', order: 'number', dependent: 'destroy' })
   * this.hasMany('comments', { model: () => Comment, as: 'commentable', order: 'at' })   // commentableType, commentableId
   *
   * @param {string} name the method that reads them
   * @param {object} options
   * @param {() => typeof import('../base_model.js').BaseModel} options.model returns their class: a function, as two
   *   models may import each other
   * @param {string} [options.foreignKey] their attribute holding this model's id
   * @param {string} [options.as] instead of `foreignKey`: they declare `<as>Type` and `<as>Id`
   * @param {string} [options.order] their attribute they are sorted by, ascending
   * @param {'destroy'} [options.dependent] destroys them when this model is destroyed
   */
  hasMany (name, options) {
    this.definition.declareAssociation(new HasManyDeclaration(name, options))
  }
})
