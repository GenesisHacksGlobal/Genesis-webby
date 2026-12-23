import { useSyncExternalStore } from 'react'

const never = () => () => {}

/**
 * False while React takes over the pre-rendered HTML, true on every render after that, including
 * the first render of a page reached by an in-app link. The HTML is built once per path, without a
 * query string, so anything read from the query must wait for this to match it.
 */
export const useHydrated = () => useSyncExternalStore(never, () => true, () => false)
