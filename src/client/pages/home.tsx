import { ArrowRight, Plus } from 'lucide-react'
import { Link } from 'react-router'
import { ProductCard, ProductGridSkeleton } from '../components/product-card'
import { api } from '../lib/api'
import { CATEGORIES } from '../lib/catalog'
import { useDocumentTitle } from '../lib/use-document-title'
import { useResource } from '../lib/use-resource'
import { Button, ButtonLink } from '../ui/button'
import { EmptyState, Notice } from '../ui/notice'

const STEPS = [
  {
    n: '01',
    title: 'Pick the prompt for the job',
    body: 'Every listing shows what it does, what you paste in, and a preview of the opening lines. No mystery boxes.',
  },
  {
    n: '02',
    title: 'Pay once, in rupiah',
    body: 'Checkout runs through Mayar, so you can pay with QRIS, e-wallets, virtual accounts or cards. No subscription.',
  },
  {
    n: '03',
    title: 'Copy it or download it',
    body: 'Single prompts open as text with a copy button. Packs download as a zip. Both stay in your library for good.',
  },
] as const

const FAQ = [
  {
    q: 'What exactly am I buying?',
    a: 'A prompt is a tested set of instructions you paste into the AI chat tool you already use, with clear blanks for your details. A pack is a zip of several prompts plus templates and notes on how to run them in order.',
  },
  {
    q: 'Which AI tools do these work with?',
    a: 'They are written for modern chat assistants and tested across the major ones. Nothing depends on a plug-in or a paid add-on.',
  },
  {
    q: 'How do I pay?',
    a: 'Payment is handled by Mayar, an Indonesian payment provider. You can pay with QRIS, e-wallets, virtual accounts and cards. Prices are shown and charged in rupiah.',
  },
  {
    q: 'How fast do I get it?',
    a: 'As soon as your payment is confirmed, usually within seconds. You land back in your library and the item is waiting there.',
  },
  {
    q: 'Can I download a pack again later?',
    a: 'Yes. Everything you buy stays in your library. Each download uses a fresh, short-lived link, so you can come back any time from any device.',
  },
  {
    q: 'Do I need a password?',
    a: 'No. Sign in with a link sent to your email, or with Google. We never store a password for you.',
  },
] as const

const SPEC = [
  { term: 'You paste', detail: 'Three captions you liked' },
  { term: 'You get', detail: 'Ten new captions, hooks ranked' },
  { term: 'Time', detail: 'About two minutes' },
] as const

function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="page-x grid gap-12 pt-14 pb-16 sm:pt-20 lg:grid-cols-[1.35fr_1fr] lg:items-end lg:gap-16 lg:pt-28 lg:pb-24"
    >
      <div>
        <p className="eyebrow flex items-center gap-3">
          <span aria-hidden="true" className="h-px w-8 bg-ink" />
          The prompt shop for people who ship
        </p>
        <h1
          id="hero-title"
          className="mt-6 text-display font-semibold text-balance"
        >
          Prompts that{' '}
          <span className="font-serif font-normal tracking-[-0.02em] italic">
            pull their weight.
          </span>
        </h1>
        <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted text-pretty sm:text-xl">
          Tested AI prompts and prompt packs for creators and small businesses.
          Pay once, then copy or download them from your library whenever you
          need them.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <ButtonLink
            to="/browse"
            size="lg"
            icon={<ArrowRight aria-hidden="true" className="size-5" />}
            className="flex-row-reverse"
          >
            Browse the shop
          </ButtonLink>
          <ButtonLink to="/#how-it-works" variant="ghost" size="lg">
            How it works
          </ButtonLink>
        </div>
      </div>

      <figure
        aria-label="Example listing"
        className="relative rotate-[1.25deg] rounded-card border border-ink bg-paper-raised p-6 shadow-[8px_8px_0_0_var(--color-ink)] motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:rotate-0 sm:p-7"
      >
        <div className="flex items-center justify-between">
          <span className="eyebrow">Spec sheet</span>
          <span className="rounded-full bg-volt px-2.5 py-1 text-xs font-semibold">
            Prompt
          </span>
        </div>
        <p className="mt-8 text-title font-semibold">Scroll-Stopping Captions</p>
        <dl className="mt-6 divide-y divide-rule border-y border-rule text-sm">
          {SPEC.map((row) => (
            <div key={row.term} className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted">{row.term}</dt>
              <dd className="text-right font-medium">{row.detail}</dd>
            </div>
          ))}
        </dl>
        <figcaption className="mt-6 font-mono text-[0.8125rem] leading-relaxed text-muted">
          “Study the three captions below and describe the voice in five
          adjectives. Then…”
        </figcaption>
      </figure>
    </section>
  )
}

function Marquee() {
  const words = CATEGORIES.map((c) => c.label)
  const run = (copy: string) => (
    <ul className="flex shrink-0 items-center" key={copy}>
      {words.map((w) => (
        <li
          key={`${copy}-${w}`}
          className="flex items-center gap-8 pr-8 text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          {w}
          <span className="font-serif text-3xl font-normal italic sm:text-4xl">
            /
          </span>
        </li>
      ))}
    </ul>
  )
  return (
    <div
      aria-hidden="true"
      className="overflow-hidden border-y border-ink bg-volt py-4 text-ink"
    >
      <div className="flex w-max animate-marquee motion-reduce:animate-none">
        {run('a')}
        {run('b')}
      </div>
    </div>
  )
}

