import { useEffect } from 'react'

const SITE = 'promptGampang'

/** Sets the tab title for the current page; pass null to keep the site name. */
export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    document.title = title
      ? `${title} · ${SITE}`
      : `${SITE}: AI prompts that pull their weight`
  }, [title])
}
