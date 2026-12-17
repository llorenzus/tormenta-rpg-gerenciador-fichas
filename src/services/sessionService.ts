import {
  Unsubscribe,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { FichaPersonagem } from '../models/ficha';
import {
  MesaCampanha,
  MembroSessao,
  RolagemSessao,
  StatusSessao,
  extrairResumoMembroDaFicha,
  gerarCodigoConvite,
  normalizarCodigoConvite,
  normalizarMesaCampanha,
  normalizarMembroSessao,
  normalizarRolagemSessao,
} from '../models/sessao';
import {
  ESTADO_COMBATE_INICIAL,
  ESTADO_COMBATE_PRIVADO_INICIAL,
  EstadoCombatePrivadoMestre,
  EstadoCombateSessao,
  normalizarEstadoCombatePrivado,
  normalizarEstadoCombateSessao,
} from '../models/combate';
import { MAX_DADOS_POR_ROLAGEM, MAX_TAMANHO_FORMULA } from '../utils/diceRoller';
import { db, isFirebaseConfigured } from './firebase';

export const PREFIXO_CODIGO_MESA = 'TRPG';
export const TAMANHO_SUFIXO_CODIGO_MESA = 4;
export const LIMITE_ROLAGENS_PADRAO = 20;
export const MAX_LIMITE_ROLAGENS = 100;
export const CACHE_TTL_MESAS_MS = 3 * 60 * 1000;
export const CACHE_TTL_MEMBROS_MS = 3 * 60 * 1000;

interface EntradaCache<T> {
  dados: T;
  expiraEm: number;
}

const cacheMinhasMesas = new Map<string, EntradaCache<MesaCampanha[]>>();
const cacheMembrosMesa = new Map<string, EntradaCache<MembroSessao[]>>();

export function invalidarCacheMinhasMesas(uid?: string): void {
  if (uid && uid.trim()) {
    cacheMinhasMesas.delete(uid.trim());
    return;
  }
  cacheMinhasMesas.clear();
}

export function invalidarCacheMembrosMesa(sessionId?: string): void {
  if (sessionId && sessionId.trim()) {
    cacheMembrosMesa.delete(sessionId.trim());
    return;
  }
  cacheMembrosMesa.clear();
}

export function obterCacheMinhasMesas(
  uid: string,
  agora: number = Date.now()
): MesaCampanha[] | null {
  const chave = typeof uid === 'string' ? uid.trim() : '';
  if (!chave) return null;
  const entrada = cacheMinhasMesas.get(chave);
  if (!entrada) return null;
  if (entrada.expiraEm <= agora) {
    cacheMinhasMesas.delete(chave);
    return null;
  }
  return [...entrada.dados];
}

export function salvarCacheMinhasMesas(
  uid: string,
  mesas: MesaCampanha[],
  agora: number = Date.now(),
  ttlMs: number = CACHE_TTL_MESAS_MS
): void {
  const chave = typeof uid === 'string' ? uid.trim() : '';
  if (!chave) return;
  cacheMinhasMesas.set(chave, {
    dados: [...mesas],
    expiraEm: agora + ttlMs,
  });
}

export function obterCacheMembrosMesa(
  sessionId: string,
  agora: number = Date.now()
): MembroSessao[] | null {
  const chave = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!chave) return null;
  const entrada = cacheMembrosMesa.get(chave);
  if (!entrada) return null;
  if (entrada.expiraEm <= agora) {
    cacheMembrosMesa.delete(chave);
    return null;
  }
  return [...entrada.dados];
}

export function salvarCacheMembrosMesa(
  sessionId: string,
  membros: MembroSessao[],
  agora: number = Date.now(),
  ttlMs: number = CACHE_TTL_MEMBROS_MS
): void {
  const chave = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!chave) return;
  cacheMembrosMesa.set(chave, {
    dados: [...membros],
    expiraEm: agora + ttlMs,
  });
}
export const MAX_TAMANHO_NOME_MESA = 100;
export const MAX_TAMANHO_NOME_AUTOR = 80;
export const MAX_TAMANHO_NOME_PERSONAGEM = 120;
export const MAX_TAMANHO_ORIGEM_ROLAGEM = 120;
export const MAX_TAMANHO_CHARACTER_ID = 64;
export const MAX_CONDICOES_MEMBRO = 30;
export const MAX_TENTATIVAS_CODIGO_UNICO = 5;
/** Subcoleções vinculadas à sessão limpas automaticamente ao excluir a mesa */
export const SUBCOLECOES_SESSAO_LIMPEZA = ['rolls', 'members', 'combat', 'combat_private'] as const;

export interface UsuarioSessaoInput {
  uid: string;
  displayName?: string | null;
  email?: string | null;
}

export interface ConviteSessao {
  codigo: string;
  codigoChave: string;
  sessionId: string;
  mestreUid: string;
  nomeMesa: string;
  criadaEm: number;
}

export interface ResultadoEntradaMesa {
  mesa: MesaCampanha;
  membro?: MembroSessao;
}

export type NovaRolagemSessaoInput = Omit<RolagemSessao, 'id' | 'criadoEm'> & {
  id?: string;
  criadoEm?: number;
};

export interface OpcoesObservarRolagens {
  ehMestre?: boolean;
  usuarioUid?: string;
  onError?: (error: Error) => void;
}

function ehObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    return false;
  }
  const proto = Object.getPrototypeOf(valor);
  return proto === Object.prototype || proto === null;
}

function limitarTexto(valor: string, maxLen: number): string {
  const limpo = valor.trim();
  return limpo.length > maxLen ? limpo.slice(0, maxLen) : limpo;
}

function normalizarInteiroSeguro(valor: unknown, fallback = 0): number {
  const num = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(num)) return fallback;
  return Math.trunc(num);
}

function extrairNomeUsuario(user: UsuarioSessaoInput, fallback = 'Jogador'): string {
  const base =
    user.displayName?.trim() ||
    user.email?.split('@')[0]?.trim() ||
    fallback;
  return limitarTexto(base, MAX_TAMANHO_NOME_AUTOR) || fallback;
}

function normalizarMesaComCodigoAmigavel(
  raw: (Partial<MesaCampanha> & Record<string, unknown>) | null | undefined,
  fallbackId = ''
): MesaCampanha {
  const mesa = normalizarMesaCampanha(raw, fallbackId);
  return {
    ...mesa,
    codigoConvite: formatarCodigoConviteAmigavel(mesa.codigoConvite),
  };
}

function exigirFirebaseConfigurado(): void {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase não está configurado para operar sessões online.');
  }
}

// ========================================================
// Funções Puras de Código, Validação, Sanitização e Filtro
// ========================================================

/**
 * Gera código curto e amigável para mesas de campanha no formato `TRPG-4F9K`.
 * Evita caracteres visualmente ambíguos (0, O, 1, I) reaproveitando `gerarCodigoConvite`.
 */
export function gerarCodigoMesa(rng: () => number = Math.random): string {
  const sufixo = gerarCodigoConvite(TAMANHO_SUFIXO_CODIGO_MESA, rng);
  return `${PREFIXO_CODIGO_MESA}-${sufixo}`;
}

