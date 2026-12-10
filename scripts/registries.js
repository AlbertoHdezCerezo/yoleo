#!/usr/bin/env node
// Writes the index.js of every registry: folders whose classes are listed
// by their file names instead of by hand, so adding one is adding its file
// (src/lib/registries/). The index files are not committed (.gitignore);
// they are written on `npm install`, before every Jest run, when the
// extension's and Storybook's configs load, and, in `npm run dev`, whenever
// a file or a folder is added or removed.
//
//   node scripts/registries.js [--watch]
//
// Every toolchain that loads our code (Rspack, Vite, Jest) imports the
// written index as ordinary code: none of their ways of listing files works
// in the others.

import { fileURLToPath } from 'node:url'
import { BaseRegistry } from '../src/lib/registries/index.js'

/** The GraphQL operations the reMarkable web API runs: `Operations.CreateFolder`. */
class OperationsRegistry extends BaseRegistry {
  static {
    this.files('_operation.js')
    this.root('lib/remarkable_cloud/web_api/graphql/operations', { namespace: 'Operations' })
  }
}

/** The UI components, by namespace: `Ui.ProgressBar`, `yo-ui--progress-bar`. */
class ComponentsRegistry extends BaseRegistry {
  static {
    this.files('_component.js')
    this.root('lib/ui_framework/components', { namespace: 'Ui' })
    this.root('app/components')
  }
}

/** The managers, by area: `Downloads.Start`. */
class ManagersRegistry extends BaseRegistry {
  static {
    this.files('_manager.js')
    this.root('app/managers')
  }
}

/** The landing page's own components, under landing_page/ rather than src/: `Webpage.Header`, `yo-webpage--header`. */
class WebpageComponentsRegistry extends BaseRegistry {
  static {
    this.files('_component.js')
    this.root('components', { namespace: 'Webpage' })
  }
}

const source = fileURLToPath(new URL('../src/', import.meta.url))
const landingPage = fileURLToPath(new URL('../landing_page/', import.meta.url))
const registries = [
  ...[OperationsRegistry, ComponentsRegistry, ManagersRegistry].map((Registry) => new Registry({ source })),
  new WebpageComponentsRegistry({ source: landingPage })
]

/** Writes the index of every registry. */
export const writeRegistries = () => registries.forEach((registry) => registry.generateExportIndex())

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeRegistries()
  if (process.argv.includes('--watch')) registries.forEach((registry) => registry.watch({ onError: (error) => console.error(error.message) }))
}
