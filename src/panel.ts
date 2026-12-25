import './panel.css';
import {
  MARKER_X,
  PHASE_MAX,
  PHASE_MIN,
  TARGET_HEIGHT,
  combinedWave,
  heightDifference,
  isSolved,
  markerHeight,
  normalizePhase,
} from './waves';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GRAPH_W = 320;
const GRAPH_H = 160;
const PAD_X = 8;
const PAD_Y = 12;
const SAMPLES = 128;
const WAVE_SECONDS_PER_CYCLE = 4;

function graphX(t: number): number {
  return PAD_X + (t / (Math.PI * 2)) * (GRAPH_W - PAD_X * 2);
}

function graphY(y: number): number {
  const clamped = Math.max(-1, Math.min(1, y));
  return PAD_Y + ((1 - clamped) / 2) * (GRAPH_H - PAD_Y * 2);
}

function wavePath(phase: number): string {
  const points: string[] = [];
  for (let i = 0; i <= SAMPLES; i += 1) {
    const t = (i / SAMPLES) * Math.PI * 2;
    points.push(`${i === 0 ? 'M' : 'L'}${graphX(t).toFixed(2)} ${graphY(combinedWave(phase, t)).toFixed(2)}`);
  }
  return points.join(' ');
}

function formatHeight(value: number): string {
  return value.toFixed(4);
}

