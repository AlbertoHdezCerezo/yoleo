import { join } from 'node:path'
import { RootFolder } from '../../../src/lib/registries/root_folder.js'
import { RegistryError } from '../../../src/lib/registries/index.js'
import { FixtureFolder, HEADER } from '../../support/fixture_folder.js'

let fixture

beforeEach(() => {
  fixture = new FixtureFolder()
})

afterEach(() => {
  fixture.remove()
})

const ui = () => new RootFolder({ path: join(fixture.path, 'lib/ui'), suffix: '_controller.js', namespace: 'Ui' })
const app = (namedRootFolders = [ui()]) => new RootFolder({ path: join(fixture.path, 'app/components'), suffix: '_controller.js', namespace: null, namedRootFolders })

describe('RootFolder', () => {
  describe('#name', () => {
    test('is its namespace', () => {
      expect(ui().name).toBe('Ui')
    })
  })

  describe('#hasNamespace', () => {
    test('is true for a root with a namespace, false for one without', () => {
      expect(ui().hasNamespace).toBe(true)
      expect(app().hasNamespace).toBe(false)
    })
  })

  describe('#generateExportIndex', () => {
    test('exports the top-level files of a root with a namespace, then its folders', () => {
      fixture.add('lib/ui/button_controller.js', 'lib/ui/forms/field_controller.js')

      ui().generateExportIndex()

      expect(fixture.index('lib/ui')).toBe(HEADER +
        "export { ButtonController as Button } from './button_controller.js'\n" +
        "export * as Forms from './forms/index.js'\n")
    })

    test('exports the folders of a root without a namespace, leaving its top-level files out, then the roots with one', () => {
      fixture.add('app/components/stray_controller.js', 'app/components/downloads/row_controller.js', 'lib/ui/button_controller.js')

      app().generateExportIndex()

      expect(fixture.index('app/components')).toBe(HEADER +
        "export * as Downloads from './downloads/index.js'\n" +
        "export * as Ui from '../../lib/ui/index.js'\n")
    })

    test('refuses a root with a namespace named like a folder of the root without one', () => {
      fixture.add('app/components/ui/row_controller.js', 'lib/ui/button_controller.js')

      expect(() => app().generateExportIndex()).toThrow(RegistryError)
    })
  })
})
