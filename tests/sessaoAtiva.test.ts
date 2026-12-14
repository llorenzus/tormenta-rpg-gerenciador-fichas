import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { criarNovaFichaPadrao, FichaPersonagem } from '../src/models/ficha';
import { MesaCampanha, MembroSessao, RolagemSessao, extrairResumoMembroDaFicha } from '../src/models/sessao';
import {
  DEBOUNCE_ESPELHAMENTO_MS,
  MAX_SESSOES_PERSISTIDAS_LOCAL,
  SessaoAtivaManager,
  SessionServiceAdapter,
  StorageAssincronoLeve,
  TIMEOUT_BACKGROUND_MOBILE_MS,
  TIMEOUT_BACKGROUND_MS,
  TIMEOUT_BACKGROUND_WEB_MS,
  TIMEOUT_INATIVIDADE_MS,
  TimerAdapter,
  aplicarAjusteMestreNaFicha,
  carregarMapaUltimaFichaPorSessao,
  determinarPapelNaMesa,
  gerarHashResumoCombate,
  obterTimeoutBackgroundPorPlataforma,
  obterUltimaFichaDaSessao,
  removerUltimaFichaDaSessao,
  salvarUltimaFichaDaSessao,
} from '../src/services/sessaoAtivaManager';
import { NovaRolagemSessaoInput, OpcoesObservarRolagens } from '../src/services/sessionService';

// ========================================================
// Helpers determinísticos (Fake Clock, Fake Storage e Fake Firestore Service)
// ========================================================

function criarFakeStorage(): StorageAssincronoLeve & { dados: Map<string, string> } {
  const dados = new Map<string, string>();
  return {
    dados,
    async getItem(key: string) {
      return dados.has(key) ? dados.get(key)! : null;
    },
    async setItem(key: string, value: string) {
      dados.set(key, value);
    },
    async removeItem(key: string) {
      dados.delete(key);
    },
  };
}

interface FakeTimerTask {
  id: number;
  runAt: number;
  fn: () => void;
  cancelled: boolean;
}

