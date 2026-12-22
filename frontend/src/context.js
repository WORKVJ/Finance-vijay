import { createContext, useContext, useEffect, useState } from 'react'
import { api } from './api.js'

export const AppContext = createContext(null)

export const useApp = () => useContext(AppContext)

/** Load a list from the API, and reload it whenever any data changes. */
export function useResource(resource, params) {
  const { version } = useApp()
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const key = params ? new URLSearchParams(params).toString() : ''

  useEffect(() => {
    let alive = true
    api
      .list(resource, key ? Object.fromEntries(new URLSearchParams(key)) : undefined)
      .then((data) => alive && (setItems(data), setError(null)))
      .catch((e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [resource, key, version])

  return { items, error }
}
