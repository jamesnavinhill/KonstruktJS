const paths={
  sliders:'M2 5h4m4 0h12M6 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M2 12h12m4 0h4m-8 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M2 19h6m4 0h10M8 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  arrowLeft:'M22 12H2m8-8-8 8 8 8', arrowRight:'M2 12h20m-8-8 8 8-8 8',
  cube:'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10',
  path:'M3 15h5v5H3zM16 4h5v5h-5zM5.5 15C6 3 18 21 18.5 9',
  code:'m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  download:'M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5',
  fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  top:'M2 9l10-6 10 6-10 6zM2 14l10 6 10-6',
  zoom:'M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0zm-2 6 5 5M7 11h8m-4-4v8',
  leaf:'M5 18C-2 5 14 7 20 3c1 10-2 19-13 16M3 22 15 11',
  play:'M6 4v16l13-8z',
  pencil:'m4 15-1 6 6-1L21 8l-5-5zM13 6l5 5',
  delete:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  undo:'M3 10h12a6 6 0 0 1 0 12h-2M8 5l-5 5 5 5',
  reset:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  back:'m15 5-7 7 7 7',next:'m9 5 7 7-7 7',close:'M5 5l14 14M19 5 5 19',
  link:'M10 14 14 10m-5 1 5-6a4 4 0 1 1 6 6l-4 4m-1-2-5 6a4 4 0 1 1-6-6l4-4',
  copy:'M8 8h13v13H8zM15 5V3H3v12h2'
}
export function attachIcons() {
for(const button of document.querySelectorAll('[data-icon]')) {
  const d=paths[button.dataset.icon]
  button.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.55"><path d="'+d+'"/></svg>')
}
}
