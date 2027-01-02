// The small line drawings of the pages, one path each on a square of 24, and their names.
export const paths = {
  logo: 'M3 6.5 12 2l9 4.5-9 4.6z M3 11.3l9 4.6 9-4.6 M3 16.2l9 4.6 9-4.6',
  room: 'M3 3h18v18h-7m-5 0H3V3m6 18v-5a5 5 0 0 1 5 5',
  station: 'M3 4h12v8H3z M9 12v4m-5 0h10m4-7v6h3v4h-7v-4h4m-2 4v2m4-2v2',
  display: 'M2.5 4.5h19v12h-19z M12 16.5v4m-5 0h10',
  desk: 'M2 11h20v2H2z M4 13v7m16-7v7 M7 4h10v5H7z',
  layers: 'm3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  measure: 'm3 15 12-12 6 6L9 21z M12 6l3 3m-6 0 2 2m-5 1 3 3',
  pop: 'M13 3h8v8m0-8L10 14M9 5H4v15h15v-5',
  link: 'M9.5 14.5l5-5 M11 6.5l2-2a4.6 4.6 0 0 1 6.5 6.5l-2 2 M13 17.5l-2 2a4.6 4.6 0 0 1-6.5-6.5l2-2',
  ticks: 'm3 5.5 1.5 1.5 3-3 M3 12l1.5 1.5 3-3 M3 18.5 4.5 20l3-3 M11 6h10 M11 12.5h10 M11 19h10', plus: 'M12 5v14 M5 12h14', minus: 'M5 12h14', levers: 'M12 3.5a2.5 2.5 0 1 1 0 5a2.5 2.5 0 1 1 0-5 M12 8.5V15 M8 12.5H5V20h14v-7.5h-3', chevron: 'm7 10 5 5 5-5', next: 'm9 6 6 6-6 6',
  collapse: 'M3 4h18v16H3z M9 4v16m8-11-3 3 3 3', expand: 'M3 4h18v16H3z M9 4v16m4-11 3 3-3 3',
  undo: 'M9 4 3 10l6 6 M4 10h10a6 6 0 0 1 6 6v3',
  plan: 'M3 3h18v18h-8m-5 0H3V3m8 0v7h10', fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  cube: 'm12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5m-9 5v10',
  remove: 'M4 7h16m-13 0 1 14h8l1-14m-8 0V3h6v4', close: 'm6 6 12 12M18 6 6 18',
  folder: 'M3 6h6l2 2h10v12H3z', axis: 'M6 4v14h14m-17-11 3-3 3 3m8 8 3 3-3 3',
  turn: 'M7 8a6 6 0 1 1-1 7M3 8h5V3', person: 'M12 3a3 3 0 1 0 .1 0M5 20v-3c0-5 14-5 14 0v3',
  building: 'M4 21V9l8-5 8 5v12z M4 13h16 M10 21v-4h4v4', cursor: 'm6 3 13 10-7 1-3 6z', furniture: 'M7 12V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v7 M5 10v4h14v-4 M12 14v4 M8 21l4-3 4 3', equipment: 'M4 4h16v16H4z M8 8h2v2H8zm6 0h2v2h-2z M8 14h8 M12 17v3', check: 'm4 12 5 5L20 6',
  // the gear of a settings popup, a palette (colour by status), a chevron pointing left (fold the panel away)
  settings: 'm10 3-.6 2.2-2 .9-2-.8-2 3.4 1.6 1.5v2.7l-1.6 1.5 2 3.4 2-.8 2 .9.6 2.2h4l.6-2.2 2-.9 2 .8 2-3.4-1.6-1.5v-2.7l1.6-1.5-2-3.4-2 .8-2-.9L14 3z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  palette: 'M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.7 0-.9-.8-1.3-.8-2.2 0-1 .8-1.6 1.7-1.6H17a4 4 0 0 0 4-4C21 6.8 17 3 12 3z M7.5 11.5h.01 M9.5 7.5h.01 M14.5 7.5h.01 M17 11h.01', back: 'm15 6-6 6 6 6', workstation: 'M2 9h12v2H2z M4 11v9m8-9v9 M20 6v9h-5 M17.5 15v3.5 M15 21l2.5-2.5L20 21', door: 'M3 21h18m-15 0V3h12v18m-10 0V6l7 2v13m-3-7h.2',
  // a driven machine: a camera with where it looks from in it, to go and to wait; what its levers and switches do, drawn from one boom and one bucket so that they read as one set
  'view-cab': 'M3 8h4l2-3h6l2 3h4v11H3z M7.5 11h9l-1.3 5H8.8z', 'view-around': 'M3 8h4l2-3h6l2 3h4v11H3z M10 13.5h4v3h-4z M7.6 13.8a4.5 4.5 0 0 1 8.3-2.4 M16.3 9.4v2.3H14', 'view-camera': 'M3 8h4l2-3h6l2 3h4v11H3z M12 10a3 3 0 1 0 .01 0', 'play': 'M8 5.5v13l10.5-6.5z', 'pause': 'M8.5 5.5v13M15.5 5.5v13',
  'drive-ahead': 'M3 17v-5h5V7h5v5h5.5l2 3v2M5.5 19.2a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M14.5 19.2a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M14 4h7m-2.5-2.5L21 4l-2.5 2.5', 'drive-back': 'M3 17v-5h5V7h5v5h5.5l2 3v2M5.5 19.2a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M14.5 19.2a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0M10 4H3m2.5-2.5L3 4l2.5 2.5', 'steer-left': 'M17 21v-6a6 6 0 0 0-6-6H5m4-4-4 4 4 4', 'steer-right': 'M7 21v-6a6 6 0 0 1 6-6h6m-4-4 4 4-4 4',
  // a vessel, of any kind: a hull on the water, with the arrows of the two signs above
  'sail-ahead': 'M2.5 12.5H21.7C21.1 15.5 19.7 17.6 17.7 18.6H5.2zM8 12.5V8.4H13.2L15.6 12.5M2 21.9c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0s3.3-1.3 5 0s3.3 1.3 5 0M14 4h7m-2.5-2.5L21 4l-2.5 2.5', 'sail-back': 'M2.5 12.5H21.7C21.1 15.5 19.7 17.6 17.7 18.6H5.2zM8 12.5V8.4H13.2L15.6 12.5M2 21.9c1.7-1.3 3.3-1.3 5 0s3.3 1.3 5 0s3.3-1.3 5 0s3.3 1.3 5 0M10 4H3m2.5-2.5L3 4l2.5 2.5',
  'arms-up': 'M2.1 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0M4.3 10.9L8.7 4.6M8.7 4.6C7.4 7.8 8.2 9.6 10 9.6L15.7 9.6L16.5 8.5M21 21V13M18.7 15.3L21 13L23.3 15.3', 'arms-down': 'M2.1 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0M4.8 12.5L12 15M12 15C10.7 18.2 11.5 20 13.3 20L19 20L19.8 18.9M21 2.5V10.5M18.7 8.2L21 10.5L23.3 8.2', 'bucket-in': 'M7 7C8.5 11.8 11.1 13 13.1 11.3L19.4 6L19.3 4.1M19.5 8.5a7 7 0 0 0-6.6-5.9M12.9 2.6l2.4-1.8M12.9 2.6l2 2', 'bucket-out': 'M6 3.5C1.1 4.6 -.4 7.1 1.1 9.2L5.9 16L7.9 16M9 18.7h.01M7 20.9h.01M9.6 22.7h.01',
  'pose-dig': 'M2.1 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0M4.8 12.5L12 15M12 15C10.7 18.2 11.5 20 13.3 20L19 20L19.8 18.9M1.5 20H12.3M20.4 19.8Q22 15.7 23 14.7', 'pose-carry': 'M2.1 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0M4.9 12.1L12.5 12.6M12.5 12.6C13.5 15.9 15.3 16.8 16.7 15.6L21.1 12L21 10.6M13.3 11.4Q17.7 8 20.6 10.2', 'pose-tip': 'M2.1 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0M4.3 10.9L8.7 4.6M8.7 4.6C5.3 5.4 4.3 7.1 5.3 8.6L8.6 13.2L9.9 13.3M10.5 15.7h.01M8.5 17.9h.01M11.1 19.7h.01',
} as const;
export type Glyph = keyof typeof paths;
/** Whether a name from elsewhere (a simulation's table) is one of the pictures. */
export const isGlyph = (name: string | undefined): name is Glyph => !!name && name in paths;
export function icon(name: Glyph) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'rm-icon'); svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', paths[name]); svg.append(p); return svg;
}