/**
 * Converte qualquer variação de código de convite (com hífen, espaços ou minúsculas)
 * para a chave canônica usada como ID em `session_invites/{codigo}`.
 */
export function normalizarChaveConvite(codigo: unknown): string {
  return normalizarCodigoConvite(codigo);
}

/**
 * Formata um código de convite para exibição amigável (ex: `TRPG4F9K` -> `TRPG-4F9K`).
 */
export function formatarCodigoConviteAmigavel(codigo: unknown): string {
  const chave = normalizarChaveConvite(codigo);
  if (!chave) return '';
  if (
    chave.startsWith(PREFIXO_CODIGO_MESA) &&
    chave.length === PREFIXO_CODIGO_MESA.length + TAMANHO_SUFIXO_CODIGO_MESA
  ) {
    return `${PREFIXO_CODIGO_MESA}-${chave.slice(PREFIXO_CODIGO_MESA.length)}`;
  }
  return chave;
}

export function validarUidUsuario(uid: unknown, rotulo = 'Usuário'): string {
  if (typeof uid !== 'string' || !uid.trim()) {
    throw new Error(`${rotulo} inválido: UID obrigatório.`);
  }
  const limpo = uid.trim();
  if (limpo.length > 128) {
    throw new Error(`${rotulo} inválido: UID excede o tamanho máximo permitido.`);
  }
  return limpo;
}

export function validarIdSessao(sessionId: unknown): string {
  if (typeof sessionId !== 'string' || !sessionId.trim()) {
    throw new Error('ID da sessão inválido ou ausente.');
  }
  const limpo = sessionId.trim();
  if (limpo.length > 64 || limpo.includes('/')) {
    throw new Error('ID da sessão possui formato inválido.');
  }
  return limpo;
}

export function validarNomeMesa(nomeMesa: unknown): string {
  if (typeof nomeMesa !== 'string' || !nomeMesa.trim()) {
    throw new Error('Informe um nome válido para a mesa de campanha.');
  }
  const limpo = nomeMesa.trim();
  if (limpo.length > MAX_TAMANHO_NOME_MESA) {
    throw new Error(`O nome da mesa deve ter no máximo ${MAX_TAMANHO_NOME_MESA} caracteres.`);
  }
  return limpo;
}

export function validarCodigoConviteEntrada(codigo: unknown): {
  codigoAmigavel: string;
  codigoChave: string;
} {
  if (typeof codigo !== 'string') {
    throw new Error('Código de convite inválido.');
  }
  const codigoChave = normalizarChaveConvite(codigo);
  if (codigoChave.length < 4 || codigoChave.length > 16) {
    throw new Error('Código de convite inválido. Verifique os caracteres informados.');
  }
  return {
    codigoAmigavel: formatarCodigoConviteAmigavel(codigoChave),
    codigoChave,
  };
}

export function validarStatusSessao(status: unknown): StatusSessao {
  if (status !== 'ao_vivo' && status !== 'pausada') {
    throw new Error('Status de sessão inválido. Use "ao_vivo" ou "pausada".');
  }
  return status;
}

export function normalizarLimiteRolagens(limite?: number): number {
  if (limite === undefined || limite === null || !Number.isFinite(limite)) {
    return LIMITE_ROLAGENS_PADRAO;
  }
  const inteiro = Math.trunc(limite);
  return Math.max(1, Math.min(MAX_LIMITE_ROLAGENS, inteiro));
}

/**
 * Remove recursivamente todas as chaves com valor `undefined` em objetos planos e arrays,
 * preservando valores especiais do Firestore (como FieldValue/Timestamp) e objetos Date.
 */
export function sanitizarPayloadFirestore<T>(valor: T): T {
  if (valor === null || valor === undefined || typeof valor !== 'object') {
    return valor;
  }

  if (Array.isArray(valor)) {
    const listaLimpa: unknown[] = [];
    for (const item of valor) {
      if (item !== undefined) {
        listaLimpa.push(sanitizarPayloadFirestore(item));
      }
    }
    return listaLimpa as unknown as T;
  }

  if (valor instanceof Date || !ehObjetoPlano(valor)) {
    return valor;
  }

  const objetoLimpo: Record<string, unknown> = {};
  for (const [chave, item] of Object.entries(valor)) {
    if (item !== undefined) {
      objetoLimpo[chave] = sanitizarPayloadFirestore(item);
    }
  }
  return objetoLimpo as T;
}

/**
 * Monta e sanitiza um payload parcial ou completo para `sessions/{sessionId}/members/{uid}`,
 * removendo campos desconhecidos, valores `undefined` e garantindo limites das regras do Firestore.
 */
