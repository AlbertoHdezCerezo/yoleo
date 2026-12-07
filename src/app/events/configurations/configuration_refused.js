import { BaseEvent } from '../../../lib/events/index.js'

/**
 * The reply to `SaveConfiguration` when the configuration breaks a rule:
 * nothing was saved, and the stored one is kept (UC36). `validationErrors`
 * are the model's errors as their `toObject()`, `{ owner, field, rule }`: a
 * website that already has a configuration breaks `siteIsUnique` on `site`
 * (UC37), and an `id` with no configuration breaks `exists` on `id`.
 *
 * @example
 * refused.validationErrors // [{ owner: 'DownloadConfiguration', field: 'site', rule: 'siteIsUnique' }]
 */
export class ConfigurationRefused extends BaseEvent {
  static {
    this.named('configurations.refused')
    this.field('validationErrors', Array, { required: true })
  }
}
