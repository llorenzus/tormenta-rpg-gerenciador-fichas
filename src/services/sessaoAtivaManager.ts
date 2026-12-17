import { FichaPersonagem, obterCondicoesFicha } from '../models/ficha';
import {
  ESTADO_COMBATE_INICIAL,
  ESTADO_COMBATE_PRIVADO_INICIAL,
  EstadoCombatePrivadoMestre,
  EstadoCombateSessao,
} from '../models/combate';
import {
  AjusteMestreMembro,
  MesaCampanha,
  MembroSessao,
  RolagemSessao,
  extrairResumoMembroDaFicha,
} from '../models/sessao';
import {
  LIMITE_ROLAGENS_PADRAO,
  NovaRolagemSessaoInput,
  OpcoesObservarRolagens,
  UsuarioSessaoInput,
  alterarStatusSessao,
  atualizarResumoMembroSessao,
  definirPresencaMembroSessao,
  entrarMesaPorCodigo,
  enviarRolagemSessao,
  observarCombatePrivadoMestre,
  observarCombateSessao,
  obterSessaoPorId,
  observarMembrosSessao,
  observarRolagensSessao,
  observarSessao,
  salvarEstadoCombatePrivado,
  salvarEstadoCombateSessao,
} from './sessionService';

export type PapelNaMesa = 'mestre' | 'jogador';

export type EstadoConexaoSessao =
  | 'conectado'
  | 'pausado_inatividade'
  | 'pausado_background'
  | 'encerrada_mestre'
  | 'desconectado';

export interface EstadoSessaoAtiva {
  mesaAtiva: MesaCampanha | null;
  papelNaMesa: PapelNaMesa | null;
  fichaVinculadaId: string | null;
  membrosAoVivo: MembroSessao[];
  rolagensAoVivo: RolagemSessao[];
  combateAoVivo: EstadoCombateSessao;
  combatePrivadoMestre: EstadoCombatePrivadoMestre;
  estadoConexao: EstadoConexaoSessao;
  entrouEmTimestamp: number | null;
  avisoSessao: string | null;
}

export interface StorageAssincronoLeve {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem?: (key: string) => Promise<void>;
}

export interface SessionServiceAdapter {
  obterSessaoPorId?: (sessionId: string) => Promise<MesaCampanha | null>;
  observarSessao: (
    sessionId: string,
    callback: (mesa: MesaCampanha | null) => void,
    onError?: (error: Error) => void
  ) => () => void;
  observarMembrosSessao: (
    sessionId: string,
    callback: (membros: MembroSessao[]) => void,
    onError?: (error: Error) => void
  ) => () => void;
  observarRolagensSessao: (
    sessionId: string,
    callback: (rolagens: RolagemSessao[]) => void,
    limite?: number,
    opcoes?: OpcoesObservarRolagens
  ) => () => void;
  atualizarResumoMembroSessao: (
    sessionId: string,
    uid: string,
    resumo: Partial<MembroSessao>
  ) => Promise<void>;
  definirPresencaMembroSessao: (
    sessionId: string,
    uid: string,
    online: boolean
  ) => Promise<void>;
  alterarStatusSessao: (sessionId: string, status: 'ao_vivo' | 'pausada') => Promise<void>;
  entrarMesaPorCodigo: (
    user: UsuarioSessaoInput,
    codigo: string,
    fichaSelecionada?: FichaPersonagem | null
  ) => Promise<{ mesa: MesaCampanha; membro?: MembroSessao }>;
  enviarRolagemSessao: (
    sessionId: string,
    rolagem: NovaRolagemSessaoInput
  ) => Promise<RolagemSessao>;
  observarCombateSessao?: (
    sessionId: string,
    callback: (estado: EstadoCombateSessao) => void,
    onError?: (error: Error) => void
  ) => () => void;
  observarCombatePrivadoMestre?: (
    sessionId: string,
    callback: (privado: EstadoCombatePrivadoMestre) => void,
    onError?: (error: Error) => void
  ) => () => void;
  salvarEstadoCombateSessao?: (sessionId: string, estado: EstadoCombateSessao) => Promise<void>;
  salvarEstadoCombatePrivado?: (
    sessionId: string,
    privado: EstadoCombatePrivadoMestre
  ) => Promise<void>;
}

export interface TimerHandle {
  // Opaque handle compatível com browser, Node e React Native
  readonly __timerBrand?: never;
}

export interface TimerAdapter {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (handle: ReturnType<typeof setTimeout>) => void;
}

export interface OpcoesSessaoAtivaManager {
  storage?: StorageAssincronoLeve;
  sessionService?: SessionServiceAdapter;
  timers?: TimerAdapter;
  timeoutInatividadeMs?: number;
  timeoutBackgroundMs?: number;
  debounceEspelhamentoMs?: number;
  limiteRolagens?: number;
  onEstadoChange?: (estado: EstadoSessaoAtiva) => void;
}

export interface OpcoesEntrarSessao {
  fichaSelecionada?: FichaPersonagem | null;
  fichasLocais?: FichaPersonagem[];
  jaSincronizouResumoInicial?: boolean;
}

export const STORAGE_KEY_ULTIMA_FICHA_POR_SESSAO =
  '@tormenta_rpg:sessao_ultima_ficha_por_mesa';
export const MAX_SESSOES_PERSISTIDAS_LOCAL = 50;

/** Trava 2: Timeout de inatividade padrão = 2 horas */
export const TIMEOUT_INATIVIDADE_MS = 2 * 60 * 60 * 1000;

/** Trava 3 no Mobile (Android/iOS): Tempo máximo em segundo plano antes de pausar listeners = 3 minutos */
export const TIMEOUT_BACKGROUND_MOBILE_MS = 3 * 60 * 1000;
export const TIMEOUT_BACKGROUND_MS = TIMEOUT_BACKGROUND_MOBILE_MS;

/**
 * Trava 3 no Desktop/Web (Electron/Navegador): 15 minutos em segundo plano antes de pausar listeners.
 * Evita reconexões e releituras repetidas de sessão/membros/rolagens ao alternar janelas ou abas no PC.
 */
export const TIMEOUT_BACKGROUND_WEB_MS = 15 * 60 * 1000;

/**
 * Retorna o timeout de segundo plano adequado para a plataforma:
 * - `'web'` (Desktop Windows Electron e Navegador Web): 15 minutos
 * - `'android'`, `'ios'` e demais plataformas mobile: 3 minutos
 */
export function obterTimeoutBackgroundPorPlataforma(plataformaOs?: string): number {
  return plataformaOs === 'web' ? TIMEOUT_BACKGROUND_WEB_MS : TIMEOUT_BACKGROUND_MOBILE_MS;
}

/** Requisito 3: Debounce de espelhamento de resumo de combate = 1,5s (menos escritas intermediárias) */
export const DEBOUNCE_ESPELHAMENTO_MS = 1500;

