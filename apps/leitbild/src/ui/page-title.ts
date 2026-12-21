// Browser tab titles for the scene page (plan v2 §13 H3): the brand is
// "Leitbild.ai" in marks and titles; prose keeps "Leitbild".

export const BRAND_TITLE = 'Leitbild.ai'

/** "<subject> · Leitbild.ai", or the brand alone while nothing is known yet. */
export const pageTitle = (subject?: string | null): string => {
  const text = subject?.trim()
  return text ? `${text} · ${BRAND_TITLE}` : BRAND_TITLE
}

/** "(3) PWR 4-loop · Leitbild.ai": unread direct messages lead the tab title, so a hidden tab shows them. */
export const withUnreadCount = (title: string, unread: number): string => unread > 0 ? `(${unread}) ${title}` : title
