// The heading row and each document row are grids of their own, so they only
// line up if every column has a width that doesn't depend on its content. The
// last one holds the buttons and is the reason: sized `auto`, a row with an
// extra button squeezed its neighbours and the headings drifted.
export const LIST_COLUMNS = 'minmax(0, 2fr) minmax(0, 1.5fr) minmax(0, 1.15fr) minmax(0, 1.15fr) 84px 332px'