export const ESTADO_SESSAO_INICIAL: EstadoSessaoAtiva = {
  mesaAtiva: null,
  papelNaMesa: null,
  fichaVinculadaId: null,
  membrosAoVivo: [],
  rolagensAoVivo: [],
  combateAoVivo: { ...ESTADO_COMBATE_INICIAL, ordemCombatentes: [] },
  combatePrivadoMestre: { ...ESTADO_COMBATE_PRIVADO_INICIAL, npcs: [] },
  estadoConexao: 'desconectado',
  entrouEmTimestamp: null,
  avisoSessao: null,
};

const defaultSessionServiceAdapter: SessionServiceAdapter = {
  obterSessaoPorId,
  observarSessao,
  observarMembrosSessao,
  observarRolagensSessao,
  atualizarResumoMembroSessao,
  definirPresencaMembroSessao,
  alterarStatusSessao,
  entrarMesaPorCodigo,
  enviarRolagemSessao,
  observarCombateSessao,
  observarCombatePrivadoMestre,
  salvarEstadoCombateSessao,
  salvarEstadoCombatePrivado,
};

const defaultTimerAdapter: TimerAdapter = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle),
};

export function obterNomeJogadorSessao(
  user: UsuarioSessaoInput | null | undefined,
  fallback = 'Jogador'
): string {
  if (!user) return fallback;
  const nome = user.displayName?.trim() || user.email?.split('@')[0]?.trim();
  return nome || fallback;
}

export function determinarPapelNaMesa(
  mesa: MesaCampanha | null | undefined,
  usuarioUid: string | null | undefined
): PapelNaMesa | null {
  if (!mesa || !usuarioUid || !usuarioUid.trim()) return null;
  return mesa.mestreUid === usuarioUid.trim() ? 'mestre' : 'jogador';
}

/**
 * Gera um hash determinístico contendo EXCLUSIVAMENTE os campos de combate e
 * identificação relevantes para a mesa (PV, PM, PE, CA, Resistências, Percepção,
 * condições e nome/id do personagem). Ignora `atualizadoEm` e campos narrativos
 * da ficha para evitar escritas redundantes no Firestore.
 */
export function gerarHashResumoCombate(
  resumo: Pick<
    MembroSessao,
    | 'characterId'
    | 'nomePersonagem'
    | 'pvAtual'
    | 'pvMax'
    | 'pmAtual'
    | 'pmMax'
    | 'peAtual'
    | 'peMax'
    | 'ca'
    | 'fortitude'
    | 'reflexos'
    | 'vontade'
    | 'percepcao'
    | 'condicoes'
  >
): string {
  const condicoesOrdenadas = Array.isArray(resumo.condicoes)
    ? [...resumo.condicoes].map((c) => c.trim()).filter(Boolean).sort()
    : [];

  return JSON.stringify({
    characterId: resumo.characterId || '',
    nomePersonagem: resumo.nomePersonagem || '',
    pvAtual: resumo.pvAtual,
    pvMax: resumo.pvMax,
    pmAtual: resumo.pmAtual,
    pmMax: resumo.pmMax,
    peAtual: resumo.peAtual,
    peMax: resumo.peMax,
    ca: resumo.ca,
    fortitude: resumo.fortitude,
    reflexos: resumo.reflexos,
    vontade: resumo.vontade,
    percepcao: resumo.percepcao,
    condicoes: condicoesOrdenadas,
  });
}

export interface ResultadoAplicacaoAjusteMestre {
  fichaAtualizada: FichaPersonagem;
  mudou: boolean;
  mensagem: string;
}

/**
 * Aplica de forma pura e idempotente um ajuste originado pelo Mestre (PV ou Condições)
 * sobre a `FichaPersonagem` do jogador, preservando consistência com a sincronização em nuvem.
 */
