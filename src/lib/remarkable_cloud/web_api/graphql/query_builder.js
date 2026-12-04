/** @typedef {typeof import('./nodes/base_node.js').BaseNode} NodeClass */

/**
 * The selection of a node: `__typename` when its kind is checked, then each
 * field, a node or a list nesting its own selection.
 *
 * @param {NodeClass} Node
 * @returns {string} `{ __typename id name parentId }`
 */
function selectionOf (Node) {
  const { typename, fields } = Node.definition
  const selections = fields.map(({ name, nodeClass }) => nodeClass ? `${name} ${selectionOf(nodeClass)}` : name)
  return `{ ${[...(typename ? ['__typename'] : []), ...selections].join(' ')} }`
}

/**
 * The text of an operation, on one line: what it is, its variables, and the
 * one field it asks for with the selection of what it returns.
 *
 * @example
 * queryText({ type: 'query', name: 'Document', field: 'document', arguments: { id: 'String!' }, returns: DocumentNode })
 * // 'query Document($id: String!) { document(id: $id) { __typename id name parentId } }'
 *
 * @param {object} operation
 * @param {'query' | 'mutation'} operation.type
 * @param {string} operation.name its name (`'Folders'`)
 * @param {string} operation.field the root field it asks for (`'folders'`)
 * @param {Record<string, string>} operation.arguments the field's arguments and their GraphQL types (`{ limit: 'Int!' }`)
 * @param {NodeClass} operation.returns the node the field answers
 * @returns {string}
 */
export function queryText ({ type, name, field, arguments: fieldArguments, returns }) {
  const names = Object.keys(fieldArguments)
  const variables = names.length === 0 ? '' : `(${names.map((key) => `$${key}: ${fieldArguments[key]}`).join(', ')})`
  const values = names.length === 0 ? '' : `(${names.map((key) => `${key}: $${key}`).join(', ')})`

  return `${type} ${name}${variables} { ${field}${values} ${selectionOf(returns)} }`
}
