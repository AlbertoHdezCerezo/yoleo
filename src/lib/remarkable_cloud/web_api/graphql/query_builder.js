import { NodeField } from './nodes/node_definition.js'

/** @typedef {typeof import('./nodes/base_node.js').BaseNode} NodeClass */
/** @typedef {import('./nodes/node_definition.js').FieldType} FieldType */

/**
 * The selection of a node: `__typename` when its kind is checked, then each
 * field, a node or a list nesting its own selection. In a union, the fields
 * go in an inline fragment on the node's typename, as only `__typename` can
 * be asked of a union itself.
 *
 * @param {NodeClass} Node
 * @param {{ union?: boolean }} [options] `union`: the node is one kind of a union
 * @returns {string} `{ __typename id name parentId }`, or `{ __typename ... on Document { id name } }` in a union
 */
function selectionOf (Node, { union = false } = {}) {
  const { typename, fields } = Node.definition
  const selections = fields.map(({ name, nodeClass }) => nodeClass ? `${name} ${selectionOf(nodeClass)}` : name).join(' ')
  if (union) return `{ __typename ... on ${typename} { ${selections} } }`

  return `{ ${[...(typename ? ['__typename'] : []), selections].join(' ')} }`
}

/**
 * The text of an operation, on one line: what it is, its variables, and the
 * endpoint it calls with the selection of what it returns; an endpoint that
 * answers a plain value (`String`, `Number`) has no selection.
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
 * @param {FieldType} operation.returns what the endpoint answers: a node, a list of nodes, or a plain value's type
 * @param {boolean} [operation.union] whether the endpoint answers a union, of which the node is one kind
 * @returns {string}
 */
export function queryText ({ type, name, endpoint, arguments: endpointArguments, returns, union }) {
  const names = Object.keys(endpointArguments)
  const variables = names.length === 0 ? '' : `(${names.map((key) => `$${key}: ${endpointArguments[key]}`).join(', ')})`
  const values = names.length === 0 ? '' : `(${names.map((key) => `${key}: $${key}`).join(', ')})`

  const { nodeClass } = new NodeField(endpoint, returns)
  const selection = nodeClass ? ` ${selectionOf(nodeClass, { union })}` : ''

  return `${type} ${name}${variables} { ${endpoint}${values}${selection} }`
}