function criarFakeTimers(inicio = 1_700_000_000_000) {
  let tempoAtual = inicio;
  let proximoId = 1;
  const tarefas: FakeTimerTask[] = [];

  const adapter: TimerAdapter = {
    now: () => tempoAtual,
    setTimeout: (fn: () => void, ms: number) => {
      const id = proximoId++;
      tarefas.push({ id, runAt: tempoAtual + ms, fn, cancelled: false });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimeout: (handle: ReturnType<typeof setTimeout>) => {
      const id = handle as unknown as number;
      const tarefa = tarefas.find((t) => t.id === id);
      if (tarefa) tarefa.cancelled = true;
    },
  };

  function avancarTempo(ms: number) {
    const alvo = tempoAtual + ms;
    while (true) {
      const pendentes = tarefas
        .filter((t) => !t.cancelled && t.runAt <= alvo)
        .sort((a, b) => a.runAt - b.runAt || a.id - b.id);
      if (pendentes.length === 0) break;
      const proxima = pendentes[0];
      proxima.cancelled = true;
      tempoAtual = proxima.runAt;
      proxima.fn();
    }
    tempoAtual = alvo;
  }

  function saltarRelogioSemDispararTimers(ms: number) {
    tempoAtual += ms;
  }

  return { adapter, avancarTempo, saltarRelogioSemDispararTimers, getNow: () => tempoAtual };
}

function criarFakeSessionService() {
  const callbacksSessao: Array<(mesa: MesaCampanha | null) => void> = [];
  const callbacksMembros: Array<(membros: MembroSessao[]) => void> = [];
  const callbacksRolagens: Array<(rolagens: RolagemSessao[]) => void> = [];
  const opcoesRolagensRecebidas: Array<OpcoesObservarRolagens | undefined> = [];

  const contadores = {
    observarSessao: 0,
    observarMembros: 0,
    observarRolagens: 0,
    unsubSessao: 0,
    unsubMembros: 0,
    unsubRolagens: 0,
    atualizarResumoCalls: [] as Array<{ sessionId: string; uid: string; resumo: Partial<MembroSessao> }>,
    presencaCalls: [] as Array<{ sessionId: string; uid: string; online: boolean }>,
    alterarStatusCalls: [] as Array<{ sessionId: string; status: 'ao_vivo' | 'pausada' }>,
    enviarRolagemCalls: [] as Array<{ sessionId: string; rolagem: NovaRolagemSessaoInput }>,
    entrarCodigoCalls: 0,
  };

  let listenersAtivos = 0;

  const adapter: SessionServiceAdapter = {
    observarSessao: (_sessionId, cb) => {
      contadores.observarSessao += 1;
      listenersAtivos += 1;
      callbacksSessao.push(cb);
      let ativo = true;
      return () => {
        if (!ativo) return;
        ativo = false;
        contadores.unsubSessao += 1;
        listenersAtivos -= 1;
      };
    },
    observarMembrosSessao: (_sessionId, cb) => {
      contadores.observarMembros += 1;
      listenersAtivos += 1;
      callbacksMembros.push(cb);
      let ativo = true;
      return () => {
        if (!ativo) return;
        ativo = false;
        contadores.unsubMembros += 1;
        listenersAtivos -= 1;
      };
    },
    observarRolagensSessao: (_sessionId, cb, _limite, opcoes) => {
      contadores.observarRolagens += 1;
      listenersAtivos += 1;
      callbacksRolagens.push(cb);
      opcoesRolagensRecebidas.push(opcoes);
      let ativo = true;
      return () => {
        if (!ativo) return;
        ativo = false;
        contadores.unsubRolagens += 1;
        listenersAtivos -= 1;
      };
    },
    atualizarResumoMembroSessao: async (sessionId, uid, resumo) => {
      contadores.atualizarResumoCalls.push({ sessionId, uid, resumo });
    },
    definirPresencaMembroSessao: async (sessionId, uid, online) => {
      contadores.presencaCalls.push({ sessionId, uid, online });
    },
    alterarStatusSessao: async (sessionId, status) => {
      contadores.alterarStatusCalls.push({ sessionId, status });
    },
    entrarMesaPorCodigo: async (user, codigo, ficha) => {
      contadores.entrarCodigoCalls += 1;
      const mesa = criarMesaExemplo({ codigoConvite: codigo });
      return {
        mesa,
        membro: ficha ? extrairResumoMembroDaFicha(ficha, user.uid, user.displayName || 'Jogador') : undefined,
      };
    },
    enviarRolagemSessao: async (sessionId, rolagem) => {
      contadores.enviarRolagemCalls.push({ sessionId, rolagem });
      return {
        ...rolagem,
        id: 'roll-mock-1',
        criadoEm: Date.now(),
      };
    },
  };

  return {
    adapter,
    contadores,
    opcoesRolagensRecebidas,
    getListenersAtivos: () => listenersAtivos,
    emitirSessao: (mesa: MesaCampanha | null) => {
      const ultima = callbacksSessao[callbacksSessao.length - 1];
      ultima?.(mesa);
    },
    emitirMembros: (membros: MembroSessao[]) => {
      const ultima = callbacksMembros[callbacksMembros.length - 1];
      ultima?.(membros);
    },
    emitirRolagens: (rolagens: RolagemSessao[]) => {
      const ultima = callbacksRolagens[callbacksRolagens.length - 1];
      ultima?.(rolagens);
    },
  };
}

function criarMesaExemplo(override?: Partial<MesaCampanha>): MesaCampanha {
  return {
    id: 'mesa-1',
    nome: 'Guerra Artoniana',
    codigoConvite: 'TRPG-4F9K',
    mestreUid: 'uid-mestre',
    mestreNome: 'Mestre',
    status: 'ao_vivo',
    participantesUids: ['uid-jogador'],
    criadaEm: 1_700_000_000_000,
    atualizadaEm: 1_700_000_000_000,
    ...override,
  };
}

function criarFichaExemplo(id = 'ficha-1', nome = 'Valeros'): FichaPersonagem {
  const base = criarNovaFichaPadrao();
  return {
    ...base,
    id,
    nomePersonagem: nome,
    pvTotal: 30,
    pvAtual: 25,
    pmTotal: 12,
    pmAtual: 10,
    peTotal: 5,
    peAtual: 5,
  };
}

// ========================================================
// Testes
// ========================================================

describe('sessaoAtivaManager - Constantes, Papéis e Persistência Local Leve', () => {
  it('deve manter os tempos obrigatórios das travas de economia de cota (3 min mobile / 15 min Desktop-Web)', () => {
    assert.strictEqual(TIMEOUT_INATIVIDADE_MS, 2 * 60 * 60 * 1000);
    assert.strictEqual(TIMEOUT_BACKGROUND_MS, 3 * 60 * 1000);
    assert.strictEqual(TIMEOUT_BACKGROUND_MOBILE_MS, 3 * 60 * 1000);
    assert.strictEqual(TIMEOUT_BACKGROUND_WEB_MS, 15 * 60 * 1000);
    assert.strictEqual(obterTimeoutBackgroundPorPlataforma('web'), 15 * 60 * 1000);
    assert.strictEqual(obterTimeoutBackgroundPorPlataforma('android'), 3 * 60 * 1000);
    assert.strictEqual(obterTimeoutBackgroundPorPlataforma('ios'), 3 * 60 * 1000);
    assert.strictEqual(obterTimeoutBackgroundPorPlataforma(undefined), 3 * 60 * 1000);
    assert.strictEqual(DEBOUNCE_ESPELHAMENTO_MS, 1500);
  });

  it('deve determinar corretamente o papel na mesa (mestre vs jogador)', () => {
    const mesa = criarMesaExemplo();
    assert.strictEqual(determinarPapelNaMesa(mesa, 'uid-mestre'), 'mestre');
    assert.strictEqual(determinarPapelNaMesa(mesa, 'uid-jogador'), 'jogador');
    assert.strictEqual(determinarPapelNaMesa(null, 'uid-jogador'), null);
    assert.strictEqual(determinarPapelNaMesa(mesa, ''), null);
  });

  it('deve persistir, recuperar e remover o último characterId por sessionId com limite LRU', async () => {
    const storage = criarFakeStorage();

    await salvarUltimaFichaDaSessao('mesa-1', 'char-a', storage);
    await salvarUltimaFichaDaSessao('mesa-2', 'char-b', storage);

    assert.strictEqual(await obterUltimaFichaDaSessao('mesa-1', storage), 'char-a');
    assert.strictEqual(await obterUltimaFichaDaSessao('mesa-2', storage), 'char-b');
    assert.strictEqual(await obterUltimaFichaDaSessao('mesa-inexistente', storage), null);

    await removerUltimaFichaDaSessao('mesa-1', storage);
    assert.strictEqual(await obterUltimaFichaDaSessao('mesa-1', storage), null);

    // Testa limite máximo de sessões salvas (política LRU leve)
    for (let i = 0; i < MAX_SESSOES_PERSISTIDAS_LOCAL + 10; i++) {
      await salvarUltimaFichaDaSessao(`mesa-lru-${i}`, `char-${i}`, storage);
    }
    const mapaFinal = await carregarMapaUltimaFichaPorSessao(storage);
    assert.strictEqual(Object.keys(mapaFinal).length, MAX_SESSOES_PERSISTIDAS_LOCAL);
    assert.strictEqual(mapaFinal[`mesa-lru-${MAX_SESSOES_PERSISTIDAS_LOCAL + 9}`], `char-${MAX_SESSOES_PERSISTIDAS_LOCAL + 9}`);
  });

  it('deve restaurar automaticamente o último characterId ao reentrar na mesma sessão sem escolher ficha', async () => {
    const storage = criarFakeStorage();
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();

    const manager = new SessaoAtivaManager({
      storage,
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    const mesa = criarMesaExemplo();
    const ficha = criarFichaExemplo('ficha-guerreiro', 'Tordek');

    // Primeira semana: jogador escolhe a ficha
    await manager.entrarNaSessao(mesa, { fichaSelecionada: ficha });
    assert.strictEqual(manager.getEstado().fichaVinculadaId, 'ficha-guerreiro');
    await manager.sairDaSessao();

    // Segunda semana: jogador entra sem passar fichaSelecionada
    await manager.entrarNaSessao(mesa, { fichasLocais: [ficha] });
    assert.strictEqual(manager.getEstado().fichaVinculadaId, 'ficha-guerreiro');
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(fakeService.getListenersAtivos(), 3);
    assert.strictEqual(fakeService.opcoesRolagensRecebidas[fakeService.opcoesRolagensRecebidas.length - 1]?.ehMestre, false);
    assert.strictEqual(fakeService.opcoesRolagensRecebidas[fakeService.opcoesRolagensRecebidas.length - 1]?.usuarioUid, 'uid-jogador');

    manager.destruir();
  });
});

describe('sessaoAtivaManager - Zero Chamadas Fora de Sessão', () => {
  it('não deve fazer NENHUMA chamada ao sessionService quando não houver sessão ativa', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    const ficha = criarFichaExemplo();
    manager.agendarEspelhamentoFicha({ ...ficha, pvAtual: 10 });
    timers.avancarTempo(5000);
    await manager.flushEspelhamentoFicha({ ...ficha, pvAtual: 5 });
    manager.registrarAtividade();
    manager.aoIrParaSegundoPlano();
    timers.avancarTempo(TIMEOUT_BACKGROUND_MS + 10_000);
    manager.aoVoltarParaPrimeiroPlano();
    const rollResult = await manager.enviarRolagem({
      autorUid: 'uid-jogador',
      autorNome: 'Lorenzo',
      personagemNome: 'Valeros',
      origem: 'Ataque',
      formula: '1d20+5',
      dados: [{ lados: 20, resultado: 15, sinal: 1 }],
      modificador: 5,
      total: 20,
      critico: false,
      falhaCritica: false,
      secreta: false,
    });

    assert.strictEqual(rollResult, null);
    assert.strictEqual(fakeService.contadores.observarSessao, 0);
    assert.strictEqual(fakeService.contadores.observarMembros, 0);
    assert.strictEqual(fakeService.contadores.observarRolagens, 0);
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 0);
    assert.strictEqual(fakeService.contadores.presencaCalls.length, 0);
    assert.strictEqual(fakeService.contadores.enviarRolagemCalls.length, 0);
    assert.strictEqual(fakeService.getListenersAtivos(), 0);
  });
});

describe('sessaoAtivaManager - Trava 1 (Fim de Sessão pelo Mestre)', () => {
  it('deve chamar unsubscribe() em todos os listeners imediatamente ao detectar mesa.status === pausada', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    const mesa = criarMesaExemplo({ status: 'ao_vivo' });
    const ficha = criarFichaExemplo();

    await manager.entrarNaSessao(mesa, { fichaSelecionada: ficha });
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(fakeService.getListenersAtivos(), 3);
    const writesAntes = fakeService.contadores.atualizarResumoCalls.length;

    // Mestre altera status para 'pausada'
    fakeService.emitirSessao({ ...mesa, status: 'pausada' });

    assert.strictEqual(fakeService.getListenersAtivos(), 0);
    assert.strictEqual(fakeService.contadores.unsubSessao, 1);
    assert.strictEqual(fakeService.contadores.unsubMembros, 1);
    assert.strictEqual(fakeService.contadores.unsubRolagens, 1);
    assert.strictEqual(manager.getEstado().estadoConexao, 'encerrada_mestre');
    assert.ok(manager.getEstado().avisoSessao?.includes('pausada pelo Mestre'));

    // Edições na ficha após encerramento não devem mais enviar nada ao Firestore
    manager.agendarEspelhamentoFicha({ ...ficha, pvAtual: 1 });
    timers.avancarTempo(5000);
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, writesAntes);
  });

  it('não deve abrir listeners se a mesa já estiver pausada na entrada', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    await manager.entrarNaSessao(criarMesaExemplo({ status: 'pausada' }));

    assert.strictEqual(fakeService.contadores.observarSessao, 0);
    assert.strictEqual(fakeService.contadores.observarMembros, 0);
    assert.strictEqual(fakeService.contadores.observarRolagens, 0);
    assert.strictEqual(manager.getEstado().estadoConexao, 'encerrada_mestre');
  });
});