export function aplicarAjusteMestreNaFicha(
  ficha: FichaPersonagem,
  ajuste: AjusteMestreMembro,
  membroRemoto?: Pick<MembroSessao, 'pvAtual' | 'pmAtual' | 'peAtual' | 'condicoes'>,
  agora: number = Date.now()
): ResultadoAplicacaoAjusteMestre {
  const timestamp = Math.max(agora, ajuste.criadoEm || 0);

  if (ajuste.tipo === 'condicoes') {
    const condicoesDestino = Array.isArray(ajuste.condicoes)
      ? ajuste.condicoes
      : Array.isArray(membroRemoto?.condicoes)
      ? membroRemoto.condicoes
      : [];

    const limpas: string[] = [];
    const vistos = new Set<string>();
    for (const c of condicoesDestino) {
      if (limpas.length >= 30) break;
      if (typeof c !== 'string') continue;
      const t = c.trim().slice(0, 60);
      if (!t || vistos.has(t)) continue;
      vistos.add(t);
      limpas.push(t);
    }

    const atuais = obterCondicoesFicha(ficha);
    const chaveAtual = [...atuais].sort().join('|');
    const chaveNova = [...limpas].sort().join('|');
    const mudou = chaveAtual !== chaveNova;

    const fichaAtualizada: FichaPersonagem = mudou
      ? {
          ...ficha,
          condicoes: limpas.length > 0 ? limpas : undefined,
          atualizadoEm: timestamp,
          updatedAt: timestamp,
        }
      : ficha;

    const mensagem =
      limpas.length === 0
        ? '👑 Mestre removeu todas as suas condições.'
        : `👑 Mestre atualizou suas condições: ${limpas.join(', ')}`;

    return { fichaAtualizada, mudou, mensagem };
  }

  if (ajuste.tipo === 'pm') {
    const pmAtualLocal = Number.isFinite(ficha.pmAtual) ? Math.trunc(ficha.pmAtual) : 0;
    const pmAlvo =
      typeof ajuste.pmAtual === 'number' && Number.isFinite(ajuste.pmAtual)
        ? Math.trunc(ajuste.pmAtual)
        : typeof membroRemoto?.pmAtual === 'number' && Number.isFinite(membroRemoto.pmAtual)
        ? Math.trunc(membroRemoto.pmAtual)
        : pmAtualLocal;
    const mudou = pmAlvo !== pmAtualLocal;
    const delta =
      typeof ajuste.deltaPm === 'number' && Number.isFinite(ajuste.deltaPm)
        ? Math.trunc(ajuste.deltaPm)
        : pmAlvo - pmAtualLocal;

    const fichaAtualizada: FichaPersonagem = mudou
      ? { ...ficha, pmAtual: pmAlvo, atualizadoEm: timestamp, updatedAt: timestamp }
      : ficha;

    const mensagem =
      delta < 0
        ? `👑 Mestre aplicou −${Math.abs(delta)} PM (PM atual: ${pmAlvo})`
        : delta > 0
        ? `👑 Mestre restaurou +${delta} PM (PM atual: ${pmAlvo})`
        : `👑 Mestre ajustou seu PM para ${pmAlvo}`;

    return { fichaAtualizada, mudou, mensagem };
  }

  if (ajuste.tipo === 'pe') {
    const peAtualLocal = Number.isFinite(ficha.peAtual) ? Math.trunc(Number(ficha.peAtual)) : 0;
    const peAlvo =
      typeof ajuste.peAtual === 'number' && Number.isFinite(ajuste.peAtual)
        ? Math.trunc(ajuste.peAtual)
        : typeof membroRemoto?.peAtual === 'number' && Number.isFinite(membroRemoto.peAtual)
        ? Math.trunc(membroRemoto.peAtual)
        : peAtualLocal;
    const mudou = peAlvo !== peAtualLocal;
    const delta =
      typeof ajuste.deltaPe === 'number' && Number.isFinite(ajuste.deltaPe)
        ? Math.trunc(ajuste.deltaPe)
        : peAlvo - peAtualLocal;

    const fichaAtualizada: FichaPersonagem = mudou
      ? { ...ficha, peAtual: peAlvo, atualizadoEm: timestamp, updatedAt: timestamp }
      : ficha;

    const mensagem =
      delta < 0
        ? `👑 Mestre aplicou −${Math.abs(delta)} PE (PE atual: ${peAlvo})`
        : delta > 0
        ? `👑 Mestre restaurou +${delta} PE (PE atual: ${peAlvo})`
        : `👑 Mestre ajustou seu PE para ${peAlvo}`;

    return { fichaAtualizada, mudou, mensagem };
  }

  if (ajuste.tipo === 'recursos') {
    const partes: string[] = [];
    let mudou = false;
    const proxima: FichaPersonagem = { ...ficha };

    if (typeof ajuste.pvAtual === 'number' && Number.isFinite(ajuste.pvAtual)) {
      const pvAlvo = Math.trunc(ajuste.pvAtual);
      if (pvAlvo !== ficha.pvAtual) {
        proxima.pvAtual = pvAlvo;
        mudou = true;
      }
      partes.push(`PV: ${pvAlvo}`);
    }
    if (typeof ajuste.pmAtual === 'number' && Number.isFinite(ajuste.pmAtual)) {
      const pmAlvo = Math.trunc(ajuste.pmAtual);
      if (pmAlvo !== ficha.pmAtual) {
        proxima.pmAtual = pmAlvo;
        mudou = true;
      }
      partes.push(`PM: ${pmAlvo}`);
    }
    if (typeof ajuste.peAtual === 'number' && Number.isFinite(ajuste.peAtual)) {
      const peAlvo = Math.trunc(ajuste.peAtual);
      if (peAlvo !== (Number(ficha.peAtual) || 0)) {
        proxima.peAtual = peAlvo;
        mudou = true;
      }
      partes.push(`PE: ${peAlvo}`);
    }

    const fichaAtualizada: FichaPersonagem = mudou
      ? { ...proxima, atualizadoEm: timestamp, updatedAt: timestamp }
      : ficha;

    const mensagem =
      partes.length > 0
        ? `👑 Mestre ajustou seus recursos (${partes.join(' • ')})`
        : '👑 Mestre atualizou seus recursos.';

    return { fichaAtualizada, mudou, mensagem };
  }

  const pvAlvo =
    typeof ajuste.pvAtual === 'number' && Number.isFinite(ajuste.pvAtual)
      ? Math.trunc(ajuste.pvAtual)
      : typeof membroRemoto?.pvAtual === 'number' && Number.isFinite(membroRemoto.pvAtual)
      ? Math.trunc(membroRemoto.pvAtual)
      : ficha.pvAtual;

  const mudou = pvAlvo !== ficha.pvAtual;
  const delta =
    typeof ajuste.deltaPv === 'number' && Number.isFinite(ajuste.deltaPv)
      ? Math.trunc(ajuste.deltaPv)
      : pvAlvo - ficha.pvAtual;

  const fichaAtualizada: FichaPersonagem = mudou
    ? {
        ...ficha,
        pvAtual: pvAlvo,
        atualizadoEm: timestamp,
        updatedAt: timestamp,
      }
    : ficha;

  const mensagem =
    delta < 0
      ? `👑 Mestre aplicou ${Math.abs(delta)} de dano (PV atual: ${pvAlvo})`
      : delta > 0
      ? `👑 Mestre aplicou +${delta} de cura (PV atual: ${pvAlvo})`
      : `👑 Mestre ajustou seu PV para ${pvAlvo}`;

  return { fichaAtualizada, mudou, mensagem };
}

// ========================================================
// Persistência Local Leve: último characterId por sessionId
// ========================================================

export async function carregarMapaUltimaFichaPorSessao(
  storage?: StorageAssincronoLeve
): Promise<Record<string, string>> {
  if (!storage) return {};
  try {
    const raw = await storage.getItem(STORAGE_KEY_ULTIMA_FICHA_POR_SESSAO);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const mapaLimpo: Record<string, string> = {};
    for (const [sessionId, characterId] of Object.entries(parsed)) {
      if (
        typeof sessionId === 'string' &&
        sessionId.trim() &&
        typeof characterId === 'string' &&
        characterId.trim()
      ) {
        mapaLimpo[sessionId.trim()] = characterId.trim();
      }
    }
    return mapaLimpo;
  } catch {
    return {};
  }
}

export async function obterUltimaFichaDaSessao(
  sessionId: string,
  storage?: StorageAssincronoLeve
): Promise<string | null> {
  const idLimpo = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!idLimpo || !storage) return null;
  const mapa = await carregarMapaUltimaFichaPorSessao(storage);
  return mapa[idLimpo] ?? null;
}

export async function salvarUltimaFichaDaSessao(
  sessionId: string,
  characterId: string,
  storage?: StorageAssincronoLeve
): Promise<void> {
  const sId = typeof sessionId === 'string' ? sessionId.trim() : '';
  const cId = typeof characterId === 'string' ? characterId.trim() : '';
  if (!sId || !cId || !storage) return;

  try {
    const mapa = await carregarMapaUltimaFichaPorSessao(storage);
    // Reinsere no final para manter política LRU simples ao limitar o tamanho
    delete mapa[sId];
    mapa[sId] = cId;

    const chaves = Object.keys(mapa);
    if (chaves.length > MAX_SESSOES_PERSISTIDAS_LOCAL) {
      const excedente = chaves.length - MAX_SESSOES_PERSISTIDAS_LOCAL;
      for (let i = 0; i < excedente; i++) {
        delete mapa[chaves[i]];
      }
    }

    await storage.setItem(STORAGE_KEY_ULTIMA_FICHA_POR_SESSAO, JSON.stringify(mapa));
  } catch {
    // Falha silenciosa em armazenamento local não deve derrubar a sessão
  }
}

export async function removerUltimaFichaDaSessao(
  sessionId: string,
  storage?: StorageAssincronoLeve
): Promise<void> {
  const sId = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!sId || !storage) return;
  try {
    const mapa = await carregarMapaUltimaFichaPorSessao(storage);
    if (sId in mapa) {
      delete mapa[sId];
      await storage.setItem(STORAGE_KEY_ULTIMA_FICHA_POR_SESSAO, JSON.stringify(mapa));
    }
  } catch {
    // Ignora erros de storage
  }
}

