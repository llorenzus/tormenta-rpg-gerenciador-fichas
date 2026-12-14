import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  CACHE_TTL_FICHA_INSPECIONADA_MS,
  aplicarRevogacaoAcessoDaMesa,
  aplicarVisibilidadeFichaNaMesa,
  gerarHashPerfilPublico,
  invalidarCacheFichasInspecionadas,
  observarFichaPorIdSobDemanda,
  obterCacheFichaInspecionada,
  obterFichaPorIdSobDemanda,
  perfilPublicoPrecisaSincronizar,
  registrarHashPerfilSincronizado,
  salvarCacheFichaInspecionada,
} from '../src/services/sharingService';
import { FichaPersonagem, criarNovaFichaPadrao, normalizarFicha } from '../src/models/ficha';

function criarFichaBase(id: string, nome: string): FichaPersonagem {
  return normalizarFicha({
    ...criarNovaFichaPadrao(),
    id,
    nomePersonagem: nome,
    ownerId: 'user-dono-123',
    userId: 'user-dono-123',
  });
}

describe('Serviço de Acesso e Visibilidade de Fichas na Mesa (sharingService)', () => {
  const donoMock = {
    uid: 'user-dono-123',
    email: 'mestre@tormenta.com',
    displayName: 'Mestre Arthur',
  };

  it('normalizarFicha deve preservar campos de compartilhamento e leitura', () => {
    const ficha = criarFichaBase('f-1', 'Ladino Sombrio');
    ficha.campanha = 'Fim dos Tempos';
    ficha.isCompartilhadaComigo = true;
    ficha.donoNome = 'Mestre Arthur';
    ficha.donoId = 'user-dono-123';
    ficha.sharedWithUids = ['alvo-456'];

    const normalizada = normalizarFicha(ficha);
    assert.strictEqual(normalizada.campanha, 'Fim dos Tempos');
    assert.strictEqual(normalizada.isCompartilhadaComigo, true);
    assert.strictEqual(normalizada.donoNome, 'Mestre Arthur');
    assert.strictEqual(normalizada.donoId, 'user-dono-123');
    assert.deepStrictEqual(normalizada.sharedWithUids, ['alvo-456']);
  });

  it('aplicarVisibilidadeFichaNaMesa deve controlar acesso opt-in (mestre, selecionados, grupo) preservando outras mesas', () => {
    const base = criarFichaBase('char-mesa', 'Kael');
    base.sharedWithUids = ['gm-outra-mesa'];

    // 1. Padrão 'mestre': adiciona mestre da mesa sem expor aos colegas e preserva outra mesa
    const r1 = aplicarVisibilidadeFichaNaMesa({
      dono: donoMock,
      ficha: base,
      mestreUid: 'gm-1',
      visibilidade: 'mestre',
      participantesMesaUids: ['user-dono-123', 'colega-a', 'colega-b'],
    });
    assert.strictEqual(r1.mudou, true);
    assert.deepStrictEqual(r1.fichaAtualizada.sharedWithUids?.sort(), ['gm-1', 'gm-outra-mesa']);
    assert.deepStrictEqual(r1.uidsAutorizadosMesa, []);

    // 2. 'selecionados': libera colega-a, mantém colega-b bloqueado
    const r2 = aplicarVisibilidadeFichaNaMesa({
      dono: donoMock,
      ficha: r1.fichaAtualizada,
      mestreUid: 'gm-1',
      visibilidade: 'selecionados',
      autorizadosUids: ['colega-a'],
      participantesMesaUids: ['user-dono-123', 'colega-a', 'colega-b'],
    });
    assert.strictEqual(r2.mudou, true);
    assert.deepStrictEqual(r2.fichaAtualizada.sharedWithUids?.sort(), [
      'colega-a',
      'gm-1',
      'gm-outra-mesa',
    ]);
    assert.deepStrictEqual(r2.uidsAutorizadosMesa, ['colega-a']);

    // 3. 'grupo': libera todos os participantes da mesa
    const r3 = aplicarVisibilidadeFichaNaMesa({
      dono: donoMock,
      ficha: r2.fichaAtualizada,
      mestreUid: 'gm-1',
      visibilidade: 'grupo',
      participantesMesaUids: ['user-dono-123', 'colega-a', 'colega-b'],
    });
    assert.strictEqual(r3.mudou, true);
    assert.deepStrictEqual(r3.fichaAtualizada.sharedWithUids?.sort(), [
      'colega-a',
      'colega-b',
      'gm-1',
      'gm-outra-mesa',
    ]);

    // 4. Reentrada preservando colegas existentes não deve revogar colegas já autorizados
    const rReentrada = aplicarVisibilidadeFichaNaMesa({
      dono: donoMock,
      ficha: r3.fichaAtualizada,
      mestreUid: 'gm-1',
      visibilidade: 'mestre',
      participantesMesaUids: ['user-dono-123', 'colega-a', 'colega-b'],
      preservarColegasExistentes: true,
    });
    assert.strictEqual(rReentrada.mudou, false);

    // 5. Voltar explicitamente para 'mestre' revoga colega-a e colega-b desta mesa, preservando gm-1 e gm-outra-mesa
    const r4 = aplicarVisibilidadeFichaNaMesa({
      dono: donoMock,
      ficha: r3.fichaAtualizada,
      mestreUid: 'gm-1',
      visibilidade: 'mestre',
      participantesMesaUids: ['user-dono-123', 'colega-a', 'colega-b'],
    });
    assert.strictEqual(r4.mudou, true);
    assert.deepStrictEqual(r4.fichaAtualizada.sharedWithUids?.sort(), ['gm-1', 'gm-outra-mesa']);
  });

  it('aplicarRevogacaoAcessoDaMesa deve revogar UIDs da mesa encerrada preservando UIDs de outras mesas', () => {
    const ficha = criarFichaBase('char-rev', 'Tordek');
    ficha.sharedWithUids = ['gm-1', 'colega-1', 'gm-2', 'colega-comum'];

    const res = aplicarRevogacaoAcessoDaMesa(
      donoMock,
      ficha,
      ['gm-1', 'colega-1', 'colega-comum'],
      ['gm-2', 'colega-comum']
    );

    assert.strictEqual(res.mudou, true);
    assert.deepStrictEqual(res.fichaAtualizada.sharedWithUids?.sort(), ['colega-comum', 'gm-2']);
  });

  it('obterFichaPorIdSobDemanda (getDoc) e observarFichaPorIdSobDemanda (opcional) devem tratar ID vazio, cache em memória e não depender de shared_characters', async () => {
    const resVazio = await obterFichaPorIdSobDemanda('');
    assert.strictEqual(resVazio, null);

    // Cache em memória isolado por leitorUid e respeitando TTL e invalidação
    invalidarCacheFichasInspecionadas();
    const fichaCache = criarFichaBase('char-cache-1', 'Valeros');
    salvarCacheFichaInspecionada('char-cache-1', fichaCache, 'leitor-1', 1_000_000);

    assert.strictEqual(
      obterCacheFichaInspecionada('char-cache-1', 'leitor-1', 1_000_000 + 10_000)?.nomePersonagem,
      'Valeros'
    );
    assert.strictEqual(
      obterCacheFichaInspecionada('char-cache-1', 'outro-leitor', 1_000_000 + 10_000),
      null,
      'Cache de ficha inspecionada deve ser isolado por usuário leitor'
    );
    assert.strictEqual(
      obterCacheFichaInspecionada(
        'char-cache-1',
        'leitor-1',
        1_000_000 + CACHE_TTL_FICHA_INSPECIONADA_MS + 1
      ),
      null,
      'Cache expirado deve retornar null'
    );

    salvarCacheFichaInspecionada('char-cache-1', fichaCache, 'leitor-1', Date.now());
    invalidarCacheFichasInspecionadas('char-cache-1');
    assert.strictEqual(obterCacheFichaInspecionada('char-cache-1', 'leitor-1'), null);

    let recebido: FichaPersonagem | null | undefined = undefined;
    const unsub = observarFichaPorIdSobDemanda('', (f) => {
      recebido = f;
    });
    assert.strictEqual(recebido, null);
    assert.strictEqual(typeof unsub, 'function');
    unsub();

    const src = fs.readFileSync(
      path.resolve(__dirname, '../src/services/sharingService.ts'),
      'utf8'
    );
    assert.ok(src.includes('getDoc('), 'sharingService deve buscar ficha sob demanda via getDoc');
    assert.strictEqual(src.includes('shared_characters'), false, 'sharingService não deve mais acessar shared_characters');
    assert.strictEqual(
      fs.existsSync(path.resolve(__dirname, '../src/components/ModalCompartilharFicha.tsx')),
      false,
      'ModalCompartilharFicha.tsx legado deve ter sido removido'
    );
  });

  it('deve evitar escritas redundantes em users_profiles usando hash local de uid, email e displayName', async () => {
    const mem = new Map<string, string>();
    const storageMock = {
      getItem: async (k: string) => mem.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        mem.set(k, v);
      },
    };

    const hash1 = gerarHashPerfilPublico('u1', 'Jogador@Email.com', 'Arthur');
    assert.strictEqual(await perfilPublicoPrecisaSincronizar('u1', hash1, storageMock), true);

    await registrarHashPerfilSincronizado('u1', hash1, storageMock);
    assert.strictEqual(
      await perfilPublicoPrecisaSincronizar('u1', hash1, storageMock),
      false,
      'Não deve sincronizar novamente se uid, email e displayName não mudaram'
    );

    const hashNovoNome = gerarHashPerfilPublico('u1', 'jogador@email.com', 'Arthur II');
    assert.strictEqual(
      await perfilPublicoPrecisaSincronizar('u1', hashNovoNome, storageMock),
      true,
      'Deve sincronizar quando displayName mudar'
    );
  });
});