export function prepararPayloadResumoMembro(
  uid: string,
  resumo: Partial<MembroSessao>,
  agora: number = Date.now()
): Record<string, unknown> {
  const uidValido = validarUidUsuario(uid, 'Membro');
  if (!resumo || typeof resumo !== 'object') {
    throw new Error('Resumo do membro inválido.');
  }

  const payload: Record<string, unknown> = {
    uid: uidValido,
    atualizadoEm:
      typeof resumo.atualizadoEm === 'number' &&
        Number.isFinite(resumo.atualizadoEm) &&
        resumo.atualizadoEm > 0
        ? Math.trunc(resumo.atualizadoEm)
        : agora,
  };

  if ('jogadorNome' in resumo && resumo.jogadorNome !== undefined) {
    const texto = typeof resumo.jogadorNome === 'string' ? limitarTexto(resumo.jogadorNome, MAX_TAMANHO_NOME_AUTOR) : '';
    payload.jogadorNome = texto || 'Jogador';
  }

  if ('characterId' in resumo && resumo.characterId !== undefined) {
    payload.characterId =
      typeof resumo.characterId === 'string'
        ? limitarTexto(resumo.characterId, MAX_TAMANHO_CHARACTER_ID)
        : '';
  }

  if ('nomePersonagem' in resumo && resumo.nomePersonagem !== undefined) {
    const texto =
      typeof resumo.nomePersonagem === 'string'
        ? limitarTexto(resumo.nomePersonagem, MAX_TAMANHO_NOME_PERSONAGEM)
        : '';
    payload.nomePersonagem = texto || 'Sem Nome';
  }

  if ('pvAtual' in resumo && resumo.pvAtual !== undefined) {
    payload.pvAtual = normalizarInteiroSeguro(resumo.pvAtual, 0);
  }
  if ('pvMax' in resumo && resumo.pvMax !== undefined) {
    payload.pvMax = Math.max(1, normalizarInteiroSeguro(resumo.pvMax, 1));
  }
  if ('pmAtual' in resumo && resumo.pmAtual !== undefined) {
    payload.pmAtual = normalizarInteiroSeguro(resumo.pmAtual, 0);
  }
  if ('pmMax' in resumo && resumo.pmMax !== undefined) {
    payload.pmMax = Math.max(0, normalizarInteiroSeguro(resumo.pmMax, 0));
  }
  if ('peAtual' in resumo && resumo.peAtual !== undefined) {
    payload.peAtual = normalizarInteiroSeguro(resumo.peAtual, 0);
  }
  if ('peMax' in resumo && resumo.peMax !== undefined) {
    payload.peMax = Math.max(0, normalizarInteiroSeguro(resumo.peMax, 0));
  }
  if ('ca' in resumo && resumo.ca !== undefined) {
    payload.ca = normalizarInteiroSeguro(resumo.ca, 10);
  }
  if ('fortitude' in resumo && resumo.fortitude !== undefined) {
    payload.fortitude = normalizarInteiroSeguro(resumo.fortitude, 0);
  }
  if ('reflexos' in resumo && resumo.reflexos !== undefined) {
    payload.reflexos = normalizarInteiroSeguro(resumo.reflexos, 0);
  }
  if ('vontade' in resumo && resumo.vontade !== undefined) {
    payload.vontade = normalizarInteiroSeguro(resumo.vontade, 0);
  }
  if ('percepcao' in resumo && resumo.percepcao !== undefined) {
    payload.percepcao = normalizarInteiroSeguro(resumo.percepcao, 0);
  }
  if ('condicoes' in resumo && resumo.condicoes !== undefined) {
    const lista = Array.isArray(resumo.condicoes) ? resumo.condicoes : [];
    const vistos = new Set<string>();
    const condicoesLimpas: string[] = [];
    for (const item of lista) {
      if (condicoesLimpas.length >= MAX_CONDICOES_MEMBRO) break;
      if (typeof item !== 'string') continue;
      const limpo = limitarTexto(item, 60);
      if (!limpo || vistos.has(limpo)) continue;
      vistos.add(limpo);
      condicoesLimpas.push(limpo);
    }
    payload.condicoes = condicoesLimpas;
  }
  if ('online' in resumo && resumo.online !== undefined) {
    payload.online = Boolean(resumo.online);
  }
  if ('ajusteMestre' in resumo && resumo.ajusteMestre && typeof resumo.ajusteMestre === 'object') {
    const rawAjuste = resumo.ajusteMestre;
    const idAjuste = typeof rawAjuste.id === 'string' ? limitarTexto(rawAjuste.id, 64) : '';
    const criadoEmAjuste =
      typeof rawAjuste.criadoEm === 'number' && Number.isFinite(rawAjuste.criadoEm) && rawAjuste.criadoEm > 0
        ? Math.trunc(rawAjuste.criadoEm)
        : agora;

    if (idAjuste) {
      const tipoAjuste =
        rawAjuste.tipo === 'pm' ||
          rawAjuste.tipo === 'pe' ||
          rawAjuste.tipo === 'recursos' ||
          rawAjuste.tipo === 'condicoes'
          ? rawAjuste.tipo
          : 'pv';
      const ajusteLimpo: Record<string, unknown> = {
        id: idAjuste,
        tipo: tipoAjuste,
        criadoEm: criadoEmAjuste,
      };
      if (rawAjuste.deltaPv !== undefined && Number.isFinite(Number(rawAjuste.deltaPv))) {
        ajusteLimpo.deltaPv = Math.trunc(Number(rawAjuste.deltaPv));
      }
      if (rawAjuste.deltaPm !== undefined && Number.isFinite(Number(rawAjuste.deltaPm))) {
        ajusteLimpo.deltaPm = Math.trunc(Number(rawAjuste.deltaPm));
      }
      if (rawAjuste.deltaPe !== undefined && Number.isFinite(Number(rawAjuste.deltaPe))) {
        ajusteLimpo.deltaPe = Math.trunc(Number(rawAjuste.deltaPe));
      }
      if (rawAjuste.pvAtual !== undefined && Number.isFinite(Number(rawAjuste.pvAtual))) {
        ajusteLimpo.pvAtual = Math.trunc(Number(rawAjuste.pvAtual));
      }
      if (rawAjuste.pmAtual !== undefined && Number.isFinite(Number(rawAjuste.pmAtual))) {
        ajusteLimpo.pmAtual = Math.trunc(Number(rawAjuste.pmAtual));
      }
      if (rawAjuste.peAtual !== undefined && Number.isFinite(Number(rawAjuste.peAtual))) {
        ajusteLimpo.peAtual = Math.trunc(Number(rawAjuste.peAtual));
      }
      if (Array.isArray(rawAjuste.condicoes)) {
        const vistos = new Set<string>();
        const conds: string[] = [];
        for (const item of rawAjuste.condicoes) {
          if (conds.length >= MAX_CONDICOES_MEMBRO) break;
          if (typeof item !== 'string') continue;
          const limpo = limitarTexto(item, 60);
          if (!limpo || vistos.has(limpo)) continue;
          vistos.add(limpo);
          conds.push(limpo);
        }
        ajusteLimpo.condicoes = conds;
      }
      payload.ajusteMestre = ajusteLimpo;
    }
  }
  if ('visibilidadeFicha' in resumo && resumo.visibilidadeFicha !== undefined) {
    payload.visibilidadeFicha =
      resumo.visibilidadeFicha === 'selecionados' || resumo.visibilidadeFicha === 'grupo'
        ? resumo.visibilidadeFicha
        : 'mestre';
  }
  if ('autorizadosVerFichaUids' in resumo && resumo.autorizadosVerFichaUids !== undefined) {
    const lista = Array.isArray(resumo.autorizadosVerFichaUids)
      ? resumo.autorizadosVerFichaUids
      : [];
    const vistos = new Set<string>();
    const uidsLimpos: string[] = [];
    for (const item of lista) {
      if (uidsLimpos.length >= 50) break;
      if (typeof item !== 'string') continue;
      const limpo = limitarTexto(item, 128);
      if (!limpo || limpo === uidValido || vistos.has(limpo)) continue;
      vistos.add(limpo);
      uidsLimpos.push(limpo);
    }
    payload.autorizadosVerFichaUids = uidsLimpos;
  }

  return sanitizarPayloadFirestore(payload);
}

/**
 * Valida, normaliza e sanitiza uma rolagem antes de gravar o documento leve no Firestore.
 */
export function prepararPayloadRolagemSessao(
  rolagem: NovaRolagemSessaoInput,
  rollId: string,
  agora: number = Date.now()
): RolagemSessao {
  const idLimpo = typeof rollId === 'string' ? rollId.trim() : '';
  if (!idLimpo || idLimpo.length > 64) {
    throw new Error('ID da rolagem inválido.');
  }

  if (!rolagem || typeof rolagem !== 'object') {
    throw new Error('Dados da rolagem inválidos.');
  }

  const autorUid = validarUidUsuario(rolagem.autorUid, 'Autor da rolagem');

  if (typeof rolagem.formula !== 'string' || !rolagem.formula.trim()) {
    throw new Error('Fórmula da rolagem é obrigatória.');
  }
  const formulaLimpa = rolagem.formula.trim();
  if (formulaLimpa.length > MAX_TAMANHO_FORMULA) {
    throw new Error(`Fórmula excede o limite de ${MAX_TAMANHO_FORMULA} caracteres.`);
  }

  if (!Array.isArray(rolagem.dados) || rolagem.dados.length === 0) {
    throw new Error('A rolagem deve conter ao menos um dado rolado.');
  }
  if (rolagem.dados.length > MAX_DADOS_POR_ROLAGEM) {
    throw new Error(`A rolagem excede o limite máximo de ${MAX_DADOS_POR_ROLAGEM} dados.`);
  }

  const normalizada = normalizarRolagemSessao(
    {
      ...rolagem,
      id: idLimpo,
      autorUid,
      autorNome: limitarTexto(rolagem.autorNome || 'Jogador', MAX_TAMANHO_NOME_AUTOR) || 'Jogador',
      personagemNome: limitarTexto(rolagem.personagemNome || '', MAX_TAMANHO_NOME_PERSONAGEM),
      origem: limitarTexto(rolagem.origem || 'Rolagem livre', MAX_TAMANHO_ORIGEM_ROLAGEM) || 'Rolagem livre',
      formula: formulaLimpa,
      criadoEm:
        typeof rolagem.criadoEm === 'number' && Number.isFinite(rolagem.criadoEm) && rolagem.criadoEm > 0
          ? Math.trunc(rolagem.criadoEm)
          : agora,
    },
    idLimpo
  );

  if (normalizada.dados.length === 0) {
    throw new Error('Nenhum dado válido encontrado na rolagem.');
  }

  return sanitizarPayloadFirestore(normalizada);
}