function Categories() {
  return (
    <section
      aria-labelledby="categories-title"
      className="page-x pt-20 sm:pt-28"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="categories-title" className="text-headline font-semibold">
          Shop by{' '}
          <span className="font-serif font-normal italic">the job</span>
        </h2>
        <Link
          to="/browse"
          className="inline-flex items-center gap-1.5 text-[0.9375rem] font-medium underline-offset-4 hover:underline"
        >
          See everything <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <ul className="mt-10 grid border-t border-l border-rule sm:grid-cols-2 lg:grid-cols-3">
        {CATEGORIES.map((c, i) => (
          <li key={c.id} className="border-r border-b border-rule">
            <Link
              to={`/browse?category=${c.id}`}
              className="group flex h-full flex-col p-6 transition-colors duration-200 hover:bg-ink hover:text-paper focus-visible:outline-offset-[-2px] sm:p-8"
            >
              <span className="font-mono text-xs text-muted transition-colors group-hover:text-paper/70">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="mt-8 flex items-center justify-between gap-3 text-3xl font-semibold tracking-tight">
                {c.label}
                <ArrowRight
                  aria-hidden="true"
                  className="size-6 -translate-x-2 opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100"
                />
              </span>
              <span className="mt-2 text-muted transition-colors group-hover:text-paper/75">
                {c.blurb}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Featured() {
  const products = useResource('home-featured', (signal) =>
    api.products({}, signal),
  )

  return (
    <section aria-labelledby="featured-title" className="page-x pt-20 sm:pt-28">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Fresh this week</p>
          <h2 id="featured-title" className="mt-3 text-headline font-semibold">
            New on the{' '}
            <span className="font-serif font-normal italic">shelf</span>
          </h2>
        </div>
        <ButtonLink to="/browse" variant="outline">
          Browse all
        </ButtonLink>
      </div>

      <div className="mt-10">
        {products.status === 'loading' || products.status === 'idle' ? (
          <ProductGridSkeleton count={6} />
        ) : products.status === 'error' ? (
          <Notice
            tone="error"
            title="The shelf did not load."
            action={
              <Button size="sm" variant="outline" onClick={products.reload}>
                Try again
              </Button>
            }
          >
            Check your connection, then try again.
          </Notice>
        ) : products.data.length === 0 ? (
          <EmptyState title="The first prompts are on their way.">
            We are testing the opening collection now. Check back soon.
          </EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {products.data.slice(0, 6).map((p) => (
              <li key={p.id}>
                <ProductCard product={p} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="page-x scroll-mt-24 pt-20 sm:pt-28"
    >
      <h2 id="how-title" className="text-headline font-semibold">
        Three steps.{' '}
        <span className="font-serif font-normal italic">No homework.</span>
      </h2>
      <ol className="mt-10 grid gap-px overflow-hidden rounded-card border border-ink bg-ink lg:grid-cols-3">
        {STEPS.map((s) => (
          <li key={s.n} className="flex flex-col bg-paper-raised p-6 sm:p-8">
            <span
              aria-hidden="true"
              className="font-serif text-6xl leading-none italic"
            >
              {s.n}
            </span>
            <h3 className="mt-10 text-xl font-semibold tracking-tight">
              {s.title}
            </h3>
            <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Faq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="page-x grid scroll-mt-24 gap-10 pt-20 sm:pt-28 lg:grid-cols-[1fr_1.6fr]"
    >
      <div>
        <h2 id="faq-title" className="text-headline font-semibold">
          Good{' '}
          <span className="font-serif font-normal italic">questions</span>
        </h2>
        <p className="mt-4 max-w-sm text-muted">
          The short answers. If something is still unclear, the product page
          says exactly what you get.
        </p>
      </div>
      <div className="border-t border-ink">
        {FAQ.map((item) => (
          <details key={item.q} className="group border-b border-rule">
            <summary className="flex items-center justify-between gap-6 py-5 text-lg font-medium tracking-tight sm:text-xl">
              {item.q}
              <Plus
                aria-hidden="true"
                className="size-5 shrink-0 transition-transform duration-200 group-open:rotate-45"
              />
            </summary>
            <p className="max-w-2xl pb-6 leading-relaxed text-muted">
              {item.a}
            </p>
          </details>
        ))}
      </div>
    </section>
  )
}

function ClosingCta() {
  return (
    <section aria-labelledby="cta-title" className="page-x pt-20 sm:pt-28">
      <div className="flex flex-col items-start gap-8 rounded-card bg-volt p-8 sm:p-12 lg:flex-row lg:items-end lg:justify-between lg:p-16">
        <h2
          id="cta-title"
          className="max-w-3xl text-headline font-semibold text-balance"
        >
          Stop rewriting the same prompt{' '}
          <span className="font-serif font-normal italic">every Monday.</span>
        </h2>
        <ButtonLink
          to="/browse"
          size="lg"
          icon={<ArrowRight aria-hidden="true" className="size-5" />}
          className="flex-row-reverse"
        >
          Find yours
        </ButtonLink>
      </div>
    </section>
  )
}

export function HomePage() {
  useDocumentTitle(null)
  return (
    <>
      <Hero />
      <Marquee />
      <Categories />
      <Featured />
      <HowItWorks />
      <Faq />
      <ClosingCta />
    </>
  )
}