export function openPanel(
  initial: number,
  onCheck: (phase: number, success: boolean) => void,
  onClose: () => void,
): void {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  let phase = normalizePhase(initial);
  let frozen = false;
  let elapsed = 0;
  let lastFrame = 0;
  let frameId = 0;
  let closed = false;

  const dialog = document.createElement('dialog');
  dialog.className = 'mesin-pasang';
  dialog.setAttribute('aria-labelledby', 'mesin-pasang-title');
  dialog.setAttribute('aria-describedby', 'mesin-pasang-desc');

  const body = document.createElement('div');
  body.className = 'mesin-pasang__body';

  const title = document.createElement('h2');
  title.id = 'mesin-pasang-title';
  title.className = 'mesin-pasang__title';
  title.textContent = 'Mesin Pasang';

  const subtitle = document.createElement('p');
  subtitle.id = 'mesin-pasang-desc';
  subtitle.className = 'mesin-pasang__subtitle';
  subtitle.textContent =
    'Atur beda fase dua gelombang sampai tinggi air di penanda tepat di garis sasaran.';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'mesin-pasang__graph');
  svg.setAttribute('viewBox', `0 0 ${GRAPH_W} ${GRAPH_H}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Penampang air: jumlah dua gelombang sinus, penanda tinggi, dan garis sasaran.');

  const upperBound = document.createElementNS(SVG_NS, 'line');
  upperBound.setAttribute('class', 'mesin-pasang__bound');
  upperBound.setAttribute('x1', String(PAD_X));
  upperBound.setAttribute('x2', String(GRAPH_W - PAD_X));
  upperBound.setAttribute('y1', String(graphY(1)));
  upperBound.setAttribute('y2', String(graphY(1)));

  const lowerBound = document.createElementNS(SVG_NS, 'line');
  lowerBound.setAttribute('class', 'mesin-pasang__bound');
  lowerBound.setAttribute('x1', String(PAD_X));
  lowerBound.setAttribute('x2', String(GRAPH_W - PAD_X));
  lowerBound.setAttribute('y1', String(graphY(-1)));
  lowerBound.setAttribute('y2', String(graphY(-1)));

  const targetLine = document.createElementNS(SVG_NS, 'line');
  targetLine.setAttribute('class', 'mesin-pasang__target');
  targetLine.setAttribute('x1', String(PAD_X));
  targetLine.setAttribute('x2', String(GRAPH_W - PAD_X));
  targetLine.setAttribute('y1', String(graphY(TARGET_HEIGHT)));
  targetLine.setAttribute('y2', String(graphY(TARGET_HEIGHT)));

  const wave = document.createElementNS(SVG_NS, 'path');
  wave.setAttribute('class', 'mesin-pasang__wave');

  const flowDot = document.createElementNS(SVG_NS, 'circle');
  flowDot.setAttribute('class', 'mesin-pasang__flow');
  flowDot.setAttribute('r', '3');
  flowDot.setAttribute('aria-hidden', 'true');

  const markerLine = document.createElementNS(SVG_NS, 'line');
  markerLine.setAttribute('class', 'mesin-pasang__marker');
  const markerX = graphX(MARKER_X);
  markerLine.setAttribute('x1', String(markerX));
  markerLine.setAttribute('x2', String(markerX));
  markerLine.setAttribute('y1', String(PAD_Y));
  markerLine.setAttribute('y2', String(GRAPH_H - PAD_Y));

  const markerDot = document.createElementNS(SVG_NS, 'circle');
  markerDot.setAttribute('class', 'mesin-pasang__dot');
  markerDot.setAttribute('r', '5');
  markerDot.setAttribute('cx', String(markerX));

  svg.append(upperBound, lowerBound, targetLine, wave, flowDot, markerLine, markerDot);

  const readout = document.createElement('dl');
  readout.className = 'mesin-pasang__readout';

  const heightItem = document.createElement('div');
  heightItem.className = 'mesin-pasang__readout-item';
  const heightTerm = document.createElement('dt');
  heightTerm.textContent = 'Tinggi di penanda';
  const heightValue = document.createElement('dd');
  heightItem.append(heightTerm, heightValue);

  const diffItem = document.createElement('div');
  diffItem.className = 'mesin-pasang__readout-item';
  const diffTerm = document.createElement('dt');
  diffTerm.textContent = 'Selisih terhadap sasaran';
  const diffValue = document.createElement('dd');
  diffItem.append(diffTerm, diffValue);

  readout.append(heightItem, diffItem);

  const control = document.createElement('div');
  control.className = 'mesin-pasang__control';

  const controlLabel = document.createElement('label');
  controlLabel.setAttribute('for', 'mesin-pasang-phase');
  const controlText = document.createElement('span');
  controlText.textContent = 'Beda fase';
  const controlOutput = document.createElement('output');
  controlOutput.setAttribute('for', 'mesin-pasang-phase');
  controlLabel.append(controlText, controlOutput);

  const slider = document.createElement('input');
  slider.id = 'mesin-pasang-phase';
  slider.type = 'range';
  slider.min = String(PHASE_MIN);
  slider.max = String(PHASE_MAX);
  slider.step = '1';
  slider.value = String(phase);

  control.append(controlLabel, slider);

  const status = document.createElement('p');
  status.className = 'mesin-pasang__status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');

  const actions = document.createElement('div');
  actions.className = 'mesin-pasang__actions';

  const freezeButton = document.createElement('button');
  freezeButton.type = 'button';
  freezeButton.setAttribute('aria-pressed', 'false');

  const checkButton = document.createElement('button');
  checkButton.type = 'button';
  checkButton.dataset.primary = '';
  checkButton.textContent = 'Periksa';

  const retryButton = document.createElement('button');
  retryButton.type = 'button';
  retryButton.textContent = 'Coba lagi';

  const backButton = document.createElement('button');
  backButton.type = 'button';
  backButton.textContent = 'Kembali';

  actions.append(freezeButton, checkButton, retryButton, backButton);
  body.append(title, subtitle, svg, readout, control, status, actions);
  dialog.append(body);
  document.body.append(dialog);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function sync(): void {
    const height = markerHeight(phase);
    const difference = heightDifference(phase);
    const solved = isSolved(phase);
    const heightText = formatHeight(height);
    const differenceText = formatHeight(difference);

    controlOutput.textContent = `${phase}°`;
    slider.value = String(phase);
    slider.setAttribute('aria-valuetext', `${phase} derajat`);
    wave.setAttribute('d', wavePath(phase));
    markerDot.setAttribute('cy', String(graphY(height)));
    heightValue.textContent = heightText;
    diffValue.textContent = differenceText;
    svg.setAttribute(
      'aria-label',
      `Penampang air pada beda fase ${phase} derajat. Tinggi di penanda ${heightText}, selisih terhadap garis sasaran ${differenceText}. ${solved ? 'Penanda tepat di garis sasaran.' : 'Penanda belum tepat di garis sasaran.'}`,
    );
    updateFlow();
  }

  function updateFlow(): void {
    const t = (elapsed / WAVE_SECONDS_PER_CYCLE) * Math.PI * 2;
    flowDot.setAttribute('cx', graphX(t).toFixed(2));
    flowDot.setAttribute('cy', graphY(combinedWave(phase, t)).toFixed(2));
  }

  function tick(now: number): void {
    if (closed) return;
    if (frozen || reducedMotion.matches) {
      lastFrame = 0;
      return;
    }
    if (lastFrame !== 0) {
      const delta = Math.min((now - lastFrame) / 1000, 0.1);
      elapsed = (elapsed + delta) % WAVE_SECONDS_PER_CYCLE;
    }
    lastFrame = now;
    updateFlow();
    frameId = window.requestAnimationFrame(tick);
  }

  function startAnimation(): void {
    window.cancelAnimationFrame(frameId);
    frameId = 0;
    lastFrame = 0;
    if (!frozen && !reducedMotion.matches) {
      frameId = window.requestAnimationFrame(tick);
    } else {
      updateFlow();
    }
  }

  function setFrozen(next: boolean): void {
    frozen = next;
    freezeButton.textContent = frozen ? 'Lanjutkan' : 'Bekukan';
    freezeButton.setAttribute('aria-pressed', String(frozen));
    startAnimation();
  }

  function setStatus(message: string, state: '' | 'success' | 'retry'): void {
    status.textContent = message;
    if (state === '') {
      delete status.dataset.state;
    } else {
      status.dataset.state = state;
    }
  }

  function close(): void {
    if (closed) return;
    closed = true;
    window.cancelAnimationFrame(frameId);
    window.removeEventListener('keydown', onKeyDown);
    reducedMotion.removeEventListener('change', onMotionChange);
    if (dialog.open) dialog.close();
    dialog.remove();
    if (opener && opener.isConnected) opener.focus();
    onClose();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }

  function onMotionChange(): void {
    startAnimation();
  }

  function onInput(): void {
    phase = normalizePhase(Number(slider.value));
    sync();
    if (status.textContent) setStatus('', '');
  }

  function onCheckClick(): void {
    phase = normalizePhase(phase);
    const success = isSolved(phase);
    sync();
    if (success) {
      setStatus('Berhasil! Air di penanda tepat di garis sasaran.', 'success');
    } else {
      setStatus('Belum tepat. Geser beda fase lalu periksa lagi.', 'retry');
    }
    onCheck(phase, success);
  }

  function onRetryClick(): void {
    phase = PHASE_MIN;
    sync();
    setStatus('', '');
    slider.focus();
  }

  function onFreezeClick(): void {
    setFrozen(!frozen);
  }

  slider.addEventListener('input', onInput);
  freezeButton.addEventListener('click', onFreezeClick);
  checkButton.addEventListener('click', onCheckClick);
  retryButton.addEventListener('click', onRetryClick);
  backButton.addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  window.addEventListener('keydown', onKeyDown);
  reducedMotion.addEventListener('change', onMotionChange);

  sync();
  setFrozen(false);
  dialog.showModal();
  slider.focus();
}