/**
 * Filtra rolagens visíveis para o usuário atual (defesa em profundidade além das regras do Firestore):
 * - Mestre visualiza todas as rolagens (públicas e secretas).
 * - Jogadores visualizam rolagens públicas (`secreta === false`) e suas próprias rolagens secretas.
 */
export function filtrarRolagensVisiveis(
  rolagens: RolagemSessao[],
  usuarioUid?: string,
  ehMestre: boolean = false
): RolagemSessao[] {
  if (!Array.isArray(rolagens)) return [];
  if (ehMestre) return [...rolagens];

  const uidLimpo = typeof usuarioUid === 'string' ? usuarioUid.trim() : '';
  return rolagens.filter(
    (rolagem) => !rolagem.secreta || (Boolean(uidLimpo) && rolagem.autorUid === uidLimpo)
  );
}

// ========================================================
// Camada de Serviço Firestore (Tempo Real e Operações CRUD)
// ========================================================

/**
 * Cria uma nova mesa de campanha no Firestore com código de convite curto (ex: `TRPG-4F9K`)
 * e registra o índice leve em `session_invites/{codigoChave}` em lote atômico.
 */
export async function criarMesaCampanha(
  mestreUser: UsuarioSessaoInput,
  nomeMesa: string
): Promise<MesaCampanha> {
  const mestreUid = validarUidUsuario(mestreUser?.uid, 'Mestre');
  const nomeValidado = validarNomeMesa(nomeMesa);
  exigirFirebaseConfigurado();

  let codigoAmigavel = '';
  let codigoChave = '';

  for (let tentativa = 0; tentativa < MAX_TENTATIVAS_CODIGO_UNICO; tentativa++) {
    const candidato = gerarCodigoMesa();
    const chave = normalizarChaveConvite(candidato);
    const inviteSnap = await getDoc(doc(db, 'session_invites', chave));
    if (!inviteSnap.exists()) {
      codigoAmigavel = candidato;
      codigoChave = chave;
      break;
    }
  }

  if (!codigoAmigavel || !codigoChave) {
    throw new Error('Não foi possível gerar um código de convite único. Tente novamente.');
  }

  const agora = Date.now();
  const sessionRef = doc(collection(db, 'sessions'));
  const inviteRef = doc(db, 'session_invites', codigoChave);

  const mesa: MesaCampanha = {
    id: sessionRef.id,
    nome: nomeValidado,
    codigoConvite: codigoAmigavel,
    mestreUid,
    mestreNome: extrairNomeUsuario(mestreUser, 'Mestre'),
    status: 'pausada',
    participantesUids: [],
    criadaEm: agora,
    atualizadaEm: agora,
  };

  const payloadSessao = sanitizarPayloadFirestore({
    ...mesa,
    codigoConviteChave: codigoChave,
  });

  const payloadConvite: ConviteSessao = sanitizarPayloadFirestore({
    codigo: codigoAmigavel,
    codigoChave,
    sessionId: sessionRef.id,
    mestreUid,
    nomeMesa: nomeValidado,
    criadaEm: agora,
  });

  const batch = writeBatch(db);
  batch.set(sessionRef, payloadSessao);
  batch.set(inviteRef, payloadConvite);
  await batch.commit();
  invalidarCacheMinhasMesas(mestreUid);

  return mesa;
}

/**
 * Entra em uma mesa de campanha a partir do código de convite:
 * 1. Resolve `session_invites/{codigoChave}` -> `sessionId` (sem listar todas as sessões).
 * 2. Vincula `user.uid` em `sessions/{sessionId}.participantesUids`.
 * 3. Se `fichaSelecionada` for informada, cria/atualiza `sessions/{sessionId}/members/{uid}` com `online: true`.
 */
export async function entrarMesaPorCodigo(
  user: UsuarioSessaoInput,
  codigo: string,
  fichaSelecionada?: FichaPersonagem | null
): Promise<ResultadoEntradaMesa> {
  const uid = validarUidUsuario(user?.uid, 'Jogador');
  const { codigoChave } = validarCodigoConviteEntrada(codigo);
  exigirFirebaseConfigurado();

  const inviteRef = doc(db, 'session_invites', codigoChave);
  const inviteSnap = await getDoc(inviteRef);
  if (!inviteSnap.exists()) {
    throw new Error('Código de convite não encontrado. Verifique o código com o Mestre.');
  }

  const inviteData = inviteSnap.data() as Partial<ConviteSessao>;
  const sessionId = validarIdSessao(inviteData.sessionId);
  const sessionRef = doc(db, 'sessions', sessionId);
  const agora = Date.now();

  // Mestre já possui acesso total via mestreUid; jogadores vinculam o próprio uid em participantesUids
  if (inviteData.mestreUid !== uid) {
    await updateDoc(sessionRef, {
      participantesUids: arrayUnion(uid),
      atualizadaEm: agora,
    });
  }

  const sessionSnap = await getDoc(sessionRef);
  if (!sessionSnap.exists()) {
    throw new Error('A mesa associada a este convite não existe mais.');
  }

  const mesa = normalizarMesaComCodigoAmigavel(
    sessionSnap.data() as Record<string, unknown>,
    sessionSnap.id
  );

  let membro: MembroSessao | undefined;
  // Apenas jogadores vinculam personagem próprio à mesa; o Mestre não ocupa slot de jogador
  if (fichaSelecionada && mesa.mestreUid !== uid) {
    const resumoMembro = extrairResumoMembroDaFicha(
      fichaSelecionada,
      uid,
      extrairNomeUsuario(user, 'Jogador'),
      {
        online: true,
        atualizadoEm: agora,
      }
    );
    const memberRef = doc(db, 'sessions', sessionId, 'members', uid);
    const payloadMembro = prepararPayloadResumoMembro(uid, resumoMembro, agora);
    await setDoc(memberRef, payloadMembro, { merge: true });
    membro = normalizarMembroSessao(payloadMembro, uid);
  }

  invalidarCacheMinhasMesas(uid);
  invalidarCacheMembrosMesa(sessionId);

  return { mesa, membro };
}

