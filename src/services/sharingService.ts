import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { FichaPersonagem, normalizarFicha } from '../models/ficha';
import { VisibilidadeFichaSessao } from '../models/sessao';
import { db, isFirebaseConfigured } from './firebase';
import { COLECAO_CHARACTERS, MAX_SHARED_WITH_UIDS, prepararFichaParaFirestore } from './syncService';

export interface PerfilPublicoUsuario {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  atualizadoEm: number;
}

export interface ResultadoBuscaUsuario {
  usuario: PerfilPublicoUsuario | null;
  erro?: string;
  erroPermissao?: boolean;
}

/**
 * Registra ou atualiza os dados públicos de busca do usuário (email e username em minúsculo)
 */
export async function registrarPerfilUsuario(user: User, usernameCustom?: string): Promise<void> {
  if (!isFirebaseConfigured() || !user || !user.uid) return;

  try {
    const emailLimpo = user.email ? user.email.toLowerCase().trim() : '';
    const nomeBase =
      usernameCustom?.trim() ||
      user.displayName?.trim() ||
      user.email?.split('@')[0]?.trim() ||
      'Jogador';
    const usernameLimpo = nomeBase.toLowerCase().trim();

    const perfil: PerfilPublicoUsuario = {
      uid: user.uid,
      email: emailLimpo,
      username: usernameLimpo,
      displayName: nomeBase,
      atualizadoEm: Date.now(),
    };

    const docRef = doc(db, 'users_profiles', user.uid);
    await setDoc(docRef, perfil, { merge: true });
  } catch (error: any) {
    console.warn('Erro ao registrar perfil de usuário para busca:', error?.code, error?.message);
  }
}

/**
 * Busca um usuário por username ou email exato no Firestore
 */
export async function buscarUsuarioPorIdentificador(
  termo: string
): Promise<ResultadoBuscaUsuario> {
  if (!isFirebaseConfigured() || !termo) return { usuario: null };

  const termoNormalizado = termo.trim().toLowerCase();
  if (!termoNormalizado) return { usuario: null };

  // Se o usuário digitou o UID do Firebase diretamente (ex: 28 caracteres)
  const pareceUid = /^[a-zA-Z0-9_-]{20,40}$/.test(termo.trim());

  try {
    const colRef = collection(db, 'users_profiles');

    // 1. Tenta buscar por e-mail exato
    const qEmail = query(colRef, where('email', '==', termoNormalizado));
    const snapEmail = await getDocs(qEmail);
    if (!snapEmail.empty) {
      return { usuario: snapEmail.docs[0].data() as PerfilPublicoUsuario };
    }

    // 2. Tenta buscar por username
    const qUsername = query(colRef, where('username', '==', termoNormalizado));
    const snapUsername = await getDocs(qUsername);
    if (!snapUsername.empty) {
      return { usuario: snapUsername.docs[0].data() as PerfilPublicoUsuario };
    }

    // 3. Se parece um UID, tenta buscar diretamente pelo ID do documento
    if (pareceUid) {
      const docDirectRef = doc(db, 'users_profiles', termo.trim());
      const snapDirect = await getDoc(docDirectRef);
      if (snapDirect.exists()) {
        return { usuario: snapDirect.data() as PerfilPublicoUsuario };
      }
      // Se não encontrou documento com esse UID mas o formato é válido, permite vincular diretamente
      return {
        usuario: {
          uid: termo.trim(),
          email: '',
          username: termo.trim().slice(0, 8),
          displayName: `Jogador (${termo.trim().slice(0, 6)}...)`,
          atualizadoEm: Date.now(),
        },
      };
    }

    return { usuario: null };
  } catch (error: any) {
    console.warn('Erro ao buscar usuário por identificador:', error?.code, error?.message);
    const isPerm =
      error?.code === 'permission-denied' ||
      error?.message?.includes('permission') ||
      error?.message?.includes('PERMISSION_DENIED');

    return {
      usuario: null,
      erro: isPerm
        ? 'Permissão negada no Firestore (permission-denied). As regras de segurança para busca de contas precisam ser publicadas no Firebase Console.'
        : error?.message || 'Falha ao buscar usuário no servidor.',
      erroPermissao: isPerm,
    };
  }
}

/**
 * Função pura: Aplica a lógica de compartilhamento sobre os dados da ficha
 */