// ========================================================
// Gerenciador Central de Sessão Ativa com 3 Travas de Cota
// ========================================================

export class SessaoAtivaManager {
  private estado: EstadoSessaoAtiva = { ...ESTADO_SESSAO_INICIAL };
  private usuarioAtual: UsuarioSessaoInput | null = null;

  private readonly storage?: StorageAssincronoLeve;
  private readonly service: SessionServiceAdapter;
  private readonly timers: TimerAdapter;
  private readonly timeoutInatividadeMs: number;
  private readonly timeoutBackgroundMs: number;
  private readonly debounceEspelhamentoMs: number;
  private readonly limiteRolagens: number;
  private readonly onEstadoChange?: (estado: EstadoSessaoAtiva) => void;

  // Referências dos listeners ativos do Firestore
  private unsubSessao: (() => void) | null = null;
  private unsubMembros: (() => void) | null = null;
  private unsubRolagens: (() => void) | null = null;
  private unsubCombate: (() => void) | null = null;
  private unsubCombatePrivado: (() => void) | null = null;
  private conexaoGeracao = 0;

  // Timers das travas de economia de cota
  private timerInatividade: ReturnType<typeof setTimeout> | null = null;
  private ultimaAtividadeTimestamp = 0;

  private timerBackground: ReturnType<typeof setTimeout> | null = null;
  private backgroundDesdeTimestamp: number | null = null;

  // Controle de espelhamento com debounce de 1,5s e comparação de hash
  private timerEspelhamento: ReturnType<typeof setTimeout> | null = null;
  private fichaPendenteEspelhamento: FichaPersonagem | null = null;
  private ultimoHashCombateEnviado: string | null = null;

  constructor(opcoes?: OpcoesSessaoAtivaManager) {
    this.storage = opcoes?.storage;
    this.service = opcoes?.sessionService ?? defaultSessionServiceAdapter;
    this.timers = opcoes?.timers ?? defaultTimerAdapter;
    this.timeoutInatividadeMs = opcoes?.timeoutInatividadeMs ?? TIMEOUT_INATIVIDADE_MS;
    this.timeoutBackgroundMs = opcoes?.timeoutBackgroundMs ?? TIMEOUT_BACKGROUND_MS;
    this.debounceEspelhamentoMs = opcoes?.debounceEspelhamentoMs ?? DEBOUNCE_ESPELHAMENTO_MS;
    this.limiteRolagens = opcoes?.limiteRolagens ?? LIMITE_ROLAGENS_PADRAO;
    this.onEstadoChange = opcoes?.onEstadoChange;
  }

  public getEstado(): EstadoSessaoAtiva {
    return this.estado;
  }

  public definirUsuario(usuario: UsuarioSessaoInput | null): void {
    const uidAnterior = this.usuarioAtual?.uid ?? null;
    const uidNovo = usuario?.uid ?? null;
    this.usuarioAtual = usuario;

    // Se o usuário deslogou ou trocou de conta enquanto havia sessão ativa, encerra tudo imediatamente
    if (uidAnterior && uidAnterior !== uidNovo && this.estado.mesaAtiva) {
      this.encerrarEstadoLocalSemEscrita();
    }
  }

  private emitirEstado(parcial: Partial<EstadoSessaoAtiva>): void {
    this.estado = {
      ...this.estado,
      ...parcial,
    };
    this.onEstadoChange?.(this.estado);
  }

  private limparTimerInatividade(): void {
    if (this.timerInatividade !== null) {
      this.timers.clearTimeout(this.timerInatividade);
      this.timerInatividade = null;
    }
  }

  private limparTimerBackground(): void {
    if (this.timerBackground !== null) {
      this.timers.clearTimeout(this.timerBackground);
      this.timerBackground = null;
    }
    this.backgroundDesdeTimestamp = null;
  }

  private limparTimerEspelhamento(): void {
    if (this.timerEspelhamento !== null) {
      this.timers.clearTimeout(this.timerEspelhamento);
      this.timerEspelhamento = null;
    }
    this.fichaPendenteEspelhamento = null;
  }

  /**
   * Encerra imediatamente TODOS os listeners do Firestore e incrementa a geração
   * de conexão para descartar callbacks tardios.
   */
  public desconectarTodosListeners(): void {
    this.conexaoGeracao += 1;

    const uSessao = this.unsubSessao;
    const uMembros = this.unsubMembros;
    const uRolagens = this.unsubRolagens;
    const uCombate = this.unsubCombate;
    const uCombatePrivado = this.unsubCombatePrivado;

    this.unsubSessao = null;
    this.unsubMembros = null;
    this.unsubRolagens = null;
    this.unsubCombate = null;
    this.unsubCombatePrivado = null;

    if (uSessao) {
      try {
        uSessao();
      } catch {
        // Ignora falhas de unsubscribe
      }
    }
    if (uMembros) {
      try {
        uMembros();
      } catch {
        // Ignora falhas de unsubscribe
      }
    }
    if (uRolagens) {
      try {
        uRolagens();
      } catch {
        // Ignora falhas de unsubscribe
      }
    }
    if (uCombate) {
      try {
        uCombate();
      } catch {
        // Ignora falhas de unsubscribe
      }
    }
    if (uCombatePrivado) {
      try {
        uCombatePrivado();
      } catch {
        // Ignora falhas de unsubscribe
      }
    }
  }

  private iniciarOuResetarTimerInatividade(): void {
    this.limparTimerInatividade();
    if (this.estado.estadoConexao !== 'conectado' || !this.estado.mesaAtiva) {
      return;
    }

    this.ultimaAtividadeTimestamp = this.timers.now();
    this.timerInatividade = this.timers.setTimeout(() => {
      this.acionarTravaInatividade();
    }, this.timeoutInatividadeMs);
  }

  /**
   * Trava 1: Executada imediatamente ao detectar `mesa.status === 'pausada'` (ou mesa removida).
   */
  private acionarTravaFimSessaoMestre(mesaAtualizada: MesaCampanha | null): void {
    const jaEncerradaSemListeners =
      this.estado.estadoConexao === 'encerrada_mestre' &&
      !this.unsubSessao &&
      !this.unsubMembros &&
      !this.unsubRolagens;

    this.desconectarTodosListeners();
    this.limparTimerInatividade();
    this.limparTimerBackground();
    this.limparTimerEspelhamento();

    if (jaEncerradaSemListeners) {
      return;
    }

    const nomeMesa = mesaAtualizada?.nome || this.estado.mesaAtiva?.nome || 'Mesa';
    const aviso = mesaAtualizada
      ? `A sessão "${nomeMesa}" foi pausada pelo Mestre. A conexão em tempo real foi encerrada.`
      : `A sessão "${nomeMesa}" foi encerrada pelo Mestre.`;

    this.emitirEstado({
      mesaAtiva: mesaAtualizada
        ? { ...mesaAtualizada, status: 'pausada' }
        : this.estado.mesaAtiva
        ? { ...this.estado.mesaAtiva, status: 'pausada' }
        : null,
      estadoConexao: 'encerrada_mestre',
      avisoSessao: aviso,
    });
  }

