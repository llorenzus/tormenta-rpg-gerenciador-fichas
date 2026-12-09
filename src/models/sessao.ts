import {
  FichaPersonagem,
  PericiaItem,
  calcularCaTotal,
  calcularResistencia,
  calcularTotalPericia,
  obterPmMaxEfetivo,
  obterPvMaxEfetivo,
} from './ficha';
import {
  DadoRolado,
  MAX_DADOS_POR_ROLAGEM,
  MAX_LADOS_DADO,
  MIN_LADOS_DADO,
} from '../utils/diceRoller';

export type StatusSessao = 'ao_vivo' | 'pausada';

export interface MesaCampanha {
  id: string;
  nome: string;
  codigoConvite: string;
  mestreUid: string;
  mestreNome: string;
  status: StatusSessao;
  participantesUids: string[];
  criadaEm: number;
  atualizadaEm: number;
  ultimaSessaoEm?: number;
}

export type VisibilidadeFichaSessao = 'mestre' | 'selecionados' | 'grupo';

export type TipoAjusteMestre = 'pv' | 'pm' | 'pe' | 'recursos' | 'condicoes';

export interface AjusteMestreMembro {
  id: string;
  tipo: TipoAjusteMestre;
  deltaPv?: number;
  deltaPm?: number;
  deltaPe?: number;
  pvAtual?: number;
  pmAtual?: number;
  peAtual?: number;
  condicoes?: string[];
  criadoEm: number;
}

export interface MembroSessao {
  uid: string;
  jogadorNome: string;
  characterId: string;
  nomePersonagem: string;
  pvAtual: number;
  pvMax: number;
  pmAtual: number;
  pmMax: number;
  peAtual: number;
  peMax: number;
  ca: number;
  fortitude: number;
  reflexos: number;
  vontade: number;
  percepcao: number;
  condicoes: string[];
  online: boolean;
  atualizadoEm: number;
  ajusteMestre?: AjusteMestreMembro;
  visibilidadeFicha?: VisibilidadeFichaSessao;
  autorizadosVerFichaUids?: string[];
}

export function normalizarVisibilidadeFicha(valor: unknown): VisibilidadeFichaSessao {
  if (valor === 'selecionados' || valor === 'grupo') {
    return valor;
  }
  return 'mestre';
}

/**
 * Verifica se o usuário atual (`usuarioUid`) tem permissão de visualização
 * da ficha completa de `membro` dentro da sessão:
 * - Mestre sempre pode inspecionar fichas vinculadas à sua mesa.
 * - Colegas da mesa só podem ver se o dono habilitou `'grupo'` ou incluiu o UID em `'selecionados'`.
 * (A segurança real no servidor é garantida por `characters/{id}.sharedWithUids` em `firestore.rules`.)
 */
export function podeVerFichaDoMembro(
  membro: Pick<MembroSessao, 'uid' | 'characterId' | 'visibilidadeFicha' | 'autorizadosVerFichaUids'>,
  usuarioUid: string | null | undefined,
  mestreUid: string | null | undefined
): boolean {
  const viewer = typeof usuarioUid === 'string' ? usuarioUid.trim() : '';
  if (!viewer || !membro.characterId?.trim()) return false;
  if (membro.uid === viewer) return false;
  if (mestreUid && viewer === mestreUid.trim()) return true;

  const visibilidade = normalizarVisibilidadeFicha(membro.visibilidadeFicha);
  if (visibilidade === 'grupo') return true;
  if (visibilidade === 'selecionados') {
    return Array.isArray(membro.autorizadosVerFichaUids) &&
      membro.autorizadosVerFichaUids.includes(viewer);
  }
  return false;
}

/**
 * Tempo máximo (2h15m — superior à trava de inatividade de 2h) para considerar
 * uma presença `online: true` como ativa sem exigir heartbeats periódicos.
 */
export const TIMEOUT_PRESENCA_OBSOLETA_MS = (2 * 60 + 15) * 60 * 1000;