export function aplicarCompartilhamentoFicha(
  dono: { uid: string; displayName?: string | null; email?: string | null },
  ficha: FichaPersonagem,
  alvo: { uid: string; email?: string; username?: string; displayName?: string }
): FichaPersonagem {
  if (!dono || !dono.uid || !ficha || !ficha.id || !alvo || !alvo.uid) {
    throw new Error('Parâmetros inválidos para compartilhar ficha.');
  }

  if (dono.uid === alvo.uid) {
    throw new Error('Você já é o proprietário desta ficha.');
  }

  const uidsExistentes = new Set<string>(ficha.sharedWithUids || []);
  uidsExistentes.add(alvo.uid);

  const listaCompartilhada = Array.isArray(ficha.compartilhadaCom) ? [...ficha.compartilhadaCom] : [];
  const idx = listaCompartilhada.findIndex((item) => item.uid === alvo.uid);
  const infoNovo = {
    uid: alvo.uid,
    email: alvo.email || '',
    username: alvo.username || alvo.displayName || alvo.email?.split('@')[0] || 'Jogador',
    compartilhadoEm: Date.now(),
  };

  if (idx >= 0) {
    listaCompartilhada[idx] = infoNovo;
  } else {
    listaCompartilhada.push(infoNovo);
  }

  const donoNome = dono.displayName?.trim() || dono.email?.split('@')[0]?.trim() || 'Jogador';
  const agora = Date.now();
  return normalizarFicha({
    ...ficha,
    ownerId: dono.uid,
    userId: dono.uid,
    donoId: dono.uid,
    donoNome,
    sharedWithUids: Array.from(uidsExistentes),
    compartilhadaCom: listaCompartilhada,
    atualizadoEm: agora,
    updatedAt: agora,
  });
}

/**
 * Função pura: Aplica a lógica de remoção/revogação de compartilhamento sobre os dados da ficha
 */
export function aplicarRevogacaoCompartilhamento(
  dono: { uid: string },
  ficha: FichaPersonagem,
  alvoUid: string
): FichaPersonagem {
  if (!dono || !dono.uid || !ficha || !ficha.id || !alvoUid) {
    return ficha;
  }

  const uids = (ficha.sharedWithUids || []).filter((uid) => uid !== alvoUid);
  const compartilhados = (ficha.compartilhadaCom || []).filter((item) => item.uid !== alvoUid);
  const agora = Date.now();

  return normalizarFicha({
    ...ficha,
    ownerId: dono.uid,
    userId: dono.uid,
    donoId: dono.uid,
    sharedWithUids: uids,
    compartilhadaCom: compartilhados,
    atualizadoEm: agora,
    updatedAt: agora,
  });
}

/**
 * Função pura: Mescla fichas compartilhadas vindas da coleção raiz `characters` e do legado
 * `shared_characters` durante a janela de transição, deduplicando por `id` e mantendo
 * sempre a versão mais recente (com prioridade para `characters` em caso de empate).
 */
export function mesclarFichasCompartilhadasPorId(
  fichasRaiz: FichaPersonagem[] = [],
  fichasLegado: FichaPersonagem[] = []
): FichaPersonagem[] {
  const porId = new Map<string, FichaPersonagem>();

  for (const f of fichasLegado) {
    if (f && f.id) {
      porId.set(f.id, f);
    }
  }

  for (const f of fichasRaiz) {
    if (!f || !f.id) continue;
    const existente = porId.get(f.id);
    if (!existente) {
      porId.set(f.id, f);
      continue;
    }
    const timeNova = Number(f.updatedAt || f.atualizadoEm) || 0;
    const timeLegado = Number(existente.updatedAt || existente.atualizadoEm) || 0;
    if (timeNova >= timeLegado) {
      porId.set(f.id, f);
    }
  }

  return Array.from(porId.values()).sort((a, b) => {
    const timeA = Number(a.updatedAt || a.atualizadoEm) || 0;
    const timeB = Number(b.updatedAt || b.atualizadoEm) || 0;
    return timeB - timeA;
  });
}

/**
 * Compartilha uma ficha com outro usuário identificado pelo UID.
 * Grava em 1 único documento na coleção raiz `characters/{ficha.id}`.
 */
export async function compartilharFichaComUsuario(
  dono: User,
  ficha: FichaPersonagem,
  alvo: { uid: string; email?: string; username?: string; displayName?: string }
): Promise<FichaPersonagem> {
  const fichaAtualizada = aplicarCompartilhamentoFicha(dono, ficha, alvo);

  if (isFirebaseConfigured()) {
    const docRef = doc(db, COLECAO_CHARACTERS, ficha.id);
    const payload = prepararFichaParaFirestore(dono.uid, fichaAtualizada);
    await setDoc(docRef, payload);

    // Limpeza automática de eventual cópia legada em `shared_characters` após confirmação em `characters`
    await deleteDoc(doc(db, 'shared_characters', ficha.id)).catch(() => {});
  }

  return fichaAtualizada;
}

/**
 * Remove o compartilhamento de uma ficha com determinado usuário.
 * Atualiza 1 único documento na coleção raiz `characters/{ficha.id}` e remove
 * automaticamente eventual cópia legada em `shared_characters/{ficha.id}`.
 */
