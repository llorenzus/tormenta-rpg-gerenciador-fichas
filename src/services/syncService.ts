import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { FichaPersonagem, normalizarFicha } from '../models/ficha';
import { db, isFirebaseConfigured } from './firebase';

export const COLECAO_CHARACTERS = 'characters';
export const MAX_SHARED_WITH_UIDS = 50;

export interface ResultadoMerge {
  mescladas: FichaPersonagem[];
  enviarParaNuvem: FichaPersonagem[];
  migradasDoLegado: string[];
}

export interface PlanoMovimentacaoLegado {
  /** Fichas locais novas (não existiam no legado) que só precisam de upload para `characters/{id}` */
  apenasUpload: FichaPersonagem[];
  /** Fichas que precisam gravar em `characters/{id}` e, SOMENTE após confirmação, apagar cópia legada */
  moverAposUpload: FichaPersonagem[];
  /** IDs já atualizados em `characters/{id}` (confirmados no servidor) cuja cópia legada pode ser limpa */
  limparLegadoJaMigrado: string[];
}

/**
 * Planeja de forma segura a movimentação automática do legado (`users/{uid}/characters` e
 * `shared_characters`) para `characters/{id}`:
 * - Nunca remove um documento legado que ainda precisa de upload antes da gravação ser confirmada.
 * - Só libera limpeza direta de documentos já existentes em `characters/{id}` quando a leitura
 *   de `characters` foi confirmada ao vivo no servidor (`!fromCache`).
 */
export function planejarMovimentacaoLegado(
  enviarParaNuvem: FichaPersonagem[],
  idsNoLegado: string[],
  nuvemConfirmadaNoServidor: boolean
): PlanoMovimentacaoLegado {
  const setLegado = new Set(idsNoLegado.filter((id) => typeof id === 'string' && id.trim()));
  const idsUpload = new Set<string>();
  const apenasUpload: FichaPersonagem[] = [];
  const moverAposUpload: FichaPersonagem[] = [];

  for (const ficha of enviarParaNuvem) {
    if (!ficha || !ficha.id) continue;
    idsUpload.add(ficha.id);
    if (setLegado.has(ficha.id)) {
      moverAposUpload.push(ficha);
    } else {
      apenasUpload.push(ficha);
    }
  }

  const limparLegadoJaMigrado: string[] = [];
  if (nuvemConfirmadaNoServidor) {
    for (const idLegado of setLegado) {
      if (!idsUpload.has(idLegado)) {
        limparLegadoJaMigrado.push(idLegado);
      }
    }
  }

  return {
    apenasUpload,
    moverAposUpload,
    limparLegadoJaMigrado,
  };
}

/**
 * Remove propriedades com valor `undefined` e flags exclusivas de estado visual local
 * (`isCompartilhadaComigo`) para garantir compatibilidade estrita com o Firestore.
 */
export function sanitizarParaFirestore(ficha: FichaPersonagem): Record<string, any> {
  const limpo: Record<string, any> = {};
  for (const [chave, valor] of Object.entries(ficha)) {
    if (valor !== undefined && chave !== 'isCompartilhadaComigo') {
      limpo[chave] = valor;
    }
  }
  return limpo;
}

/**
 * Prepara e sanitiza o documento completo de uma ficha para gravação na coleção raiz
 * `characters/{characterId}`, assegurando conformidade total com `isValidRootCharacter`
 * em `firestore.rules`.
 */
