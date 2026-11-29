import { ChevronDown, LayoutDashboard, Library, LogOut } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import {
  Link,
  NavLink,
  Outlet,
  ScrollRestoration,
  useLocation,
  useNavigate,
  useNavigation,
} from 'react-router'
import { useSession } from './lib/auth'
import { CATEGORIES } from './lib/catalog'
import { ButtonLink } from './ui/button'
import { cx } from './ui/cx'
import { Skeleton } from './ui/skeleton'

export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-baseline font-semibold tracking-[-0.04em]',
        className,
      )}
    >
      prompt
      <span className="font-serif font-normal tracking-[-0.01em] italic">
        Gampang
      </span>
    </span>
  )
}

const navLink = ({ isActive }: { isActive: boolean }) =>
  cx(
    'relative inline-flex h-10 items-center rounded-full px-3 text-[0.9375rem] font-medium transition-colors sm:px-4',
    isActive ? 'bg-ink text-paper' : 'text-ink hover:bg-paper-sunk',
  )

function AccountMenu() {
  const { user, signOut } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  // Close when the page changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on navigation only
  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target)
      ) {
        setOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) return null
  const initial = (user.name || user.email).trim().charAt(0).toUpperCase()

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-rule bg-paper-raised pr-2.5 pl-1 text-sm font-medium transition-colors hover:border-ink"
      >
        <span
          aria-hidden="true"
          className="grid size-8 place-items-center rounded-full bg-volt text-sm font-semibold text-ink"
        >
          {initial}
        </span>
        <span className="sr-only">Account menu for {user.email}</span>
        <ChevronDown
          aria-hidden="true"
          className={cx(
            'size-4 transition-transform duration-150',
            open && 'rotate-180',
          )}
        />
      </button>
      <div
        id={menuId}
        hidden={!open}
        className="absolute top-full right-0 z-40 mt-2 w-64 overflow-hidden rounded-panel border border-rule bg-paper-raised shadow-xl"
      >
        <div className="border-b border-rule px-4 py-3">
          <p className="eyebrow">Signed in as</p>
          <p className="mt-1 truncate text-sm font-medium">{user.email}</p>
        </div>
        <ul className="p-1.5">
          <li>
            <Link
              to="/library"
              className="flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm hover:bg-paper-sunk"
            >
              <Library aria-hidden="true" className="size-4" />
              Your library
            </Link>
          </li>
          {user.isAdmin && (
            <li>
              <Link
                to="/admin"
                className="flex h-10 items-center gap-2.5 rounded-lg px-3 text-sm hover:bg-paper-sunk"
              >
                <LayoutDashboard aria-hidden="true" className="size-4" />
                Admin
              </Link>
            </li>
          )}
          <li>
            <button
              type="button"
              disabled={signingOut}
              onClick={async () => {
                setSigningOut(true)
                await signOut()
                setSigningOut(false)
                setOpen(false)
                navigate('/')
              }}
              className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-paper-sunk disabled:opacity-60"
            >
              <LogOut aria-hidden="true" className="size-4" />
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </li>
        </ul>
      </div>
    </div>
  )
}

function Header() {
  const { status, user } = useSession()
  const location = useLocation()
  const next = `${location.pathname}${location.search}`
  const signInTo =
    location.pathname === '/' || location.pathname.startsWith('/sign-in')
      ? '/sign-in'
      : `/sign-in?next=${encodeURIComponent(next)}`

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper/90 backdrop-blur-md supports-[backdrop-filter]:bg-paper/75">
      <div className="page-x flex h-16 items-center justify-between gap-3">
        <Link
          to="/"
          className="-ml-1 rounded-md px-1 text-[1.3125rem] leading-none sm:text-2xl"
        >
          <Wordmark />
          <span className="sr-only">, home</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <NavLink to="/browse" className={navLink}>
            Browse
          </NavLink>
          {user && (
            <NavLink to="/library" className={navLink}>
              Library
            </NavLink>
          )}
          {user?.isAdmin && (
            <NavLink
              to="/admin"
              className={(state) => cx(navLink(state), 'hidden md:inline-flex')}
            >
              Admin
            </NavLink>
          )}
          <div className="ml-1 sm:ml-2">
            {status === 'loading' ? (
              <Skeleton className="h-9 w-20 rounded-full" />
            ) : user ? (
              <AccountMenu />
            ) : (
              <ButtonLink to={signInTo} size="sm">
                Sign in
              </ButtonLink>
            )}
          </div>
        </nav>
      </div>
    </header>
  )
}

function Footer() {
  const year = new Date().getFullYear()
  return (
    <footer className="mt-24 border-t border-ink bg-ink text-paper sm:mt-32 [&_a:focus-visible]:outline-paper">
      <div className="page-x py-14 sm:py-20">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link to="/" className="text-4xl leading-none sm:text-5xl">
              <Wordmark />
              <span className="sr-only">, home</span>
            </Link>
            <p className="mt-5 max-w-sm text-paper/75">
              Tested prompts and prompt packs for people who would rather ship
              the work than wrestle the chatbot.
            </p>
          </div>
          <nav aria-label="Shop">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-paper/60 uppercase">
              Shop
            </h2>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link to="/browse" className="hover:underline">
                  Everything
                </Link>
              </li>
              {CATEGORIES.slice(0, 4).map((c) => (
                <li key={c.id}>
                  <Link
                    to={`/browse?category=${c.id}`}
                    className="hover:underline"
                  >
                    {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Account">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-paper/60 uppercase">
              Account
            </h2>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link to="/library" className="hover:underline">
                  Your library
                </Link>
              </li>
              <li>
                <Link to="/sign-in" className="hover:underline">
                  Sign in
                </Link>
              </li>
            </ul>
          </nav>
          <nav aria-label="Help">
            <h2 className="text-xs font-semibold tracking-[0.14em] text-paper/60 uppercase">
              Help
            </h2>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link to="/#how-it-works" className="hover:underline">
                  How it works
                </Link>
              </li>
              <li>
                <Link to="/#faq" className="hover:underline">
                  Questions
                </Link>
              </li>
            </ul>
          </nav>
        </div>
        <div className="mt-16 flex flex-col gap-3 border-t border-paper/20 pt-6 text-sm text-paper/70 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} promptGampang. Prices in Indonesian rupiah.</p>
          <p>Payments are processed securely by Mayar.</p>
        </div>
      </div>
    </footer>
  )
}

/** A thin bar while a lazily loaded page (the admin) is on its way. */
function NavigationProgress() {
  const navigation = useNavigation()
  const busy = navigation.state !== 'idle'
  return (
    <div
      aria-hidden="true"
      className={cx(
        'pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden transition-opacity duration-300',
        busy ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div className="h-full w-1/3 animate-progress bg-ink motion-reduce:w-full motion-reduce:animate-none" />
    </div>
  )
}

export function Layout() {
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)

  // Move focus to the new page so keyboard and screen reader users start at the top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the page changes
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    // ScrollRestoration scrolls to #fragments; leave focus where it is then.
    if (location.hash) return
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname, location.hash])

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="fixed top-3 left-3 z-[60] -translate-y-24 rounded-full bg-volt px-5 py-3 text-sm font-semibold text-ink transition-transform focus:translate-y-0"
      >
        Skip to content
      </a>
      <NavigationProgress />
      <Header />
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="flex-1 outline-none"
      >
        <Outlet />
      </main>
      <Footer />
      <ScrollRestoration />
    </div>
  )
}
