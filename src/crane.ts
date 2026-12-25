import { createLab } from './lab';
import { balance, normalizeLoad, RIGHT, type Load } from './torque';

const slots = [1, 2, 3, 4, 5];

function choices(name: keyof Load, label: string) {
  return `<div class="lab-slots" role="radiogroup" aria-label="${label} kiri">
    <strong>${label}</strong>
    ${slots.map(n => `<label>
      <input type="radio" name="${name}" value="${n}"><span>${n}</span>
    </label>`).join('')}
  </div>`;
}

function diagram(load: Load, tilt: number) {
  const spacing = 30;
  function arm(side: number, { mass, distance }: Load, color: string) {
    const marks = slots.map(n => `
      <g transform="translate(${side * n * spacing} 0)">
        <text y="-16" font-size="15" paint-order="stroke" stroke="#075c68" stroke-width="4" fill="${distance === n ? color : '#fff6df'}">${n}</text>
        <circle r="${distance === n ? 6 : 3}" fill="${distance === n ? color : '#075c68'}"/>
      </g>`).join('');
    return `${marks}
      <g transform="translate(${side * distance * spacing} 0) rotate(${-tilt})">
        <path d="M0 3V15L-12 26H12L0 15" fill="none" stroke="#fff0ce" stroke-width="2"/>
        <rect x="-17" y="25" width="34" height="31" rx="5" fill="${color}" stroke="#063f49" stroke-width="2"/>
        <path d="M-14 51H14" stroke="#073b43" opacity=".3" stroke-width="3"/>
        <text y="46" font-size="19" fill="#063f49">${mass}</text>
      </g>`;
  }
  return `
    <path d="M-180 0H180" stroke="#a5e8df" stroke-width="2" stroke-dasharray="6 5"/>
    <path d="M-180 93H180M-170 100h65m12 0h35m108 0h54m12 0h33" stroke="#78c9c2" opacity=".55"/>
    <path d="M-21 86L-5 0H5L21 86Z" stroke="#073b43" stroke-width="3" fill="#6db9b5"/>
    <path d="M-14 77L9 56L-7 39L5 25M14 77L-9 56L7 39L-5 25" fill="none" stroke="#075c68" stroke-width="3"/>
    <rect x="-41" y="83" width="82" height="12" rx="5" fill="#ffe3ac"/>
    <g transform="rotate(${tilt})">
      <rect x="-164" y="-8" width="328" height="16" rx="7" fill="#fff0ce" stroke="#073b43" stroke-width="3"/>
      ${arm(-1, load, '#ffd15d')}
      ${arm(1, RIGHT, '#98e1de')}
      <circle r="11" fill="#ffc05e" stroke="#063f49" stroke-width="3"/>
      <circle r="4" fill="#063f49"/>
    </g>`;
}

export function openCrane(
  initial: Load = { mass: 1, distance: 1 },
  onCheck: (value: Load, success: boolean) => void,
  onClose: () => void,
): void {
  let load = normalizeLoad(initial);
  const { dialog, svg, readout, feedback, show } = createLab(
    'C', 'Derek Muatan',
    'Atur beban kiri agar momen sama, tetapi jarak berbeda. Momen = massa × jarak.',
    choices('mass', 'Massa') + choices('distance', 'Jarak'), onClose,
  );
  svg.setAttribute('viewBox', '-180 -78 360 188');
  const inputs = dialog.querySelectorAll<HTMLInputElement>('input');

  function render() {
    const { left, right, difference, tilt } = balance(load);
    const state = difference === 0 ? 'Seimbang' : `Miring ke ${difference > 0 ? 'kanan' : 'kiri'}`;
    for (const input of inputs) input.checked = load[input.name as keyof Load] === Number(input.value);
    svg.innerHTML = diagram(load, tilt);
    svg.setAttribute('aria-label', `Derek. Kiri: massa ${load.mass}, jarak ${load.distance}. Kanan tetap: massa ${RIGHT.mass}, jarak ${RIGHT.distance}. ${state}.`);
    readout.innerHTML = `
      <div><dt>Momen kiri</dt><dd>${load.mass} × ${load.distance} = ${left}</dd></div>
      <div><dt>Momen kanan · tetap</dt><dd>${RIGHT.mass} × ${RIGHT.distance} = ${right}</dd></div>`;
    if (difference === 0 && load.distance === RIGHT.distance) feedback('Seimbang, tetapi jarak kedua beban masih sama.');
    else feedback(`${state}. Selisih momen: ${Math.abs(difference)}.`);
  }

  for (const input of inputs) {
    input.onchange = () => {
      load = { ...load, [input.name]: Number(input.value) };
      render();
    };
  }
  render();
  show(() => dialog.querySelector<HTMLInputElement>('input:checked')!.focus(), () => {
    const { difference, success } = balance(load);
    if (success) feedback('Berhasil! Kedua momen sama dengan jarak berbeda.', 'success');
    else if (!difference) feedback('Seimbang, tetapi jarak harus berbeda. Coba slot lain.', 'retry');
    else feedback(`Momen kiri ${difference > 0 ? 'kurang' : 'lebih'} ${Math.abs(difference)}. Ubah massa atau jarak.`, 'retry');
    onCheck({ ...load }, success);
  }, () => {
    load = { mass: 1, distance: 1 };
    render();
  });
}
