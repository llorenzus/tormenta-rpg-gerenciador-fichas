import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  carregarSyncMetaUsuario,
  DEBOUNCE_NUVEM_FICHA_MS,
  gerarHashFichaParaNuvem,
  mesclarFichasIncremental,
  mesclarFichasLocalENuvem,
  planejarMovimentacaoLegado,
  prepararFichaParaFirestore,
  salvarSyncMetaUsuario,
  sanitizarParaFirestore,
} from '../src/services/syncService';
import { criarNovaFichaPadrao, FichaPersonagem, gerarId, normalizarFicha } from '../src/models/ficha';

function criarFichaExemplo(id: string, nome: string, timestamp: number): FichaPersonagem {
  return normalizarFicha({
    id,
    nomePersonagem: nome,
    atualizadoEm: timestamp,
    updatedAt: timestamp,
    jogador: 'Jogador Teste',
    raca: 'Humano',
    classe: 'Guerreiro 1',
    nivel: 1,
    tendencia: 'Neutro',
    sexo: 'M',
    idade: '25',
    divindade: 'Valkaria',
    tamanho: 'Médio',
    deslocamento: '9m',
    forca: 16,
    destreza: 14,
    constituicao: 14,
    inteligencia: 10,
    sabedoria: 10,
    carisma: 10,
    pvTotal: 20,
    pvAtual: 20,
    pmTotal: 0,
    pmAtual: 0,
    bba: 1,
    caBonusTamanho: 0,
    caOutrosBonus: 0,
    fortitudeOutros: 0,
    reflexosOutros: 0,
    vontadeOutros: 0,
    pericias: [],
    habilidadesRaca: [],
    habilidadesClasse: [],
    talentos: [],
    magias: [],
    armas: [],
    armaduras: [],
    itensGerais: [],
    tibares: '100 TO',
  });
}