/**
 * Busca os metadados atuais de uma sessão específica com 1 única leitura (`getDoc`).
 * Utilizado antes de reconectar listeners para evitar abrir `members` e `rolls` caso a mesa ainda esteja pausada.
 */
export async function obterSessaoPorId(sessionId: string): Promise<MesaCampanha | null> {
  const idSessao = validarIdSessao(sessionId);
  if (!isFirebaseConfigured()) {
    return null;
  }

  const sessionSnap = await getDoc(doc(db, 'sessions', idSessao));
  if (!sessionSnap.exists()) {
    return null;
  }

  return normalizarMesaComCodigoAmigavel(
    sessionSnap.data() as Record<string, unknown>,
    sessionSnap.id
  );
}

/**
 * Lista todas as campanhas em que o usuário atua como Mestre ou participa como jogador.
 */
export async function listarMinhasMesas(
  uid: string,
  opcoes?: { forcarAtualizacao?: boolean }
): Promise<MesaCampanha[]> {
  if (!isFirebaseConfigured() || typeof uid !== 'string' || !uid.trim()) {
    return [];
  }

  const uidLimpo = validarUidUsuario(uid);
  if (!opcoes?.forcarAtualizacao) {
    const emCache = obterCacheMinhasMesas(uidLimpo);
    if (emCache) {
      return emCache;
    }
  }

  const sessionsCol = collection(db, 'sessions');

  const [snapMestre, snapParticipante] = await Promise.all([
    getDocs(query(sessionsCol, where('mestreUid', '==', uidLimpo))),
    getDocs(query(sessionsCol, where('participantesUids', 'array-contains', uidLimpo))),
  ]);

  const mapaMesas = new Map<string, MesaCampanha>();

  for (const docSnap of [...snapMestre.docs, ...snapParticipante.docs]) {
    if (!mapaMesas.has(docSnap.id)) {
      mapaMesas.set(
        docSnap.id,
        normalizarMesaComCodigoAmigavel(docSnap.data() as Record<string, unknown>, docSnap.id)
      );
    }
  }

  const resultado = Array.from(mapaMesas.values()).sort((a, b) => b.atualizadaEm - a.atualizadaEm);
  salvarCacheMinhasMesas(uidLimpo, resultado);
  return resultado;
}

/**
 * Altera o status da sessão (`ao_vivo` ou `pausada`). Permitido apenas ao Mestre pelas regras do Firestore.
 * Ao colocar em `'ao_vivo'`, registra também `ultimaSessaoEm`.
 */
export async function alterarStatusSessao(
  sessionId: string,
  status: StatusSessao
): Promise<void> {
  const idSessao = validarIdSessao(sessionId);
  const statusValido = validarStatusSessao(status);
  exigirFirebaseConfigurado();

  const agora = Date.now();
  const payloadBase: Record<string, unknown> = {
    status: statusValido,
    atualizadaEm: agora,
  };
  const payloadCompleto: Record<string, unknown> =
    statusValido === 'ao_vivo'
      ? { ...payloadBase, ultimaSessaoEm: agora }
      : payloadBase;

  const sessionRef = doc(db, 'sessions', idSessao);
  try {
    await updateDoc(sessionRef, payloadCompleto);
  } catch (err: any) {
    const code = String(err?.code || '').toLowerCase();
    const msg = String(err?.message || '').toLowerCase();
    const isPermissionError =
      code.includes('permission-denied') || msg.includes('insufficient permissions');

    // Fallback de compatibilidade caso firestore.rules em produção ainda não tenha sido
    // republicado com o campo opcional `ultimaSessaoEm`.
    if (statusValido === 'ao_vivo' && isPermissionError) {
      await updateDoc(sessionRef, payloadBase);
      invalidarCacheMinhasMesas();
      return;
    }
    throw err;
  }
  invalidarCacheMinhasMesas();
}

/**
 * Renomeia uma mesa de campanha e atualiza atomicamente o documento de convite correspondente.
 * Operação permitida apenas ao Mestre pelas regras do Firestore.
 */
export async function renomearMesaCampanha(
  sessionId: string,
  novoNome: string,
  codigoConviteAtual?: string
): Promise<string> {
  const idSessao = validarIdSessao(sessionId);
  const nomeValidado = validarNomeMesa(novoNome);
  exigirFirebaseConfigurado();

  const sessionRef = doc(db, 'sessions', idSessao);
  let codigoChave = codigoConviteAtual ? normalizarChaveConvite(codigoConviteAtual) : '';

  if (!codigoChave) {
    const snap = await getDoc(sessionRef);
    if (!snap.exists()) {
      throw new Error('Mesa de campanha não encontrada.');
    }
    const raw = snap.data() as Record<string, unknown>;
    codigoChave = normalizarChaveConvite(raw.codigoConviteChave ?? raw.codigoConvite);
  }

  const agora = Date.now();
  const batch = writeBatch(db);
  batch.update(sessionRef, {
    nome: nomeValidado,
    atualizadaEm: agora,
  });

  if (codigoChave) {
    const inviteRef = doc(db, 'session_invites', codigoChave);
    const inviteSnap = await getDoc(inviteRef);
    if (inviteSnap.exists()) {
      batch.update(inviteRef, { nomeMesa: nomeValidado });
    }
  }

  await batch.commit();
  invalidarCacheMinhasMesas();
  return nomeValidado;
}

/**
 * Gera um novo código de convite exclusivo para a mesa, substituindo atomicamente
 * o índice antigo em `session_invites/{codigoAntigo}` pelo novo.
 * Operação permitida apenas ao Mestre.
 */
export async function regenerarCodigoMesa(
  sessionId: string
): Promise<{ codigoConvite: string; codigoConviteChave: string }> {
  const idSessao = validarIdSessao(sessionId);
  exigirFirebaseConfigurado();

  const sessionRef = doc(db, 'sessions', idSessao);
  const sessionSnap = await getDoc(sessionRef);
  if (!sessionSnap.exists()) {
    throw new Error('Mesa de campanha não encontrada.');
  }

  const raw = sessionSnap.data() as Record<string, unknown>;
  const mesaAtual = normalizarMesaComCodigoAmigavel(raw, sessionSnap.id);
  const chaveAntiga = normalizarChaveConvite(raw.codigoConviteChave ?? mesaAtual.codigoConvite);

  let novoCodigoAmigavel = '';
  let novaChave = '';

  for (let tentativa = 0; tentativa < MAX_TENTATIVAS_CODIGO_UNICO; tentativa++) {
    const candidato = gerarCodigoMesa();
    const chave = normalizarChaveConvite(candidato);
    if (chave === chaveAntiga) continue;
    const inviteSnap = await getDoc(doc(db, 'session_invites', chave));
    if (!inviteSnap.exists()) {
      novoCodigoAmigavel = candidato;
      novaChave = chave;
      break;
    }
  }

  if (!novoCodigoAmigavel || !novaChave) {
    throw new Error('Não foi possível gerar um novo código de convite único. Tente novamente.');
  }

  const agora = Date.now();
  const novoInviteRef = doc(db, 'session_invites', novaChave);
  const payloadConvite: ConviteSessao = sanitizarPayloadFirestore({
    codigo: novoCodigoAmigavel,
    codigoChave: novaChave,
    sessionId: idSessao,
    mestreUid: mesaAtual.mestreUid,
    nomeMesa: mesaAtual.nome,
    criadaEm: agora,
  });

  const batch = writeBatch(db);
  if (chaveAntiga) {
    batch.delete(doc(db, 'session_invites', chaveAntiga));
  }
  batch.set(novoInviteRef, payloadConvite);
  batch.update(sessionRef, {
    codigoConvite: novoCodigoAmigavel,
    codigoConviteChave: novaChave,
    atualizadaEm: agora,
  });

  await batch.commit();
  invalidarCacheMinhasMesas();

  return {
    codigoConvite: novoCodigoAmigavel,
    codigoConviteChave: novaChave,
  };
}

