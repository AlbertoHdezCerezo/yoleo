/** The level of every log the store holds, oldest first: what a spec asserts instead of a log's text. */
export const levelsLogged = (store) => store.list().map(({ level }) => level)
