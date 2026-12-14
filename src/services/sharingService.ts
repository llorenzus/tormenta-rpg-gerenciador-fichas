import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  doc,
  onSnapshot,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { FichaPersonagem, normalizarFicha } from '../models/ficha';
import { VisibilidadeFichaSessao } from '../models/sessao';
import { db, isFirebaseConfigured } from './firebase';
import { COLECAO_CHARACTERS, MAX_SHARED_WITH_UIDS } from './syncService';

export interface PerfilPublicoUsuario {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  atualizadoEm: number;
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

export const STORAGE_PREFIX_PERFIL_HASH = '@tormenta_rpg:perfil_publico_hash_v1_';

export interface StoragePerfilHashAdapter {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export function gerarHashPerfilPublico(
  uid: string,
  email: string,
  displayName: string
): string {
  return JSON.stringify({
    uid: (uid || '').trim(),
    email: (email || '').toLowerCase().trim(),
    displayName: (displayName || '').trim(),
  });
}

export async function perfilPublicoPrecisaSincronizar(
  uid: string,
  hashAtual: string,
  storage: StoragePerfilHashAdapter = AsyncStorage
): Promise<boolean> {
  const uidLimpo = (uid || '').trim();
  if (!uidLimpo || !hashAtual) return false;
  try {
    const hashSalvo = await storage.getItem(`${STORAGE_PREFIX_PERFIL_HASH}${uidLimpo}`);
    return hashSalvo !== hashAtual;
  } catch {
    return true;
  }
}

export async function registrarHashPerfilSincronizado(
  uid: string,
  hashAtual: string,
  storage: StoragePerfilHashAdapter = AsyncStorage
): Promise<void> {
  const uidLimpo = (uid || '').trim();
  if (!uidLimpo || !hashAtual) return;
  try {
    await storage.setItem(`${STORAGE_PREFIX_PERFIL_HASH}${uidLimpo}`, hashAtual);
  } catch {
    // Ignora falha de cache local
  }
}

/**
 * Registra ou atualiza o perfil básico do usuário autenticado em `users_profiles/{uid}`.
 * Compara um hash local de `{ uid, email, displayName }` para evitar escritas redundantes
 * no Firestore a cada abertura do app quando nenhum dado de perfil mudou.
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

    const hashPerfil = gerarHashPerfilPublico(user.uid, emailLimpo, nomeBase);
    const precisaAtualizar = await perfilPublicoPrecisaSincronizar(user.uid, hashPerfil);
    if (!precisaAtualizar) {
      return;
    }

    const perfil: PerfilPublicoUsuario = {
      uid: user.uid,
      email: emailLimpo,
      username: usernameLimpo,
      displayName: nomeBase,
      atualizadoEm: Date.now(),
    };

    const docRef = doc(db, 'users_profiles', user.uid);
    await setDoc(docRef, perfil, { merge: true });
    await registrarHashPerfilSincronizado(user.uid, hashPerfil);
  } catch (error: any) {
    console.warn('Erro ao registrar perfil de usuário:', error?.code, error?.message);
  }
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
 * Função pura: Revoga acesso de leitura (`sharedWithUids`) de UIDs associados a uma mesa
 * ao sair definitivamente dela, preservando UIDs ainda presentes em outras mesas do jogador.
 */
export function aplicarRevogacaoAcessoDaMesa(
  dono: { uid: string },
  ficha: FichaPersonagem,
  uidsParaRevogar: string[],
  uidsProtegidosDeOutrasMesas: string[] = []
): { fichaAtualizada: FichaPersonagem; mudou: boolean } {
  const donoUid = dono?.uid?.trim() || '';
  if (!donoUid || !ficha?.id || !Array.isArray(ficha.sharedWithUids) || ficha.sharedWithUids.length === 0) {
    return { fichaAtualizada: ficha, mudou: false };
  }

  const protegidos = new Set(
    uidsProtegidosDeOutrasMesas
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter(Boolean)
  );
  const revogar = new Set(
    uidsParaRevogar
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter((u) => Boolean(u) && !protegidos.has(u))
  );

  if (revogar.size === 0) {
    return { fichaAtualizada: ficha, mudou: false };
  }

  const novosUids = ficha.sharedWithUids.filter((uid) => !revogar.has(uid));
  if (novosUids.length === ficha.sharedWithUids.length) {
    return { fichaAtualizada: ficha, mudou: false };
  }

  const agora = Date.now();
  return {
    fichaAtualizada: normalizarFicha({
      ...ficha,
      ownerId: donoUid,
      userId: donoUid,
      donoId: donoUid,
      sharedWithUids: novosUids,
      compartilhadaCom: Array.isArray(ficha.compartilhadaCom)
        ? ficha.compartilhadaCom.filter((c) => !revogar.has(c.uid))
        : undefined,
      atualizadoEm: agora,
      updatedAt: agora,
    }),
    mudou: true,
  };
}

function normalizarDocumentoInspecionado(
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
          normalizarDocumentoInspecionado(docSnap.id, docSnap.data() as FichaPersonagem)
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