export async function removerCompartilhamentoFicha(
  dono: User,
  ficha: FichaPersonagem,
  alvoUid: string
): Promise<FichaPersonagem> {
  const fichaAtualizada = aplicarRevogacaoCompartilhamento(dono, ficha, alvoUid);

  if (isFirebaseConfigured()) {
    const docRef = doc(db, COLECAO_CHARACTERS, ficha.id);
    const payload = prepararFichaParaFirestore(dono.uid, fichaAtualizada);
    await setDoc(docRef, payload);

    // Remove eventual cópia legada em `shared_characters` após confirmação em `characters`
    await deleteDoc(doc(db, 'shared_characters', ficha.id)).catch(() => {});
  }

  return fichaAtualizada;
}

function normalizarDocumentoCompartilhado(
  docId: string,
  dados: FichaPersonagem
): FichaPersonagem {
  const donoId = dados.ownerId || dados.donoId || dados.userId;
  return normalizarFicha({
    ...dados,
    id: docId,
    ownerId: donoId,
    isCompartilhadaComigo: true,
    donoNome: dados.donoNome || (dados as any).ownerName || dados.jogador || 'Outro Jogador',
    donoId,
  });
}

export interface OpcoesVisibilidadeFichaMesa {
  dono: { uid: string; displayName?: string | null; email?: string | null };
  ficha: FichaPersonagem;
  mestreUid: string;
  mestreNome?: string;
  visibilidade: VisibilidadeFichaSessao;
  autorizadosUids?: string[];
  participantesMesaUids?: string[];
  /** Quando true (entrada/reentrada na mesa), apenas garante o Mestre sem revogar colegas já autorizados */
  preservarColegasExistentes?: boolean;
}

/**
 * Função pura: Sincroniza `sharedWithUids` de uma ficha para uma Mesa Online respeitando
 * a visibilidade escolhida pelo dono:
 * - `'mestre'` (padrão): libera leitura apenas para o Mestre da mesa (remove colegas desta mesa).
 * - `'selecionados'`: libera leitura para o Mestre + UIDs explicitamente escolhidos pelo dono.
 * - `'grupo'`: libera leitura para o Mestre + todos os participantes atuais da mesa.
 * Preserva compartilhamentos de outras mesas (UIDs fora de `participantesMesaUids`).
 */
export function aplicarVisibilidadeFichaNaMesa(
  opcoes: OpcoesVisibilidadeFichaMesa
): { fichaAtualizada: FichaPersonagem; mudou: boolean; uidsAutorizadosMesa: string[] } {
  const donoUid = opcoes.dono?.uid?.trim() || '';
  const mestreUid = opcoes.mestreUid?.trim() || '';
  if (!donoUid || !opcoes.ficha?.id) {
    return { fichaAtualizada: opcoes.ficha, mudou: false, uidsAutorizadosMesa: [] };
  }

  const participantesLimpos = new Set<string>(
    (opcoes.participantesMesaUids || [])
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter((u) => Boolean(u) && u !== donoUid)
  );

  const autorizadosEscolhidos = Array.from(
    new Set(
      (opcoes.autorizadosUids || [])
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter((u) => Boolean(u) && u !== donoUid && u !== mestreUid)
    )
  );

  let colegasPermitidos: string[] = [];
  if (opcoes.visibilidade === 'grupo') {
    colegasPermitidos = Array.from(participantesLimpos).filter((u) => u !== mestreUid);
  } else if (opcoes.visibilidade === 'selecionados') {
    colegasPermitidos = autorizadosEscolhidos;
  }

  // Mantém UIDs de outras mesas, remove colegas desta mesa que deixaram de estar autorizados
  const existentes = new Set<string>(
    (opcoes.ficha.sharedWithUids || [])
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter((u) => Boolean(u) && u !== donoUid)
  );

  if (!opcoes.preservarColegasExistentes) {
    for (const participante of participantesLimpos) {
      if (participante !== mestreUid) {
        existentes.delete(participante);
      }
    }
  }

  if (mestreUid && mestreUid !== donoUid) {
    existentes.add(mestreUid);
  }
  for (const colega of colegasPermitidos) {
    existentes.add(colega);
  }

  const novosSharedUids = Array.from(existentes).slice(0, MAX_SHARED_WITH_UIDS);
  const atuaisOrdenados = [...(opcoes.ficha.sharedWithUids || [])].sort().join('|');
  const novosOrdenados = [...novosSharedUids].sort().join('|');
  const mudou = atuaisOrdenados !== novosOrdenados || opcoes.ficha.ownerId !== donoUid;

  if (!mudou) {
    return {
      fichaAtualizada: opcoes.ficha,
      mudou: false,
      uidsAutorizadosMesa: colegasPermitidos,
    };
  }

  const donoNome =
    opcoes.dono.displayName?.trim() ||
    opcoes.dono.email?.split('@')[0]?.trim() ||
    opcoes.ficha.donoNome ||
    'Jogador';
  const agora = Date.now();

  const fichaAtualizada = normalizarFicha({
    ...opcoes.ficha,
    ownerId: donoUid,
    userId: donoUid,
    donoId: donoUid,
    donoNome,
    sharedWithUids: novosSharedUids,
    atualizadoEm: agora,
    updatedAt: agora,
  });

  return {
    fichaAtualizada,
    mudou: true,
    uidsAutorizadosMesa: colegasPermitidos,
  };
}