  private notificarPresencaOfflineBestEffort(): void {
    const mesa = this.estado.mesaAtiva;
    const user = this.usuarioAtual;
    if (
      mesa &&
      user?.uid &&
      this.estado.papelNaMesa === 'jogador' &&
      this.estado.fichaVinculadaId
    ) {
      this.service.definirPresencaMembroSessao(mesa.id, user.uid, false).catch(() => {});
    }
  }

  /**
   * Trava 2: Executada após 2 horas sem atividade local.
   */
  private acionarTravaInatividade(): void {
    if (this.estado.estadoConexao !== 'conectado') {
      return;
    }

    this.notificarPresencaOfflineBestEffort();
    this.desconectarTodosListeners();
    this.limparTimerInatividade();
    this.limparTimerBackground();
    this.limparTimerEspelhamento();

    this.emitirEstado({
      estadoConexao: 'pausado_inatividade',
      avisoSessao: 'Conexão pausada por inatividade',
    });
  }

  /**
   * Trava 3: Executada quando o app/aba permanece em segundo plano além de `timeoutBackgroundMs`
   * (3 min no mobile / 15 min no Desktop/Web).
   */
  private acionarTravaBackground(): void {
    if (this.estado.estadoConexao !== 'conectado') {
      return;
    }

    this.notificarPresencaOfflineBestEffort();
    this.desconectarTodosListeners();
    this.limparTimerInatividade();
    this.limparTimerEspelhamento();

    if (this.timerBackground !== null) {
      this.timers.clearTimeout(this.timerBackground);
      this.timerBackground = null;
    }

    this.emitirEstado({
      estadoConexao: 'pausado_background',
      avisoSessao: 'Conexão pausada em segundo plano',
    });
  }

  /**
   * Chamado em eventos de fechamento de aba/janela (Web/Electron) para tentar marcar
   * presença `online: false` sem encerrar o estado caso o navegador cancele o unload.
   */
  public aoFecharJanela(): void {
    if (this.estado.estadoConexao !== 'conectado') {
      return;
    }
    this.notificarPresencaOfflineBestEffort();
  }

  private conectarListeners(mesa: MesaCampanha, papel: PapelNaMesa): void {
    this.desconectarTodosListeners();
    this.limparTimerBackground();

    const user = this.usuarioAtual;
    if (!user?.uid) {
      this.emitirEstado({
        estadoConexao: 'desconectado',
        avisoSessao: 'Faça login para conectar à sessão online.',
      });
      return;
    }

    const geracao = this.conexaoGeracao;
    let encerradaPeloMestreNaEntrada = false;

    this.emitirEstado({
      mesaAtiva: mesa,
      papelNaMesa: papel,
      estadoConexao: 'conectado',
      avisoSessao: null,
    });

    this.iniciarOuResetarTimerInatividade();

    // 1. Listener da Mesa (controla Trava 1 — Fim de Sessão pelo Mestre)
    const unsubSessao = this.service.observarSessao(
      mesa.id,
      (mesaRemota) => {
        if (geracao !== this.conexaoGeracao) return;

        if (!mesaRemota || mesaRemota.status === 'pausada') {
          encerradaPeloMestreNaEntrada = true;
          this.acionarTravaFimSessaoMestre(mesaRemota);
          return;
        }

        const novoPapel = determinarPapelNaMesa(mesaRemota, user.uid) ?? papel;
        this.emitirEstado({
          mesaAtiva: mesaRemota,
          papelNaMesa: novoPapel,
        });
      },
      (err) => {
        if (geracao !== this.conexaoGeracao) return;
        console.warn('Erro no listener da sessão ativa:', err);
      }
    );

    // Se o callback de observarSessao disparou de forma síncrona já com 'pausada',
    // interrompe imediatamente para não abrir listeners de membros/rolagens.
    if (encerradaPeloMestreNaEntrada || geracao !== this.conexaoGeracao) {
      try {
        unsubSessao();
      } catch {
        // Ignora
      }
      return;
    }

    this.unsubSessao = unsubSessao;

    // 2. Listener de Membros ao Vivo
    const unsubMembros = this.service.observarMembrosSessao(
      mesa.id,
      (membros) => {
        if (geracao !== this.conexaoGeracao) return;
        this.emitirEstado({ membrosAoVivo: membros });
      },
      (err) => {
        if (geracao !== this.conexaoGeracao) return;
        console.warn('Erro no listener de membros da sessão:', err);
      }
    );

    if (geracao !== this.conexaoGeracao) {
      try {
        unsubMembros();
      } catch {
        // Ignora
      }
      return;
    }
    this.unsubMembros = unsubMembros;

    // 3. Listener de Rolagens ao Vivo (respeitando visibilidade de rolagens secretas)
    const unsubRolagens = this.service.observarRolagensSessao(
      mesa.id,
      (rolagens) => {
        if (geracao !== this.conexaoGeracao) return;
        this.emitirEstado({ rolagensAoVivo: rolagens });
      },
      this.limiteRolagens,
      {
        ehMestre: papel === 'mestre',
        usuarioUid: user.uid,
        onError: (err) => {
          if (geracao !== this.conexaoGeracao) return;
          console.warn('Erro no listener de rolagens da sessão:', err);
        },
      }
    );

    if (geracao !== this.conexaoGeracao) {
      try {
        unsubRolagens();
      } catch {
        // Ignora
      }
      return;
    }
    this.unsubRolagens = unsubRolagens;

    // 4. Listener do Estado Público de Combate
    if (this.service.observarCombateSessao) {
      const unsubCombate = this.service.observarCombateSessao(
        mesa.id,
        (combate) => {
          if (geracao !== this.conexaoGeracao) return;
          this.emitirEstado({ combateAoVivo: combate });
        },
        (err) => {
          if (geracao !== this.conexaoGeracao) return;
          console.warn('Erro no listener de combate da sessão:', err);
        }
      );

      if (geracao !== this.conexaoGeracao) {
        try {
          unsubCombate();
        } catch {
          // Ignora
        }
        return;
      }
      this.unsubCombate = unsubCombate;
    }

    // 5. Listener Privado de NPCs/Inimigos (apenas Mestre)
    if (papel === 'mestre' && this.service.observarCombatePrivadoMestre) {
      const unsubCombatePrivado = this.service.observarCombatePrivadoMestre(
        mesa.id,
        (privado) => {
          if (geracao !== this.conexaoGeracao) return;
          this.emitirEstado({ combatePrivadoMestre: privado });
        },
        (err) => {
          if (geracao !== this.conexaoGeracao) return;
          console.warn('Erro no listener de combate privado:', err);
        }
      );

      if (geracao !== this.conexaoGeracao) {
        try {
          unsubCombatePrivado();
        } catch {
          // Ignora
        }
        return;
      }
      this.unsubCombatePrivado = unsubCombatePrivado;
    }
  }

