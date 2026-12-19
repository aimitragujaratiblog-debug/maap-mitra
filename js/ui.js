// Dialog (પોપ-અપ) અને toast (નાનો સંદેશ)
// AR ચાલુ હોય ત્યારે ફક્ત overlay જ દેખાય છે, એટલે બધું overlay ની અંદર મૂકવું પડે.
let overlayRoot = null;
export function setOverlayRoot(el) { overlayRoot = el; }
const root = () => overlayRoot || document.body;

export function toast(msg, ms = 2200) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root().appendChild(el);
  setTimeout(() => el.remove(), ms);
}

export function openDialog({ title, body, actions = [] }) {
  const back = document.createElement('div');
  back.className = 'dlg-back';
  const dlg = document.createElement('div');
  dlg.className = 'dlg';
  dlg.setAttribute('role', 'dialog');
  if (title) {
    const h = document.createElement('h3');
    h.textContent = title;
    dlg.appendChild(h);
  }
  if (typeof body === 'string') dlg.insertAdjacentHTML('beforeend', body);
  else if (body) dlg.appendChild(body);
  const close = () => back.remove();
  if (actions.length) {
    const row = document.createElement('div');
    row.className = 'dlg-actions';
    for (const a of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + (a.cls || '');
      b.textContent = a.label;
      b.addEventListener('click', async () => {
        const r = a.onClick ? await a.onClick(dlg) : undefined;
        if (r !== false) close();
      });
      row.appendChild(b);
    }
    dlg.appendChild(row);
  }
  back.addEventListener('click', e => { if (e.target === back) close(); });
  back.appendChild(dlg);
  root().appendChild(back);
  return { el: dlg, close };
}

export function closeAllDialogs() {
  document.querySelectorAll('.dlg-back').forEach(d => d.remove());
}

export function confirmDialog(msg, okLabel, cancelLabel) {
  return new Promise(resolve => {
    const p = document.createElement('p');
    p.textContent = msg;
    openDialog({
      body: p,
      actions: [
        { label: cancelLabel, onClick: () => resolve(false) },
        { label: okLabel, cls: 'danger', onClick: () => resolve(true) }
      ]
    });
  });
}
