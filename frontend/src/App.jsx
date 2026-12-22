import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './api.js'
import { ExpenseForm } from './components/ExpenseForm.jsx'
import { Icon } from './components/Icon.jsx'
import { Sheet } from './components/Sheet.jsx'
import { Sidebar } from './components/Sidebar.jsx'
import { TopBar } from './components/TopBar.jsx'
import { AppContext } from './context.js'
import { todayISO } from './format.js'
import Accounts from './pages/Accounts.jsx'
import Bills from './pages/Bills.jsx'
import Documents from './pages/Documents.jsx'
import Home from './pages/Home.jsx'
import Login from './pages/Login.jsx'
import More from './pages/More.jsx'
import Plan from './pages/Plan.jsx'
import Settings from './pages/Settings.jsx'
import Spend from './pages/Spend.jsx'

const PAGES = {
  home: { label: 'Dashboard', short: 'Home', icon: 'home', Page: Home },
  spend: { label: 'Spending', short: 'Spend', icon: 'wallet', Page: Spend },
  bills: { label: 'Bills & EMIs', short: 'Bills', icon: 'calendar', Page: Bills },
  plan: { label: 'Plan & savings', short: 'Plan', icon: 'target', Page: Plan },
  accounts: { label: 'Bank accounts', icon: 'bank', Page: Accounts },
  documents: { label: 'Documents', icon: 'file', Page: Documents },
  settings: { label: 'Settings', icon: 'settings', Page: Settings },
  more: { label: 'More', short: 'More', icon: 'grid', Page: More },
}
const TABBAR = ['home', 'spend', 'bills', 'plan', 'more']
const UNDER_MORE = ['accounts', 'documents', 'settings', 'more']
const OLD_NAMES = { savings: 'plan', setup: 'settings' }

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const onChange = () => setMatches(list.matches)
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }, [query])
  return matches
}

const hash = () => window.location.hash.slice(1)
const pageFromHash = () => {
  const id = OLD_NAMES[hash()] ?? hash()
  return PAGES[id] ? id : 'home'
}

/** Shows the login screen until the server confirms who is logged in. */
export default function App() {
  const [user, setUser] = useState(undefined) // undefined: checking, null: logged out

  useEffect(() => {
    api
      .me()
      .then(setUser)
      // Offline: let the app open and show the last numbers it saved.
      .catch((e) => setUser(e.status === 401 ? null : { username: '' }))
    const onAuthRequired = () => setUser(null)
    window.addEventListener('auth:required', onAuthRequired)
    return () => window.removeEventListener('auth:required', onAuthRequired)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } finally {
      // Don't leave cached figures behind on a shared phone.
      if ('caches' in window) await caches.delete('api').catch(() => {})
      setUser(null)
    }
  }, [])

  if (user === undefined) return null
  if (!user) return <Login onLogin={setUser} />
  return <Shell user={user} logout={logout} />
}

function Shell({ user, logout }) {
  const [page, setPage] = useState(pageFromHash)
  const [summary, setSummary] = useState(null)
  const [accounts, setAccounts] = useState([])
  const [loadError, setLoadError] = useState(null)
  const [version, setVersion] = useState(0)
  const [toast, setToast] = useState(null)
  const [addingExpense, setAddingExpense] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const [s, a] = await Promise.all([api.summary(todayISO()), api.list('accounts')])
      setSummary(s)
      setAccounts(a)
      setLoadError(null)
      return s
    } catch (e) {
      setLoadError(e.message)
      return null
    }
  }, [])

  // Call after any save: lists reload and the plan is recalculated.
  const changed = useCallback(async () => {
    setVersion((v) => v + 1)
    return refresh()
  }, [refresh])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const onHash = () => {
      // The home-screen shortcut opens the app at #add.
      if (hash() === 'add') {
        setAddingExpense(true)
        window.history.replaceState(null, '', '#home')
      }
      setPage(pageFromHash())
      window.scrollTo(0, 0)
    }
    // A new day may have started while the app sat in the background.
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    onHash()
    window.addEventListener('hashchange', onHash)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('hashchange', onHash)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    document.title = page === 'home' ? 'Paisa Planner' : `${PAGES[page].label} · Paisa Planner`
  }, [page])

  const closeExpense = useCallback(() => setAddingExpense(false), [])

  // Sidebar: collapsible on desktop (remembered), a slide-in drawer on phones.
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar-collapsed') === '1')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])
  const toggleCollapsed = () =>
    setCollapsed((c) => {
      localStorage.setItem('sidebar-collapsed', c ? '0' : '1')
      return !c
    })

  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e) => e.key === 'Escape' && setDrawerOpen(false)
    window.addEventListener('keydown', onKey)
    document.body.classList.add('no-scroll')
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('no-scroll')
    }
  }, [drawerOpen])

  const ctx = useMemo(
    () => ({
      user,
      logout,
      summary,
      accounts,
      version,
      refresh,
      changed,
      notify: setToast,
      openExpense: () => setAddingExpense(true),
    }),
    [user, logout, summary, accounts, version, refresh, changed],
  )

  const { Page } = PAGES[page]
  const onMenu = () => (isDesktop ? toggleCollapsed() : setDrawerOpen(true))

  return (
    <AppContext.Provider value={ctx}>
      <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
        {isDesktop && <Sidebar pages={PAGES} page={page} collapsed={collapsed} />}

        <div className="main">
          <TopBar title={PAGES[page].label} isDesktop={isDesktop} collapsed={collapsed} onMenu={onMenu} />
          <main className="content">
            {loadError && (
              <div className="alert danger">
                <Icon name="alert" size={18} />
                <span>
                  Can’t reach the server ({loadError}).{' '}
                  <button type="button" className="link" onClick={refresh}>
                    Try again
                  </button>
                </span>
              </div>
            )}
            <Page key={page} />
          </main>
        </div>

        <nav className="tabbar" aria-label="Sections">
          {TABBAR.map((id) => {
            const on = id === page || (id === 'more' && UNDER_MORE.includes(page))
            return (
              <a key={id} href={`#${id}`} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>
                <Icon name={PAGES[id].icon} size={22} />
                <span>{PAGES[id].short}</span>
              </a>
            )
          })}
        </nav>

        {!isDesktop && drawerOpen && (
          <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setDrawerOpen(false)}>
            <Sidebar pages={PAGES} page={page} drawer onNavigate={closeDrawer} onClose={closeDrawer} />
          </div>
        )}

        {toast && (
          <div className="toast" role="status">
            <Icon name="check" size={17} strokeWidth={2.4} />
            {toast}
          </div>
        )}
      </div>

      <Sheet open={addingExpense} title="Add expense" onClose={closeExpense}>
        {addingExpense && <ExpenseForm onDone={closeExpense} />}
      </Sheet>
    </AppContext.Provider>
  )
}