describe('Serviço de Sincronização e Merge Offline-First (syncService)', () => {
  it('NUNCA deve apagar fichas locais se a nuvem estiver vazia e deve enviá-las para a nuvem', () => {
    const local1 = criarFichaExemplo('f1', 'Guerreiro Local', 1000);
    const local2 = criarFichaExemplo('f2', 'Mago Local', 1500);

    const { mescladas, enviarParaNuvem } = mesclarFichasLocalENuvem([local1, local2], []);

    assert.strictEqual(mescladas.length, 2);
    assert.strictEqual(enviarParaNuvem.length, 2);
    assert.ok(mescladas.some((f) => f.id === 'f1'));
    assert.ok(mescladas.some((f) => f.id === 'f2'));
  });

  it('deve baixar e preservar fichas da nuvem quando o aparelho local não possuir fichas', () => {
    const cloud1 = criarFichaExemplo('c1', 'Clérigo Nuvem', 2000);

    const { mescladas, enviarParaNuvem } = mesclarFichasLocalENuvem([], [cloud1]);

    assert.strictEqual(mescladas.length, 1);
    assert.strictEqual(enviarParaNuvem.length, 0);
    assert.strictEqual(mescladas[0].id, 'c1');
    assert.strictEqual(mescladas[0].nomePersonagem, 'Clérigo Nuvem');
  });

  it('se uma ficha existe nos dois lugares, deve manter a versão com updatedAt mais recente', () => {
    // Ficha 1: Local é mais recente (timestamp 3000 vs 2000 na nuvem)
    const f1Local = criarFichaExemplo('f1', 'Guerreiro Editado no Celular', 3000);
    const f1Nuvem = criarFichaExemplo('f1', 'Guerreiro Antigo da Nuvem', 2000);

    // Ficha 2: Nuvem é mais recente (timestamp 4000 na nuvem vs 2500 local)
    const f2Local = criarFichaExemplo('f2', 'Ladino Desatualizado Local', 2500);
    const f2Nuvem = criarFichaExemplo('f2', 'Ladino Atualizado no PC', 4000);

    const { mescladas, enviarParaNuvem } = mesclarFichasLocalENuvem(
      [f1Local, f2Local],
      [f1Nuvem, f2Nuvem]
    );

    assert.strictEqual(mescladas.length, 2);

    const f1Resolvida = mescladas.find((f) => f.id === 'f1');
    assert.ok(f1Resolvida);
    assert.strictEqual(f1Resolvida.nomePersonagem, 'Guerreiro Editado no Celular');
    assert.strictEqual(f1Resolvida.updatedAt, 3000);

    const f2Resolvida = mescladas.find((f) => f.id === 'f2');
    assert.ok(f2Resolvida);
    assert.strictEqual(f2Resolvida.nomePersonagem, 'Ladino Atualizado no PC');
    assert.strictEqual(f2Resolvida.updatedAt, 4000);

    // Apenas a f1 deve ser enviada para a nuvem (pois a versão local era mais recente)
    assert.strictEqual(enviarParaNuvem.length, 1);
    assert.strictEqual(enviarParaNuvem[0].id, 'f1');
  });

  it('deve garantir que o campo updatedAt e atualizadoEm existem em fichas normalizadas', () => {
    const ficha = criarFichaExemplo('f-teste', 'Bardo Teste', 5000);
    assert.ok(Number.isFinite(ficha.updatedAt));
    assert.ok(Number.isFinite(ficha.atualizadoEm));
    assert.strictEqual(ficha.updatedAt, 5000);
    assert.strictEqual(ficha.atualizadoEm, 5000);
  });

  it('deve remover propriedades com valor undefined para compatibilidade com o Firestore', () => {
    const fichaComUndefined: any = {
      id: 'f-und',
      nomePersonagem: 'Teste Undefined',
      atualizadoEm: 1000,
      updatedAt: 1000,
      pvBonus: undefined,
      pmBonus: undefined,
      ordemAbas: undefined,
      buffsTemporarios: undefined,
    };

    const limpo = sanitizarParaFirestore(fichaComUndefined);
    assert.strictEqual(limpo.id, 'f-und');
    assert.strictEqual(limpo.nomePersonagem, 'Teste Undefined');
    assert.strictEqual('pvBonus' in limpo, false);
    assert.strictEqual('pmBonus' in limpo, false);
    assert.strictEqual('ordemAbas' in limpo, false);
    assert.strictEqual('buffsTemporarios' in limpo, false);
  });

  it('NUNCA deve transferir ou mesclar fichas de um usuário A para a conta de um usuário B', () => {
    // Ficha 1 pertence expressamente ao Usuário A
    const fichaUserA: FichaPersonagem = {
      ...criarFichaExemplo('f-user-a', 'Ladino do Usuário A', 1000),
      userId: 'user_a',
    };

    // Ficha 2 foi criada localmente sem conta (anônima)
    const fichaAnonima: FichaPersonagem = criarFichaExemplo('f-anonima', 'Guerreiro Convidado', 2000);

    // O Usuário B faz login com sua lista na nuvem (que tem apenas o Mago do Usuário B)
    const fichaUserBNuvem: FichaPersonagem = {
      ...criarFichaExemplo('f-user-b-nuvem', 'Mago do Usuário B', 3000),
      userId: 'user_b',
    };

    const { mescladas, enviarParaNuvem } = mesclarFichasLocalENuvem(
      [fichaUserA, fichaAnonima],
      [fichaUserBNuvem],
      'user_b'
    );

    // A ficha do Usuário A NÃO pode estar na lista do Usuário B!
    assert.strictEqual(mescladas.some((f) => f.id === 'f-user-a'), false);

    // A ficha do Usuário A NÃO pode ser enviada para a nuvem do Usuário B!
    assert.strictEqual(enviarParaNuvem.some((f) => f.id === 'f-user-a'), false);

    // A ficha anônima/local sem conta deve ser herdada pelo Usuário B e agendada para envio
    const herdada = mescladas.find((f) => f.id === 'f-anonima');
    assert.ok(herdada);
    assert.strictEqual(herdada.userId, 'user_b');
    assert.strictEqual(enviarParaNuvem.some((f) => f.id === 'f-anonima'), true);

    // A ficha que já era do Usuário B na nuvem deve permanecer com ele
    const propria = mescladas.find((f) => f.id === 'f-user-b-nuvem');
    assert.ok(propria);
    assert.strictEqual(propria.userId, 'user_b');
    assert.strictEqual(propria.ownerId, 'user_b');
  });

  it('deve migrar fichas legadas (users/{uid}/characters) para a coleção raiz characters sem perder dados', () => {
    const legadoUnica = criarFichaExemplo('leg-1', 'Samurai Legado', 2000);
    const legadoMaisRecente = criarFichaExemplo('leg-2', 'Clérigo Editado no Celular v1.4', 5000);
    const raizDesatualizada = criarFichaExemplo('leg-2', 'Clérigo Antigo na Raiz', 3000);
    const raizAtualizada = criarFichaExemplo('leg-3', 'Mago Atualizado na Raiz', 6000);
    const legadoAntigo = criarFichaExemplo('leg-3', 'Mago Antigo no Legado', 1000);

    const { mescladas, enviarParaNuvem, migradasDoLegado } = mesclarFichasLocalENuvem(
      [],
      [raizDesatualizada, raizAtualizada],
      'user_migracao',
      [legadoUnica, legadoMaisRecente, legadoAntigo]
    );

    assert.strictEqual(mescladas.length, 3);
    assert.deepStrictEqual(migradasDoLegado, ['leg-1']);

    // leg-1 só existia no legado -> preservada e agendada para subir para characters/{id}
    const f1 = mescladas.find((f) => f.id === 'leg-1');
    assert.ok(f1);
    assert.strictEqual(f1.ownerId, 'user_migracao');
    assert.ok(enviarParaNuvem.some((f) => f.id === 'leg-1'));

    // leg-2 foi editada no legado mais recentemente -> vence o merge e atualiza characters/{id}
    const f2 = mescladas.find((f) => f.id === 'leg-2');
    assert.ok(f2);
    assert.strictEqual(f2.nomePersonagem, 'Clérigo Editado no Celular v1.4');
    assert.ok(enviarParaNuvem.some((f) => f.id === 'leg-2'));

    // leg-3 já está mais atualizada em characters -> mantém versão da raiz sem reenvio redundante
    const f3 = mescladas.find((f) => f.id === 'leg-3');
    assert.ok(f3);
    assert.strictEqual(f3.nomePersonagem, 'Mago Atualizado na Raiz');
    assert.strictEqual(enviarParaNuvem.some((f) => f.id === 'leg-3'), false);
  });

  it('planejarMovimentacaoLegado deve apagar legado somente quando confirmado no servidor ou após upload', () => {
    const novaLocal = criarFichaExemplo('local-nova', 'Bardo Novo', 4000);
    const legadoParaSubir = criarFichaExemplo('leg-subir', 'Guerreiro Legado', 3000);

    // 1. Quando a leitura de `characters` veio do servidor (online):
    // - local-nova: apenasUpload (não estava no legado)
    // - leg-subir: moverAposUpload (sobe primeiro, apaga legado só após setDoc confirmar)
    // - leg-ja-migrada: limparLegadoJaMigrado (já está atualizada em characters)
    const planoOnline = planejarMovimentacaoLegado(
      [novaLocal, legadoParaSubir],
      ['leg-subir', 'leg-ja-migrada'],
      true
    );

    assert.deepStrictEqual(
      planoOnline.apenasUpload.map((f) => f.id),
      ['local-nova']
    );
    assert.deepStrictEqual(
      planoOnline.moverAposUpload.map((f) => f.id),
      ['leg-subir']
    );
    assert.deepStrictEqual(planoOnline.limparLegadoJaMigrado, ['leg-ja-migrada']);

    // 2. Quando a leitura veio apenas do cache offline (`fromCache = true`):
    // NUNCA libera limpeza direta sem confirmação do servidor!
    const planoOffline = planejarMovimentacaoLegado(
      [novaLocal, legadoParaSubir],
      ['leg-subir', 'leg-ja-migrada'],
      false
    );
    assert.deepStrictEqual(planoOffline.limparLegadoJaMigrado, []);
    assert.deepStrictEqual(
      planoOffline.moverAposUpload.map((f) => f.id),
      ['leg-subir']
    );
  });

  it('prepararFichaParaFirestore deve satisfazer todas as validações de isValidRootCharacter em firestore.rules', () => {
    const ficha = criarNovaFichaPadrao();
    ficha.nomePersonagem = 'Aventureiro Completo';
    ficha.isCompartilhadaComigo = true; // flag local que NÃO deve ir para o Firestore
    ficha.sharedWithUids = ['amigo-1', 'amigo-1', 'uid-dono', '  ', 'amigo-2'];

    const payload = prepararFichaParaFirestore('uid-dono', ficha);

    assert.strictEqual(typeof payload.id, 'string');
    assert.ok(payload.id.length > 0 && payload.id.length <= 64);
    assert.strictEqual(payload.ownerId, 'uid-dono');
    assert.strictEqual(payload.userId, 'uid-dono');
    assert.strictEqual(typeof payload.nomePersonagem, 'string');
    assert.ok(payload.nomePersonagem.length <= 120);
    assert.strictEqual(typeof payload.atualizadoEm, 'number');
    assert.strictEqual(typeof payload.updatedAt, 'number');
    assert.ok(Array.isArray(payload.sharedWithUids));
    assert.deepStrictEqual(payload.sharedWithUids, ['amigo-1', 'amigo-2']);
    assert.strictEqual('isCompartilhadaComigo' in payload, false);
    assert.ok(Object.keys(payload).length <= 70);
    for (const valor of Object.values(payload)) {
      assert.notStrictEqual(valor, undefined);
    }
  });

  it('gerarId deve produzir identificadores globais de alta entropia dentro do limite do Firestore', () => {
    const gerados = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const id = gerarId();
      assert.ok(id.length >= 20 && id.length <= 64, `ID fora do tamanho esperado: ${id}`);
      assert.ok(/^[a-z0-9-]+$/i.test(id), `ID contém caracteres inválidos: ${id}`);
      gerados.add(id);
    }
    assert.strictEqual(gerados.size, 200);
  });

  it('firestore.rules deve proteger a coleção raiz characters preservando regras legadas para transição', () => {
    const rulesSource = fs.readFileSync(
      path.resolve(__dirname, '../firestore.rules'),
      'utf8'
    );
    assert.ok(rulesSource.includes('match /characters/{characterId}'));
    assert.ok(rulesSource.includes('function isValidRootCharacter(characterId)'));
    assert.ok(rulesSource.includes('request.resource.data.ownerId == resource.data.ownerId'));
    assert.ok(rulesSource.includes('data.sharedWithUids is list'));
    assert.ok(rulesSource.includes('match /users/{userId}/characters/{characterId}'));
    assert.ok(rulesSource.includes('match /shared_characters/{characterId}'));
  });

  it('hash de ficha para nuvem deve ignorar atualizadoEm/updatedAt e debounce de nuvem deve ser 6s', () => {
    assert.strictEqual(DEBOUNCE_NUVEM_FICHA_MS, 6000);

    const a = criarFichaExemplo('h1', 'Herói', 1000);
    const b = { ...a, atualizadoEm: 9999, updatedAt: 9999 };
    assert.strictEqual(gerarHashFichaParaNuvem(a), gerarHashFichaParaNuvem(b));

    const c = { ...a, pvAtual: a.pvAtual - 1 };
    assert.notStrictEqual(gerarHashFichaParaNuvem(a), gerarHashFichaParaNuvem(c));
  });

  it('mesclarFichasIncremental não deve reenviar fichas locais já sincronizadas quando delta da nuvem vier vazio', () => {
    const f1 = criarFichaExemplo('f1', 'Guerreiro Já Sincronizado', 1000);
    const f2 = criarFichaExemplo('f2', 'Mago Editado Offline', 3500);
    const f3Delta = criarFichaExemplo('f3', 'Clérigo Novo no Outro Aparelho', 4000);

    const { mescladas, enviarParaNuvem } = mesclarFichasIncremental(
      [f1, f2],
      [f3Delta],
      2000,
      'uid-1'
    );

    assert.strictEqual(mescladas.length, 3);
    assert.strictEqual(enviarParaNuvem.length, 1, 'Apenas f2 (updatedAt > ultimoSync) deve ir para upload');
    assert.strictEqual(enviarParaNuvem[0].id, 'f2');
    assert.ok(mescladas.some((f) => f.id === 'f3' && f.nomePersonagem === 'Clérigo Novo no Outro Aparelho'));
  });

  it('deve persistir e recuperar metadados de sync incremental e flag legadoMigrado', async () => {
    const mem = new Map<string, string>();
    const storageMock = {
      getItem: async (k: string) => mem.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        mem.set(k, v);
      },
    };

    const inicial = await carregarSyncMetaUsuario('uid-meta', storageMock);
    assert.deepStrictEqual(inicial, { ultimoSyncServidorEm: 0, legadoMigrado: false });

    await salvarSyncMetaUsuario(
      'uid-meta',
      { ultimoSyncServidorEm: 1700000000000, legadoMigrado: true },
      storageMock
    );

    const recuperado = await carregarSyncMetaUsuario('uid-meta', storageMock);
    assert.deepStrictEqual(recuperado, {
      ultimoSyncServidorEm: 1700000000000,
      legadoMigrado: true,
    });
  });
});
