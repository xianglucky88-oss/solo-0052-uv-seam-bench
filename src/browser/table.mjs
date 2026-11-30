import {make} from './nodes.mjs';
import {flags} from './flags.mjs';
export function drawTable(target, audit, selected, select, state) {
  target.replaceChildren(...audit.faces.map(face => {
    const row = make('tr');
    const cell = make('td');
    const control = make('button', `面 ${face.id}`);
    control.type = 'button';
    control.className = 'cell-button';
    control.dataset.face = face.id;
    control.setAttribute('aria-pressed', String(selected === face.id));
    control.addEventListener('click', () => { select(face.id); target.querySelector(`[data-face="${face.id}"]`)?.focus(); });
    cell.append(control);
    const printable = make('td');
    if (state) {
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.dataset.printable = face.id;
      box.checked = state.printable.has(face.id);
      box.setAttribute('aria-label', `选定面 ${face.id} 为可印面`);
      box.addEventListener('change', () => { if (box.checked) state.printable.add(face.id); else state.printable.delete(face.id); });
      printable.append(box);
    }
    row.append(printable, cell, ...[face.island,flags(face),face.density?.toFixed(3) ?? '—',audit.raster.hits[face.id-1]].map(value => make('td', value)));
    return row;
  }));
}
