import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AcaoEspecialCombate,
  CombatenteNpcPrivado,
  CombatentePublicoSessao,
  CondicaoCombate,
  ESTADO_COMBATE_INICIAL,
  ESTADO_COMBATE_PRIVADO_INICIAL,
  EstadoCombatePrivadoMestre,
  EstadoCombateSessao,
  EstadoSaudeCombatente,
  ROTULOS_ESTADO_SAUDE,
  aplicarCondicaoComDuracao,
  avancarTurnoCombateComExpiracoes,
  calcularEstadoSaudeCombatente,
  criarCombatenteJogadorDeMembro,
  filtrarCombatentesVisiveisParaJogador,
  moverCombatenteNaOrdem,
  obterCondicoesDetalhadas,
  ordenarCombatentesPorIniciativa,
  recalcularIndiceTurnoAposEdicao,
  removerCondicaoCombate,
  sincronizarNpcNoPublico,
  voltarTurnoCombate,
} from '../models/combate';
import { condicoes as CONDICOES_OFICIAIS } from '../data/regras';
import {
  bestiarioOficial,
  converterMonstroParaCombatenteNpc,
  MonstroData,
} from '../data/bestiario';
import { carregarMonstrosCustomizados } from '../storage/bestiarioStorage';
import { MembroSessao, RolagemSessao } from '../models/sessao';
import { PapelNaMesa } from '../services/sessaoAtivaManager';
import { NovaRolagemSessaoInput } from '../services/sessionService';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import { rolarFormula } from '../utils/diceRoller';
import { calcularTotalPericia, FichaPersonagem } from '../models/ficha';
import {
  tocarSomAvancoTurno,
  tocarSomCura,
  tocarSomDano,
  tocarSomFimCombate,
  tocarSomInicioCombate,
  tocarSomNovaRodada,
  tocarSomSeuTurno,
} from '../utils/battleSound';

export interface AbaBatalhaMesaProps {
  papelNaMesa: PapelNaMesa;
  usuarioUid?: string | null;
  usuarioNome?: string | null;
  membrosAoVivo: MembroSessao[];
  rolagensAoVivo?: RolagemSessao[];
  fichaAtual?: FichaPersonagem | null;
  combateAoVivo: EstadoCombateSessao;
  combatePrivadoMestre: EstadoCombatePrivadoMestre;
  somAtivo?: boolean;
  onAlterarSomAtivo?: (ativo: boolean) => void;
  onSalvarCombate?: (estado: EstadoCombateSessao) => Promise<void> | void;
  onSalvarCombatePrivado?: (privado: EstadoCombatePrivadoMestre) => Promise<void> | void;
  onAjustarPvJogador?: (uid: string, delta: number) => Promise<void> | void;
  onEnviarRolagem?: (rolagem: NovaRolagemSessaoInput) => Promise<RolagemSessao | null>;
  onRegistrarAtividade?: () => void;
}

function corEstadoSaude(estado: EstadoSaudeCombatente, colors: ThemeColors): string {
  switch (estado) {
    case 'ileso':
      return colors.success;
    case 'ferido':
      return '#D97706';
    case 'critico':
      return colors.danger;
    case 'caido':
      return '#7F1D1D';
  }
}