  public async salvarCombateSessao(estado: EstadoCombateSessao): Promise<void> {
    const mesa = this.estado.mesaAtiva;
    if (!mesa || this.estado.papelNaMesa !== 'mestre') {
      return;
    }
    this.emitirEstado({ combateAoVivo: estado });
    if (!this.service.salvarEstadoCombateSessao) {
      return;
    }
    this.registrarAtividade();
    await this.service.salvarEstadoCombateSessao(mesa.id, estado);
  }

  public async salvarCombatePrivadoSessao(privado: EstadoCombatePrivadoMestre): Promise<void> {
    const mesa = this.estado.mesaAtiva;
    if (!mesa || this.estado.papelNaMesa !== 'mestre') {
      return;
    }
    this.emitirEstado({ combatePrivadoMestre: privado });
    if (!this.service.salvarEstadoCombatePrivado) {
      return;
    }
    this.registrarAtividade();
    await this.service.salvarEstadoCombatePrivado(mesa.id, privado);
  }

  /**
   * Entra em uma mesa de campanha (já carregada) ativando listeners e travas de cota.
   * Recupera automaticamente o último `characterId` salvo localmente caso nenhuma ficha
   * tenha sido passada explicitamente.
   */
  public async entrarNaSessao(
    mesa: MesaCampanha,
    opcoes?: OpcoesEntrarSessao
  ): Promise<void> {
    const user = this.usuarioAtual;
    if (!user?.uid) {
      throw new Error('Faça login para entrar em uma sessão online.');
    }

    const papel = determinarPapelNaMesa(mesa, user.uid);
    if (!papel) {
      throw new Error('Não foi possível identificar o papel do usuário na mesa.');
    }

    this.desconectarTodosListeners();
    this.limparTimerInatividade();
    this.limparTimerBackground();
    this.limparTimerEspelhamento();
    this.ultimoHashCombateEnviado = null;

    const geracaoEntrada = this.conexaoGeracao;

    let fichaVinculadaId: string | null = null;
    let fichaParaSincronizar: FichaPersonagem | null =
      papel === 'jogador' ? opcoes?.fichaSelecionada ?? null : null;

    if (papel === 'jogador') {
      if (fichaParaSincronizar && !fichaParaSincronizar.isCompartilhadaComigo) {
        fichaVinculadaId = fichaParaSincronizar.id;
        await salvarUltimaFichaDaSessao(mesa.id, fichaParaSincronizar.id, this.storage);
      } else {
        fichaVinculadaId = await obterUltimaFichaDaSessao(mesa.id, this.storage);
        if (fichaVinculadaId && Array.isArray(opcoes?.fichasLocais)) {
          const encontrada = opcoes.fichasLocais.find(
            (f) => f.id === fichaVinculadaId && !f.isCompartilhadaComigo
          );
          if (encontrada) {
            fichaParaSincronizar = encontrada;
          }
        }
      }
    }

    // Aborta se houve sairDaSessao/nova entrada enquanto aguardava AsyncStorage
    if (geracaoEntrada !== this.conexaoGeracao) {
      return;
    }

    const agora = this.timers.now();

    this.emitirEstado({
      mesaAtiva: mesa,
      papelNaMesa: papel,
      fichaVinculadaId,
      membrosAoVivo: [],
      rolagensAoVivo: [],
      entrouEmTimestamp: agora,
      avisoSessao: null,
    });

    // Trava 1 preventiva: se a mesa já chega pausada, não consome listeners ao vivo
    if (mesa.status === 'pausada') {
      this.acionarTravaFimSessaoMestre(mesa);
      return;
    }

    // Se o jogador forneceu (ou recuperou) ficha e o resumo ainda não foi enviado nesta entrada, sincroniza agora
    if (papel === 'jogador' && fichaParaSincronizar && !fichaParaSincronizar.isCompartilhadaComigo) {
      const resumoInicial = extrairResumoMembroDaFicha(
        fichaParaSincronizar,
        user.uid,
        obterNomeJogadorSessao(user),
        { online: true, atualizadoEm: agora }
      );
      this.ultimoHashCombateEnviado = gerarHashResumoCombate(resumoInicial);

      if (!opcoes?.jaSincronizouResumoInicial) {
        await this.service.atualizarResumoMembroSessao(mesa.id, user.uid, resumoInicial);
      }
    }

    // Aborta se houve sairDaSessao/nova entrada enquanto aguardava envio inicial
    if (geracaoEntrada !== this.conexaoGeracao) {
      return;
    }

    this.conectarListeners(mesa, papel);
  }

  /**
   * Entra em uma mesa usando o código de convite (ex: `TRPG-4F9K`).
   */
  public async entrarNaSessaoPorCodigo(
    codigo: string,
    fichaSelecionada?: FichaPersonagem | null
  ): Promise<MesaCampanha> {
    const user = this.usuarioAtual;
    if (!user?.uid) {
      throw new Error('Faça login para entrar em uma mesa por código.');
    }

    const resultado = await this.service.entrarMesaPorCodigo(user, codigo, fichaSelecionada);
    await this.entrarNaSessao(resultado.mesa, {
      fichaSelecionada,
      jaSincronizouResumoInicial: Boolean(resultado.membro),
    });
    return resultado.mesa;
  }

  /**
   * Permite ao Mestre iniciar ou retomar a mesa colocando status = 'ao_vivo'
   * e conectando os listeners.
   */
  public async iniciarSessaoComoMestre(mesa: MesaCampanha): Promise<void> {
    const user = this.usuarioAtual;
    if (!user?.uid || mesa.mestreUid !== user.uid) {
      throw new Error('Apenas o Mestre da mesa pode iniciar a sessão.');
    }

    const agora = this.timers.now();
    await this.service.alterarStatusSessao(mesa.id, 'ao_vivo');
    const mesaAlvo: MesaCampanha = {
      ...mesa,
      status: 'ao_vivo',
      atualizadaEm: agora,
      ultimaSessaoEm: agora,
    };

    await this.entrarNaSessao(mesaAlvo);
  }

  /**
   * Permite ao Mestre encerrar/pausar a sessão (`status = 'pausada'`), disparando
   * imediatamente o desligamento de todos os listeners localmente e para todos os jogadores.
   */
  public async encerrarSessaoComoMestre(): Promise<void> {
    const mesa = this.estado.mesaAtiva;
    const user = this.usuarioAtual;
    if (!mesa || !user?.uid || this.estado.papelNaMesa !== 'mestre') {
      return;
    }

    await this.service.alterarStatusSessao(mesa.id, 'pausada');
    this.acionarTravaFimSessaoMestre({
      ...mesa,
      status: 'pausada',
      atualizadaEm: this.timers.now(),
    });
  }

