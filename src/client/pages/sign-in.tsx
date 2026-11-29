import { ArrowLeft, MailCheck } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import {
  recallNext,
  rememberNext,
  safeNext,
  sendMagicLink,
  signInWithGoogle,
  useSession,
} from '../lib/auth'
import { useDocumentTitle } from '../lib/use-document-title'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { Field, Input } from '../ui/input'
import { Notice } from '../ui/notice'
import { LoadingRegion, Skeleton } from '../ui/skeleton'

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .pipe(z.email('That does not look like an email address.'))

const RESEND_COOLDOWN_S = 30

function linkErrorMessage(code: string): string {
  const upper = code.toUpperCase()
  if (upper.includes('EXPIRED')) {
    return 'That sign-in link has expired. Links work for 10 minutes. Send yourself a new one.'
  }
  return 'That sign-in link did not work. It may have been used already. Send yourself a new one.'
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.28 6.61l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75Z"
      />
    </svg>
  )
}

export function SignInPage() {
  useDocumentTitle('Sign in')
  const { status, user } = useSession()
  const [params] = useSearchParams()
  const linkError = params.get('error')
  const next = safeNext(params.get('next') ?? (linkError ? recallNext() : null))

  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [googleError, setGoogleError] = useState<string | null>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const sentHeadingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  useEffect(() => {
    if (sentTo) sentHeadingRef.current?.focus()
  }, [sentTo])

  if (status === 'loading') {
    return (
      <LoadingRegion label="Checking your session" className="page-x pt-16">
        <Skeleton className="mx-auto h-96 w-full max-w-md rounded-card" />
      </LoadingRegion>
    )
  }
  if (user) return <Navigate to={next} replace />

  async function send(address: string) {
    setFormError(null)
    setSending(true)
    rememberNext(next)
    const result = await sendMagicLink(address, next)
    setSending(false)
    if (result.ok) {
      setSentTo(address)
      setCooldown(RESEND_COOLDOWN_S)
    } else {
      setFormError(result.message)
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = emailSchema.safeParse(email)
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? 'Check your email.')
      emailRef.current?.focus()
      return
    }
    setEmailError(undefined)
    await send(parsed.data)
  }

  async function onGoogle() {
    setGoogleError(null)
    setGoogleBusy(true)
    rememberNext(next)
    const result = await signInWithGoogle(next)
    if (!result.ok) {
      setGoogleBusy(false)
      setGoogleError(result.message)
    }
  }

  return (
    <div className="page-x grid gap-12 pt-12 sm:pt-20 lg:grid-cols-[1fr_28rem] lg:items-center lg:gap-20">
      <div className="max-w-xl">
        <p className="eyebrow">Your account</p>
        <h1 className="mt-4 text-headline font-semibold text-balance">
          Sign in without{' '}
          <span className="font-serif font-normal italic">a password.</span>
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-muted">
          We email you a one-time link. Open it on this device and you are in.
          Everything you buy waits in your library.
        </p>
      </div>

      <Card className="p-6 sm:p-8">
        {sentTo ? (
          <div aria-live="polite">
            <div className="grid size-12 place-items-center rounded-full bg-volt">
              <MailCheck aria-hidden="true" className="size-6" />
            </div>
            <h2
              ref={sentHeadingRef}
              tabIndex={-1}
              className="mt-6 text-2xl font-semibold tracking-tight outline-none"
            >
              Check your inbox
            </h2>
            <p className="mt-3 leading-relaxed text-muted">
              We sent a sign-in link to{' '}
              <span className="font-medium break-all text-ink">{sentTo}</span>.
              It works for 10 minutes. If it is not there, check spam or
              promotions.
            </p>
            <div className="mt-8 flex flex-col gap-3">
              <Button
                variant="outline"
                loading={sending}
                disabled={cooldown > 0}
                onClick={() => void send(sentTo)}
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Send it again'}
              </Button>
              <Button
                variant="ghost"
                icon={<ArrowLeft aria-hidden="true" className="size-4" />}
                onClick={() => {
                  setSentTo(null)
                  setFormError(null)
                }}
              >
                Use a different email
              </Button>
            </div>
            {formError && (
              <Notice tone="error" className="mt-4">
                {formError}
              </Notice>
            )}
          </div>
        ) : (
          <>
            <h2 className="text-2xl font-semibold tracking-tight">
              Sign in or create an account
            </h2>
            {linkError && (
              <Notice tone="warn" className="mt-5">
                {linkErrorMessage(linkError)}
              </Notice>
            )}
            <form
              onSubmit={onSubmit}
              noValidate
              className="mt-6 flex flex-col gap-4"
            >
              <Field label="Email address" error={emailError}>
                {(control) => (
                  <Input
                    {...control}
                    ref={emailRef}
                    type="email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    spellCheck={false}
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (emailError) setEmailError(undefined)
                    }}
                  />
                )}
              </Field>
              <Button type="submit" size="lg" loading={sending}>
                {sending ? 'Sending link…' : 'Email me a sign-in link'}
              </Button>
              {formError && <Notice tone="error">{formError}</Notice>}
            </form>

            <div className="my-6 flex items-center gap-4 text-xs font-semibold tracking-[0.14em] text-muted uppercase">
              <span aria-hidden="true" className="h-px flex-1 bg-rule" />
              or
              <span aria-hidden="true" className="h-px flex-1 bg-rule" />
            </div>

            <Button
              variant="outline"
              size="lg"
              className="w-full"
              loading={googleBusy}
              icon={<GoogleMark />}
              onClick={() => void onGoogle()}
            >
              Continue with Google
            </Button>
            {googleError && (
              <Notice tone="error" className="mt-4">
                {googleError}
              </Notice>
            )}

            <p className="mt-6 text-sm text-muted">
              New here? The same link creates your account.
            </p>
          </>
        )}
      </Card>
    </div>
  )
}