describe('sessaoAtivaManager - Trava 2 (Timeout de Inatividade — 2 horas)', () => {
  it('deve desconectar todos os listeners após 2 horas sem atividade e reconectar ao acionar reconectar()', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    const mesa = criarMesaExemplo();
    await manager.entrarNaSessao(mesa);
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    // Após 1h50m ainda conectado; atividade reseta o timer de 2 horas
    timers.avancarTempo(110 * 60 * 1000);
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    manager.registrarAtividade();

    // Mais 1h50m após o reset: ainda conectado!
    timers.avancarTempo(110 * 60 * 1000);
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    // Mais 10 minutos (completa 2 horas desde a última atividade): Trava 2 dispara!
    timers.avancarTempo(10 * 60 * 1000);
    assert.strictEqual(manager.getEstado().estadoConexao, 'pausado_inatividade');
    assert.strictEqual(manager.getEstado().avisoSessao, 'Conexão pausada por inatividade');
    assert.strictEqual(fakeService.getListenersAtivos(), 0);

    // Voltar para primeiro plano NÃO reconecta automaticamente estado de inatividade (exige clique em Reconectar)
    manager.aoVoltarParaPrimeiroPlano();
    assert.strictEqual(manager.getEstado().estadoConexao, 'pausado_inatividade');
    assert.strictEqual(fakeService.getListenersAtivos(), 0);

    // Usuário clica em [Reconectar]
    await manager.reconectar();
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    manager.destruir();
  });
});

