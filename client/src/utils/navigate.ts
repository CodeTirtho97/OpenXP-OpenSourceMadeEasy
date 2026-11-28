/** Full-page navigation (e.g. to the server's OAuth start). Its own module so tests can stub it. */
export const goTo = (url: string) => window.location.assign(url)
