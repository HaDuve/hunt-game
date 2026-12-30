/** Browser: a new tab. A controller's button doesn't count as a touch, so the browser may refuse the tab: then the page
 *  opens here (runs are saved, and this is only used on the title). */
export function openLink(url: string) {
  const tab = window.open(url, '_blank');
  if (tab) tab.opener = null; else window.location.assign(url);
}