/**
 * Determina se um membro deve ser exibido como efetivamente online na mesa,
 * protegendo contra encerramentos abruptos (queda de energia/fechamento forçado)
 * sem gastar nenhuma escrita extra no Firestore.
 */
export function ehMembroOnlineEfetivo(
  membro: Pick<MembroSessao, 'online' | 'atualizadoEm'>,
  agora: number = Date.now(),
  limiteMs: number = TIMEOUT_PRESENCA_OBSOLETA_MS
): boolean {
  if (!membro || !membro.online) return false;
  if (!Number.isFinite(membro.atualizadoEm) || membro.atualizadoEm <= 0) return true;
  return agora - membro.atualizadoEm <= limiteMs;
}

/**
 * Conta quantas rolagens recentes ainda não foram visualizadas pelo usuário no Log (100% local,
 * zero custo no Firestore). Ignora rolagens criadas pelo próprio usuário e histórico anterior
 * ao `ultimoTimestampVisto`.
 */
export function contarRolagensNaoLidas(
  rolagens: RolagemSessao[],
  ultimoTimestampVisto: number,
  usuarioUid?: string | null
): number {
  if (!Array.isArray(rolagens) || rolagens.length === 0) return 0;
  const corte =
    typeof ultimoTimestampVisto === 'number' && Number.isFinite(ultimoTimestampVisto)
      ? ultimoTimestampVisto
      : 0;
  const uidProprio = typeof usuarioUid === 'string' ? usuarioUid.trim() : '';

  let count = 0;
  for (const r of rolagens) {
    if (!r || typeof r.criadoEm !== 'number') continue;
    if (r.criadoEm <= corte) continue;
    if (uidProprio && r.autorUid === uidProprio) continue;
    count += 1;
  }
  return count;
}

export interface RolagemSessao {
  id: string;
  autorUid: string;
  autorNome: string;
  personagemNome: string;
  origem: string;
  formula: string;
  dados: DadoRolado[];
  modificador: number;
  total: number;
  critico: boolean;
  falhaCritica: boolean;
  secreta: boolean;
  criadoEm: number;
}

export interface OpcoesResumoMembro {
  condicoes?: string[];
  online?: boolean;
  atualizadoEm?: number;
}

const ALFABETO_CONVITE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function normalizarTexto(valor: unknown, fallback = ''): string {
  if (typeof valor !== 'string') return fallback;
  const limpo = valor.trim();
  return limpo || fallback;
}

function normalizarNumeroInteiro(valor: unknown, fallback = 0): number {
  const num = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(num)) return fallback;
  return Math.trunc(num);
}

function normalizarTimestamp(valor: unknown, fallback: number): number {
  if (typeof valor === 'number' && Number.isFinite(valor) && valor > 0) {
    return Math.trunc(valor);
  }
  if (valor instanceof Date && Number.isFinite(valor.getTime())) {
    return valor.getTime();
  }
  if (valor && typeof valor === 'object') {
    const obj = valor as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      if (Number.isFinite(ms) && ms > 0) return Math.trunc(ms);
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const nanos = typeof obj.nanoseconds === 'number' && Number.isFinite(obj.nanoseconds)
        ? obj.nanoseconds
        : 0;
      return Math.trunc(obj.seconds * 1000 + nanos / 1_000_000);
    }
  }
  if (typeof valor === 'string' && valor.trim()) {
    const parsed = Number(valor);
    if (Number.isFinite(parsed) && parsed > 0) return Math.trunc(parsed);
  }
  return fallback;
}

function normalizarListaStringsUnicas(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  const resultado: string[] = [];

  for (const item of valor) {
    if (typeof item !== 'string') continue;
    const limpo = item.trim();
    if (!limpo || vistos.has(limpo)) continue;
    vistos.add(limpo);
    resultado.push(limpo);
  }

  return resultado;
}