describe('sessaoAtivaManager - Trava 3 (Segundo Plano > 3 minutos)', () => {
  it('deve manter conexão se voltar antes de 3 min, pausar após > 3 min e reconectar ao retornar', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    await manager.entrarNaSessao(criarMesaExemplo());
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    // Vai para background por 2 minutos e volta -> mantém os mesmos listeners sem reconectar
    manager.aoIrParaSegundoPlano();
    timers.avancarTempo(2 * 60 * 1000);
    manager.aoVoltarParaPrimeiroPlano();
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(fakeService.contadores.observarSessao, 1);
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    // Vai para background por > 3 minutos -> pausa listeners
    manager.aoIrParaSegundoPlano();
    timers.avancarTempo(TIMEOUT_BACKGROUND_MS + 1000);
    assert.strictEqual(manager.getEstado().estadoConexao, 'pausado_background');
    assert.strictEqual(fakeService.getListenersAtivos(), 0);

    // Volta para primeiro plano ('active' / 'visible') -> reconecta automaticamente
    manager.aoVoltarParaPrimeiroPlano();
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(fakeService.contadores.observarSessao, 2);
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    manager.destruir();
  });

  it('deve lidar com timers suspensos pelo SO em background > 3 minutos ao voltar para active', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    await manager.entrarNaSessao(criarMesaExemplo());
    manager.aoIrParaSegundoPlano();
    // Simula Android Doze congelando setTimeout por 5 minutos
    timers.saltarRelogioSemDispararTimers(5 * 60 * 1000);
    manager.aoVoltarParaPrimeiroPlano();

    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(fakeService.contadores.observarSessao, 2);
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    manager.destruir();
  });

  it('deve usar 15 minutos no Desktop/Web evitando reconexões ao alternar janelas por até 15 min', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
      timeoutBackgroundMs: obterTimeoutBackgroundPorPlataforma('web'),
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    await manager.entrarNaSessao(criarMesaExemplo());
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    // Alternar janelas/abas no PC por 10 minutos (> 3 min mobile, porém < 15 min Web) NÃO deve desconectar
    manager.aoIrParaSegundoPlano();
    timers.avancarTempo(10 * 60 * 1000);
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(fakeService.getListenersAtivos(), 3);
    manager.aoVoltarParaPrimeiroPlano();
    assert.strictEqual(fakeService.contadores.observarSessao, 1);

    // Após > 15 minutos em segundo plano no PC, aí sim pausa os listeners e reconecta ao voltar
    manager.aoIrParaSegundoPlano();
    timers.avancarTempo(TIMEOUT_BACKGROUND_WEB_MS + 1000);
    assert.strictEqual(manager.getEstado().estadoConexao, 'pausado_background');
    assert.strictEqual(fakeService.getListenersAtivos(), 0);

    manager.aoVoltarParaPrimeiroPlano();
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(fakeService.contadores.observarSessao, 2);
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    manager.destruir();
  });
});