  /**
   * Sai completamente da sessão ativa: desinscreve todos os listeners, limpa timers,
   * marca `online: false` no documento do membro (se jogador) e reseta o estado.
   */
  public async sairDaSessao(): Promise<void> {
    const mesaAnterior = this.estado.mesaAtiva;
    const papelAnterior = this.estado.papelNaMesa;
    const fichaVinculadaAnterior = this.estado.fichaVinculadaId;
    const user = this.usuarioAtual;

    this.encerrarEstadoLocalSemEscrita();

    if (mesaAnterior && user?.uid && papelAnterior === 'jogador' && fichaVinculadaAnterior) {
      try {
        await this.service.definirPresencaMembroSessao(mesaAnterior.id, user.uid, false);
      } catch {
        // Erro de presença ao sair não impede a desconexão local
      }
    }
  }

  private encerrarEstadoLocalSemEscrita(): void {
    this.desconectarTodosListeners();
    this.limparTimerInatividade();
    this.limparTimerBackground();
    this.limparTimerEspelhamento();
    this.ultimoHashCombateEnviado = null;

    this.emitirEstado({ ...ESTADO_SESSAO_INICIAL });
  }

  /**
   * Reconecta manualmente após Trava 2 (inatividade), Trava 3 (background) ou
   * Trava 1 (quando o Mestre reabrir a sessão).
   * Verifica o status da mesa com 1 leitura (`obterSessaoPorId`) antes de reabrir os 3 listeners
   * para economizar cota do Firestore caso a sessão ainda esteja pausada.
   */
  public async reconectar(): Promise<void> {
    const mesa = this.estado.mesaAtiva;
    const papel = this.estado.papelNaMesa;
    const user = this.usuarioAtual;

    if (!mesa || !papel || !user?.uid) {
      return;
    }

    if (this.estado.estadoConexao === 'conectado') {
      this.registrarAtividade();
      return;
    }

    let mesaParaConectar: MesaCampanha = mesa;

    if (this.service.obterSessaoPorId) {
      const geracaoVerificacao = this.conexaoGeracao;
      try {
        const mesaRemota = await this.service.obterSessaoPorId(mesa.id);
        if (geracaoVerificacao !== this.conexaoGeracao) {
          return;
        }
        if (!mesaRemota || mesaRemota.status === 'pausada') {
          this.acionarTravaFimSessaoMestre(mesaRemota);
          return;
        }
        mesaParaConectar = mesaRemota;
      } catch (err) {
        if (geracaoVerificacao !== this.conexaoGeracao) {
          return;
        }
        console.warn('Falha ao consultar status da sessão antes de reconectar:', err);
      }
    }

    this.conectarListeners(mesaParaConectar, papel);

    const estadoAposConexao = this.getEstado();
    if (
      estadoAposConexao.estadoConexao === 'conectado' &&
      papel === 'jogador' &&
      estadoAposConexao.fichaVinculadaId
    ) {
      this.service.definirPresencaMembroSessao(mesaParaConectar.id, user.uid, true).catch(() => {});
    }
  }

  /**
   * Atualiza o hash de combate local após aplicar um ajuste vindo do Mestre (PV/Condições),
   * cancelando qualquer debounce pendente para impedir sobrescrita ou escrita redundante.
   */
  public sincronizarHashCombateAtual(ficha: FichaPersonagem): void {
    const user = this.usuarioAtual;
    if (
      !user?.uid ||
      !ficha ||
      ficha.isCompartilhadaComigo ||
      this.estado.fichaVinculadaId !== ficha.id
    ) {
      return;
    }

    this.limparTimerEspelhamento();
    const resumo = extrairResumoMembroDaFicha(
      ficha,
      user.uid,
      obterNomeJogadorSessao(user),
      { online: true, atualizadoEm: this.timers.now() }
    );
    this.ultimoHashCombateEnviado = gerarHashResumoCombate(resumo);
  }

  /**
   * Reseta o cronômetro local de inatividade (Trava 2) quando há interação do usuário.
   */
  public registrarAtividade(): void {
    if (this.estado.estadoConexao !== 'conectado' || !this.estado.mesaAtiva) {
      return;
    }
    this.iniciarOuResetarTimerInatividade();
  }

  /**
   * Vincula ou troca a ficha ativa do jogador nesta sessão, persistindo em AsyncStorage
   * e sincronizando o resumo inicial caso esteja conectado.
   */
  public async vincularFichaNaSessao(ficha: FichaPersonagem): Promise<void> {
    const mesa = this.estado.mesaAtiva;
    const user = this.usuarioAtual;
    if (
      !mesa ||
      !ficha ||
      ficha.isCompartilhadaComigo ||
      this.estado.papelNaMesa === 'mestre' ||
      (user?.uid && mesa.mestreUid === user.uid)
    ) {
      return;
    }

    await salvarUltimaFichaDaSessao(mesa.id, ficha.id, this.storage);
    this.limparTimerEspelhamento();
    this.ultimoHashCombateEnviado = null;

    this.emitirEstado({ fichaVinculadaId: ficha.id });

    if (this.estado.estadoConexao === 'conectado' && user?.uid) {
      this.registrarAtividade();
      const resumo = extrairResumoMembroDaFicha(
        ficha,
        user.uid,
        obterNomeJogadorSessao(user),
        { online: true, atualizadoEm: this.timers.now() }
      );
      this.ultimoHashCombateEnviado = gerarHashResumoCombate(resumo);
      await this.service.atualizarResumoMembroSessao(mesa.id, user.uid, resumo);
    }
  }

  public async obterUltimaFichaSalva(sessionId: string): Promise<string | null> {
    return obterUltimaFichaDaSessao(sessionId, this.storage);
  }

  /**
   * Trava 3 — Chamado quando o app vai para `background`/`inactive` (Android/iOS)
   * ou a aba fica `hidden` (Web/Electron).
   */
  public aoIrParaSegundoPlano(): void {
    if (this.estado.estadoConexao !== 'conectado' || !this.estado.mesaAtiva) {
      return;
    }
    if (this.timerBackground !== null) {
      return;
    }

    this.backgroundDesdeTimestamp = this.timers.now();
    this.timerBackground = this.timers.setTimeout(() => {
      this.acionarTravaBackground();
    }, this.timeoutBackgroundMs);
  }

  /**
   * Trava 3 — Chamado quando o app volta para `active` (Android/iOS)
   * ou a aba volta para `visible` (Web/Electron).
   */
  public aoVoltarParaPrimeiroPlano(): void {
    const mesa = this.estado.mesaAtiva;
    if (!mesa) {
      this.limparTimerBackground();
      return;
    }

    const agora = this.timers.now();
    const backgroundDesde = this.backgroundDesdeTimestamp;
    this.limparTimerBackground();

    // Se já havia pausado por background, reconecta automaticamente ao retornar
    if (this.estado.estadoConexao === 'pausado_background') {
      void this.reconectar();
      return;
    }

    // Se estava conectado e voltou antes do timer disparar, verifica se o SO suspendeu timers
    if (this.estado.estadoConexao === 'conectado') {
      if (backgroundDesde !== null && agora - backgroundDesde >= this.timeoutBackgroundMs) {
        // Ficou além de timeoutBackgroundMs em background com timer suspenso pelo SO: reconecta limpo verificando status
        this.desconectarTodosListeners();
        if (this.service.obterSessaoPorId) {
          this.emitirEstado({
            estadoConexao: 'pausado_background',
            avisoSessao: 'Reconectando à sessão...',
          });
          void this.reconectar();
        } else {
          this.conectarListeners(mesa, this.estado.papelNaMesa ?? 'jogador');
        }
        return;
      }

      if (
        this.ultimaAtividadeTimestamp > 0 &&
        agora - this.ultimaAtividadeTimestamp >= this.timeoutInatividadeMs
      ) {
        this.acionarTravaInatividade();
      }
    }
  }

