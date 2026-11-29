import { magicLinkClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import {
  createContext,
  createElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { api, type SessionUser } from './api'

export const authClient = createAuthClient({
  basePath: '/api/auth',
  plugins: [magicLinkClient()],
})

export type AuthResult =
  | { ok: true }
  | { ok: false; status: number; message: string }

type BetterAuthError = {
  status?: number
  message?: string
  code?: string
} | null

function toResult(error: BetterAuthError): AuthResult {
  if (!error) return { ok: true }
  const status = error.status ?? 0
  if (status === 429) {
    return {
      ok: false,
      status,
      message:
        'Too many sign-in attempts. Please wait a few minutes and try again.',
    }
  }
  return {
    ok: false,
    status,
    message: 'We could not start the sign-in. Please try again.',
  }
}

/** Only same-site paths, so ?next can never send someone off the shop. */
export function safeNext(
  raw: string | null | undefined,
  fallback = '/library',
) {
  if (!raw) return fallback
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return fallback
  }
  if (raw.startsWith('/sign-in')) return fallback
  return raw
}

const NEXT_KEY = 'pg:next'

/** Remembers where to return if the emailed link fails and lands on /sign-in. */
export function rememberNext(next: string) {
  try {
    window.sessionStorage.setItem(NEXT_KEY, next)
  } catch {
    // Not essential.
  }
}

export function recallNext(): string | null {
  try {
    return window.sessionStorage.getItem(NEXT_KEY)
  } catch {
    return null
  }
}

export async function sendMagicLink(
  email: string,
  callbackURL: string,
): Promise<AuthResult> {
  try {
    const { error } = await authClient.signIn.magicLink({
      email,
      callbackURL,
      errorCallbackURL: '/sign-in',
    })
    return toResult(error)
  } catch {
    return {
      ok: false,
      status: 0,
      message: 'We could not reach the shop. Check your connection.',
    }
  }
}

/** On success the browser is already on its way to Google. */
export async function signInWithGoogle(
  callbackURL: string,
): Promise<AuthResult> {
  try {
    const { error } = await authClient.signIn.social({
      provider: 'google',
      callbackURL,
      errorCallbackURL: '/sign-in',
    })
    if (!error) return { ok: true }
    return {
      ok: false,
      status: error.status ?? 0,
      message:
        'Google sign-in is not available right now. Use your email instead.',
    }
  } catch {
    return {
      ok: false,
      status: 0,
      message:
        'Google sign-in is not available right now. Use your email instead.',
    }
  }
}

/* Session context: the source of truth is GET /api/me. */

export type Session = {
  status: 'loading' | 'ready' | 'error'
  user: SessionUser | null
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const SessionContext = createContext<Session | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Pick<Session, 'status' | 'user'>>({
    status: 'loading',
    user: null,
  })
  const userRef = useRef<SessionUser | null>(null)

  const refresh = useCallback(async () => {
    try {
      const user = await api.me()
      userRef.current = user
      setState({ status: 'ready', user })
    } catch {
      setState((prev) => ({ status: 'error', user: prev.user }))
    }
  }, [])

  useEffect(() => {
    void refresh()
    // A magic link opened in another tab signs this tab in too: re-check on return.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !userRef.current) {
        void refresh()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const signOut = useCallback(async () => {
    try {
      await authClient.signOut()
    } finally {
      userRef.current = null
      setState({ status: 'ready', user: null })
    }
  }, [])

  const value = useMemo<Session>(
    () => ({ ...state, refresh, signOut }),
    [state, refresh, signOut],
  )
  return createElement(SessionContext.Provider, { value }, children)
}

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession must be used inside AuthProvider')
  return session
}