describe('sessaoAtivaManager - Espelhamento de Ficha (Debounce 1,5s + Hash de Combate)', () => {
  it('deve ignorar campos não-combate, ignorar outra ficha e agrupar mudanças de combate com debounce de 1,5s', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    const fichaVinculada = criarFichaExemplo('ficha-vinculada', 'Valeros');
    const outraFicha = criarFichaExemplo('ficha-outra', 'Merisiel');

    await manager.entrarNaSessao(criarMesaExemplo(), { fichaSelecionada: fichaVinculada });
    // Entrada já enviou resumo inicial 1 vez
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 1);

    // 1. Alterar OUTRA ficha -> zero envios
    manager.agendarEspelhamentoFicha({ ...outraFicha, pvAtual: 1 });
    timers.avancarTempo(2000);
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 1);

    // 2. Alterar campo narrativo/cadastral (não-combate) na ficha vinculada -> mesmo hash -> zero envios
    manager.agendarEspelhamentoFicha({
      ...fichaVinculada,
      divindade: 'Valkaria',
      tendencia: 'Caótico e Bom',
      tibares: '150 TO',
      idade: '28',
    });
    timers.avancarTempo(2000);
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 1);

    // 3. Alterar PV e reverter para o valor original antes do debounce -> zero envios
    manager.agendarEspelhamentoFicha({ ...fichaVinculada, pvAtual: 20 });
    timers.avancarTempo(300);
    manager.agendarEspelhamentoFicha({ ...fichaVinculada, pvAtual: 25 });
    timers.avancarTempo(1000);
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 1);

    // 4. Sequência rápida de alterações de combate -> 1 único envio após 1,5s da última
    manager.agendarEspelhamentoFicha({ ...fichaVinculada, pvAtual: 24 });
    timers.avancarTempo(200);
    manager.agendarEspelhamentoFicha({ ...fichaVinculada, pvAtual: 20, pmAtual: 8 });
    timers.avancarTempo(200);
    manager.agendarEspelhamentoFicha({ ...fichaVinculada, pvAtual: 18, pmAtual: 7, peAtual: 4 });
    timers.avancarTempo(DEBOUNCE_ESPELHAMENTO_MS - 1);
    // Com 1ms a menos do debounce ainda não disparou!
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 1);

    timers.avancarTempo(1);
    // Exatamente no tempo de debounce envia 1 única vez com os últimos valores
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 2);
    const ultimoEnvio = fakeService.contadores.atualizarResumoCalls[1];
    assert.strictEqual(ultimoEnvio.sessionId, 'mesa-1');
    assert.strictEqual(ultimoEnvio.uid, 'uid-jogador');
    assert.strictEqual(ultimoEnvio.resumo.pvAtual, 18);
    assert.strictEqual(ultimoEnvio.resumo.pmAtual, 7);
    assert.strictEqual(ultimoEnvio.resumo.peAtual, 4);

    // 5. Sair da sessão marca presença offline e encerra listeners
    await manager.sairDaSessao();
    assert.strictEqual(fakeService.getListenersAtivos(), 0);
    assert.strictEqual(fakeService.contadores.presencaCalls.length, 1);
    assert.strictEqual(fakeService.contadores.presencaCalls[0].online, false);
  });

  it('enviarRolagem deve atualizar rolagensAoVivo imediatamente de forma otimista com criadoEm > entrouEmTimestamp', async () => {
    const timers = criarFakeTimers(1_700_000_000_000);
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    await manager.entrarNaSessao(criarMesaExemplo());
    const entrouEm = manager.getEstado().entrouEmTimestamp!;

    const criada = await manager.enviarRolagem({
      autorUid: 'uid-jogador',
      autorNome: 'Lorenzo',
      personagemNome: 'Valeros',
      origem: 'Ataque',
      formula: '1d20 + 5',
      dados: [{ lados: 20, resultado: 19, sinal: 1 }],
      modificador: 5,
      total: 24,
      critico: false,
      falhaCritica: false,
      secreta: false,
    });

    assert.ok(criada);
    assert.strictEqual(manager.getEstado().rolagensAoVivo.length, 1);
    assert.strictEqual(manager.getEstado().rolagensAoVivo[0].id, criada.id);
    assert.ok(
      (fakeService.contadores.enviarRolagemCalls[0].rolagem.criadoEm ?? 0) > entrouEm,
      'criadoEm enviado deve ser estritamente maior que entrouEmTimestamp'
    );

    manager.destruir();
  });

  it('gerarHashResumoCombate deve ignorar atualizadoEm e ordem das condições', () => {
    const ficha = criarFichaExemplo();
    const r1 = extrairResumoMembroDaFicha(ficha, 'u1', 'Jogador', {
      condicoes: ['Abalado', 'Caído'],
      atualizadoEm: 1000,
    });
    const r2 = extrairResumoMembroDaFicha(ficha, 'u1', 'Jogador', {
      condicoes: ['Caído', 'Abalado'],
      atualizadoEm: 99999,
    });
    const r3 = extrairResumoMembroDaFicha({ ...ficha, caOutrosBonus: ficha.caOutrosBonus + 2 }, 'u1', 'Jogador', {
      condicoes: ['Abalado', 'Caído'],
      atualizadoEm: 1000,
    });

    assert.strictEqual(gerarHashResumoCombate(r1), gerarHashResumoCombate(r2));
    assert.notStrictEqual(gerarHashResumoCombate(r1), gerarHashResumoCombate(r3));
  });
});

