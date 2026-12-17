import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FichaPersonagem } from '../models/ficha';
import { MesaCampanha, MembroSessao, RolagemSessao } from '../models/sessao';
import { EstadoCombatePrivadoMestre, EstadoCombateSessao } from '../models/combate';
import { NovaRolagemSessaoInput, UsuarioSessaoInput } from '../services/sessionService';
import {
  DEBOUNCE_ESPELHAMENTO_MS,
  ESTADO_SESSAO_INICIAL,
  EstadoConexaoSessao,
  EstadoSessaoAtiva,
  OpcoesEntrarSessao,
  PapelNaMesa,
  SessaoAtivaManager,
  TIMEOUT_BACKGROUND_MOBILE_MS,
  TIMEOUT_BACKGROUND_MS,
  TIMEOUT_BACKGROUND_WEB_MS,
  TIMEOUT_INATIVIDADE_MS,
  obterTimeoutBackgroundPorPlataforma,
} from '../services/sessaoAtivaManager';

export type { EstadoConexaoSessao, EstadoSessaoAtiva, OpcoesEntrarSessao, PapelNaMesa };
export {
  DEBOUNCE_ESPELHAMENTO_MS,
  TIMEOUT_BACKGROUND_MOBILE_MS,
  TIMEOUT_BACKGROUND_MS,
  TIMEOUT_BACKGROUND_WEB_MS,
  TIMEOUT_INATIVIDADE_MS,
  obterTimeoutBackgroundPorPlataforma,
};

export interface UseSessaoAtivaRetorno extends EstadoSessaoAtiva {
  /** Verdadeiro quando o usuário está associado a uma mesa (mesmo pausada/em aviso) */
  possuiSessaoAtiva: boolean;
  entrarNaSessao: (mesa: MesaCampanha, opcoes?: OpcoesEntrarSessao) => Promise<void>;
  entrarNaSessaoPorCodigo: (
    codigo: string,
    fichaSelecionada?: FichaPersonagem | null
  ) => Promise<MesaCampanha>;
  iniciarSessaoComoMestre: (mesa: MesaCampanha) => Promise<void>;
  encerrarSessaoComoMestre: () => Promise<void>;
  sairDaSessao: () => Promise<void>;
  reconectar: () => Promise<void>;
  registrarAtividade: () => void;
  vincularFichaNaSessao: (ficha: FichaPersonagem) => Promise<void>;
  obterUltimaFichaSalva: (sessionId: string) => Promise<string | null>;
  agendarEspelhamentoFicha: (ficha: FichaPersonagem) => void;
  flushEspelhamentoFicha: (fichaAtual?: FichaPersonagem | null) => Promise<void>;
  sincronizarHashCombateAtual: (ficha: FichaPersonagem) => void;
  enviarRolagemNaSessao: (rolagem: NovaRolagemSessaoInput) => Promise<RolagemSessao | null>;
  salvarCombateSessao: (estado: EstadoCombateSessao) => Promise<void>;
  salvarCombatePrivadoSessao: (privado: EstadoCombatePrivadoMestre) => Promise<void>;
}

const THROTTLE_ATIVIDADE_UI_MS = 30_000;

