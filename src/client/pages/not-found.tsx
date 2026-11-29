import { isRouteErrorResponse, useRouteError } from 'react-router'
import { useDocumentTitle } from '../lib/use-document-title'
import { Button, ButtonLink } from '../ui/button'

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <section
      aria-labelledby="not-found-title"
      className="page-x flex flex-col items-start pt-20 sm:pt-28"
    >
      <p className="font-serif text-[clamp(6rem,4rem+12vw,14rem)] leading-[0.8] italic">
        404
      </p>
      <h1
        id="not-found-title"
        className="mt-8 max-w-2xl text-headline font-semibold text-balance"
      >
        This page wandered off the shelf.
      </h1>
      <p className="mt-5 max-w-lg text-lg text-muted">
        The link may be old, or the address has a typo. The shop is still right
        where you left it.
      </p>
      <div className="mt-9 flex flex-wrap gap-3">
        <ButtonLink to="/browse" size="lg">
          Browse the shop
        </ButtonLink>
        <ButtonLink to="/" variant="ghost" size="lg">
          Go home
        </ButtonLink>
      </div>
    </section>
  )
}

/** Shown in place of a page that threw while rendering or failed to load. */
export function RouteError() {
  const error = useRouteError()
  useDocumentTitle('Something went wrong')

  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />
  }

  // A page bundle missing after a new deploy shows up as a failed import.
  const staleBundle =
    error instanceof Error &&
    /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(
      error.message,
    )

  return (
    <section
      aria-labelledby="route-error-title"
      className="page-x flex flex-col items-start pt-20 sm:pt-28"
    >
      <p className="eyebrow">Error</p>
      <h1
        id="route-error-title"
        className="mt-4 max-w-2xl text-headline font-semibold text-balance"
      >
        {staleBundle
          ? 'The shop was just updated.'
          : 'Something broke on this page.'}
      </h1>
      <p className="mt-5 max-w-lg text-lg text-muted">
        {staleBundle
          ? 'Reload to get the latest version. Nothing you own is affected.'
          : 'It is on us, not you. Reloading usually fixes it. Nothing you own is affected.'}
      </p>
      <div className="mt-9 flex flex-wrap gap-3">
        <Button size="lg" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
        <ButtonLink to="/" variant="ghost" size="lg">
          Go home
        </ButtonLink>
      </div>
    </section>
  )
}
