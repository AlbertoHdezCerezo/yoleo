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
 * endpoint it calls with the selection of what it returns.
 *
 * @example
 * queryText({ type: 'query', name: 'Document', endpoint: 'document', arguments: { id: 'String!' }, returns: DocumentNode })
 * // 'query Document($id: String!) { document(id: $id) { __typename id name parentId } }'
 *
 * @param {object} operation
 * @param {'query' | 'mutation'} operation.type
 * @param {string} operation.name its name (`'Folders'`)
 * @param {string} operation.endpoint the endpoint it calls: its root field (`'folders'`)
 * @param {Record<string, string>} operation.arguments the endpoint's arguments and their GraphQL types (`{ limit: 'Int!' }`)
 * @param {NodeClass} operation.returns the node the endpoint answers
 * @returns {string}
 */
export function queryText ({ type, name, endpoint, arguments: endpointArguments, returns }) {
  const names = Object.keys(endpointArguments)
  const variables = names.length === 0 ? '' : `(${names.map((key) => `$${key}: ${endpointArguments[key]}`).join(', ')})`
  const values = names.length === 0 ? '' : `(${names.map((key) => `${key}: $${key}`).join(', ')})`

  return `${type} ${name}${variables} { ${endpoint}${values} ${selectionOf(returns)} }`
}