/**
 * Leitura pontual (1 única consulta, sem listener permanente) dos membros vinculados a uma mesa.
 * Usada no modal de gestão de participantes na aba Mesas Online.
 */
export async function listarMembrosMesa(
  sessionId: string,
  opcoes?: { forcarAtualizacao?: boolean }
): Promise<MembroSessao[]> {
  const idSessao = validarIdSessao(sessionId);
  if (!isFirebaseConfigured()) {
    return [];
  }

  if (!opcoes?.forcarAtualizacao) {
    const emCache = obterCacheMembrosMesa(idSessao);
    if (emCache) {
      return emCache;
    }
  }

  const membersCol = collection(db, 'sessions', idSessao, 'members');
  const snapshot = await getDocs(membersCol);
  const membros = snapshot.docs
    .map((docSnap) => normalizarMembroSessao(docSnap.data() as Record<string, unknown>, docSnap.id))
    .sort((a, b) => a.nomePersonagem.localeCompare(b.nomePersonagem, 'pt-BR'));

  salvarCacheMembrosMesa(idSessao, membros);
  return membros;
}

/**
 * Remove/expulsa um participante da mesa: retira seu UID de `participantesUids`
 * e remove seu resumo em `sessions/{sessionId}/members/{uidAlvo}` atomicamente.
 * Operação permitida apenas ao Mestre.
 */
export async function removerParticipanteMesa(
  sessionId: string,
  uidAlvo: string
): Promise<void> {
  const idSessao = validarIdSessao(sessionId);
  const uidLimpo = validarUidUsuario(uidAlvo, 'Participante');
  exigirFirebaseConfigurado();

  const sessionRef = doc(db, 'sessions', idSessao);
  const memberRef = doc(db, 'sessions', idSessao, 'members', uidLimpo);

  const batch = writeBatch(db);
  batch.update(sessionRef, {
    participantesUids: arrayRemove(uidLimpo),
    atualizadaEm: Date.now(),
  });
  batch.delete(memberRef);
  await batch.commit();
  invalidarCacheMinhasMesas();
  invalidarCacheMembrosMesa(idSessao);
}

/**
 * Permite ao próprio jogador sair definitivamente de uma campanha, removendo
 * apenas o próprio UID de `participantesUids` e excluindo seu resumo em `members/{uid}`.
 */
export async function sairDefinitivamenteDaMesa(
  sessionId: string,
  uidJogador: string
): Promise<void> {
  const idSessao = validarIdSessao(sessionId);
  const uidLimpo = validarUidUsuario(uidJogador, 'Jogador');
  exigirFirebaseConfigurado();

  const sessionRef = doc(db, 'sessions', idSessao);
  const memberRef = doc(db, 'sessions', idSessao, 'members', uidLimpo);

  // Deleta primeiro o member (enquanto o usuário ainda está em participantesUids para satisfazer isSessionMemberOrMaster)
  const batch = writeBatch(db);
  batch.delete(memberRef);
  batch.update(sessionRef, {
    participantesUids: arrayRemove(uidLimpo),
    atualizadaEm: Date.now(),
  });
  await batch.commit();
  invalidarCacheMinhasMesas(uidLimpo);
  invalidarCacheMembrosMesa(idSessao);
}

async function limparSubcolecaoSessaoEmLotes(
  sessionId: string,
  nomeSubcolecao: string
): Promise<number> {
  const subCol = collection(db, 'sessions', sessionId, nomeSubcolecao);
  const snapshot = await getDocs(subCol);
  if (snapshot.empty) return 0;

  const TAMANHO_LOTE = 450;
  for (let i = 0; i < snapshot.docs.length; i += TAMANHO_LOTE) {
    const batch = writeBatch(db);
    const fatia = snapshot.docs.slice(i, i + TAMANHO_LOTE);
    for (const docSnap of fatia) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
  }
  return snapshot.docs.length;
}

/**
 * Exclui definitivamente uma mesa de campanha (Mestre), limpando todas as subcoleções
 * configuradas em `SUBCOLECOES_SESSAO_LIMPEZA`, o índice de convite e o documento raiz.
 */
export async function excluirMesaCampanha(
  sessionId: string,
  codigoConviteAtual?: string
): Promise<void> {
  const idSessao = validarIdSessao(sessionId);
  exigirFirebaseConfigurado();

  const sessionRef = doc(db, 'sessions', idSessao);
  let codigoChave = codigoConviteAtual ? normalizarChaveConvite(codigoConviteAtual) : '';

  if (!codigoChave) {
    const snap = await getDoc(sessionRef);
    if (snap.exists()) {
      const raw = snap.data() as Record<string, unknown>;
      codigoChave = normalizarChaveConvite(raw.codigoConviteChave ?? raw.codigoConvite);
    }
  }

  for (const subcolecao of SUBCOLECOES_SESSAO_LIMPEZA) {
    await limparSubcolecaoSessaoEmLotes(idSessao, subcolecao);
  }

  const batch = writeBatch(db);
  if (codigoChave) {
    batch.delete(doc(db, 'session_invites', codigoChave));
  }
  batch.delete(sessionRef);
  await batch.commit();
  invalidarCacheMinhasMesas();
  invalidarCacheMembrosMesa(idSessao);
}

/**
 * Atualiza o resumo do membro em `sessions/{sessionId}/members/{uid}` usando `merge: true`
 * e payload totalmente sanitizado (sem `undefined`). Ideal para chamadas com debounce.
 */
export async function atualizarResumoMembroSessao(
  sessionId: string,
  uid: string,
  resumo: Partial<MembroSessao>
): Promise<void> {
  const idSessao = validarIdSessao(sessionId);
  const uidValido = validarUidUsuario(uid, 'Membro');
  exigirFirebaseConfigurado();

  const payload = prepararPayloadResumoMembro(uidValido, resumo);
  const memberRef = doc(db, 'sessions', idSessao, 'members', uidValido);
  await setDoc(memberRef, payload, { merge: true });
}

/**
 * Atualiza explicitamente a presença (`online: true` ao entrar / `online: false` ao sair).
 * Não utiliza heartbeat nem timers periódicos para preservar cota do Firestore.
 */
