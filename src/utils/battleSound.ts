/**
 * Sintetizador de efeitos sonoros de batalha usando Web Audio API nativa
 * (Windows Electron / Web), sem dependências nem arquivos externos.
 * Em ambientes sem AudioContext (Node testes, mobile nativo sem WebAudio),
 * todas as funções retornam `false` silenciosamente.
 */

let battleAudioCtx: AudioContext | null = null;

function obterBattleAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxCtor) return null;

  try {
    if (!battleAudioCtx || battleAudioCtx.state === 'closed') {
      battleAudioCtx = new AudioCtxCtor();
    }
    if (battleAudioCtx.state === 'suspended') {
      battleAudioCtx.resume().catch(() => {});
    }
    return battleAudioCtx;
  } catch {
    return null;
  }
}

function tocarNota(
  ctx: AudioContext,
  freq: number,
  inicio: number,
  duracao: number,
  tipo: OscillatorType,
  picoVolume: number
): void {
  const osc = ctx.createOscillator();
  osc.type = tipo;
  osc.frequency.setValueAtTime(freq, inicio);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, inicio);
  gain.gain.linearRampToValueAtTime(picoVolume, inicio + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(inicio);
  osc.stop(inicio + duracao + 0.02);
}

/** Som épico ao iniciar uma batalha */
export function tocarSomInicioCombate(): boolean {
  const ctx = obterBattleAudioContext();
  if (!ctx) return false;
  try {
    const agora = ctx.currentTime;
    // Acorde heroico ascendente (D4 -> A4 -> D5 -> F#5)
    [293.66, 440.0, 587.33, 739.99].forEach((freq, idx) => {
      tocarNota(ctx, freq, agora + idx * 0.065, 0.42, 'triangle', 0.13);
    });
    return true;
  } catch {
    return false;
  }
}

/** Alerta nítido quando chega o turno do jogador */
export function tocarSomSeuTurno(): boolean {
  const ctx = obterBattleAudioContext();
  if (!ctx) return false;
  try {
    const agora = ctx.currentTime;
    // Clarim curto (E5 -> G5 -> B5)
    tocarNota(ctx, 659.25, agora, 0.18, 'triangle', 0.14);
    tocarNota(ctx, 783.99, agora + 0.09, 0.18, 'triangle', 0.14);
    tocarNota(ctx, 987.77, agora + 0.18, 0.34, 'sine', 0.16);
    return true;
  } catch {
    return false;
  }
}

/** Pulso duplo grave ao iniciar uma nova rodada */
export function tocarSomNovaRodada(): boolean {
  const ctx = obterBattleAudioContext();
  if (!ctx) return false;
  try {
    const agora = ctx.currentTime;
    [0, 0.14].forEach((offset) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, agora + offset);
      osc.frequency.exponentialRampToValueAtTime(62, agora + offset + 0.16);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, agora + offset);
      gain.gain.linearRampToValueAtTime(0.18, agora + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, agora + offset + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(agora + offset);
      osc.stop(agora + offset + 0.2);
    });
    return true;
  } catch {
    return false;
  }
}

/** Clique suave ao avançar turno de outro combatente */
export function tocarSomAvancoTurno(): boolean {
  const ctx = obterBattleAudioContext();
  if (!ctx) return false;
  try {
    const agora = ctx.currentTime;
    tocarNota(ctx, 480, agora, 0.07, 'sine', 0.06);
    return true;
  } catch {
    return false;
  }
}

/** Impacto curto ao aplicar dano */
export function tocarSomDano(): boolean {
  const ctx = obterBattleAudioContext();
  if (!ctx) return false;
  try {
    const agora = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, agora);
    osc.frequency.exponentialRampToValueAtTime(55, agora + 0.16);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, agora);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, agora);
    gain.gain.linearRampToValueAtTime(0.15, agora + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, agora + 0.18);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(agora);
    osc.stop(agora + 0.2);
    return true;
  } catch {
    return false;
  }
}

/** Acorde suave ascendente ao aplicar cura */
export function tocarSomCura(): boolean {
  const ctx = obterBattleAudioContext();
  if (!ctx) return false;
  try {
    const agora = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      tocarNota(ctx, freq, agora + idx * 0.055, 0.24, 'sine', 0.1);
    });
    return true;
  } catch {
    return false;
  }
}

/** Acorde de encerramento ao finalizar a batalha */
export function tocarSomFimCombate(): boolean {
  const ctx = obterBattleAudioContext();
  if (!ctx) return false;
  try {
    const agora = ctx.currentTime;
    tocarNota(ctx, 523.25, agora, 0.22, 'triangle', 0.1);
    tocarNota(ctx, 392.0, agora + 0.12, 0.38, 'triangle', 0.11);
    return true;
  } catch {
    return false;
  }
}