export function prepararFichaParaFirestore(
  userId: string,
  ficha: FichaPersonagem
): Record<string, any> {
  const ownerLimpo = typeof userId === 'string' ? userId.trim() : '';
  const sharedUidsLimpos = Array.isArray(ficha.sharedWithUids)
    ? Array.from(
        new Set(
          ficha.sharedWithUids
            .filter((uid): uid is string => typeof uid === 'string' && uid.trim().length > 0)
            .map((uid) => uid.trim())
            .filter((uid) => uid !== ownerLimpo)
        )
      ).slice(0, MAX_SHARED_WITH_UIDS)
    : [];

  const compartilhadaComLimpa = Array.isArray(ficha.compartilhadaCom)
    ? ficha.compartilhadaCom
        .filter((item) => item && typeof item.uid === 'string' && item.uid.trim() && item.uid !== ownerLimpo)
        .slice(0, MAX_SHARED_WITH_UIDS)
    : undefined;

  const nomeSeguro =
    typeof ficha.nomePersonagem === 'string'
      ? ficha.nomePersonagem.slice(0, 120)
      : '';

  const fichaNormalizada = normalizarFicha({
    ...ficha,
    nomePersonagem: nomeSeguro,
    ownerId: ownerLimpo || ficha.ownerId,
    userId: ownerLimpo || ficha.userId,
    donoId: ownerLimpo || ficha.donoId,
    sharedWithUids: sharedUidsLimpos,
    compartilhadaCom: compartilhadaComLimpa,
  });

  const sanitizada = sanitizarParaFirestore(fichaNormalizada);
  if (ownerLimpo) {
    sanitizada.ownerId = ownerLimpo;
    sanitizada.userId = ownerLimpo;
    sanitizada.donoId = ownerLimpo;
  }
  sanitizada.sharedWithUids = sharedUidsLimpos;

  return sanitizada;
}

function obterDonoFicha(ficha: FichaPersonagem): string | undefined {
  return (
    (typeof ficha.ownerId === 'string' && ficha.ownerId.trim()) ||
    (typeof ficha.userId === 'string' && ficha.userId.trim()) ||
    undefined
  );
}

function obterTimestampFicha(ficha: FichaPersonagem | undefined): number {
  if (!ficha) return 0;
  return Number(ficha.updatedAt || ficha.atualizadoEm) || 0;
}

function aplicarDonoNaFicha(ficha: FichaPersonagem, userId?: string): FichaPersonagem {
  if (!userId) return ficha;
  return {
    ...ficha,
    ownerId: userId,
    userId,
    donoId: ficha.donoId || userId,
  };
}

/**
 * Algoritmo puro de mesclagem (Merge) Offline-First em até 3 vias:
 *   1. Local (AsyncStorage / cache isolado do usuário)
 *   2. Nuvem Raiz (`characters` filtrada por `ownerId == userId`)
 *   3. Nuvem Legada (`users/{userId}/characters` — migração transparente e não-destrutiva)
 *
 * Garantias:
 * - NUNCA apaga fichas locais nem legadas se a coleção nova `characters` estiver vazia.
 * - Mantém sempre a versão com maior `updatedAt` (desempate: Local >= Nuvem Raiz >= Legado).
 * - Agenda upload para `characters/{id}` sempre que a ficha ainda não existir na coleção nova
 *   ou quando Local/Legado estiver mais recente que `characters/{id}`.
 * - PROTEÇÃO MULTI-USUÁRIO: ignora fichas locais que pertençam expressamente a outro usuário.
 */
export function mesclarFichasLocalENuvem(
  fichasLocais: FichaPersonagem[] = [],
  fichasNuvem: FichaPersonagem[] = [],
  userId?: string,
  fichasLegado: FichaPersonagem[] = []
): ResultadoMerge {
  const mapLocal = new Map<string, FichaPersonagem>();
  fichasLocais.forEach((f) => {
    if (f && f.id) {
      // Bloqueia contaminação cruzada: ignora fichas de outros usuários
      const donoLocal = obterDonoFicha(f);
      if (userId && donoLocal && donoLocal !== userId) {
        return;
      }
      mapLocal.set(f.id, normalizarFicha(f));
    }
  });

  const mapNuvem = new Map<string, FichaPersonagem>();
  fichasNuvem.forEach((f) => {
    if (f && f.id) mapNuvem.set(f.id, normalizarFicha(f));
  });

  const mapLegado = new Map<string, FichaPersonagem>();
  fichasLegado.forEach((f) => {
    if (f && f.id) {
      const donoLegado = obterDonoFicha(f);
      if (userId && donoLegado && donoLegado !== userId) {
        return;
      }
      mapLegado.set(f.id, normalizarFicha(f));
    }
  });

  const allIds = new Set<string>([
    ...mapLocal.keys(),
    ...mapNuvem.keys(),
    ...mapLegado.keys(),
  ]);

  const mescladas: FichaPersonagem[] = [];
  const enviarParaNuvem: FichaPersonagem[] = [];
  const migradasDoLegado: string[] = [];

  for (const id of allIds) {
    const local = mapLocal.get(id);
    const cloud = mapNuvem.get(id);
    const legado = mapLegado.get(id);

    const timeLocal = obterTimestampFicha(local);
    const timeCloud = obterTimestampFicha(cloud);
    const timeLegado = obterTimestampFicha(legado);

    // Seleciona o vencedor pelo maior timestamp (prioridade no empate: local > cloud > legado)
    let vencedora: FichaPersonagem | undefined;
    let timeVencedor = -1;

    if (local) {
      vencedora = local;
      timeVencedor = timeLocal;
    }
    if (cloud && (!vencedora || timeCloud > timeVencedor)) {
      vencedora = cloud;
      timeVencedor = timeCloud;
    }
    if (legado && (!vencedora || timeLegado > timeVencedor)) {
      vencedora = legado;
      timeVencedor = timeLegado;
    }

    if (!vencedora) continue;

    const fichaFinal = aplicarDonoNaFicha(vencedora, userId);
    mescladas.push(fichaFinal);

    // Precisa gravar em `characters/{id}` se ainda não existe na coleção raiz
    // ou se a versão vencedora (local ou editada em aparelho v1.4 no legado) for mais recente.
    if (!cloud) {
      enviarParaNuvem.push(fichaFinal);
      if (legado) {
        migradasDoLegado.push(id);
      }
    } else if (timeVencedor > timeCloud) {
      enviarParaNuvem.push(fichaFinal);
    }
  }

  // Ordena por data decrescente
  mescladas.sort((a, b) => obterTimestampFicha(b) - obterTimestampFicha(a));

  return { mescladas, enviarParaNuvem, migradasDoLegado };
}

