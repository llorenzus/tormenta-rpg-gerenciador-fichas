import { StorageAssincronoLeve } from '../services/sessaoAtivaManager';

export const STORAGE_KEY_SOM_DADOS_ATIVO = '@tormenta_rpg:som_dados_ativo';

export async function carregarPreferenciaSomDados(
  storage?: StorageAssincronoLeve
): Promise<boolean> {
  if (!storage) return true;
  try {
    const raw = await storage.getItem(STORAGE_KEY_SOM_DADOS_ATIVO);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export async function salvarPreferenciaSomDados(
  ativo: boolean,
  storage?: StorageAssincronoLeve
): Promise<void> {
  if (!storage) return;
  try {
    await storage.setItem(STORAGE_KEY_SOM_DADOS_ATIVO, ativo ? 'true' : 'false');
  } catch {
    // Falha silenciosa em armazenamento local
  }
}

let audioContextSingleton: AudioContext | null = null;
let noiseBufferSingleton: AudioBuffer | null = null;

function obterAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxCtor) return null;

  try {
    if (!audioContextSingleton || audioContextSingleton.state === 'closed') {
      audioContextSingleton = new AudioCtxCtor();
      noiseBufferSingleton = null;
    }
    if (audioContextSingleton.state === 'suspended') {
      audioContextSingleton.resume().catch(() => {});
    }
    return audioContextSingleton;
  } catch {
    return null;
  }
}

function obterBufferRuido(ctx: AudioContext): AudioBuffer {
  if (noiseBufferSingleton && noiseBufferSingleton.sampleRate === ctx.sampleRate) {
    return noiseBufferSingleton;
  }
  const duracaoAmostras = Math.floor(ctx.sampleRate * 0.08);
  const buffer = ctx.createBuffer(1, duracaoAmostras, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < duracaoAmostras; i++) {
    // Ruído branco com decaimento rápido para simular clique de dado em mesa de madeira
    const envelope = Math.pow(1 - i / duracaoAmostras, 2);
    data[i] = (Math.random() * 2 - 1) * envelope;
  }
  noiseBufferSingleton = buffer;
  return buffer;
}

/**
 * Sintetiza o som realista de dados poliédricos rolando e quicando em uma mesa de madeira
 * usando Web Audio API nativa (Windows Electron / Web), sem dependências externas.
 */
export function tocarSomRolagemDados(qtdDados = 1): boolean {
  const ctx = obterAudioContext();
  if (!ctx) return false;

  try {
    const agora = ctx.currentTime;
    const bufferRuido = obterBufferRuido(ctx);
    const numQuiques = Math.max(4, Math.min(8, 3 + Math.trunc(qtdDados)));

    // Ritmo desacelerado de quiques sobre a mesa (~0.72s total)
    let offset = 0.01;
    for (let i = 0; i < numQuiques; i++) {
      const progresso = i / Math.max(1, numQuiques - 1);
      const t = agora + offset;
      const volume = Math.max(0.05, 0.22 * (1 - progresso * 0.55));

      // 1. Clique seco de acrílico/osso (ruído filtrado em faixa alta)
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = bufferRuido;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(1600 + ((i * 370) % 1400), t);
      bandpass.Q.setValueAtTime(2.2, t);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, t);
      noiseGain.gain.linearRampToValueAtTime(volume, t + 0.004);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

      noiseSrc.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseSrc.start(t);
      noiseSrc.stop(t + 0.04);

      // 2. Ressonância curta da mesa de madeira (tom grave-médio rápido)
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const freqBase = 420 + ((i * 115) % 340);
      osc.frequency.setValueAtTime(freqBase, t);
      osc.frequency.exponentialRampToValueAtTime(freqBase * 0.55, t + 0.028);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.0001, t);
      oscGain.gain.linearRampToValueAtTime(volume * 0.65, t + 0.003);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.036);

      // Intervalos crescem conforme o dado perde velocidade
      offset += 0.055 + progresso * 0.085;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Efeito sonoro triunfante para Acerto Crítico (20 natural).
 */
export function tocarSomCritico(): boolean {
  const ctx = obterAudioContext();
  if (!ctx) return false;

  try {
    const agora = ctx.currentTime;
    const notas = [523.25, 659.25, 783.99, 1046.5]; // Dó5, Mi5, Sol5, Dó6

    notas.forEach((freq, idx) => {
      const inicio = agora + idx * 0.075;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, inicio);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, inicio);
      gain.gain.linearRampToValueAtTime(0.14, inicio + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(inicio);
      osc.stop(inicio + 0.38);
    });

    return true;
  } catch {
    return false;
  }
}

/**
 * Efeito sonoro dramático grave para Falha Crítica (1 natural).
 */
export function tocarSomFalhaCritica(): boolean {
  const ctx = obterAudioContext();
  if (!ctx) return false;

  try {
    const agora = ctx.currentTime;
    const notas = [196.0, 146.83]; // Sol3 -> Ré3 descendente

    notas.forEach((freq, idx) => {
      const inicio = agora + idx * 0.14;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, inicio);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.88, inicio + 0.24);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, inicio);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, inicio);
      gain.gain.linearRampToValueAtTime(0.13, inicio + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.28);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(inicio);
      osc.stop(inicio + 0.3);
    });

    return true;
  } catch {
    return false;
  }
}