export async function definirPresencaMembroSessao(
  sessionId: string,
  uid: string,
  online: boolean
): Promise<void> {
  const idSessao = validarIdSessao(sessionId);
  const uidValido = validarUidUsuario(uid, 'Membro');
  exigirFirebaseConfigurado();

  const memberRef = doc(db, 'sessions', idSessao, 'members', uidValido);
  try {
    await updateDoc(memberRef, {
      online: Boolean(online),
      atualizadoEm: Date.now(),
    });
  } catch (error: any) {
    if (error?.code === 'not-found') {
      return;
    }
    throw error;
  }
}

/**
 * Envia 1 único documento leve de rolagem em `sessions/{sessionId}/rolls/{rollId}`.
 */
export async function enviarRolagemSessao(
  sessionId: string,
  rolagem: NovaRolagemSessaoInput
): Promise<RolagemSessao> {
  const idSessao = validarIdSessao(sessionId);
  prepararPayloadRolagemSessao(rolagem, 'validacao-previa');
  exigirFirebaseConfigurado();

  const rollRef = doc(collection(db, 'sessions', idSessao, 'rolls'));
  const payload = prepararPayloadRolagemSessao(rolagem, rollRef.id);
  await setDoc(rollRef, payload);

  return payload;
}

/**
 * Limpa o histórico de rolagens da sessão (operação permitida apenas ao Mestre pelas regras do Firestore).
 */
export async function limparHistoricoRolagensSessao(sessionId: string): Promise<number> {
  const idSessao = validarIdSessao(sessionId);
  exigirFirebaseConfigurado();

  const rollsCol = collection(db, 'sessions', idSessao, 'rolls');
  const snapshot = await getDocs(rollsCol);
  if (snapshot.empty) return 0;

  const TAMANHO_LOTE = 450;
  for (let i = 0; i < snapshot.docs.length; i += TAMANHO_LOTE) {
    const batch = writeBatch(db);
    const fatia = snapshot.docs.slice(i, i + TAMANHO_LOTE);
    for (const docSnap of fatia) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
  }

  return snapshot.docs.length;
}

// ========================================================
// Listeners em Tempo Real (retornando unsubscribe())
// ========================================================

/**
 * Observa em tempo real os metadados da sessão (`sessions/{sessionId}`).
 */
export function observarSessao(
  sessionId: string,
  callback: (mesa: MesaCampanha | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured() || typeof sessionId !== 'string' || !sessionId.trim()) {
    callback(null);
    return () => { };
  }

  try {
    const idSessao = validarIdSessao(sessionId);
    const sessionRef = doc(db, 'sessions', idSessao);

    return onSnapshot(
      sessionRef,
      (docSnap) => {
        if (!docSnap.exists()) {
          callback(null);
          return;
        }
        callback(
          normalizarMesaComCodigoAmigavel(docSnap.data() as Record<string, unknown>, docSnap.id)
        );
      },
      (error) => {
        console.warn('Erro ao observar sessão online:', error);
        if (onError) onError(error);
      }
    );
  } catch (error: any) {
    console.warn('Falha ao iniciar listener de sessão online:', error);
    if (onError) onError(error);
    return () => { };
  }
}

/**
 * Observa em tempo real os membros conectados/vinculados à sessão (`sessions/{sessionId}/members`).
 */