/**
 * Remove cópias legadas de uma ficha (`users/{userId}/characters/{fichaId}` e `shared_characters/{fichaId}`)
 * em best-effort. Deve ser chamada SOMENTE após confirmação de que a ficha já está salva em `characters/{fichaId}`
 * ou em exclusão explícita pelo proprietário.
 */
async function limparCopiasLegadasDaFicha(userId: string, fichaId: string): Promise<void> {
  await Promise.allSettled([
    deleteDoc(doc(db, 'users', userId, 'characters', fichaId)),
    deleteDoc(doc(db, 'shared_characters', fichaId)),
  ]);
}

/**
 * Lógica de Primeira Sincronização ao logar:
 * 1. Lê a coleção raiz `characters` filtrada por `ownerId == userId`.
 * 2. Lê também a coleção legada `users/{userId}/characters` (em try/catch isolado para
 *    continuar funcionando mesmo quando as regras legadas forem desativadas no futuro).
 * 3. Executa o merge em 3 vias sem perda de dados.
 * 4. Persiste localmente e move automaticamente as fichas legadas para `characters/{id}`:
 *    só apaga o documento antigo em `users/{userId}/characters/{id}` e `shared_characters/{id}`
 *    DEPOIS que o servidor confirmar o salvamento em `characters/{id}` (ou se já estava confirmado lá).
 */
