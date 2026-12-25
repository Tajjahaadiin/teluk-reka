import { createLab } from './lab';
import {
  ANGLE_STEP, INCOMING, RECEIVER_RADIUS, TARGET, normalizeAngle, receivers, reflect,
} from './reflection';

function diagram(angle: number, { direction, hit }: ReturnType<typeof reflect>) {
  const ticks = Array.from({ length: 24 }, (_, i) =>
    `<path transform="rotate(${i * ANGLE_STEP})" d="M62 0h${i % 2 ? 3 : 7}"/>`).join('');
  const lights = receivers.map(({ x, y, id }) => `
    <g transform="translate(${x} ${y})">
      ${id === TARGET ? `
        <circle r="21" fill="none" stroke="#ffd56e" stroke-width="2" stroke-dasharray="4 3"/>
        <text x="-29" y="5" fill="#ffe6a4" text-anchor="end" font-size="15">Sasaran</text>` : ''}
      <circle r="${RECEIVER_RADIUS}" stroke="#fff7df" stroke-width="2" fill="${hit?.id === id ? '#ffce60' : '#074651'}"/>
      <text y="6" font-size="18" fill="${hit?.id === id ? '#073b43' : '#fff7df'}">${id}</text>
      ${hit?.id === id ? '<path d="M-5 -23l5 4 7 -8" fill="none" stroke="#fff7df" stroke-width="3"/>' : ''}
    </g>`).join('');
  return `
    <g fill="none" stroke="#8bdad4" opacity=".48">
      <circle r="60"/><circle r="40" stroke-dasharray="2 4"/>
      <path d="M-180 0H180M0 -115V95" stroke-dasharray="4 5"/>
      <g stroke-width="2">${ticks}</g>
    </g>
    <g transform="rotate(${-INCOMING})">
      <path d="M-140 0H0" stroke="#ffbc41" stroke-width="9" opacity=".23"/>
      <path d="M-140 0H0" stroke="#ffc353" stroke-width="3"/>
      <path d="M-96 -6l12 6 -12 6z" fill="#ffc353"/>
      <rect x="-158" y="-11" width="29" height="22" rx="6" fill="#ffbd9c" stroke="#073b43" stroke-width="3"/>
      <path d="M-149 -8V8M-143 -8V8" stroke="#aa5431" stroke-width="2"/>
      <rect x="-135" y="-13" width="8" height="26" rx="3" fill="#fff3c7"/>
    </g>
    <g transform="rotate(${-direction})" fill="#fff7b3">
      <path d="M0 0H${hit ? 96 : 220}" stroke="#fff495" stroke-width="11" opacity=".24"/>
      <path d="M0 0H${hit ? 96 : 220}" stroke="#fff7b3" stroke-width="3"/>
      <path d="M43 -6l12 6 -12 6z"/>
    </g>
    <g transform="rotate(${-angle})">
      <rect x="-27" y="-5" width="54" height="10" rx="5" fill="#7cd9e2" stroke="#063f49" stroke-width="2"/>
      <path d="M-22 -2H22" stroke="white" stroke-width="2"/>
      <circle r="5" fill="#073b43" stroke="white" stroke-width="2"/>
    </g>
    ${lights}`;
}

export function openSignal(
  initial: number = 0,
  onCheck: (angle: number, success: boolean) => void,
  onClose: () => void,
): void {
  let angle = normalizeAngle(initial);
  const { dialog, svg, readout, feedback, show } = createLab(
    'B', 'Menara Sinyal',
    `Putar cermin sampai cahaya mengenai penerima ${TARGET}. Setiap putaran 15° menggeser arah pantul 30°.`,
    `<div class="lab-dial" role="group" aria-label="Putar cermin">
      <button type="button" aria-label="Kurangi sudut cermin 15 derajat">−15°</button>
      <div>Cermin <strong></strong></div>
      <button type="button" autofocus aria-label="Tambah sudut cermin 15 derajat">+15°</button>
    </div>`, onClose,
  );
  svg.setAttribute('viewBox', '-180 -115 360 210');
  const [minus, plus] = dialog.querySelectorAll<HTMLButtonElement>('.lab-dial button');
  const value = dialog.querySelector('.lab-dial strong')!;

  function render() {
    const result = reflect(angle);
    const { direction, hit } = result;
    const destination = hit ? `Penerima ${hit.id}` : 'Meleset';
    value.textContent = `${angle}°`;
    svg.innerHTML = diagram(angle, result);
    svg.setAttribute('aria-label', `Tampak atas. Sinar datang dari kiri bawah. Penerima 1 di kiri atas, 2 di kanan atas, 3 di kanan. Cermin ${angle}°, pantulan ${direction}°. ${destination}.`);
    readout.innerHTML = `
      <div><dt>Arah pantul</dt><dd>${direction}°</dd></div>
      <div><dt>Jalur cahaya</dt><dd>${destination}</dd></div>`;
    feedback(`Cermin ${angle}° → ${direction}°. ${hit ? `Penerima ${hit.id} aktif.` : 'Sinar meleset.'}`);
  }

  function rotate(step: number) {
    // A two-sided mirror repeats after half a turn.
    angle = (angle + step + 180) % 180;
    render();
  }
  minus.onclick = () => rotate(-ANGLE_STEP);
  plus.onclick = () => rotate(ANGLE_STEP);
  render();
  show(() => plus.focus(), () => {
    const { success, hit } = reflect(angle);
    if (success) feedback(`Berhasil! Penerima ${TARGET} aktif pada sudut cermin ${angle}°.`, 'success');
    else if (hit) feedback(`Penerima ${hit.id} aktif. Arahkan sinar ke penerima ${TARGET}.`, 'retry');
    else feedback('Sinar meleset. Putar cermin, lalu periksa lagi.', 'retry');
    onCheck(angle, success);
  }, () => {
    angle = 0;
    render();
  });
}