function normalizarChaveSemAcento(texto: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function normalizarStatusSessao(valor: unknown): StatusSessao {
  return valor === 'ao_vivo' ? 'ao_vivo' : 'pausada';
}

export function normalizarCodigoConvite(valor: unknown): string {
  if (typeof valor !== 'string') return '';
  return valor
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function gerarCodigoConvite(
  tamanho: number = 6,
  rng: () => number = Math.random
): string {
  const comprimento = Math.max(4, Math.min(12, Math.trunc(tamanho) || 6));
  let codigo = '';
  for (let i = 0; i < comprimento; i++) {
    const amostra = rng();
    const clamped = Number.isFinite(amostra) ? Math.min(Math.max(amostra, 0), 0.999999999999) : 0;
    const idx = Math.floor(clamped * ALFABETO_CONVITE.length);
    codigo += ALFABETO_CONVITE[idx];
  }
  return codigo;
}

export function normalizarMesaCampanha(
  raw: (Partial<MesaCampanha> & Record<string, unknown>) | null | undefined,
  fallbackId = ''
): MesaCampanha {
  const dados = raw && typeof raw === 'object' ? raw : {};
  const agora = Date.now();
  const criadaEm = normalizarTimestamp(dados.criadaEm, agora);
  const atualizadaEm = normalizarTimestamp(dados.atualizadaEm, criadaEm);
  const ultimaSessaoEm =
    dados.ultimaSessaoEm !== undefined && dados.ultimaSessaoEm !== null
      ? normalizarTimestamp(dados.ultimaSessaoEm, 0)
      : 0;

  const mesa: MesaCampanha = {
    id: normalizarTexto(dados.id, fallbackId),
    nome: normalizarTexto(dados.nome, 'Mesa sem nome'),
    codigoConvite: normalizarCodigoConvite(dados.codigoConvite),
    mestreUid: normalizarTexto(dados.mestreUid, ''),
    mestreNome: normalizarTexto(dados.mestreNome, 'Mestre'),
    status: normalizarStatusSessao(dados.status),
    participantesUids: normalizarListaStringsUnicas(dados.participantesUids),
    criadaEm,
    atualizadaEm,
  };

  if (ultimaSessaoEm > 0) {
    mesa.ultimaSessaoEm = ultimaSessaoEm;
  }

  return mesa;
}

function normalizarTipoAjusteMestre(valor: unknown): TipoAjusteMestre {
  if (
    valor === 'pv' ||
    valor === 'pm' ||
    valor === 'pe' ||
    valor === 'recursos' ||
    valor === 'condicoes'
  ) {
    return valor;
  }
  return 'pv';
}

function normalizarAjusteMestre(valor: unknown): AjusteMestreMembro | undefined {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    return undefined;
  }
  const raw = valor as Record<string, unknown>;
  const id = normalizarTexto(raw.id, '').slice(0, 64);
  if (!id) return undefined;

  const tipo: TipoAjusteMestre = normalizarTipoAjusteMestre(raw.tipo);
  const criadoEm = normalizarTimestamp(raw.criadoEm, 0);
  if (criadoEm <= 0) return undefined;

  const ajuste: AjusteMestreMembro = {
    id,
    tipo,
    criadoEm,
  };

  if (raw.deltaPv !== undefined && raw.deltaPv !== null && Number.isFinite(Number(raw.deltaPv))) {
    ajuste.deltaPv = Math.trunc(Number(raw.deltaPv));
  }
  if (raw.deltaPm !== undefined && raw.deltaPm !== null && Number.isFinite(Number(raw.deltaPm))) {
    ajuste.deltaPm = Math.trunc(Number(raw.deltaPm));
  }
  if (raw.deltaPe !== undefined && raw.deltaPe !== null && Number.isFinite(Number(raw.deltaPe))) {
    ajuste.deltaPe = Math.trunc(Number(raw.deltaPe));
  }
  if (raw.pvAtual !== undefined && raw.pvAtual !== null && Number.isFinite(Number(raw.pvAtual))) {
    ajuste.pvAtual = Math.trunc(Number(raw.pvAtual));
  }
  if (raw.pmAtual !== undefined && raw.pmAtual !== null && Number.isFinite(Number(raw.pmAtual))) {
    ajuste.pmAtual = Math.trunc(Number(raw.pmAtual));
  }
  if (raw.peAtual !== undefined && raw.peAtual !== null && Number.isFinite(Number(raw.peAtual))) {
    ajuste.peAtual = Math.trunc(Number(raw.peAtual));
  }
  if (Array.isArray(raw.condicoes)) {
    ajuste.condicoes = normalizarListaStringsUnicas(raw.condicoes).slice(0, 30);
  }

  return ajuste;
}

export function normalizarMembroSessao(
  raw: (Partial<MembroSessao> & Record<string, unknown>) | null | undefined,
  fallbackUid = ''
): MembroSessao {
  const dados = raw && typeof raw === 'object' ? raw : {};
  const agora = Date.now();
  const ajusteMestre = normalizarAjusteMestre(dados.ajusteMestre);

  const normalizado: MembroSessao = {
    uid: normalizarTexto(dados.uid, fallbackUid),
    jogadorNome: normalizarTexto(dados.jogadorNome, 'Jogador'),
    characterId: normalizarTexto(dados.characterId, ''),
    nomePersonagem: normalizarTexto(dados.nomePersonagem, 'Sem Nome'),
    pvAtual: normalizarNumeroInteiro(dados.pvAtual, 0),
    pvMax: Math.max(1, normalizarNumeroInteiro(dados.pvMax, 1)),
    pmAtual: normalizarNumeroInteiro(dados.pmAtual, 0),
    pmMax: Math.max(0, normalizarNumeroInteiro(dados.pmMax, 0)),
    peAtual: normalizarNumeroInteiro(dados.peAtual, 0),
    peMax: Math.max(0, normalizarNumeroInteiro(dados.peMax, 0)),
    ca: normalizarNumeroInteiro(dados.ca, 10),
    fortitude: normalizarNumeroInteiro(dados.fortitude, 0),
    reflexos: normalizarNumeroInteiro(dados.reflexos, 0),
    vontade: normalizarNumeroInteiro(dados.vontade, 0),
    percepcao: normalizarNumeroInteiro(dados.percepcao, 0),
    condicoes: normalizarListaStringsUnicas(dados.condicoes),
    online: Boolean(dados.online),
    atualizadoEm: normalizarTimestamp(dados.atualizadoEm, agora),
  };

  if (ajusteMestre) {
    normalizado.ajusteMestre = ajusteMestre;
  }
  if (dados.visibilidadeFicha !== undefined) {
    normalizado.visibilidadeFicha = normalizarVisibilidadeFicha(dados.visibilidadeFicha);
  }
  if (Array.isArray(dados.autorizadosVerFichaUids)) {
    normalizado.autorizadosVerFichaUids = normalizarListaStringsUnicas(
      dados.autorizadosVerFichaUids
    ).slice(0, 50);
  }

  return normalizado;
}

function normalizarDadosRolados(valor: unknown): DadoRolado[] {
  if (!Array.isArray(valor)) return [];

  const resultado: DadoRolado[] = [];
  for (const item of valor) {
    if (resultado.length >= MAX_DADOS_POR_ROLAGEM) break;
    if (!item || typeof item !== 'object') continue;

    const rawDado = item as Record<string, unknown>;
    const lados = normalizarNumeroInteiro(rawDado.lados, 0);
    if (lados < MIN_LADOS_DADO || lados > MAX_LADOS_DADO) continue;

    const face = normalizarNumeroInteiro(rawDado.resultado, 1);
    const faceSegura = Math.min(Math.max(face, 1), lados);
    const sinal: 1 | -1 = rawDado.sinal === -1 ? -1 : 1;

    const dadoNormalizado: DadoRolado = {
      lados,
      resultado: faceSegura,
      sinal,
    };

    if (rawDado.descartado === true) {
      dadoNormalizado.descartado = true;
    }

    resultado.push(dadoNormalizado);
  }

  return resultado;
}

export function normalizarRolagemSessao(
  raw: (Partial<RolagemSessao> & Record<string, unknown>) | null | undefined,
  fallbackId = ''
): RolagemSessao {
  const dados = raw && typeof raw === 'object' ? raw : {};
  const agora = Date.now();
  const dadosNormalizados = normalizarDadosRolados(dados.dados);
  const modificador = normalizarNumeroInteiro(dados.modificador, 0);

  const somaCalculada =
    dadosNormalizados.reduce(
      (acc, dado) => (dado.descartado ? acc : acc + dado.resultado * dado.sinal),
      0
    ) + modificador;

  const total =
    dados.total !== undefined && dados.total !== null && Number.isFinite(Number(dados.total))
      ? normalizarNumeroInteiro(dados.total, somaCalculada)
      : somaCalculada;

  return {
    id: normalizarTexto(dados.id, fallbackId),
    autorUid: normalizarTexto(dados.autorUid, ''),
    autorNome: normalizarTexto(dados.autorNome, 'Jogador'),
    personagemNome: normalizarTexto(dados.personagemNome, ''),
    origem: normalizarTexto(dados.origem, 'Rolagem livre'),
    formula: normalizarTexto(dados.formula, ''),
    dados: dadosNormalizados,
    modificador,
    total,
    critico: Boolean(dados.critico),
    falhaCritica: Boolean(dados.falhaCritica),
    secreta: Boolean(dados.secreta),
    criadoEm: normalizarTimestamp(dados.criadoEm, agora),
  };
}

function calcularPercepcaoDaFicha(ficha: FichaPersonagem): number {
  const pericias = Array.isArray(ficha.pericias) ? ficha.pericias : [];
  const percepcao = pericias.find(
    (p) => normalizarChaveSemAcento(p?.nome) === 'percepcao'
  );

  if (percepcao) {
    return calcularTotalPericia(ficha, percepcao);
  }

  const fallbackPercepcao: PericiaItem = {
    id: 'percepcao-fallback',
    nome: 'Percepção',
    atributoChave: 'SAB',
    treinada: false,
    outrosBonus: 0,
  };
  return calcularTotalPericia(ficha, fallbackPercepcao);
}

/**
 * Extrai o resumo leve de combate e status de um personagem para sincronização
 * em tempo real na sessão online, reaproveitando os cálculos oficiais de `ficha.ts`.
 */
export function extrairResumoMembroDaFicha(
  ficha: FichaPersonagem,
  uid: string,
  jogadorNome: string,
  opcoes?: OpcoesResumoMembro
): MembroSessao {
  const pvMax = obterPvMaxEfetivo(ficha);
  const pmMax = obterPmMaxEfetivo(ficha);
  const peMax = Math.max(0, normalizarNumeroInteiro(ficha.peTotal, 0));

  return normalizarMembroSessao({
    uid,
    jogadorNome: normalizarTexto(jogadorNome, normalizarTexto(ficha.jogador, 'Jogador')),
    characterId: ficha.id,
    nomePersonagem: normalizarTexto(ficha.nomePersonagem, 'Sem Nome'),
    pvAtual: normalizarNumeroInteiro(ficha.pvAtual, 0),
    pvMax,
    pmAtual: normalizarNumeroInteiro(ficha.pmAtual, 0),
    pmMax,
    peAtual: normalizarNumeroInteiro(ficha.peAtual, 0),
    peMax,
    ca: calcularCaTotal(ficha),
    fortitude: calcularResistencia(ficha, 'fortitude'),
    reflexos: calcularResistencia(ficha, 'reflexos'),
    vontade: calcularResistencia(ficha, 'vontade'),
    percepcao: calcularPercepcaoDaFicha(ficha),
    condicoes: opcoes?.condicoes ?? ficha.condicoes ?? [],
    online: opcoes?.online ?? true,
    atualizadoEm: opcoes?.atualizadoEm ?? Date.now(),
  });
}