/**
 * Observa sob demanda uma única ficha na coleção raiz `characters/{characterId}`
 * apenas enquanto o modal `👁️ Ver Ficha` estiver aberto (economizando cota do Firestore).
 */
export function observarFichaPorIdSobDemanda(
  characterId: string,
  onAtualizacao: (ficha: FichaPersonagem | null) => void,
  onError?: (error: Error & { code?: string }) => void
): Unsubscribe {
  const idLimpo = typeof characterId === 'string' ? characterId.trim() : '';
  if (!isFirebaseConfigured() || !idLimpo) {
    onAtualizacao(null);
    return () => {};
  }

  try {
    const docRef = doc(db, COLECAO_CHARACTERS, idLimpo);
    return onSnapshot(
      docRef,
      (docSnap) => {
        if (!docSnap.exists()) {
          onAtualizacao(null);
          return;
        }
        onAtualizacao(
          normalizarDocumentoCompartilhado(docSnap.id, docSnap.data() as FichaPersonagem)
        );
      },
      (error: any) => {
        console.warn('Erro ao observar ficha sob demanda:', error?.code, error?.message);
        if (onError) onError(error);
      }
    );
  } catch (error: any) {
    console.warn('Falha ao iniciar listener sob demanda de ficha:', error);
    if (onError) onError(error);
    return () => {};
  }
}

/**
 * Escuta em tempo real todas as fichas compartilhadas com o usuário logado.
 * Observa a coleção raiz `characters` (fonte principal) e, durante a fase de transição,
 * também lê `shared_characters` (legado) deduplicando por `id` para compatibilidade
 * com jogadores ainda na v1.4.0.
 */
export function observarFichasCompartilhadasComigo(
  myUid: string,
  onAtualizacao: (fichas: FichaPersonagem[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured() || !myUid) {
    onAtualizacao([]);
    return () => {};
  }

  let listaRaiz: FichaPersonagem[] = [];
  let listaLegado: FichaPersonagem[] = [];

  const emitirCombinadas = () => {
    onAtualizacao(mesclarFichasCompartilhadasPorId(listaRaiz, listaLegado));
  };

  let unsubRaiz: Unsubscribe = () => {};
  let unsubLegado: Unsubscribe = () => {};

  try {
    const colRaizRef = collection(db, COLECAO_CHARACTERS);
    const qRaiz = query(colRaizRef, where('sharedWithUids', 'array-contains', myUid));

    unsubRaiz = onSnapshot(
      qRaiz,
      (snapshot) => {
        listaRaiz = snapshot.docs.map((docSnap) =>
          normalizarDocumentoCompartilhado(docSnap.id, docSnap.data() as FichaPersonagem)
        );
        emitirCombinadas();
      },
      (error) => {
        console.warn('Erro ao escutar fichas compartilhadas em characters:', error);
        if (onError) onError(error);
      }
    );
  } catch (error: any) {
    console.warn('Falha ao inicializar listener principal de fichas compartilhadas:', error);
    if (onError) onError(error);
  }

  // Listener secundário de transição (legado `shared_characters`):
  // falha silenciosa caso a coleção/regra legada seja desativada na Fase 3.
  try {
    const colLegadoRef = collection(db, 'shared_characters');
    const qLegado = query(colLegadoRef, where('sharedWithUids', 'array-contains', myUid));

    unsubLegado = onSnapshot(
      qLegado,
      (snapshot) => {
        listaLegado = snapshot.docs.map((docSnap) =>
          normalizarDocumentoCompartilhado(docSnap.id, docSnap.data() as FichaPersonagem)
        );
        emitirCombinadas();
      },
      () => {
        listaLegado = [];
        emitirCombinadas();
      }
    );
  } catch {
    // Ignora falha do listener legado
  }

  return () => {
    try {
      unsubRaiz();
    } catch {
      // Ignora
    }
    try {
      unsubLegado();
    } catch {
      // Ignora
    }
  };
}
