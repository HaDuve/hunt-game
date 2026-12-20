declare module 'react-dom/server' {
  export function renderToStaticMarkup(el: import('react').ReactElement): string;
}