describe('Integração Estrutural da Fase 3 (Hook, Banners, Home e App)', () => {
  it('useSessaoAtiva.ts deve integrar AppState, visibilitychange e AsyncStorage', () => {
    const conteudo = fs.readFileSync(
      path.resolve(__dirname, '..', 'src', 'hooks', 'useSessaoAtiva.ts'),
      'utf8'
    );
    assert.ok(conteudo.includes('AppState.addEventListener'));
    assert.ok(conteudo.includes('visibilitychange'));
    assert.ok(conteudo.includes('AsyncStorage'));
    assert.ok(conteudo.includes('SessaoAtivaManager'));
    assert.ok(conteudo.includes('obterTimeoutBackgroundPorPlataforma(Platform.OS)'));
  });

  it('BannerSessaoAtiva.tsx deve conter textos das travas e do banner persistente na Home', () => {
    const conteudo = fs.readFileSync(
      path.resolve(__dirname, '..', 'src', 'components', 'BannerSessaoAtiva.tsx'),
      'utf8'
    );
    assert.ok(conteudo.includes('🟢 Sessão ativa:'));
    assert.ok(conteudo.includes('Voltar para a Mesa'));
    assert.ok(conteudo.includes('Sair'));
    assert.ok(conteudo.includes('Conexão pausada por inatividade'));
    assert.ok(conteudo.includes('Reconectar'));
  });

  it('ListaFichasScreen.tsx e App.tsx devem estar integrados à Sessão Ativa', () => {
    const home = fs.readFileSync(
      path.resolve(__dirname, '..', 'src', 'screens', 'ListaFichasScreen.tsx'),
      'utf8'
    );
    const app = fs.readFileSync(path.resolve(__dirname, '..', 'App.tsx'), 'utf8');

    assert.ok(home.includes('BannerSessaoAtivaHome'));
    assert.ok(app.includes('useSessaoAtiva'));
    assert.ok(app.includes('BannerEstadoConexaoSessao'));
    assert.ok(app.includes('agendarEspelhamentoFicha'));
    assert.ok(app.includes('handleVoltarParaMesa'));
  });
});

