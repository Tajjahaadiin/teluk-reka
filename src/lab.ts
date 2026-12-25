import './lab.css';

export function createLab(
  station: 'B' | 'C', title: string, instruction: string, controls: string, onClose: () => void,
) {
  const opener = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.className = 'reka-lab';
  dialog.dataset.station = station;
  dialog.setAttribute('aria-labelledby', `lab-${station}-title`);
  dialog.setAttribute('aria-describedby', `lab-${station}-task`);
  dialog.innerHTML = `
    <div class="lab-body">
      <h2 id="lab-${station}-title"><span>${station}</span>${title}</h2>
      <p id="lab-${station}-task">${instruction}</p>
      <div class="lab-display">
        <svg role="img"></svg>
        <dl></dl>
      </div>
      ${controls}
      <p class="lab-status" role="status" aria-atomic="true"></p>
      <div class="lab-actions">
        <button type="button" data-check>Periksa</button>
        <button type="button" data-retry>Coba lagi</button>
        <button type="button" data-back>Kembali</button>
      </div>
    </div>`;
  const svg = dialog.querySelector('svg')!;
  const readout = dialog.querySelector('dl')!;
  const status = dialog.querySelector<HTMLElement>('.lab-status')!;

  function feedback(message: string, state: 'success' | 'retry' | '' = '') {
    status.dataset.state = state;
    status.textContent = message;
  }

  function show(focus: () => void, check: () => void, retry: () => void) {
    dialog.querySelector('[data-check]')!.addEventListener('click', check);
    dialog.querySelector('[data-retry]')!.addEventListener('click', () => {
      retry();
      focus();
    });
    // The native close event is queued. Release the station before the next keystroke.
    function close() {
      if (!dialog.isConnected) return;
      if (dialog.open) dialog.close();
      dialog.remove();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      onClose();
    }
    dialog.querySelector('[data-back]')!.addEventListener('click', close);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      close();
    });
    dialog.addEventListener('close', close, { once: true });
    document.body.append(dialog);
    dialog.showModal();
    focus();
  }

  return { dialog, svg, readout, feedback, show };
}
