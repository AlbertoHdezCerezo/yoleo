import { writeRegistries } from '../../scripts/registries.js'

// Before any test file loads, so `npx jest <file>` sees the registries as they are on disk.
export default writeRegistries
