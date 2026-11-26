import {make} from './nodes.mjs';
import {flags} from './flags.mjs';
export function drawTable(target, audit, selected, select) {
  target.replaceChildren(...audit.faces.map(face => {
    const row = make('tr');
    const control = make('button', `面 ${face.id}`);
    control.type = 'button';
    control.dataset.face = face.id;
    control.setAttribute('aria-pressed', String(selected === face.id));
    control.addEventListener('click', () => { select(face.id); target.querySelector(`[data-face="${face.id}"]`)?.focus(); });
    const cell = make('td');
    cell.append(control);
    row.append(cell, ...[face.island,flags(face),face.density?.toFixed(3) ?? '—',audit.raster.hits[face.id-1]].map(value => make('td', value)));
    return row;
  }));
}