export function observarMembrosSessao(
  sessionId: string,
  callback: (membros: MembroSessao[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured() || typeof sessionId !== 'string' || !sessionId.trim()) {
    callback([]);
    return () => { };
  }

  try {
    const idSessao = validarIdSessao(sessionId);
    const membersCol = collection(db, 'sessions', idSessao, 'members');

    return onSnapshot(
      membersCol,
      (snapshot) => {
        const membros = snapshot.docs.map((docSnap) =>
          normalizarMembroSessao(docSnap.data() as Record<string, unknown>, docSnap.id)
        );

        membros.sort((a, b) => {
          if (a.online !== b.online) return a.online ? -1 : 1;
          return a.nomePersonagem.localeCompare(b.nomePersonagem, 'pt-BR');
        });

        callback(membros);
      },
      (error) => {
        console.warn('Erro ao observar membros da sessão:', error);
        if (onError) onError(error);
      }
    );
  } catch (error: any) {
    console.warn('Falha ao iniciar listener de membros da sessão:', error);
    if (onError) onError(error);
    return () => { };
  }
}

function ehErroIndiceFirestore(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null | undefined;
  if (!err) return false;
  if (err.code === 'failed-precondition') return true;
  const msg = typeof err.message === 'string' ? err.message.toLowerCase() : '';
  return msg.includes('index') || msg.includes('failed-precondition');
}

/**
 * Observa uma query ordenada com fallback automático para uma query sem índice composto
 * caso o projeto Firestore ainda não tenha os índices compostos publicados.
 */
function observarQueryRolagensComFallback(
  queryPrincipal: ReturnType<typeof query>,
  queryFallback: ReturnType<typeof query>,
  onDocs: (docs: Array<{ id: string; data: () => Record<string, unknown> }>) => void,
  onError?: (error: Error) => void,
  rotuloLog = 'rolagens da sessão'
): Unsubscribe {
  let encerrado = false;
  let unsubAtual: Unsubscribe = () => { };

  const iniciarFallback = () => {
    if (encerrado) return;
    unsubAtual = onSnapshot(
      queryFallback,
      (snapshot) => {
        if (encerrado) return;
        onDocs(
          snapshot.docs.map((d) => ({
            id: d.id,
            data: () => d.data() as Record<string, unknown>,
          }))
        );
      },
      (fallbackErr) => {
        if (encerrado) return;
        console.warn(`Erro ao observar ${rotuloLog} (fallback):`, fallbackErr);
        if (onError) onError(fallbackErr);
      }
    );
  };

  unsubAtual = onSnapshot(
    queryPrincipal,
    (snapshot) => {
      if (encerrado) return;
      onDocs(
        snapshot.docs.map((d) => ({
          id: d.id,
          data: () => d.data() as Record<string, unknown>,
        }))
      );
    },
    (error) => {
      if (encerrado) return;
      if (ehErroIndiceFirestore(error)) {
        try {
          unsubAtual();
        } catch {
          // Ignora erro ao encerrar listener principal
        }
        iniciarFallback();
        return;
      }
      console.warn(`Erro ao observar ${rotuloLog}:`, error);
      if (onError) onError(error);
    }
  );

  return () => {
    encerrado = true;
    try {
      unsubAtual();
    } catch {
      // Ignora
    }
  };
}

/**
 * Observa em tempo real as rolagens mais recentes da sessão (`sessions/{sessionId}/rolls`),
 * ordenadas por `criadoEm` desc com `limit(limite)` (padrão 30).
 *
 * Quando `opcoes.ehMestre === false`, consulta explicitamente rolagens públicas (`secreta == false`)
 * e, se `opcoes.usuarioUid` for fornecido, também as próprias rolagens do autor — respeitando
 * integralmente as regras de segurança do Firestore, com fallback automático caso os índices
 * compostos ainda não estejam criados no projeto Firebase.
 */
export function observarRolagensSessao(
  sessionId: string,
  callback: (rolagens: RolagemSessao[]) => void,
  limite: number = LIMITE_ROLAGENS_PADRAO,
  opcoes?: OpcoesObservarRolagens
): Unsubscribe {
  if (!isFirebaseConfigured() || typeof sessionId !== 'string' || !sessionId.trim()) {
    callback([]);
    return () => { };
  }

  try {
    const idSessao = validarIdSessao(sessionId);
    const limiteSeguro = normalizarLimiteRolagens(limite);
    const rollsCol = collection(db, 'sessions', idSessao, 'rolls');
    const ehMestre = opcoes?.ehMestre ?? true;
    const usuarioUid = opcoes?.usuarioUid?.trim();

    if (!ehMestre) {
      const publicas = new Map<string, RolagemSessao>();
      const proprias = new Map<string, RolagemSessao>();

      const emitirConsolidado = () => {
        const combinado = new Map<string, RolagemSessao>([...publicas, ...proprias]);
        const lista = filtrarRolagensVisiveis(Array.from(combinado.values()), usuarioUid, false)
          .sort((a, b) => b.criadoEm - a.criadoEm)
          .slice(0, limiteSeguro);
        callback(lista);
      };

      const qPublicasPrincipal = query(
        rollsCol,
        where('secreta', '==', false),
        orderBy('criadoEm', 'desc'),
        limit(limiteSeguro)
      );
      const qPublicasFallback = query(
        rollsCol,
        where('secreta', '==', false),
        limit(limiteSeguro)
      );

      const unsubPublicas = observarQueryRolagensComFallback(
        qPublicasPrincipal,
        qPublicasFallback,
        (docs) => {
          publicas.clear();
          for (const docSnap of docs) {
            publicas.set(docSnap.id, normalizarRolagemSessao(docSnap.data(), docSnap.id));
          }
          emitirConsolidado();
        },
        opcoes?.onError,
        'rolagens públicas da sessão'
      );

      let unsubProprias: Unsubscribe = () => { };
      if (usuarioUid) {
        const qPropriasPrincipal = query(
          rollsCol,
          where('autorUid', '==', usuarioUid),
          where('secreta', '==', true),
          orderBy('criadoEm', 'desc'),
          limit(limiteSeguro)
        );
        const qPropriasFallback = query(
          rollsCol,
          where('autorUid', '==', usuarioUid),
          where('secreta', '==', true),
          limit(limiteSeguro)
        );

        unsubProprias = observarQueryRolagensComFallback(
          qPropriasPrincipal,
          qPropriasFallback,
          (docs) => {
            proprias.clear();
            for (const docSnap of docs) {
              proprias.set(docSnap.id, normalizarRolagemSessao(docSnap.data(), docSnap.id));
            }
            emitirConsolidado();
          },
          opcoes?.onError,
          'rolagens secretas próprias da sessão'
        );
      }

      return () => {
        unsubPublicas();
        unsubProprias();
      };
    }

    const qTodasPrincipal = query(rollsCol, orderBy('criadoEm', 'desc'), limit(limiteSeguro));
    const qTodasFallback = query(rollsCol, limit(limiteSeguro));

    return observarQueryRolagensComFallback(
      qTodasPrincipal,
      qTodasFallback,
      (docs) => {
        const rolagens = docs
          .map((docSnap) => normalizarRolagemSessao(docSnap.data(), docSnap.id))
          .sort((a, b) => b.criadoEm - a.criadoEm)
          .slice(0, limiteSeguro);
        callback(filtrarRolagensVisiveis(rolagens, usuarioUid, true));
      },
      opcoes?.onError,
      'rolagens da sessão'
    );
  } catch (error: any) {
    console.warn('Falha ao iniciar listener de rolagens da sessão:', error);
    if (opcoes?.onError) opcoes.onError(error);
    return () => { };
  }
}

/**
 * Salva o estado público de combate em `sessions/{sessionId}/combat/atual`.
 * Apenas o Mestre tem permissão de escrita segundo `firestore.rules`.
 */
export async function salvarEstadoCombateSessao(
  sessionId: string,
  estado: EstadoCombateSessao
): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const idSessao = validarIdSessao(sessionId);
  const combatRef = doc(db, 'sessions', idSessao, 'combat', 'atual');
  const normalizado = normalizarEstadoCombateSessao({
    ...estado,
    atualizadoEm: estado.atualizadoEm || Date.now(),
  });
  await setDoc(combatRef, normalizado);
}

/**
 * Salva os dados privados de NPCs/inimigos em `sessions/{sessionId}/combat_private/npcs`.
 * Leitura e escrita restritas exclusivamente ao Mestre.
 */
export async function salvarEstadoCombatePrivado(
  sessionId: string,
  privado: EstadoCombatePrivadoMestre
): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const idSessao = validarIdSessao(sessionId);
  const privRef = doc(db, 'sessions', idSessao, 'combat_private', 'npcs');
  const normalizado = normalizarEstadoCombatePrivado({
    ...privado,
    atualizadoEm: privado.atualizadoEm || Date.now(),
  });
  await setDoc(privRef, normalizado);
}

/**
 * Observa em tempo real o estado público do combate da sessão (`combat/atual`).
 */
export function observarCombateSessao(
  sessionId: string,
  callback: (estado: EstadoCombateSessao) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured() || typeof sessionId !== 'string' || !sessionId.trim()) {
    callback({ ...ESTADO_COMBATE_INICIAL, ordemCombatentes: [] });
    return () => { };
  }

  try {
    const idSessao = validarIdSessao(sessionId);
    const combatRef = doc(db, 'sessions', idSessao, 'combat', 'atual');
    return onSnapshot(
      combatRef,
      (snap) => {
        if (!snap.exists()) {
          callback({ ...ESTADO_COMBATE_INICIAL, ordemCombatentes: [] });
          return;
        }
        callback(normalizarEstadoCombateSessao(snap.data()));
      },
      (error) => {
        console.warn('Erro ao observar combate da sessão:', error);
        if (onError) onError(error);
      }
    );
  } catch (error: any) {
    console.warn('Falha ao iniciar listener de combate da sessão:', error);
    if (onError) onError(error);
    return () => { };
  }
}

/**
 * Observa em tempo real os dados privados dos NPCs/inimigos (uso exclusivo do Mestre).
 */
export function observarCombatePrivadoMestre(
  sessionId: string,
  callback: (privado: EstadoCombatePrivadoMestre) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured() || typeof sessionId !== 'string' || !sessionId.trim()) {
    callback({ ...ESTADO_COMBATE_PRIVADO_INICIAL, npcs: [] });
    return () => { };
  }

  try {
    const idSessao = validarIdSessao(sessionId);
    const privRef = doc(db, 'sessions', idSessao, 'combat_private', 'npcs');
    return onSnapshot(
      privRef,
      (snap) => {
        if (!snap.exists()) {
          callback({ ...ESTADO_COMBATE_PRIVADO_INICIAL, npcs: [] });
          return;
        }
        callback(normalizarEstadoCombatePrivado(snap.data()));
      },
      (error) => {
        console.warn('Erro ao observar combate privado do Mestre:', error);
        if (onError) onError(error);
      }
    );
  } catch (error: any) {
    console.warn('Falha ao iniciar listener de combate privado:', error);
    if (onError) onError(error);
    return () => { };
  }
}