export const AbaBatalhaMesa: React.FC<AbaBatalhaMesaProps> = ({
  papelNaMesa,
  usuarioUid,
  usuarioNome,
  membrosAoVivo,
  rolagensAoVivo = [],
  fichaAtual = null,
  combateAoVivo,
  combatePrivadoMestre,
  somAtivo = true,
  onAlterarSomAtivo,
  onSalvarCombate,
  onSalvarCombatePrivado,
  onAjustarPvJogador,
  onEnviarRolagem,
  onRegistrarAtividade,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(criarEstilos);
  const ehMestre = papelNaMesa === 'mestre';

  const [modalNovoNpcVisivel, setModalNovoNpcVisivel] = useState(false);
  const [npcNome, setNpcNome] = useState('');
  const [npcPvMax, setNpcPvMax] = useState('20');
  const [npcCa, setNpcCa] = useState('15');
  const [npcIniBonus, setNpcIniBonus] = useState('0');
  const [npcIniManual, setNpcIniManual] = useState('');
  const [npcOculto, setNpcOculto] = useState(false);
  const [modalBestiarioVisivel, setModalBestiarioVisivel] = useState(false);
  const [monstrosCustomizados, setMonstrosCustomizados] = useState<MonstroData[]>([]);
  const [buscaBestiario, setBuscaBestiario] = useState('');
  const [qtdBestiario, setQtdBestiario] = useState(1);
  const [ocultoBestiario, setOcultoBestiario] = useState(false);
  const [autoRolagemBestiario, setAutoRolagemBestiario] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [logIniciativaAtivo, setLogIniciativaAtivo] = useState(true);
  const [avisoExpiracoes, setAvisoExpiracoes] = useState<string | null>(null);

  // Modal de dano/cura customizado
  const [alvoPvCustom, setAlvoPvCustom] = useState<CombatentePublicoSessao | null>(null);
  const [valorPvCustom, setValorPvCustom] = useState('');

  // Modal de condição com duração
  const [alvoCondicao, setAlvoCondicao] = useState<CombatentePublicoSessao | null>(null);
  const [condicaoBusca, setCondicaoBusca] = useState('');
  const [condicaoNome, setCondicaoNome] = useState('');
  const [condicaoDuracao, setCondicaoDuracao] = useState('');

  const membrosPorUid = useMemo(() => {
    const map = new Map<string, MembroSessao>();
    for (const m of membrosAoVivo) {
      map.set(m.uid, m);
    }
    return map;
  }, [membrosAoVivo]);

  const DEBOUNCE_EDICAO_COMBATE_MS = 700;
  const [combateLocal, setCombateLocal] = useState<EstadoCombateSessao>(combateAoVivo);
  const [privadoLocal, setPrivadoLocal] = useState<EstadoCombatePrivadoMestre>(combatePrivadoMestre);
  const timerDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendenteRef = useRef<{
    publico: EstadoCombateSessao;
    privado?: EstadoCombatePrivadoMestre;
  } | null>(null);

  useEffect(() => {
    if (!pendenteRef.current) {
      setCombateLocal(combateAoVivo);
    }
  }, [combateAoVivo]);

  useEffect(() => {
    if (!pendenteRef.current) {
      setPrivadoLocal(combatePrivadoMestre);
    }
  }, [combatePrivadoMestre]);

  const flushPendente = async (payload?: {
    publico: EstadoCombateSessao;
    privado?: EstadoCombatePrivadoMestre;
  }) => {
    const alvo = payload ?? pendenteRef.current;
    pendenteRef.current = null;
    if (timerDebounceRef.current) {
      clearTimeout(timerDebounceRef.current);
      timerDebounceRef.current = null;
    }
    if (!alvo || !ehMestre) return;

    setSalvando(true);
    onRegistrarAtividade?.();
    try {
      const promessas: Array<Promise<void> | void> = [];
      if (alvo.privado && onSalvarCombatePrivado) {
        promessas.push(onSalvarCombatePrivado(alvo.privado));
      }
      if (onSalvarCombate) {
        promessas.push(onSalvarCombate(alvo.publico));
      }
      await Promise.all(promessas);
    } finally {
      setSalvando(false);
    }
  };

  useEffect(() => {
    return () => {
      if (timerDebounceRef.current) {
        clearTimeout(timerDebounceRef.current);
        timerDebounceRef.current = null;
      }
      if (pendenteRef.current) {
        void flushPendente();
      }
    };
  }, []);

  const combateAtual = ehMestre ? combateLocal : combateAoVivo;
  const privadoAtual = ehMestre ? privadoLocal : combatePrivadoMestre;
  const idsIniciativasAplicadasRef = useRef<Set<string>>(new Set());

  // Calcula modificador de Iniciativa da ficha do jogador atual (se houver)
  const modIniciativaProprio = useMemo(() => {
    if (!fichaAtual) return 0;
    const periciaIni = fichaAtual.pericias?.find(
      (p) => p.nome.trim().toLowerCase() === 'iniciativa'
    );
    if (!periciaIni) return 0;
    return calcularTotalPericia(fichaAtual, periciaIni);
  }, [fichaAtual]);

  const combatenteProprio = useMemo(() => {
    if (!usuarioUid) return null;
    return (
      combateAtual.ordemCombatentes.find(
        (c) => c.tipo === 'jogador' && c.uid === usuarioUid
      ) ?? null
    );
  }, [combateAtual.ordemCombatentes, usuarioUid]);

  // Quando um jogador rola iniciativa ("⚔️ Iniciativa"), o Mestre aplica automaticamente na ordem
  useEffect(() => {
    if (!ehMestre || !combateAtual.ativo || rolagensAoVivo.length === 0) return;

    const pendentes = rolagensAoVivo.filter(
      (r) =>
        r.origem === '⚔️ Iniciativa' &&
        r.criadoEm >= (combateAtual.iniciadoEm || 0) &&
        !idsIniciativasAplicadasRef.current.has(r.id)
    );

    if (pendentes.length === 0) return;

    let houveMudanca = false;
    let novaOrdem = [...combateAtual.ordemCombatentes];

    for (const rolagem of pendentes) {
      idsIniciativasAplicadasRef.current.add(rolagem.id);
      const idx = novaOrdem.findIndex(
        (c) => c.tipo === 'jogador' && c.uid === rolagem.autorUid
      );
      if (idx >= 0) {
        novaOrdem[idx] = {
          ...novaOrdem[idx],
          iniciativa: rolagem.total,
          modificadorIniciativa: rolagem.modificador,
        };
        houveMudanca = true;
      }
    }

    if (!houveMudanca) return;

    const ordenada = ordenarCombatentesPorIniciativa(novaOrdem);
    const indices = recalcularIndiceTurnoAposEdicao(
      ordenada,
      combateAtual.combatenteAtivoId,
      combateAtual.turnoIndex
    );

    void persistirCombate({
      ...combateAtual,
      ordemCombatentes: ordenada,
      turnoIndex: indices.turnoIndex,
      combatenteAtivoId: indices.combatenteAtivoId,
      atualizadoEm: Date.now(),
    });
  }, [ehMestre, combateAtual, rolagensAoVivo]);

  const npcsPorId = useMemo(() => {
    const map = new Map<string, CombatenteNpcPrivado>();
    for (const npc of privadoAtual.npcs) {
      map.set(npc.id, npc);
    }
    return map;
  }, [privadoAtual.npcs]);

  const listaExibida = useMemo(() => {
    const base = ehMestre
      ? combateAtual.ordemCombatentes
      : filtrarCombatentesVisiveisParaJogador(combateAtual.ordemCombatentes);

    if (combateAtual.ativo && combateAtual.combatenteAtivoId && base.length > 1) {
      const idxAtivo = base.findIndex((c) => c.id === combateAtual.combatenteAtivoId);
      if (idxAtivo > 0) {
        return [...base.slice(idxAtivo), ...base.slice(0, idxAtivo)];
      }
    }
    return base;
  }, [
    ehMestre,
    combateAtual.ativo,
    combateAtual.combatenteAtivoId,
    combateAtual.ordemCombatentes,
  ]);

  const combatenteAtivo = useMemo(() => {
    if (!combateAtual.ativo || !combateAtual.combatenteAtivoId) return null;
    return (
      combateAtual.ordemCombatentes.find((c) => c.id === combateAtual.combatenteAtivoId) ?? null
    );
  }, [combateAtual.ativo, combateAtual.combatenteAtivoId, combateAtual.ordemCombatentes]);

  const ehMeuTurno = Boolean(
    combatenteAtivo && usuarioUid && combatenteAtivo.uid === usuarioUid
  );

  // Animações visuais de batalha (100% locais, zero custo no Firestore)
  const pulsoMeuTurno = useRef(new Animated.Value(1)).current;
  const pulsoRodada = useRef(new Animated.Value(1)).current;
  const [efeitoPvPorId, setEfeitoPvPorId] = useState<
    Record<string, { texto: string; tipo: 'dano' | 'cura' }>
  >({});

  useEffect(() => {
    if (!combateAtual.ativo || !ehMeuTurno) {
      pulsoMeuTurno.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulsoMeuTurno, {
          toValue: 1.03,
          duration: 550,
          useNativeDriver: true,
        }),
        Animated.timing(pulsoMeuTurno, {
          toValue: 1,
          duration: 550,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [combateAtual.ativo, ehMeuTurno, pulsoMeuTurno]);

  // Gatilhos sonoros e flash de rodada ao observar transições de combate
  const prevEstadoSomRef = useRef<{
    inicializado: boolean;
    ativo: boolean;
    rodada: number;
    combatenteId: string | null;
  }>({
    inicializado: false,
    ativo: combateAtual.ativo,
    rodada: combateAtual.rodadaAtual,
    combatenteId: combateAtual.combatenteAtivoId,
  });

  useEffect(() => {
    const prev = prevEstadoSomRef.current;
    if (!prev.inicializado) {
      prevEstadoSomRef.current = {
        inicializado: true,
        ativo: combateAtual.ativo,
        rodada: combateAtual.rodadaAtual,
        combatenteId: combateAtual.combatenteAtivoId,
      };
      return;
    }

    const mudouAtivo = prev.ativo !== combateAtual.ativo;
    const subiuRodada = combateAtual.ativo && combateAtual.rodadaAtual > prev.rodada;
    const mudouTurno =
      combateAtual.ativo && combateAtual.combatenteAtivoId !== prev.combatenteId;

    if (subiuRodada || (!prev.ativo && combateAtual.ativo)) {
      Animated.sequence([
        Animated.timing(pulsoRodada, { toValue: 1.16, duration: 160, useNativeDriver: true }),
        Animated.timing(pulsoRodada, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    }

    if (somAtivo) {
      if (mudouAtivo && combateAtual.ativo) {
        tocarSomInicioCombate();
      } else if (mudouAtivo && !combateAtual.ativo) {
        tocarSomFimCombate();
      } else if (combateAtual.ativo) {
        if (ehMeuTurno && (mudouTurno || subiuRodada)) {
          tocarSomSeuTurno();
        } else if (subiuRodada) {
          tocarSomNovaRodada();
        } else if (mudouTurno) {
          tocarSomAvancoTurno();
        }
      }
    }

    prevEstadoSomRef.current = {
      inicializado: true,
      ativo: combateAtual.ativo,
      rodada: combateAtual.rodadaAtual,
      combatenteId: combateAtual.combatenteAtivoId,
    };
  }, [
    combateAtual.ativo,
    combateAtual.rodadaAtual,
    combateAtual.combatenteAtivoId,
    ehMeuTurno,
    somAtivo,
    pulsoRodada,
  ]);

  const persistirCombate = async (
    novoPublico: EstadoCombateSessao,
    novoPrivado?: EstadoCombatePrivadoMestre,
    imediato: boolean = true
  ) => {
    if (!ehMestre) return;
    setCombateLocal(novoPublico);
    if (novoPrivado) {
      setPrivadoLocal(novoPrivado);
    }

    if (imediato) {
      await flushPendente({
        publico: novoPublico,
        privado: novoPrivado ?? pendenteRef.current?.privado,
      });
      return;
    }

    pendenteRef.current = {
      publico: novoPublico,
      privado: novoPrivado ?? pendenteRef.current?.privado,
    };
    if (timerDebounceRef.current) {
      clearTimeout(timerDebounceRef.current);
    }
    timerDebounceRef.current = setTimeout(() => {
      void flushPendente();
    }, DEBOUNCE_EDICAO_COMBATE_MS);
  };

  const handleIniciarBatalha = async () => {
    const agora = Date.now();
    idsIniciativasAplicadasRef.current.clear();
    // Jogadores começam com iniciativa 0 (aguardando cada um rolar a sua com animação de dado)
    const combatentesJogadores: CombatentePublicoSessao[] = membrosAoVivo.map((membro) =>
      criarCombatenteJogadorDeMembro(membro, 0, 0)
    );
    const npcsExistentes = combateAtual.ordemCombatentes.filter((c) => c.tipo === 'npc');
    const ordemCombinada = ordenarCombatentesPorIniciativa([
      ...combatentesJogadores,
      ...npcsExistentes,
    ]);

    const novoEstado: EstadoCombateSessao = {
      ativo: true,
      rodadaAtual: 1,
      turnoIndex: 0,
      combatenteAtivoId: ordemCombinada[0]?.id ?? null,
      ordemCombatentes: ordemCombinada,
      iniciadoEm: agora,
      atualizadoEm: agora,
    };

    setAvisoExpiracoes(null);
    await persistirCombate(novoEstado, {
      npcs: privadoAtual.npcs,
      atualizadoEm: agora,
    });
  };

  const handleRolarMinhaIniciativa = async () => {
    if (!usuarioUid || !onEnviarRolagem) return;
    const mod = modIniciativaProprio;
    const formula = mod === 0 ? '1d20' : mod > 0 ? `1d20+${mod}` : `1d20${mod}`;
    const res = rolarFormula(formula);
    if (!res) return;

    const meuNome =
      fichaAtual?.nomePersonagem?.trim() ||
      combatenteProprio?.nome ||
      usuarioNome?.trim() ||
      'Jogador';

    await onEnviarRolagem({
      autorUid: usuarioUid,
      autorNome: usuarioNome?.trim() || meuNome,
      personagemNome: meuNome,
      origem: '⚔️ Iniciativa',
      formula,
      dados: res.dados,
      modificador: res.modificador,
      total: res.total,
      critico: res.critico,
      falhaCritica: res.falhaCritica,
      secreta: false,
    });
  };

  const handleRolarAtaqueNpc = async (
    npc: CombatenteNpcPrivado,
    ataque: { nome: string; acerto: number; dano: string; critico?: string; observacao?: string },
    tipo: 'acerto' | 'dano'
  ) => {
    if (!onEnviarRolagem || !usuarioUid) return;
    const formula =
      tipo === 'acerto'
        ? ataque.acerto === 0
          ? '1d20'
          : ataque.acerto > 0
          ? `1d20+${ataque.acerto}`
          : `1d20${ataque.acerto}`
        : ataque.dano;

    if (!formula) return;
    const res = rolarFormula(formula);
    if (!res) return;

    const origem =
      tipo === 'acerto'
        ? `⚔️ Ataque: ${ataque.nome}`
        : `💥 Dano: ${ataque.nome}${ataque.observacao ? ` (${ataque.observacao})` : ''}`;

    await onEnviarRolagem({
      autorUid: usuarioUid,
      autorNome: usuarioNome?.trim() || 'Mestre',
      personagemNome: npc.nome,
      origem,
      formula,
      dados: res.dados,
      modificador: res.modificador,
      total: res.total,
      critico: res.critico,
      falhaCritica: res.falhaCritica,
      secreta: npc.ocultoNaOrdem,
    });
  };

  const handleRolarIniciativaCombatente = async (combatente: CombatentePublicoSessao) => {
    const mod = combatente.modificadorIniciativa || 0;
    const formula = mod === 0 ? '1d20' : mod > 0 ? `1d20+${mod}` : `1d20${mod}`;
    const res = rolarFormula(formula);
    if (!res) return;

    const atualizados = combateAtual.ordemCombatentes.map((c) =>
      c.id === combatente.id ? { ...c, iniciativa: res.total } : c
    );
    const ordenados = ordenarCombatentesPorIniciativa(atualizados);
    const indices = recalcularIndiceTurnoAposEdicao(
      ordenados,
      combateAtual.combatenteAtivoId,
      combateAtual.turnoIndex
    );

    await persistirCombate({
      ...combateAtual,
      ordemCombatentes: ordenados,
      turnoIndex: indices.turnoIndex,
      combatenteAtivoId: indices.combatenteAtivoId,
      atualizadoEm: Date.now(),
    });

    if (logIniciativaAtivo && onEnviarRolagem && usuarioUid) {
      void onEnviarRolagem({
        autorUid: usuarioUid,
        autorNome: usuarioNome?.trim() || 'Mestre',
        personagemNome: combatente.nome,
        origem: '⚔️ Iniciativa',
        formula,
        dados: res.dados,
        modificador: res.modificador,
        total: res.total,
        critico: res.critico,
        falhaCritica: res.falhaCritica,
        secreta: Boolean(combatente.ocultoNaOrdem),
      });
    }
  };

  const handleRolarIniciativaTodos = async () => {
    const agora = Date.now();
    const rolagens: Array<{ nome: string; resultado: number }> = [];
    const atualizados = combateAtual.ordemCombatentes.map((c) => {
      if (c.iniciativa > 0) return c;
      const mod = c.modificadorIniciativa || 0;
      const formula = mod === 0 ? '1d20' : mod > 0 ? `1d20+${mod}` : `1d20${mod}`;
      const res = rolarFormula(formula);
      const total = res?.total ?? 10;
      rolagens.push({ nome: c.nome, resultado: total });
      return { ...c, iniciativa: total };
    });

    if (rolagens.length === 0) return;

    const ordenados = ordenarCombatentesPorIniciativa(atualizados);
    const indices = recalcularIndiceTurnoAposEdicao(
      ordenados,
      combateAtual.combatenteAtivoId,
      combateAtual.turnoIndex
    );

    await persistirCombate({
      ...combateAtual,
      ordemCombatentes: ordenados,
      turnoIndex: indices.turnoIndex,
      combatenteAtivoId: indices.combatenteAtivoId,
      atualizadoEm: agora,
    });

    if (logIniciativaAtivo && onEnviarRolagem && usuarioUid) {
      const resumo = rolagens.map((r) => `${r.nome}: ${r.resultado}`).join(', ');
      void onEnviarRolagem({
        autorUid: usuarioUid,
        autorNome: usuarioNome?.trim() || 'Mestre',
        personagemNome: 'Combate',
        origem: `⚔️ Iniciativa (${resumo})`,
        formula: '1d20',
        dados: [{ lados: 20, resultado: rolagens[0].resultado, sinal: 1 }],
        modificador: 0,
        total: rolagens[0].resultado,
        critico: false,
        falhaCritica: false,
        secreta: false,
      });
    }
  };

  const handleEncerrarBatalha = async () => {
    const agora = Date.now();
    setAvisoExpiracoes(null);
    await persistirCombate(
      { ...ESTADO_COMBATE_INICIAL, ordemCombatentes: [], atualizadoEm: agora },
      { ...ESTADO_COMBATE_PRIVADO_INICIAL, npcs: [], atualizadoEm: agora }
    );
  };

  const handleProximoTurno = async () => {
    const { novoEstado, expiracoes } = avancarTurnoCombateComExpiracoes(combateAtual);
    let novoPrivado: EstadoCombatePrivadoMestre | undefined;

    if (expiracoes.length > 0) {
      setAvisoExpiracoes(
        `⏱️ Expirou: ${expiracoes.map((e) => `${e.condicao} (${e.combatenteNome})`).join(', ')}`
      );
      const pubPorId = new Map(novoEstado.ordemCombatentes.map((c) => [c.id, c]));
      const npcsAtualizados = privadoAtual.npcs.map((n) => {
        const pub = pubPorId.get(n.id);
        if (!pub) return n;
        const det = obterCondicoesDetalhadas(pub);
        return {
          ...n,
          condicoes: det.map((c) => c.nome),
          condicoesDetalhadas: det,
        };
      });
      novoPrivado = { npcs: npcsAtualizados, atualizadoEm: novoEstado.atualizadoEm };
    } else {
      setAvisoExpiracoes(null);
    }

    await persistirCombate(novoEstado, novoPrivado);
  };

  const handleTurnoAnterior = async () => {
    const anterior = voltarTurnoCombate(combateAtual);
    await persistirCombate(anterior);
  };

  const handleSincronizarJogadoresFaltantes = async () => {
    const idsExistentes = new Set(combateAtual.ordemCombatentes.map((c) => c.id));
    const novos = membrosAoVivo
      .filter((m) => !idsExistentes.has(`player_${m.uid}`))
      .map((m) => {
        const rolagem = rolarFormula('1d20');
        return criarCombatenteJogadorDeMembro(m, rolagem?.total ?? 10, 0);
      });

    if (novos.length === 0) return;

    const novaOrdem = ordenarCombatentesPorIniciativa([
      ...combateAtual.ordemCombatentes,
      ...novos,
    ]);
    const indices = recalcularIndiceTurnoAposEdicao(
      novaOrdem,
      combateAtual.combatenteAtivoId,
      combateAtual.turnoIndex
    );

    await persistirCombate({
      ...combateAtual,
      ordemCombatentes: novaOrdem,
      turnoIndex: indices.turnoIndex,
      combatenteAtivoId: indices.combatenteAtivoId,
      atualizadoEm: Date.now(),
    });
  };

  const handleAdicionarNpc = async () => {
    const nomeLimpo = npcNome.trim() || `Inimigo ${privadoAtual.npcs.length + 1}`;
    const pvMax = Math.max(1, parseInt(npcPvMax, 10) || 20);
    const ca = parseInt(npcCa, 10) || 15;
    const iniBonus = parseInt(npcIniBonus, 10) || 0;
    const iniManualNum = parseInt(npcIniManual, 10);
    const iniciativa = Number.isFinite(iniManualNum)
      ? iniManualNum
      : (rolarFormula('1d20')?.total ?? 10) + iniBonus;

    const agora = Date.now();
    const npcId = `npc_${agora}_${Math.random().toString(36).slice(2, 6)}`;
    const novoNpc: CombatenteNpcPrivado = {
      id: npcId,
      nome: nomeLimpo,
      pvAtual: pvMax,
      pvMax,
      ca,
      iniciativaBonus: iniBonus,
      fortitude: 0,
      reflexos: 0,
      vontade: 0,
      condicoes: [],
      ocultoNaOrdem: npcOculto,
      pvRevelado: false,
      caRevelada: false,
    };

    const npcPublico = sincronizarNpcNoPublico(novoNpc, iniciativa);
    const novaOrdem = ordenarCombatentesPorIniciativa([
      ...combateAtual.ordemCombatentes,
      npcPublico,
    ]);
    const indices = recalcularIndiceTurnoAposEdicao(
      novaOrdem,
      combateAtual.combatenteAtivoId,
      combateAtual.turnoIndex
    );

    setModalNovoNpcVisivel(false);
    setNpcNome('');
    setNpcIniManual('');
    setNpcOculto(false);

    await persistirCombate(
      {
        ...combateAtual,
        ordemCombatentes: novaOrdem,
        turnoIndex: indices.turnoIndex,
        combatenteAtivoId: indices.combatenteAtivoId,
        atualizadoEm: agora,
      },
      {
        npcs: [...privadoAtual.npcs, novoNpc],
        atualizadoEm: agora,
      }
    );
  };

  const handleAlterarIniciativa = async (combatenteId: string, delta: number) => {
    const atualizados = combateAtual.ordemCombatentes.map((c) =>
      c.id === combatenteId ? { ...c, iniciativa: c.iniciativa + delta } : c
    );
    const novaOrdem = ordenarCombatentesPorIniciativa(atualizados);
    const indices = recalcularIndiceTurnoAposEdicao(
      novaOrdem,
      combateAtual.combatenteAtivoId,
      combateAtual.turnoIndex
    );

    await persistirCombate(
      {
        ...combateAtual,
        ordemCombatentes: novaOrdem,
        turnoIndex: indices.turnoIndex,
        combatenteAtivoId: indices.combatenteAtivoId,
        atualizadoEm: Date.now(),
      },
      undefined,
      false
    );
  };

  const handleMoverCombatente = async (
    combatenteId: string,
    direcao: 'subir' | 'descer'
  ) => {
    const novaOrdem = moverCombatenteNaOrdem(
      combateAtual.ordemCombatentes,
      combatenteId,
      direcao
    );
    if (novaOrdem === combateAtual.ordemCombatentes) return;

    const indices = recalcularIndiceTurnoAposEdicao(
      novaOrdem,
      combateAtual.combatenteAtivoId,
      combateAtual.turnoIndex
    );

    await persistirCombate(
      {
        ...combateAtual,
        ordemCombatentes: novaOrdem,
        turnoIndex: indices.turnoIndex,
        combatenteAtivoId: indices.combatenteAtivoId,
        atualizadoEm: Date.now(),
      },
      undefined,
      false
    );
  };

  const handleRemoverCombatente = async (combatenteId: string) => {
    const agora = Date.now();
    const novaOrdem = combateAtual.ordemCombatentes.filter((c) => c.id !== combatenteId);
    const indices = recalcularIndiceTurnoAposEdicao(
      novaOrdem,
      combateAtual.combatenteAtivoId,
      combateAtual.turnoIndex
    );
    const novosNpcs = privadoAtual.npcs.filter((n) => n.id !== combatenteId);

    await persistirCombate(
      {
        ...combateAtual,
        ordemCombatentes: novaOrdem,
        turnoIndex: indices.turnoIndex,
        combatenteAtivoId: indices.combatenteAtivoId,
        atualizadoEm: agora,
      },
      {
        npcs: novosNpcs,
        atualizadoEm: agora,
      }
    );
  };

  const handleAtualizarNpc = async (
    npcId: string,
    atualizador: (npc: CombatenteNpcPrivado) => CombatenteNpcPrivado
  ) => {
    const agora = Date.now();
    let npcAtualizado: CombatenteNpcPrivado | null = null;
    const novosNpcs = privadoAtual.npcs.map((n) => {
      if (n.id !== npcId) return n;
      npcAtualizado = atualizador(n);
      return npcAtualizado;
    });

    if (!npcAtualizado) return;
    const npcFinal = npcAtualizado as CombatenteNpcPrivado;

    const novaOrdem = combateAtual.ordemCombatentes.map((c) => {
      if (c.id !== npcId) return c;
      return sincronizarNpcNoPublico(npcFinal, c.iniciativa);
    });

    await persistirCombate(
      {
        ...combateAtual,
        ordemCombatentes: novaOrdem,
        atualizadoEm: agora,
      },
      {
        npcs: novosNpcs,
        atualizadoEm: agora,
      },
      false
    );
  };

  const handleAplicarDeltaPvCombatente = async (
    combatente: CombatentePublicoSessao,
    delta: number
  ) => {
    if (!Number.isFinite(delta) || delta === 0) return;
    const deltaInt = Math.trunc(delta);

    const tipoEfeito: 'dano' | 'cura' = deltaInt < 0 ? 'dano' : 'cura';
    const textoEfeito = deltaInt < 0 ? `${deltaInt} PV` : `+${deltaInt} PV`;
    setEfeitoPvPorId((prev) => ({
      ...prev,
      [combatente.id]: { texto: textoEfeito, tipo: tipoEfeito },
    }));
    setTimeout(() => {
      setEfeitoPvPorId((prev) => {
        const copia = { ...prev };
        delete copia[combatente.id];
        return copia;
      });
    }, 1200);

    if (somAtivo) {
      if (deltaInt < 0) tocarSomDano();
      else tocarSomCura();
    }

    if (combatente.tipo === 'npc') {
      await handleAtualizarNpc(combatente.id, (n) => ({
        ...n,
        pvAtual: Math.min(n.pvMax + 999, n.pvAtual + deltaInt),
      }));
      return;
    }
    if (combatente.uid && onAjustarPvJogador) {
      await onAjustarPvJogador(combatente.uid, deltaInt);
    }
  };

  const handleAlternarAcaoEspecial = async (
    combatenteId: string,
    acao: AcaoEspecialCombate
  ) => {
    const novaOrdem = combateAtual.ordemCombatentes.map((c) => {
      if (c.id !== combatenteId) return c;
      const proxima = c.acaoEspecial === acao ? undefined : acao;
      const atualizado: CombatentePublicoSessao = { ...c };
      if (proxima) atualizado.acaoEspecial = proxima;
      else delete atualizado.acaoEspecial;
      return atualizado;
    });

    await persistirCombate(
      {
        ...combateAtual,
        ordemCombatentes: novaOrdem,
        atualizadoEm: Date.now(),
      },
      undefined,
      false
    );
  };

  const handleAdicionarCondicao = async () => {
    if (!alvoCondicao) return;
    const nomeLimpo = condicaoNome.trim();
    if (!nomeLimpo) return;
    const durNum = parseInt(condicaoDuracao, 10);
    const duracao = Number.isFinite(durNum) && durNum >= 1 ? durNum : undefined;

    const agora = Date.now();
    let novosNpcs: CombatenteNpcPrivado[] | undefined;

    const novaOrdem = combateAtual.ordemCombatentes.map((c) => {
      if (c.id !== alvoCondicao.id) return c;
      const atualizadas = aplicarCondicaoComDuracao(
        obterCondicoesDetalhadas(c),
        nomeLimpo,
        duracao
      );
      return {
        ...c,
        condicoes: atualizadas.map((x) => x.nome),
        condicoesDetalhadas: atualizadas,
      };
    });

    if (alvoCondicao.tipo === 'npc') {
      novosNpcs = privadoAtual.npcs.map((n) => {
        if (n.id !== alvoCondicao.id) return n;
        const atualizadas = aplicarCondicaoComDuracao(
          n.condicoesDetalhadas ?? n.condicoes.map((nome) => ({ nome })),
          nomeLimpo,
          duracao
        );
        return {
          ...n,
          condicoes: atualizadas.map((x) => x.nome),
          condicoesDetalhadas: atualizadas,
        };
      });
    }

    setAlvoCondicao(null);
    setCondicaoNome('');
    setCondicaoBusca('');
    setCondicaoDuracao('');

    await persistirCombate(
      { ...combateAtual, ordemCombatentes: novaOrdem, atualizadoEm: agora },
      novosNpcs ? { npcs: novosNpcs, atualizadoEm: agora } : undefined,
      false
    );
  };

  const handleRemoverCondicao = async (
    combatente: CombatentePublicoSessao,
    nomeCondicao: string
  ) => {
    const agora = Date.now();
    let novosNpcs: CombatenteNpcPrivado[] | undefined;

    const novaOrdem = combateAtual.ordemCombatentes.map((c) => {
      if (c.id !== combatente.id) return c;
      const atualizadas = removerCondicaoCombate(obterCondicoesDetalhadas(c), nomeCondicao);
      return {
        ...c,
        condicoes: atualizadas.map((x) => x.nome),
        condicoesDetalhadas: atualizadas,
      };
    });

    if (combatente.tipo === 'npc') {
      novosNpcs = privadoAtual.npcs.map((n) => {
        if (n.id !== combatente.id) return n;
        const atualizadas = removerCondicaoCombate(
          n.condicoesDetalhadas ?? n.condicoes.map((nome) => ({ nome })),
          nomeCondicao
        );
        return {
          ...n,
          condicoes: atualizadas.map((x) => x.nome),
          condicoesDetalhadas: atualizadas,
        };
      });
    }

    await persistirCombate(
      { ...combateAtual, ordemCombatentes: novaOrdem, atualizadoEm: agora },
      novosNpcs ? { npcs: novosNpcs, atualizadoEm: agora } : undefined,
      false
    );
  };

  const condicoesSugeridas = useMemo(() => {
    const termo = condicaoBusca.trim().toLowerCase();
    const lista = CONDICOES_OFICIAIS as Array<{ nome: string }>;
    if (!termo) return lista.slice(0, 12);
    return lista.filter((c) => c.nome.toLowerCase().includes(termo)).slice(0, 12);
  }, [condicaoBusca]);

  if (!combateAtual.ativo) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyTitle}>⚔️ Batalha</Text>
        <Text style={styles.emptySubtitle}>
          {ehMestre
            ? 'Inicie um combate para rolar iniciativa dos jogadores conectados e controlar turnos, rodadas e inimigos em tempo real.'
            : 'Nenhuma batalha em andamento. Quando o Mestre iniciar o combate, a ordem de iniciativa aparecerá aqui.'}
        </Text>
        {ehMestre && (
          <>
            {privadoAtual.npcs.length > 0 && (
              <Text style={styles.emptySubtitle}>
                🐉 {privadoAtual.npcs.length} monstro(s) preparado(s) na fila do combate.
              </Text>
            )}
            {onEnviarRolagem && (
              <TouchableOpacity
                style={styles.toggleRow}
                onPress={() => setLogIniciativaAtivo((prev) => !prev)}
              >
                <Text style={styles.toggleText}>
                  {logIniciativaAtivo ? '☑' : '☐'} Registrar iniciativa no Log
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleIniciarBatalha}
              disabled={salvando}
            >
              <Text style={styles.primaryBtnText}>
                {salvando ? 'Iniciando...' : '⚔️ Iniciar Batalha'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Cabeçalho da Batalha */}
      <Animated.View
        style={[
          styles.headerCard,
          ehMeuTurno && styles.headerCardMeuTurno,
          { transform: [{ scale: pulsoMeuTurno }] },
        ]}
      >
        <View style={styles.headerTopRow}>
          <Animated.View
            style={[styles.rodadaBadge, { transform: [{ scale: pulsoRodada }] }]}
          >
            <Text style={styles.rodadaBadgeText}>Rodada {combateAtual.rodadaAtual}</Text>
          </Animated.View>
          {ehMeuTurno ? (
            <Text style={styles.meuTurnoText}>🎯 SEU TURNO!</Text>
          ) : (
            <Text style={styles.turnoAtualText} numberOfLines={1}>
              {combatenteAtivo ? `Turno: ${combatenteAtivo.nome}` : 'Sem combatentes'}
            </Text>
          )}
          {onAlterarSomAtivo && (
            <TouchableOpacity
              style={styles.somToggleBtn}
              onPress={() => onAlterarSomAtivo(!somAtivo)}
              accessibilityLabel={somAtivo ? 'Desativar som de combate' : 'Ativar som de combate'}
            >
              <Text style={styles.somToggleText}>{somAtivo ? '🔊' : '🔇'}</Text>
            </TouchableOpacity>
          )}
        </View>

        {ehMestre && (
          <View style={styles.mestreControlsRow}>
            <TouchableOpacity
              style={styles.ctrlBtn}
              onPress={handleTurnoAnterior}
              disabled={salvando || combateAtual.ordemCombatentes.length === 0}
            >
              <Text style={styles.ctrlBtnText}>◀ Anterior</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.ctrlBtn, styles.ctrlBtnPrimary]}
              onPress={handleProximoTurno}
              disabled={salvando || combateAtual.ordemCombatentes.length === 0}
            >
              <Text style={styles.ctrlBtnPrimaryText}>Próximo ▶</Text>
            </TouchableOpacity>
          </View>
        )}

        {ehMestre && (
          <View style={styles.mestreActionsRow}>
            <TouchableOpacity
              style={styles.actionChip}
              onPress={() => setModalNovoNpcVisivel(true)}
              disabled={salvando}
            >
              <Text style={styles.actionChipText}>+ Inimigo</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionChip}
              onPress={() => {
                setBuscaBestiario('');
                setQtdBestiario(1);
                setOcultoBestiario(false);
                void carregarMonstrosCustomizados(usuarioUid).then(setMonstrosCustomizados);
                setModalBestiarioVisivel(true);
              }}
              disabled={salvando}
            >
              <Text style={styles.actionChipText}>🐉 Bestiário</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionChip}
              onPress={handleRolarIniciativaTodos}
              disabled={salvando}
            >
              <Text style={styles.actionChipText}>🎲 Rolar Pendentes</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionChip}
              onPress={handleSincronizarJogadoresFaltantes}
              disabled={salvando}
            >
              <Text style={styles.actionChipText}>+ Jogadores</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionChip, styles.actionChipDanger]}
              onPress={handleEncerrarBatalha}
              disabled={salvando}
            >
              <Text style={styles.actionChipDangerText}>Encerrar</Text>
            </TouchableOpacity>
          </View>
        )}
      </Animated.View>

      {/* Banner de Iniciativa para o Jogador rolar com animação de dado */}
      {!ehMestre && combatenteProprio && onEnviarRolagem && (
        <View style={styles.iniciativaJogadorCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.iniciativaJogadorTitulo}>
              {combatenteProprio.iniciativa <= 0
                ? '🎲 Role sua Iniciativa!'
                : `⚔️ Sua Iniciativa: ${combatenteProprio.iniciativa}`}
            </Text>
            <Text style={styles.iniciativaJogadorSub}>
              {combatenteProprio.iniciativa <= 0
                ? `Toque para rolar 1d20${modIniciativaProprio >= 0 ? `+${modIniciativaProprio}` : modIniciativaProprio} com animação na mesa`
                : 'Ordem atualizada pelo Mestre (pode re-rolar se necessário)'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.iniciativaJogadorBtn}
            onPress={() => void handleRolarMinhaIniciativa()}
          >
            <Text style={styles.iniciativaJogadorBtnText}>
              {combatenteProprio.iniciativa <= 0 ? '🎲 Rolar' : '🎲 Re-rolar'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Aviso de condições expiradas na virada de turno */}
      {avisoExpiracoes && (
        <View style={styles.expiracaoBanner}>
          <Text style={styles.expiracaoBannerText}>{avisoExpiracoes}</Text>
          <TouchableOpacity onPress={() => setAvisoExpiracoes(null)}>
            <Text style={styles.expiracaoClose}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Ordem de Iniciativa */}
      <ScrollView style={styles.listaScroll} contentContainerStyle={styles.listaContent}>
        {listaExibida.length === 0 ? (
          <Text style={styles.emptySubtitle}>Nenhum combatente visível na ordem.</Text>
        ) : (
          listaExibida.map((combatente, index) => {
            const ativo = combatente.id === combateAtual.combatenteAtivoId;
            const membroAoVivo =
              combatente.tipo === 'jogador' && combatente.uid
                ? membrosPorUid.get(combatente.uid)
                : undefined;
            const pvAtualEfetivo = membroAoVivo ? membroAoVivo.pvAtual : combatente.pvAtual;
            const pvMaxEfetivo = membroAoVivo ? membroAoVivo.pvMax : combatente.pvMax;
            const caEfetiva = membroAoVivo ? membroAoVivo.ca : combatente.ca;
            const estadoSaudeEfetivo =
              membroAoVivo !== undefined
                ? calcularEstadoSaudeCombatente(membroAoVivo.pvAtual, membroAoVivo.pvMax)
                : combatente.estadoSaude;

            const npcPrivado =
              ehMestre && combatente.tipo === 'npc' ? npcsPorId.get(combatente.id) : undefined;
            const corSaude = corEstadoSaude(estadoSaudeEfetivo, colors);
            const condicoesDet = obterCondicoesDetalhadas(combatente);

            return (
              <View
                key={combatente.id}
                style={[styles.combatenteCard, ativo && styles.combatenteCardAtivo]}
              >
                <View style={styles.combatenteHeader}>
                  <View style={styles.iniBadge}>
                    <Text style={styles.iniBadgeText}>{combatente.iniciativa}</Text>
                  </View>
                  <View style={styles.combatenteInfo}>
                    <View style={styles.nomeRow}>
                      <Text style={styles.combatenteNome} numberOfLines={1}>
                        {ativo ? '▶ ' : ''}
                        {combatente.nome}
                      </Text>
                      {efeitoPvPorId[combatente.id] && (
                        <View
                          style={[
                            styles.efeitoPvTag,
                            efeitoPvPorId[combatente.id].tipo === 'dano'
                              ? styles.efeitoPvDano
                              : styles.efeitoPvCura,
                          ]}
                        >
                          <Text style={styles.efeitoPvText}>
                            {efeitoPvPorId[combatente.id].texto}
                          </Text>
                        </View>
                      )}
                      {combatente.acaoEspecial && (
                        <View style={styles.acaoEspecialTag}>
                          <Text style={styles.acaoEspecialText}>
                            {combatente.acaoEspecial === 'atrasando' ? '⏸️ Atrasando' : '⏳ Preparando'}
                          </Text>
                        </View>
                      )}
                      {combatente.ocultoNaOrdem && ehMestre && (
                        <View style={styles.ocultoTag}>
                          <Text style={styles.ocultoTagText}>Oculto</Text>
                        </View>
                      )}
                    </View>
                    <View style={styles.metaRow}>
                      <Text style={styles.tipoText}>
                        {combatente.tipo === 'npc' ? 'Inimigo/NPC' : 'Jogador'}
                      </Text>
                      <Text style={[styles.saudeText, { color: corSaude }]}>
                        • {ROTULOS_ESTADO_SAUDE[estadoSaudeEfetivo]}
                      </Text>
                      {combatente.tipo === 'jogador' || combatente.pvRevelado ? (
                        <Text style={styles.statText}>
                          • PV {pvAtualEfetivo ?? '?'}/{pvMaxEfetivo ?? '?'}
                        </Text>
                      ) : ehMestre && npcPrivado ? (
                        <Text style={styles.statText}>
                          • PV {npcPrivado.pvAtual}/{npcPrivado.pvMax} (oculto)
                        </Text>
                      ) : null}
                      {combatente.tipo === 'jogador' || combatente.caRevelada ? (
                        <Text style={styles.statText}>• CA {caEfetiva ?? '?'}</Text>
                      ) : ehMestre && npcPrivado ? (
                        <Text style={styles.statText}>• CA {npcPrivado.ca} (oculta)</Text>
                      ) : null}
                    </View>

                    {condicoesDet.length > 0 && (
                      <View style={styles.condicoesRow}>
                        {condicoesDet.map((cond: CondicaoCombate) => (
                          <TouchableOpacity
                            key={cond.nome}
                            disabled={!ehMestre}
                            onPress={() => handleRemoverCondicao(combatente, cond.nome)}
                            style={styles.condicaoChip}
                          >
                            <Text style={styles.condicaoChipText}>
                              {cond.nome}
                              {cond.duracaoRodadas !== undefined ? ` (${cond.duracaoRodadas}r)` : ''}
                              {ehMestre ? ' ×' : ''}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                </View>

                {ehMestre && (
                  <View style={styles.mestreCardBar}>
                    <View style={styles.miniGroup}>
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={() => handleMoverCombatente(combatente.id, 'subir')}
                      >
                        <Text style={styles.miniBtnText}>▲</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={() => handleMoverCombatente(combatente.id, 'descer')}
                      >
                        <Text style={styles.miniBtnText}>▼</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={() => void handleRolarIniciativaCombatente(combatente)}
                      >
                        <Text style={styles.miniBtnText}>🎲 Ini</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={() => handleAlterarIniciativa(combatente.id, -1)}
                      >
                        <Text style={styles.miniBtnText}>Ini -1</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={() => handleAlterarIniciativa(combatente.id, 1)}
                      >
                        <Text style={styles.miniBtnText}>Ini +1</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={() => {
                          setAlvoCondicao(combatente);
                          setCondicaoNome('');
                          setCondicaoBusca('');
                          setCondicaoDuracao('');
                        }}
                      >
                        <Text style={styles.miniBtnText}>+ Cond.</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.miniBtn,
                          combatente.acaoEspecial === 'atrasando' && styles.miniBtnActive,
                        ]}
                        onPress={() => handleAlternarAcaoEspecial(combatente.id, 'atrasando')}
                      >
                        <Text
                          style={[
                            styles.miniBtnText,
                            combatente.acaoEspecial === 'atrasando' && styles.miniBtnTextActive,
                          ]}
                        >
                          ⏸️
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.miniBtn,
                          combatente.acaoEspecial === 'preparando' && styles.miniBtnActive,
                        ]}
                        onPress={() => handleAlternarAcaoEspecial(combatente.id, 'preparando')}
                      >
                        <Text
                          style={[
                            styles.miniBtnText,
                            combatente.acaoEspecial === 'preparando' && styles.miniBtnTextActive,
                          ]}
                        >
                          ⏳
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {(npcPrivado || (combatente.tipo === 'jogador' && onAjustarPvJogador)) && (
                      <View style={styles.miniGroup}>
                        <TouchableOpacity
                          style={styles.miniBtn}
                          onPress={() => handleAplicarDeltaPvCombatente(combatente, -5)}
                        >
                          <Text style={styles.miniBtnText}>-5 PV</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.miniBtn}
                          onPress={() => handleAplicarDeltaPvCombatente(combatente, -1)}
                        >
                          <Text style={styles.miniBtnText}>-1</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.miniBtn}
                          onPress={() => handleAplicarDeltaPvCombatente(combatente, 1)}
                        >
                          <Text style={styles.miniBtnText}>+1</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.miniBtn}
                          onPress={() => handleAplicarDeltaPvCombatente(combatente, 5)}
                        >
                          <Text style={styles.miniBtnText}>+5</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.miniBtn}
                          onPress={() => {
                            setAlvoPvCustom(combatente);
                            setValorPvCustom('');
                          }}
                        >
                          <Text style={styles.miniBtnText}>±</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {npcPrivado && (
                      <View style={styles.miniGroup}>
                        <TouchableOpacity
                          style={[
                            styles.miniBtn,
                            npcPrivado.pvRevelado && styles.miniBtnActive,
                          ]}
                          onPress={() =>
                            handleAtualizarNpc(npcPrivado.id, (n) => ({
                              ...n,
                              pvRevelado: !n.pvRevelado,
                            }))
                          }
                        >
                          <Text
                            style={[
                              styles.miniBtnText,
                              npcPrivado.pvRevelado && styles.miniBtnTextActive,
                            ]}
                          >
                            👁️ PV
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.miniBtn,
                            npcPrivado.caRevelada && styles.miniBtnActive,
                          ]}
                          onPress={() =>
                            handleAtualizarNpc(npcPrivado.id, (n) => ({
                              ...n,
                              caRevelada: !n.caRevelada,
                            }))
                          }
                        >
                          <Text
                            style={[
                              styles.miniBtnText,
                              npcPrivado.caRevelada && styles.miniBtnTextActive,
                            ]}
                          >
                            🛡️ CA
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.miniBtn,
                            npcPrivado.ocultoNaOrdem && styles.miniBtnActive,
                          ]}
                          onPress={() =>
                            handleAtualizarNpc(npcPrivado.id, (n) => ({
                              ...n,
                              ocultoNaOrdem: !n.ocultoNaOrdem,
                            }))
                          }
                        >
                          <Text
                            style={[
                              styles.miniBtnText,
                              npcPrivado.ocultoNaOrdem && styles.miniBtnTextActive,
                            ]}
                          >
                            👻
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    <TouchableOpacity
                      style={[styles.miniBtn, styles.miniBtnDanger]}
                      onPress={() => handleRemoverCombatente(combatente.id)}
                    >
                      <Text style={styles.miniBtnDangerText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {ehMestre && npcPrivado && npcPrivado.ataques && npcPrivado.ataques.length > 0 && (
                  <View style={styles.npcAtaquesWrap}>
                    {npcPrivado.ataques.map((atk, atkIdx) => {
                      const sinal = atk.acerto >= 0 ? `+${atk.acerto}` : `${atk.acerto}`;
                      return (
                        <View key={`${npcPrivado.id}_atk_${atkIdx}`} style={styles.npcAtaqueBloco}>
                          <View style={styles.npcAtaqueRow}>
                            <Text style={styles.npcAtaqueNome} numberOfLines={1}>
                              {atk.nome}
                              {atk.critico ? ` (${atk.critico})` : ''}
                              {atk.observacao ? ` • ${atk.observacao}` : ''}
                            </Text>
                            <View style={styles.npcAtaqueBtns}>
                              <TouchableOpacity
                                style={styles.npcRollBtn}
                                onPress={() => void handleRolarAtaqueNpc(npcPrivado, atk, 'acerto')}
                                disabled={!onEnviarRolagem}
                              >
                                <Text style={styles.npcRollBtnText}>⚔️ {sinal}</Text>
                              </TouchableOpacity>
                              {Boolean(atk.dano) && (
                                <TouchableOpacity
                                  style={[styles.npcRollBtn, styles.npcRollBtnDano]}
                                  onPress={() => void handleRolarAtaqueNpc(npcPrivado, atk, 'dano')}
                                  disabled={!onEnviarRolagem}
                                >
                                  <Text style={styles.npcRollBtnDanoText}>💥 {atk.dano}</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                          {atk.efeito_especial && atk.efeito_especial.length > 0 && (
                            <View style={styles.npcEfeitosWrap}>
                              {atk.efeito_especial.map((ef, efIdx) => (
                                <Text
                                  key={`${npcPrivado.id}_atk_${atkIdx}_ef_${efIdx}`}
                                  style={styles.npcEfeitoText}
                                >
                                  ⚡ <Text style={{ fontWeight: '800' }}>{ef.nome}:</Text> {ef.descricao}
                                </Text>
                              ))}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Modal Adicionar Inimigo/NPC */}
      <Modal
        visible={modalNovoNpcVisivel}
        transparent
        animationType="fade"
        onRequestClose={() => setModalNovoNpcVisivel(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Adicionar Inimigo / NPC</Text>

            <Text style={styles.inputLabel}>Nome</Text>
            <TextInput
              style={styles.input}
              value={npcNome}
              onChangeText={setNpcNome}
              placeholder="Ex: Goblin Saqueador"
              placeholderTextColor={colors.placeholder}
            />

            <View style={styles.inputRow}>
              <View style={styles.inputCol}>
                <Text style={styles.inputLabel}>PV Máx</Text>
                <TextInput
                  style={styles.input}
                  value={npcPvMax}
                  onChangeText={setNpcPvMax}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={styles.inputLabel}>CA</Text>
                <TextInput
                  style={styles.input}
                  value={npcCa}
                  onChangeText={setNpcCa}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <View style={styles.inputRow}>
              <View style={styles.inputCol}>
                <Text style={styles.inputLabel}>Bônus Ini</Text>
                <TextInput
                  style={styles.input}
                  value={npcIniBonus}
                  onChangeText={setNpcIniBonus}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={styles.inputLabel}>Ini Manual (opc.)</Text>
                <TextInput
                  style={styles.input}
                  value={npcIniManual}
                  onChangeText={setNpcIniManual}
                  placeholder="Auto 1d20"
                  placeholderTextColor={colors.placeholder}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <TouchableOpacity
              style={styles.toggleRow}
              onPress={() => setNpcOculto((prev) => !prev)}
            >
              <Text style={styles.toggleText}>
                {npcOculto ? '☑' : '☐'} Ocultar da ordem para jogadores
              </Text>
            </TouchableOpacity>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.ctrlBtn}
                onPress={() => setModalNovoNpcVisivel(false)}
              >
                <Text style={styles.ctrlBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.ctrlBtn, styles.ctrlBtnPrimary]}
                onPress={handleAdicionarNpc}
              >
                <Text style={styles.ctrlBtnPrimaryText}>Adicionar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Selecionar do Bestiário */}
      <Modal
        visible={modalBestiarioVisivel}
        transparent
        animationType="fade"
        onRequestClose={() => setModalBestiarioVisivel(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: '85%' }]}>
            <Text style={styles.modalTitle}>🐉 Adicionar do Bestiário</Text>

            <TextInput
              style={styles.input}
              value={buscaBestiario}
              onChangeText={setBuscaBestiario}
              placeholder="Buscar monstro por nome, tipo ou ND..."
              placeholderTextColor={colors.placeholder}
            />

            <View style={styles.bestiarioQtdRow}>
              <Text style={styles.bestiarioQtdLabel}>Quantidade:</Text>
              <View style={styles.bestiarioQtdControls}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <TouchableOpacity
                    key={`qtd_${n}`}
                    style={[
                      styles.bestiarioQtdBtn,
                      qtdBestiario === n && styles.bestiarioQtdBtnActive,
                    ]}
                    onPress={() => setQtdBestiario(n)}
                  >
                    <Text
                      style={[
                        styles.bestiarioQtdBtnText,
                        qtdBestiario === n && styles.bestiarioQtdBtnTextActive,
                      ]}
                    >
                      {n}x
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <TouchableOpacity
              style={styles.toggleRow}
              onPress={() => setOcultoBestiario((prev) => !prev)}
            >
              <Text style={styles.toggleText}>
                {ocultoBestiario ? '☑' : '☐'} Ocultar da ordem para jogadores
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.toggleRow}
              onPress={() => setAutoRolagemBestiario((prev) => !prev)}
            >
              <Text style={styles.toggleText}>
                {autoRolagemBestiario ? '☑' : '☐'} Rolar iniciativa automaticamente
              </Text>
            </TouchableOpacity>

            <ScrollView style={{ maxHeight: 320, marginVertical: 6 }}>
              {[
                ...monstrosCustomizados.map((m) => ({ ...m, customizado: true })),
                ...bestiarioOficial.map((m) => ({ ...m, customizado: false })),
              ]
                .filter((m) => {
                  const termo = buscaBestiario.trim().toLowerCase();
                  if (!termo) return true;
                  return `${m.nome} ${m.tipo} nd ${m.nd}`.toLowerCase().includes(termo);
                })
                .map((monstro) => (
                  <TouchableOpacity
                    key={`pick_${monstro.customizado ? 'c' : 'o'}_${monstro.id}`}
                    style={styles.bestiarioPickItem}
                    onPress={async () => {
                      const agora = Date.now();
                      const novosNpcs: CombatenteNpcPrivado[] = [];
                      const novosPublicos: CombatentePublicoSessao[] = [];
                      for (let i = 0; i < qtdBestiario; i += 1) {
                        const npc = converterMonstroParaCombatenteNpc(monstro, {
                          id: `npc_${agora}_${i}_${Math.random().toString(36).slice(2, 6)}`,
                          nomeSufixo: qtdBestiario > 1 ? `#${i + 1}` : undefined,
                          ocultoNaOrdem: ocultoBestiario,
                        });
                        const iniciativa = autoRolagemBestiario
                          ? (rolarFormula('1d20')?.total ?? 10) + npc.iniciativaBonus
                          : 0;
                        novosNpcs.push(npc);
                        novosPublicos.push(sincronizarNpcNoPublico(npc, iniciativa));
                      }
                      const novaOrdem = ordenarCombatentesPorIniciativa([
                        ...combateAtual.ordemCombatentes,
                        ...novosPublicos,
                      ]);
                      const indices = recalcularIndiceTurnoAposEdicao(
                        novaOrdem,
                        combateAtual.combatenteAtivoId,
                        combateAtual.turnoIndex
                      );
                      setModalBestiarioVisivel(false);
                      await persistirCombate(
                        {
                          ...combateAtual,
                          ordemCombatentes: novaOrdem,
                          turnoIndex: indices.turnoIndex,
                          combatenteAtivoId: indices.combatenteAtivoId,
                          atualizadoEm: agora,
                        },
                        {
                          npcs: [...privadoAtual.npcs, ...novosNpcs],
                          atualizadoEm: agora,
                        }
                      );
                    }}
                  >
                    <View style={styles.bestiarioPickHeader}>
                      <Text style={styles.bestiarioPickNome}>{monstro.nome}</Text>
                      <Text style={styles.bestiarioPickNd}>
                        ND {monstro.nd} {monstro.customizado ? '• Custom' : '• Manual'}
                      </Text>
                    </View>
                    <Text style={styles.bestiarioPickStats}>
                      PV {monstro.pv} • CA {monstro.ca} • Ini{' '}
                      {monstro.iniciativa >= 0 ? `+${monstro.iniciativa}` : monstro.iniciativa}
                    </Text>
                  </TouchableOpacity>
                ))}
            </ScrollView>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.ctrlBtn}
                onPress={() => setModalBestiarioVisivel(false)}
              >
                <Text style={styles.ctrlBtnText}>Fechar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Dano/Cura Customizado */}
      <Modal
        visible={Boolean(alvoPvCustom)}
        transparent
        animationType="fade"
        onRequestClose={() => setAlvoPvCustom(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Ajustar PV — {alvoPvCustom?.nome}
            </Text>
            <Text style={styles.inputLabel}>Quantidade</Text>
            <TextInput
              style={styles.input}
              value={valorPvCustom}
              onChangeText={setValorPvCustom}
              placeholder="Ex: 15"
              placeholderTextColor={colors.placeholder}
              keyboardType="numeric"
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.ctrlBtn}
                onPress={() => setAlvoPvCustom(null)}
              >
                <Text style={styles.ctrlBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.ctrlBtn, styles.actionChipDanger]}
                onPress={() => {
                  const v = Math.abs(parseInt(valorPvCustom, 10) || 0);
                  if (alvoPvCustom && v > 0) {
                    void handleAplicarDeltaPvCombatente(alvoPvCustom, -v);
                  }
                  setAlvoPvCustom(null);
                }}
              >
                <Text style={styles.actionChipDangerText}>- Dano</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.ctrlBtn, styles.ctrlBtnPrimary]}
                onPress={() => {
                  const v = Math.abs(parseInt(valorPvCustom, 10) || 0);
                  if (alvoPvCustom && v > 0) {
                    void handleAplicarDeltaPvCombatente(alvoPvCustom, v);
                  }
                  setAlvoPvCustom(null);
                }}
              >
                <Text style={styles.ctrlBtnPrimaryText}>+ Cura</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal Condição com Duração */}
      <Modal
        visible={Boolean(alvoCondicao)}
        transparent
        animationType="fade"
        onRequestClose={() => setAlvoCondicao(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Condição — {alvoCondicao?.nome}
            </Text>
            <TextInput
              style={styles.input}
              value={condicaoBusca}
              onChangeText={(txt) => {
                setCondicaoBusca(txt);
                setCondicaoNome(txt);
              }}
              placeholder="Buscar ou digitar condição..."
              placeholderTextColor={colors.placeholder}
            />
            <View style={styles.condicoesRow}>
              {condicoesSugeridas.map((c) => {
                const selecionada =
                  condicaoNome.trim().toLowerCase() === c.nome.toLowerCase();
                return (
                  <TouchableOpacity
                    key={c.nome}
                    style={[styles.miniBtn, selecionada && styles.miniBtnActive]}
                    onPress={() => setCondicaoNome(c.nome)}
                  >
                    <Text
                      style={[
                        styles.miniBtnText,
                        selecionada && styles.miniBtnTextActive,
                      ]}
                    >
                      {c.nome}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.inputLabel}>Duração em rodadas (vazio = permanente)</Text>
            <View style={styles.condicoesRow}>
              {['', '1', '2', '3', '5'].map((d) => (
                <TouchableOpacity
                  key={d || 'perm'}
                  style={[styles.miniBtn, condicaoDuracao === d && styles.miniBtnActive]}
                  onPress={() => setCondicaoDuracao(d)}
                >
                  <Text
                    style={[
                      styles.miniBtnText,
                      condicaoDuracao === d && styles.miniBtnTextActive,
                    ]}
                  >
                    {d ? `${d}r` : 'Perm.'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              value={condicaoDuracao}
              onChangeText={setCondicaoDuracao}
              placeholder="Ou digite nº de rodadas..."
              placeholderTextColor={colors.placeholder}
              keyboardType="numeric"
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.ctrlBtn}
                onPress={() => setAlvoCondicao(null)}
              >
                <Text style={styles.ctrlBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.ctrlBtn, styles.ctrlBtnPrimary]}
                onPress={handleAdicionarCondicao}
              >
                <Text style={styles.ctrlBtnPrimaryText}>Aplicar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const criarEstilos = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      gap: 10,
    },
    emptyBox: {
      padding: 16,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      gap: 10,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    emptySubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 18,
    },
    primaryBtn: {
      marginTop: 4,
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 8,
    },
    primaryBtnText: {
      color: colors.white,
      fontWeight: '700',
      fontSize: 14,
    },
    headerCard: {
      backgroundColor: colors.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 8,
    },
    headerCardMeuTurno: {
      borderColor: colors.primary,
      borderWidth: 2,
    },
    headerTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    rodadaBadge: {
      backgroundColor: colors.surfaceVariant,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rodadaBadgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    turnoAtualText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      textAlign: 'right',
    },
    meuTurnoText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '800',
      color: colors.primary,
      textAlign: 'right',
    },
    mestreControlsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    ctrlBtn: {
      flex: 1,
      paddingVertical: 7,
      paddingHorizontal: 10,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceVariant,
      alignItems: 'center',
    },
    ctrlBtnPrimary: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    ctrlBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    ctrlBtnPrimaryText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.white,
    },
    mestreActionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    actionChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 6,
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
    },
    actionChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.text,
    },
    actionChipDanger: {
      borderColor: colors.danger,
    },
    actionChipDangerText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.danger,
    },
    listaScroll: {
      flex: 1,
    },
    listaContent: {
      gap: 8,
      paddingBottom: 12,
    },
    combatenteCard: {
      backgroundColor: colors.surface,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 8,
    },
    combatenteCardAtivo: {
      borderColor: colors.primary,
      borderWidth: 2,
      backgroundColor: colors.surfaceVariant,
    },
    combatenteHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    iniBadge: {
      minWidth: 34,
      height: 34,
      borderRadius: 8,
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
    },
    iniBadgeText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
    },
    combatenteInfo: {
      flex: 1,
      gap: 2,
    },
    nomeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    combatenteNome: {
      flex: 1,
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    ocultoTag: {
      backgroundColor: colors.surfaceVariant,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    ocultoTagText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.muted,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 4,
    },
    tipoText: {
      fontSize: 11,
      color: colors.muted,
    },
    saudeText: {
      fontSize: 11,
      fontWeight: '700',
    },
    statText: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    mestreCardBar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 4,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 6,
    },
    miniGroup: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 4,
    },
    miniBtn: {
      paddingHorizontal: 7,
      paddingVertical: 4,
      borderRadius: 5,
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
    },
    miniBtnActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    miniBtnText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.text,
    },
    miniBtnTextActive: {
      color: colors.white,
    },
    miniBtnDanger: {
      borderColor: colors.danger,
    },
    miniBtnDangerText: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.danger,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16,
    },
    modalCard: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 10,
    },
    modalTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    inputLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 6,
      paddingHorizontal: 10,
      paddingVertical: 7,
      color: colors.text,
      backgroundColor: colors.inputBg,
      fontSize: 13,
    },
    inputRow: {
      flexDirection: 'row',
      gap: 10,
    },
    inputCol: {
      flex: 1,
      gap: 4,
    },
    toggleRow: {
      paddingVertical: 4,
    },
    toggleText: {
      fontSize: 13,
      color: colors.text,
    },
    modalButtons: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 4,
    },
    expiracaoBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.warningBg,
      borderWidth: 1,
      borderColor: colors.warningBorder,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 7,
      gap: 8,
    },
    expiracaoBannerText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.warningText,
    },
    expiracaoClose: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.warningText,
    },
    condicoesRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 4,
      marginTop: 4,
    },
    condicaoChip: {
      backgroundColor: colors.warningBgSoft,
      borderWidth: 1,
      borderColor: colors.warningBorder,
      borderRadius: 5,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    condicaoChipText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.warningTextStrong,
    },
    somToggleBtn: {
      paddingHorizontal: 6,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
    },
    somToggleText: {
      fontSize: 13,
    },
    efeitoPvTag: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    efeitoPvDano: {
      backgroundColor: colors.danger,
    },
    efeitoPvCura: {
      backgroundColor: colors.success,
    },
    efeitoPvText: {
      fontSize: 10,
      fontWeight: '800',
      color: colors.white,
    },
    acaoEspecialTag: {
      backgroundColor: colors.infoBg,
      borderWidth: 1,
      borderColor: colors.infoBorder,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    acaoEspecialText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.infoText,
    },
    bestiarioQtdRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4,
      marginBottom: 4,
    },
    bestiarioQtdLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    bestiarioQtdControls: {
      flexDirection: 'row',
      gap: 6,
    },
    bestiarioQtdBtn: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceVariant,
    },
    bestiarioQtdBtnActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    bestiarioQtdBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    bestiarioQtdBtnTextActive: {
      color: colors.white,
    },
    bestiarioPickItem: {
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceSubtle,
      marginBottom: 8,
    },
    bestiarioPickHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    bestiarioPickNome: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.text,
      flex: 1,
    },
    bestiarioPickNd: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.accentText,
    },
    bestiarioPickStats: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    iniciativaJogadorCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.warningBgSoft,
      borderWidth: 1,
      borderColor: colors.warningBorder,
      borderRadius: 10,
      padding: 10,
    },
    iniciativaJogadorTitulo: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.warningTextStrong,
    },
    iniciativaJogadorSub: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 2,
    },
    iniciativaJogadorBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 8,
    },
    iniciativaJogadorBtnText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: '800',
    },
    npcAtaquesWrap: {
      marginTop: 6,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: 4,
    },
    npcAtaqueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    npcAtaqueBloco: {
      gap: 2,
    },
    npcEfeitosWrap: {
      paddingLeft: 8,
      gap: 2,
    },
    npcEfeitoText: {
      fontSize: 11,
      lineHeight: 15,
      color: colors.textSecondary,
    },
    npcAtaqueNome: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    npcAtaqueBtns: {
      flexDirection: 'row',
      gap: 6,
    },
    npcRollBtn: {
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    npcRollBtnText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.text,
    },
    npcRollBtnDano: {
      backgroundColor: colors.dangerBg,
      borderColor: colors.dangerBorder,
    },
    npcRollBtnDanoText: {
      fontSize: 11,
      fontWeight: '800',
      color: colors.dangerText,
    },
  });