export function useSessaoAtiva(
  usuarioAtual: UsuarioSessaoInput | null
): UseSessaoAtivaRetorno {
  const [estado, setEstado] = useState<EstadoSessaoAtiva>(ESTADO_SESSAO_INICIAL);

  const managerRef = useRef<SessaoAtivaManager | null>(null);
  if (!managerRef.current) {
    managerRef.current = new SessaoAtivaManager({
      storage: AsyncStorage,
      timeoutBackgroundMs: obterTimeoutBackgroundPorPlataforma(Platform.OS),
      onEstadoChange: (novoEstado) => {
        setEstado(novoEstado);
      },
    });
  }

  // Mantém o usuário autenticado sincronizado no gerenciador (e limpa tudo ao deslogar)
  useEffect(() => {
    managerRef.current?.definirUsuario(usuarioAtual);
  }, [usuarioAtual?.uid, usuarioAtual?.displayName, usuarioAtual?.email]);

  // Limpeza definitiva ao desmontar
  useEffect(() => {
    return () => {
      managerRef.current?.destruir();
    };
  }, []);

  // Trava 3 (Segundo Plano): AppState no Mobile (Android/iOS) e visibilitychange na Web/Electron
  const temMesaAtiva = Boolean(estado.mesaAtiva);
  useEffect(() => {
    if (!temMesaAtiva) {
      return;
    }

    const manager = managerRef.current;
    if (!manager) return;

    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') {
        return;
      }

      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden' || document.hidden) {
          manager.aoIrParaSegundoPlano();
        } else {
          manager.aoVoltarParaPrimeiroPlano();
        }
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }

    const handleAppStateChange = (proximoEstado: AppStateStatus) => {
      if (proximoEstado === 'background' || proximoEstado === 'inactive') {
        manager.aoIrParaSegundoPlano();
      } else if (proximoEstado === 'active') {
        manager.aoVoltarParaPrimeiroPlano();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription.remove();
    };
  }, [temMesaAtiva]);

  // Na Web/Electron, reseta o timer de inatividade (Trava 2) com throttle leve em interações do usuário
  const estaConectado = estado.estadoConexao === 'conectado' && Boolean(estado.mesaAtiva);
  useEffect(() => {
    if (!estaConectado || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    let ultimoReset = 0;
    const handleInteracaoUsuario = () => {
      const agora = Date.now();
      if (agora - ultimoReset < THROTTLE_ATIVIDADE_UI_MS) {
        return;
      }
      ultimoReset = agora;
      managerRef.current?.registrarAtividade();
    };

    window.addEventListener('pointerdown', handleInteracaoUsuario, { passive: true });
    window.addEventListener('keydown', handleInteracaoUsuario, { passive: true });

    const handleFecharJanela = () => {
      managerRef.current?.aoFecharJanela();
    };
    window.addEventListener('pagehide', handleFecharJanela);
    window.addEventListener('beforeunload', handleFecharJanela);

    return () => {
      window.removeEventListener('pointerdown', handleInteracaoUsuario);
      window.removeEventListener('keydown', handleInteracaoUsuario);
      window.removeEventListener('pagehide', handleFecharJanela);
      window.removeEventListener('beforeunload', handleFecharJanela);
    };
  }, [estaConectado]);

  const entrarNaSessao = useCallback(
    async (mesa: MesaCampanha, opcoes?: OpcoesEntrarSessao) => {
      await managerRef.current?.entrarNaSessao(mesa, opcoes);
    },
    []
  );

  const entrarNaSessaoPorCodigo = useCallback(
    async (codigo: string, fichaSelecionada?: FichaPersonagem | null) => {
      if (!managerRef.current) {
        throw new Error('Gerenciador de sessão indisponível.');
      }
      return managerRef.current.entrarNaSessaoPorCodigo(codigo, fichaSelecionada);
    },
    []
  );

  const iniciarSessaoComoMestre = useCallback(async (mesa: MesaCampanha) => {
    await managerRef.current?.iniciarSessaoComoMestre(mesa);
  }, []);

  const encerrarSessaoComoMestre = useCallback(async () => {
    await managerRef.current?.encerrarSessaoComoMestre();
  }, []);

  const sairDaSessao = useCallback(async () => {
    await managerRef.current?.sairDaSessao();
  }, []);

  const reconectar = useCallback(async () => {
    await managerRef.current?.reconectar();
  }, []);

  const registrarAtividade = useCallback(() => {
    managerRef.current?.registrarAtividade();
  }, []);

  const vincularFichaNaSessao = useCallback(async (ficha: FichaPersonagem) => {
    await managerRef.current?.vincularFichaNaSessao(ficha);
  }, []);

  const obterUltimaFichaSalva = useCallback(async (sessionId: string) => {
    if (!managerRef.current) return null;
    return managerRef.current.obterUltimaFichaSalva(sessionId);
  }, []);

  const agendarEspelhamentoFicha = useCallback((ficha: FichaPersonagem) => {
    managerRef.current?.agendarEspelhamentoFicha(ficha);
  }, []);

  const flushEspelhamentoFicha = useCallback(
    async (fichaAtual?: FichaPersonagem | null) => {
      await managerRef.current?.flushEspelhamentoFicha(fichaAtual);
    },
    []
  );

  const sincronizarHashCombateAtual = useCallback((ficha: FichaPersonagem) => {
    managerRef.current?.sincronizarHashCombateAtual(ficha);
  }, []);

  const enviarRolagemNaSessao = useCallback(
    async (rolagem: NovaRolagemSessaoInput) => {
      if (!managerRef.current) return null;
      return managerRef.current.enviarRolagem(rolagem);
    },
    []
  );

  const salvarCombateSessao = useCallback(async (novoEstado: EstadoCombateSessao) => {
    await managerRef.current?.salvarCombateSessao(novoEstado);
  }, []);

  const salvarCombatePrivadoSessao = useCallback(async (privado: EstadoCombatePrivadoMestre) => {
    await managerRef.current?.salvarCombatePrivadoSessao(privado);
  }, []);

  return {
    ...estado,
    possuiSessaoAtiva: Boolean(estado.mesaAtiva && estado.estadoConexao !== 'desconectado'),
    entrarNaSessao,
    entrarNaSessaoPorCodigo,
    iniciarSessaoComoMestre,
    encerrarSessaoComoMestre,
    sairDaSessao,
    reconectar,
    registrarAtividade,
    vincularFichaNaSessao,
    obterUltimaFichaSalva,
    agendarEspelhamentoFicha,
    flushEspelhamentoFicha,
    sincronizarHashCombateAtual,
    enviarRolagemNaSessao,
    salvarCombateSessao,
    salvarCombatePrivadoSessao,
  };
}