export async function sincronizarPrimeiroLogin(
  userId: string,
  fichasLocaisParam?: FichaPersonagem[]
): Promise<FichaPersonagem[]> {
  const storage = await import('../storage/fichaStorage');
  let locais: FichaPersonagem[] = fichasLocaisParam || (await storage.carregarFichasLocais());

  // Se a lista ativa estiver vazia (ex: logout recente de outro usuário), restaura o cache isolado deste usuário
  if (locais.length === 0 && userId) {
    const cacheDoUsuario = await storage.carregarCacheUsuario(userId);
    if (cacheDoUsuario.length > 0) {
      locais = cacheDoUsuario;
    }
  }

  // Filtra qualquer ficha que pertença expressamente a outro usuário
  if (userId) {
    locais = locais.filter((f) => {
      const dono = obterDonoFicha(f);
      return !dono || dono === userId;
    });
  }

  if (!isFirebaseConfigured() || !userId) {
    return locais;
  }

  try {
    // 1. Consulta coleção raiz unificada `characters`
    const colRaizRef = collection(db, COLECAO_CHARACTERS);
    const qRaiz = query(colRaizRef, where('ownerId', '==', userId));
    const snapshotRaiz = await getDocs(qRaiz);
    const nuvemRaiz: FichaPersonagem[] = snapshotRaiz.docs.map((docSnap) => ({
      ...(docSnap.data() as FichaPersonagem),
      id: docSnap.id,
    }));
    const nuvemConfirmadaNoServidor = !snapshotRaiz.metadata?.fromCache;

    // 2. Consulta coleção legada `users/{userId}/characters` para movimentação automática
    let nuvemLegado: FichaPersonagem[] = [];
    try {
      const colLegadoRef = collection(db, 'users', userId, 'characters');
      const snapshotLegado = await getDocs(colLegadoRef);
      nuvemLegado = snapshotLegado.docs.map((docSnap) => ({
        ...(docSnap.data() as FichaPersonagem),
        id: docSnap.id,
      }));
    } catch (legadoErr) {
      // Falha silenciosa: permite remover a regra legada no futuro sem quebrar o app
      console.warn('Leitura legada users/{uid}/characters indisponível ou já desativada:', legadoErr);
    }

    const { mescladas, enviarParaNuvem } = mesclarFichasLocalENuvem(
      locais,
      nuvemRaiz,
      userId,
      nuvemLegado
    );

    // Salva a lista consolidada no armazenamento local da sessão ativa
    await storage.salvarListaFichasLocais(mescladas);

    // Salva também no cache isolado deste usuário
    await storage.armazenarCacheUsuario(userId, mescladas);

    // 3. Executa upload e limpeza automática segura das cópias legadas
    const plano = planejarMovimentacaoLegado(
      enviarParaNuvem,
      nuvemLegado.map((f) => f.id),
      nuvemConfirmadaNoServidor
    );

    const tarefasNuvem: Promise<unknown>[] = [
      // Fichas locais novas: apenas envia para `characters/{id}`
      ...plano.apenasUpload.map((ficha) => {
        const payload = prepararFichaParaFirestore(userId, ficha);
        return setDoc(doc(db, COLECAO_CHARACTERS, ficha.id), payload);
      }),
      // Fichas vindas do legado (ou mais novas que `characters`): grava primeiro em `characters/{id}`
      // e SÓ apaga a cópia legada se o `setDoc` for confirmado pelo servidor sem erro.
      ...plano.moverAposUpload.map(async (ficha) => {
        const payload = prepararFichaParaFirestore(userId, ficha);
        await setDoc(doc(db, COLECAO_CHARACTERS, ficha.id), payload);
        await limparCopiasLegadasDaFicha(userId, ficha.id);
      }),
      // Fichas que já existiam atualizadas em `characters/{id}` (confirmado no servidor): limpa o legado
      ...plano.limparLegadoJaMigrado.map((fichaId) =>
        limparCopiasLegadasDaFicha(userId, fichaId)
      ),
    ];

    if (tarefasNuvem.length > 0) {
      Promise.allSettled(tarefasNuvem).catch((err) => {
        console.warn('Erro ao sincronizar/mover fichas para characters:', err);
      });
    }

    return mescladas;
  } catch (error) {
    console.warn('Falha na consulta ao Firestore. Mantendo fichas locais íntegras:', error);
    return locais;
  }
}

/**
 * Envia uma ficha específica para a coleção raiz `characters/{ficha.id}` em 1 única escrita
 * (elimina escrita dupla em `shared_characters`).
 */
export async function enviarFichaParaNuvem(userId: string, ficha: FichaPersonagem): Promise<void> {
  if (!isFirebaseConfigured() || !userId || !ficha || !ficha.id) return;

  try {
    const payload = prepararFichaParaFirestore(userId, ficha);
    const docRef = doc(db, COLECAO_CHARACTERS, payload.id);
    await setDoc(docRef, payload);
  } catch (err) {
    console.warn('Erro ao salvar ficha na nuvem:', err);
  }
}

/**
 * Remove uma ficha específica da coleção raiz `characters/{fichaId}`.
 * Em exclusão explícita pelo usuário, também limpa cópias legadas (best-effort)
 * para evitar que a ficha excluída seja reimportada pela migração no próximo login.
 */
export async function excluirFichaDaNuvem(userId: string, fichaId: string): Promise<void> {
  if (!isFirebaseConfigured() || !userId || !fichaId) return;

  try {
    await deleteDoc(doc(db, COLECAO_CHARACTERS, fichaId));
  } catch (err) {
    console.warn('Erro ao remover ficha da coleção characters:', err);
  }

  // Limpeza best-effort de cópias legadas somente em exclusão explícita pelo dono
  await limparCopiasLegadasDaFicha(userId, fichaId);
}