  /**
   * Requisito 3: Espelhamento de ficha com debounce de 1,5s e comparação de hash.
   * Fora de sessão conectada ou para fichas não vinculadas: NO-OP absoluto (zero chamadas ao sessionService).
   */
  public agendarEspelhamentoFicha(ficha: FichaPersonagem): void {
    const mesa = this.estado.mesaAtiva;
    const user = this.usuarioAtual;

    if (
      !mesa ||
      !user?.uid ||
      this.estado.papelNaMesa !== 'jogador' ||
      mesa.mestreUid === user.uid ||
      this.estado.estadoConexao !== 'conectado' ||
      !this.estado.fichaVinculadaId ||
      ficha.isCompartilhadaComigo ||
      ficha.id !== this.estado.fichaVinculadaId
    ) {
      return;
    }

    this.registrarAtividade();

    const resumo = extrairResumoMembroDaFicha(
      ficha,
      user.uid,
      obterNomeJogadorSessao(user),
      { online: true, atualizadoEm: this.timers.now() }
    );
    const hashAtual = gerarHashResumoCombate(resumo);

    // Se nenhum campo de combate mudou em relação ao último enviado, cancela debounce pendente e sai
    if (this.ultimoHashCombateEnviado === hashAtual) {
      this.limparTimerEspelhamento();
      return;
    }

    this.fichaPendenteEspelhamento = ficha;
    if (this.timerEspelhamento !== null) {
      this.timers.clearTimeout(this.timerEspelhamento);
    }

    const sessionIdAlvo = mesa.id;
    const uidAlvo = user.uid;

    this.timerEspelhamento = this.timers.setTimeout(() => {
      this.timerEspelhamento = null;
      void this.executarEnvioEspelhamento(sessionIdAlvo, uidAlvo);
    }, this.debounceEspelhamentoMs);
  }

  /**
   * Envia imediatamente eventual resumo de combate pendente (ex: ao sair da tela da ficha),
   * respeitando integralmente o hash de combate e o estado `'conectado'`.
   */
  public async flushEspelhamentoFicha(fichaAtual?: FichaPersonagem | null): Promise<void> {
    const mesa = this.estado.mesaAtiva;
    const user = this.usuarioAtual;

    if (this.timerEspelhamento !== null) {
      this.timers.clearTimeout(this.timerEspelhamento);
      this.timerEspelhamento = null;
    }

    const fichaAlvo = fichaAtual ?? this.fichaPendenteEspelhamento;
    this.fichaPendenteEspelhamento = null;

    if (
      !mesa ||
      !user?.uid ||
      !fichaAlvo ||
      this.estado.papelNaMesa !== 'jogador' ||
      mesa.mestreUid === user.uid ||
      this.estado.estadoConexao !== 'conectado' ||
      !this.estado.fichaVinculadaId ||
      fichaAlvo.isCompartilhadaComigo ||
      fichaAlvo.id !== this.estado.fichaVinculadaId
    ) {
      return;
    }

    this.fichaPendenteEspelhamento = fichaAlvo;
    await this.executarEnvioEspelhamento(mesa.id, user.uid);
  }

  private async executarEnvioEspelhamento(sessionId: string, uid: string): Promise<void> {
    const fichaAlvo = this.fichaPendenteEspelhamento;
    this.fichaPendenteEspelhamento = null;

    if (
      !fichaAlvo ||
      !this.estado.mesaAtiva ||
      this.estado.mesaAtiva.id !== sessionId ||
      this.estado.estadoConexao !== 'conectado' ||
      this.estado.fichaVinculadaId !== fichaAlvo.id ||
      this.usuarioAtual?.uid !== uid
    ) {
      return;
    }

    const resumo = extrairResumoMembroDaFicha(
      fichaAlvo,
      uid,
      obterNomeJogadorSessao(this.usuarioAtual),
      { online: true, atualizadoEm: this.timers.now() }
    );
    const hashAtual = gerarHashResumoCombate(resumo);

    if (this.ultimoHashCombateEnviado === hashAtual) {
      return;
    }

    this.ultimoHashCombateEnviado = hashAtual;
    try {
      await this.service.atualizarResumoMembroSessao(sessionId, uid, resumo);
    } catch (err) {
      // Permite nova tentativa em edição futura caso ocorra erro de rede
      this.ultimoHashCombateEnviado = null;
      console.warn('Erro ao espelhar resumo de combate na sessão:', err);
    }
  }

  /**
   * Envia uma rolagem para a sessão ativa, atualiza o log local de forma otimista
   * imediata e reseta o timer de inatividade.
   * Fora de sessão conectada: NO-OP (zero chamadas ao sessionService).
   */
  public async enviarRolagem(rolagem: NovaRolagemSessaoInput): Promise<RolagemSessao | null> {
    const mesa = this.estado.mesaAtiva;
    if (!mesa || this.estado.estadoConexao !== 'conectado') {
      return null;
    }

    this.registrarAtividade();
    const criadoEmSeguro = Math.max(
      typeof rolagem.criadoEm === 'number' && Number.isFinite(rolagem.criadoEm)
        ? Math.trunc(rolagem.criadoEm)
        : this.timers.now(),
      (this.estado.entrouEmTimestamp ?? 0) + 1
    );
    const criada = await this.service.enviarRolagemSessao(mesa.id, {
      ...rolagem,
      criadoEm: criadoEmSeguro,
    });

    // Garante que a rolagem recém-criada apareça imediatamente no Log e dispare a animação,
    // mesmo antes do snapshot remoto chegar (deduplicado por id).
    if (criada && this.estado.mesaAtiva?.id === mesa.id) {
      const jaExiste = this.estado.rolagensAoVivo.some((r) => r.id === criada.id);
      if (!jaExiste) {
        const atualizadas = [criada, ...this.estado.rolagensAoVivo]
          .sort((a, b) => b.criadoEm - a.criadoEm)
          .slice(0, this.limiteRolagens);
        this.emitirEstado({ rolagensAoVivo: atualizadas });
      }
    }

    return criada;
  }

  /**
   * Limpeza definitiva ao desmontar o app/hook.
   */
  public destruir(): void {
    this.desconectarTodosListeners();
    this.limparTimerInatividade();
    this.limparTimerBackground();
    this.limparTimerEspelhamento();
  }
}