describe('Correções de Bugs da Sessão Online (Item 1)', () => {
  it('Bug 1 e 2: aplicarAjusteMestreNaFicha e sincronizarHashCombateAtual devem aplicar PV/condições sem sobrescrever', async () => {
    const timers = criarFakeTimers(1_700_000_000_000);
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    const ficha = criarFichaExemplo('ficha-1', 'Valeros');
    ficha.pvAtual = 25;
    await manager.entrarNaSessao(criarMesaExemplo(), { fichaSelecionada: ficha });
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 1);

    // 1. Mestre aplica -7 de dano (25 -> 18)
    const resPv = aplicarAjusteMestreNaFicha(
      ficha,
      { id: 'mestre-pv-1', tipo: 'pv', deltaPv: -7, pvAtual: 18, criadoEm: 1_700_000_001_000 },
      undefined,
      1_700_000_001_000
    );
    assert.strictEqual(resPv.mudou, true);
    assert.strictEqual(resPv.fichaAtualizada.pvAtual, 18);
    assert.ok(resPv.mensagem.includes('7 de dano'));

    // Jogador sincroniza hash local após aplicar o ajuste -> não deve gerar escrita redundante
    manager.sincronizarHashCombateAtual(resPv.fichaAtualizada);
    manager.agendarEspelhamentoFicha(resPv.fichaAtualizada);
    timers.avancarTempo(2000);
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 1);

    // 2. Mestre aplica condições Abalado e Caído
    const resCond = aplicarAjusteMestreNaFicha(
      resPv.fichaAtualizada,
      {
        id: 'mestre-cond-1',
        tipo: 'condicoes',
        condicoes: ['Abalado', 'Caído'],
        criadoEm: 1_700_000_002_000,
      },
      undefined,
      1_700_000_002_000
    );
    assert.strictEqual(resCond.mudou, true);
    assert.deepStrictEqual(resCond.fichaAtualizada.condicoes, ['Abalado', 'Caído']);

    // Quando jogador editar outro campo de combate (PM), condições do Mestre devem ser preservadas no envio
    manager.sincronizarHashCombateAtual(resCond.fichaAtualizada);
    manager.agendarEspelhamentoFicha({ ...resCond.fichaAtualizada, pmAtual: 5 });
    timers.avancarTempo(DEBOUNCE_ESPELHAMENTO_MS);
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 2);
    assert.deepStrictEqual(
      fakeService.contadores.atualizarResumoCalls[1].resumo.condicoes,
      ['Abalado', 'Caído']
    );
    assert.strictEqual(fakeService.contadores.atualizarResumoCalls[1].resumo.pvAtual, 18);

    manager.destruir();
  });

  it('Bug 4: Trava 2 (inatividade), Trava 3 (background) e aoFecharJanela devem marcar presença offline', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });
    const ficha = criarFichaExemplo();

    await manager.entrarNaSessao(criarMesaExemplo(), { fichaSelecionada: ficha });

    // Fechar janela tenta enviar online: false
    manager.aoFecharJanela();
    assert.strictEqual(fakeService.contadores.presencaCalls.length, 1);
    assert.strictEqual(fakeService.contadores.presencaCalls[0].online, false);

    // Background > 3min marca online: false
    manager.aoIrParaSegundoPlano();
    timers.avancarTempo(TIMEOUT_BACKGROUND_MS + 100);
    assert.strictEqual(fakeService.contadores.presencaCalls.length, 2);
    assert.strictEqual(fakeService.contadores.presencaCalls[1].online, false);

    // Reconectar marca online: true
    await manager.reconectar();
    assert.strictEqual(fakeService.contadores.presencaCalls.length, 3);
    assert.strictEqual(fakeService.contadores.presencaCalls[2].online, true);

    // Inatividade 2h marca online: false
    timers.avancarTempo(TIMEOUT_INATIVIDADE_MS + 100);
    assert.strictEqual(fakeService.contadores.presencaCalls.length, 4);
    assert.strictEqual(fakeService.contadores.presencaCalls[3].online, false);

    manager.destruir();
  });

  it('Bug 6: reconectar() deve verificar obterSessaoPorId antes de abrir os 3 listeners se a mesa continuar pausada', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    let statusServidor: 'ao_vivo' | 'pausada' = 'pausada';
    let consultasStatus = 0;

    fakeService.adapter.obterSessaoPorId = async (sessionId) => {
      consultasStatus += 1;
      return criarMesaExemplo({ id: sessionId, status: statusServidor });
    };

    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-jogador', displayName: 'Lorenzo' });

    await manager.entrarNaSessao(criarMesaExemplo({ status: 'pausada' }));
    assert.strictEqual(fakeService.contadores.observarSessao, 0);

    // Tentativa de reconexão enquanto mesa segue pausada -> 1 leitura e ZERO listeners abertos
    await manager.reconectar();
    assert.strictEqual(consultasStatus, 1);
    assert.strictEqual(fakeService.contadores.observarSessao, 0);
    assert.strictEqual(fakeService.contadores.observarMembros, 0);
    assert.strictEqual(fakeService.contadores.observarRolagens, 0);
    assert.strictEqual(manager.getEstado().estadoConexao, 'encerrada_mestre');

    // Mestre reabre a sessão -> agora sim abre os 3 listeners
    statusServidor = 'ao_vivo';
    await manager.reconectar();
    assert.strictEqual(consultasStatus, 2);
    assert.strictEqual(fakeService.contadores.observarSessao, 1);
    assert.strictEqual(fakeService.contadores.observarMembros, 1);
    assert.strictEqual(fakeService.contadores.observarRolagens, 1);
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');

    manager.destruir();
  });

  it('Bug 5: PainelMesa e PainelMestreScreen devem usar copiarOuCompartilharCodigoMesa com suporte mobile', () => {
    const painelMesaSrc = fs.readFileSync(
      path.resolve(__dirname, '..', 'src', 'components', 'PainelMesa.tsx'),
      'utf8'
    );
    const painelMestreSrc = fs.readFileSync(
      path.resolve(__dirname, '..', 'src', 'screens', 'PainelMestreScreen.tsx'),
      'utf8'
    );
    const utilSrc = fs.readFileSync(
      path.resolve(__dirname, '..', 'src', 'utils', 'copiarCodigoMesa.ts'),
      'utf8'
    );

    assert.ok(painelMesaSrc.includes('copiarOuCompartilharCodigoMesa'));
    assert.ok(painelMestreSrc.includes('copiarOuCompartilharCodigoMesa'));
    assert.ok(utilSrc.includes('Share.share'));
    assert.ok(utilSrc.includes('Alert.alert'));
  });

  it('Fase 3: aplicarAjusteMestreNaFicha deve sincronizar PM, PE e ajustes combinados com toast claro', () => {
    const ficha = criarFichaExemplo('ficha-mago', 'Ezren');
    // ficha começa com pvAtual=25/30, pmAtual=10/12, peAtual=5/5

    const resPm = aplicarAjusteMestreNaFicha(
      ficha,
      {
        id: 'mestre-pm-1',
        tipo: 'pm',
        deltaPm: -4,
        pmAtual: 6,
        criadoEm: 1_700_000_010_000,
      },
      undefined,
      1_700_000_010_000
    );
    assert.strictEqual(resPm.mudou, true);
    assert.strictEqual(resPm.fichaAtualizada.pmAtual, 6);
    assert.ok(resPm.mensagem.includes('−4 PM'));

    const resPe = aplicarAjusteMestreNaFicha(
      resPm.fichaAtualizada,
      {
        id: 'mestre-pe-1',
        tipo: 'pe',
        deltaPe: -2,
        peAtual: 3,
        criadoEm: 1_700_000_011_000,
      },
      undefined,
      1_700_000_011_000
    );
    assert.strictEqual(resPe.mudou, true);
    assert.strictEqual(resPe.fichaAtualizada.peAtual, 3);
    assert.ok(resPe.mensagem.includes('−2 PE'));

    const resCombo = aplicarAjusteMestreNaFicha(
      resPe.fichaAtualizada,
      {
        id: 'mestre-rec-1',
        tipo: 'recursos',
        deltaPv: 5,
        pvAtual: 30,
        deltaPm: 4,
        pmAtual: 10,
        deltaPe: 2,
        peAtual: 5,
        criadoEm: 1_700_000_012_000,
      },
      undefined,
      1_700_000_012_000
    );
    assert.strictEqual(resCombo.mudou, true);
    assert.strictEqual(resCombo.fichaAtualizada.pvAtual, 30);
    assert.strictEqual(resCombo.fichaAtualizada.pmAtual, 10);
    assert.strictEqual(resCombo.fichaAtualizada.peAtual, 5);
    assert.ok(resCombo.mensagem.includes('PV: 30'));
    assert.ok(resCombo.mensagem.includes('PM: 10'));
    assert.ok(resCombo.mensagem.includes('PE: 5'));
  });

  it('Mestre deve conseguir pausar e retomar (iniciar novamente) a sessão mesmo com estado local desatualizado', async () => {
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const statusAlterados: Array<{ id: string; status: string }> = [];
    fakeService.adapter.alterarStatusSessao = async (id, status) => {
      statusAlterados.push({ id, status });
    };

    const manager = new SessaoAtivaManager({
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-mestre', displayName: 'Mestre' });

    const mesa = criarMesaExemplo({ status: 'pausada' });
    await manager.iniciarSessaoComoMestre(mesa);
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(manager.getEstado().mesaAtiva?.status, 'ao_vivo');
    assert.strictEqual(fakeService.getListenersAtivos(), 3);

    // Pausa a sessão
    await manager.encerrarSessaoComoMestre();
    assert.strictEqual(manager.getEstado().estadoConexao, 'encerrada_mestre');
    assert.strictEqual(manager.getEstado().mesaAtiva?.status, 'pausada');
    assert.strictEqual(fakeService.getListenersAtivos(), 0);

    // Retoma a sessão novamente (mesmo passando objeto com status 'ao_vivo' desatualizado)
    await manager.iniciarSessaoComoMestre({ ...mesa, status: 'ao_vivo' });
    assert.strictEqual(manager.getEstado().estadoConexao, 'conectado');
    assert.strictEqual(manager.getEstado().mesaAtiva?.status, 'ao_vivo');
    assert.strictEqual(fakeService.getListenersAtivos(), 3);
    assert.deepStrictEqual(
      statusAlterados.map((s) => s.status),
      ['ao_vivo', 'pausada', 'ao_vivo']
    );

    manager.destruir();
  });

  it('Mestre nunca deve vincular nem espelhar personagem próprio na mesa', async () => {
    const storage = criarFakeStorage();
    const timers = criarFakeTimers();
    const fakeService = criarFakeSessionService();
    const manager = new SessaoAtivaManager({
      storage,
      timers: timers.adapter,
      sessionService: fakeService.adapter,
    });
    manager.definirUsuario({ uid: 'uid-mestre', displayName: 'Mestre' });

    const mesa = criarMesaExemplo({ status: 'ao_vivo' });
    const fichaMestre = criarFichaExemplo('ficha-do-mestre', 'Personagem do Mestre');

    // Mesmo tentando passar fichaSelecionada na entrada ou chamando vincularFichaNaSessao
    await manager.entrarNaSessao(mesa, { fichaSelecionada: fichaMestre, fichasLocais: [fichaMestre] });
    assert.strictEqual(manager.getEstado().papelNaMesa, 'mestre');
    assert.strictEqual(manager.getEstado().fichaVinculadaId, null);

    await manager.vincularFichaNaSessao(fichaMestre);
    assert.strictEqual(manager.getEstado().fichaVinculadaId, null);

    manager.agendarEspelhamentoFicha({ ...fichaMestre, pvAtual: 10 });
    timers.avancarTempo(DEBOUNCE_ESPELHAMENTO_MS + 50);
    await manager.flushEspelhamentoFicha({ ...fichaMestre, pvAtual: 5 });

    assert.strictEqual(fakeService.contadores.atualizarResumoCalls.length, 0);
    assert.strictEqual(await obterUltimaFichaDaSessao(mesa.id, storage), null);

    manager.destruir();
  });
});
