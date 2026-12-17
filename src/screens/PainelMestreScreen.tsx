import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { User } from 'firebase/auth';
import { PainelMesa } from '../components/PainelMesa';
import {
  ModalAjusteRecursos,
  RecursoAjustavelKey,
} from '../components/ModalAjusteRecursos';
import { ModalCondicoes } from '../components/ModalCondicoes';
import { ModalDetalheCondicao } from '../components/ModalDetalheCondicao';
import { ModalGerenciarMesa } from '../components/ModalGerenciarMesa';
import {
  InspecionarFichaConteudo,
  ModalInspecionarFicha,
} from '../components/ModalInspecionarFicha';
import { FichaPersonagem, formatarModificador } from '../models/ficha';
import {
  MesaCampanha,
  MembroSessao,
  RolagemSessao,
  ehMembroOnlineEfetivo,
} from '../models/sessao';
import {
  ESTADO_COMBATE_INICIAL,
  ESTADO_COMBATE_PRIVADO_INICIAL,
  EstadoCombatePrivadoMestre,
  EstadoCombateSessao,
  ordenarCombatentesPorIniciativa,
  recalcularIndiceTurnoAposEdicao,
  sincronizarNpcNoPublico,
} from '../models/combate';
import {
  bestiarioOficial,
  converterMonstroParaCombatenteNpc,
  formatarAtaqueMonstro,
  MonstroData,
} from '../data/bestiario';
import {
  carregarMonstrosCustomizados,
  carregarMonstrosSessao,
  salvarMonstroCustomizado,
  salvarMonstrosSessao,
} from '../storage/bestiarioStorage';
import { ModalEditorMonstro } from '../components/ModalEditorMonstro';
import { EstadoConexaoSessao } from '../services/sessaoAtivaManager';
import {
  NovaRolagemSessaoInput,
  atualizarResumoMembroSessao,
} from '../services/sessionService';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import { copiarOuCompartilharCodigoMesa } from '../utils/copiarCodigoMesa';
import {
  PreferenciaAnimacaoDados,
  SolicitacaoRolagemRapida,
} from '../utils/animacaoDadosUtils';

export interface PainelMestreScreenProps {
  mesaAtiva: MesaCampanha;
  estadoConexao: EstadoConexaoSessao;
  membrosAoVivo: MembroSessao[];
  rolagensAoVivo: RolagemSessao[];
  entrouEmTimestampSessao?: number | null;
  rolagemLocalAnimacao?: RolagemSessao | null;
  usuarioAtual: User | null;
  fichasLocais?: FichaPersonagem[];
  preferenciaAnimacao: PreferenciaAnimacaoDados;
  onAlterarPreferenciaAnimacao: (pref: PreferenciaAnimacaoDados) => void;
  somAtivo?: boolean;
  onAlterarSomAtivo?: (ativo: boolean) => void;
  onAnimarRolagemLocal: (rolagem: RolagemSessao) => void;
  onRolarRapido?: (solicitacao: SolicitacaoRolagemRapida) => void;
  onEnviarRolagem: (rolagem: NovaRolagemSessaoInput) => Promise<RolagemSessao | null>;
  onIniciarSessao: () => Promise<void>;
  onEncerrarSessao: () => Promise<void>;
  onLimparLog: () => Promise<void>;
  onReconectar: () => Promise<void>;
  onExportarFicha: (ficha: FichaPersonagem) => void;
  onVoltarHome: () => void;
  onSairDaSessao: () => void;
  onRegistrarAtividade: () => void;
  rolagensNaoLidas?: number;
  onVisualizarLog?: () => void;
  idsRolagensAnimadasRef?: React.MutableRefObject<Set<string>>;
  onBottomSheetMesaVisivelChange?: (visivel: boolean) => void;
  onModalInspecaoVisivelChange?: (visivel: boolean) => void;
  combateAoVivo?: EstadoCombateSessao;
  combatePrivadoMestre?: EstadoCombatePrivadoMestre;
  onSalvarCombate?: (estado: EstadoCombateSessao) => Promise<void> | void;
  onSalvarCombatePrivado?: (privado: EstadoCombatePrivadoMestre) => Promise<void> | void;
  versaoMonstrosSessao?: number;
}

function calcularPorcentagem(atual: number, maximo: number): number {
  if (!Number.isFinite(maximo) || maximo <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((atual / maximo) * 100)));
}

function obterCorBarraPv(atual: number, maximo: number, colors: ThemeColors): string {
  const pct = calcularPorcentagem(atual, maximo);
  if (atual <= 0) return '#7F1D1D';
  if (pct <= 25) return colors.danger;
  if (pct <= 55) return '#D97706';
  return colors.success;
}

export const PainelMestreScreen: React.FC<PainelMestreScreenProps> = ({
  mesaAtiva,
  estadoConexao,
  membrosAoVivo,
  rolagensAoVivo,
  entrouEmTimestampSessao = null,
  rolagemLocalAnimacao = null,
  usuarioAtual,
  fichasLocais = [],
  preferenciaAnimacao,
  onAlterarPreferenciaAnimacao,
  somAtivo = true,
  onAlterarSomAtivo,
  onAnimarRolagemLocal,
  onEnviarRolagem,
  onIniciarSessao,
  onEncerrarSessao,
  onLimparLog,
  onReconectar,
  onExportarFicha,
  onVoltarHome,
  onSairDaSessao,
  onRegistrarAtividade,
  rolagensNaoLidas = 0,
  onVisualizarLog,
  idsRolagensAnimadasRef,
  onBottomSheetMesaVisivelChange,
  onModalInspecaoVisivelChange,
  combateAoVivo = ESTADO_COMBATE_INICIAL,
  combatePrivadoMestre = ESTADO_COMBATE_PRIVADO_INICIAL,
  onSalvarCombate,
  onSalvarCombatePrivado,
  versaoMonstrosSessao = 0,
}) => {
  const { colors: COLORS, temaMeta, abrirSeletorTema } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const colunasGrid = width >= 1380 ? 3 : width >= 900 ? 2 : 1;

  const [abaMobile, setAbaMobile] = useState<'jogadores' | 'mesa' | 'ficha'>('jogadores');
  const [painelLateralRecolhido, setPainelLateralRecolhido] = useState(false);
  const [codigoCopiado, setCodigoCopiado] = useState(false);
  const [carregandoStatus, setCarregandoStatus] = useState(false);

  // Modal sob demanda de visualização da ficha completa do jogador (modo somente leitura)
  const [membroInspecionado, setMembroInspecionado] = useState<MembroSessao | null>(null);

  // Modal de ajuste rápido de recursos (PV / PM / PE) de um jogador
  const [membroAjusteRecurso, setMembroAjusteRecurso] = useState<{
    membro: MembroSessao;
    recursoInicial: RecursoAjustavelKey;
  } | null>(null);
  const [aplicandoPv, setAplicandoPv] = useState(false);

  // Modal de gestão e detalhe de condições de combate de um jogador
  const [membroCondicoes, setMembroCondicoes] = useState<MembroSessao | null>(null);
  const [salvandoCondicoes, setSalvandoCondicoes] = useState(false);
  const [condicaoDetalhe, setCondicaoDetalhe] = useState<{
    membro: MembroSessao;
    nome: string;
  } | null>(null);
  const [modalGerenciarAberto, setModalGerenciarAberto] = useState(false);

  // Monstros preparados na sessão (salvos localmente por sessionId, zero Firebase)
  const [monstrosSessao, setMonstrosSessao] = useState<MonstroData[]>([]);
  const [monstrosCustomizados, setMonstrosCustomizados] = useState<MonstroData[]>([]);
  const [modalBestiarioSessaoVisivel, setModalBestiarioSessaoVisivel] = useState(false);
  const [buscaBestiarioSessao, setBuscaBestiarioSessao] = useState('');
  const [modalEditorMonstroSessaoVisivel, setModalEditorMonstroSessaoVisivel] = useState(false);
  const [feedbackEnvioId, setFeedbackEnvioId] = useState<string | null>(null);

  useEffect(() => {
    void carregarMonstrosSessao(mesaAtiva.id).then(setMonstrosSessao);
  }, [mesaAtiva.id, versaoMonstrosSessao]);

  useEffect(() => {
    void carregarMonstrosCustomizados(usuarioAtual?.uid).then(setMonstrosCustomizados);
  }, [usuarioAtual?.uid]);

  const handleAdicionarMonstroNaListaSessao = async (monstro: MonstroData) => {
    const jaExiste = monstrosSessao.some((m) => m.id === monstro.id);
    const proxima = jaExiste ? monstrosSessao : [monstro, ...monstrosSessao];
    setMonstrosSessao(proxima);
    await salvarMonstrosSessao(mesaAtiva.id, proxima);
  };

  const handleRemoverMonstroDaListaSessao = async (monstroId: string) => {
    const proxima = monstrosSessao.filter((m) => m.id !== monstroId);
    setMonstrosSessao(proxima);
    await salvarMonstrosSessao(mesaAtiva.id, proxima);
  };

  const handleSalvarNovoMonstroSessao = async (monstro: MonstroData) => {
    const customAtualizados = await salvarMonstroCustomizado(monstro, usuarioAtual?.uid);
    setMonstrosCustomizados(customAtualizados);
    await handleAdicionarMonstroNaListaSessao(monstro);
  };

  const handleEnviarMonstroAoCombate = async (
    monstro: MonstroData,
    ocultoNaOrdem: boolean = false
  ) => {
    if (!onSalvarCombate || !onSalvarCombatePrivado) return;
    onRegistrarAtividade();
    const agora = Date.now();
    const npc = converterMonstroParaCombatenteNpc(monstro, {
      id: `npc_${agora}_${Math.random().toString(36).slice(2, 6)}`,
      ocultoNaOrdem,
    });
    const npcPublico = sincronizarNpcNoPublico(npc, 0);
    const novaOrdem = ordenarCombatentesPorIniciativa([
      ...combateAoVivo.ordemCombatentes,
      npcPublico,
    ]);
    const indices = recalcularIndiceTurnoAposEdicao(
      novaOrdem,
      combateAoVivo.combatenteAtivoId,
      combateAoVivo.turnoIndex
    );

    await Promise.all([
      onSalvarCombate({
        ...combateAoVivo,
        ordemCombatentes: novaOrdem,
        turnoIndex: indices.turnoIndex,
        combatenteAtivoId: indices.combatenteAtivoId,
        atualizadoEm: agora,
      }),
      onSalvarCombatePrivado({
        npcs: [...combatePrivadoMestre.npcs, npc],
        atualizadoEm: agora,
      }),
    ]);

    setFeedbackEnvioId(monstro.id);
    setTimeout(() => {
      setFeedbackEnvioId((prev) => (prev === monstro.id ? null : prev));
    }, 1500);
  };

  useEffect(() => {
    onModalInspecaoVisivelChange?.(Boolean(membroInspecionado) && isDesktop);
    return () => {
      onModalInspecaoVisivelChange?.(false);
    };
  }, [membroInspecionado, isDesktop, onModalInspecaoVisivelChange]);

  // Mestre nunca ocupa slot de jogador na grade do grupo
  const membrosJogadores = membrosAoVivo.filter((m) => m.uid !== mesaAtiva.mestreUid);
  const sessaoAoVivo = mesaAtiva.status === 'ao_vivo' && estadoConexao === 'conectado';
  const membrosOnline = membrosJogadores.filter((m) => ehMembroOnlineEfetivo(m)).length;

  const handleCopiarCodigo = async () => {
    onRegistrarAtividade();
    const resultado = await copiarOuCompartilharCodigoMesa(
      mesaAtiva.codigoConvite,
      mesaAtiva.nome
    );
    if (resultado === 'copiado') {
      setCodigoCopiado(true);
      setTimeout(() => setCodigoCopiado(false), 2000);
    }
  };

  const handleAlternarStatusSessao = async () => {
    if (carregandoStatus) return;
    onRegistrarAtividade();
    setCarregandoStatus(true);
    try {
      if (sessaoAoVivo) {
        await onEncerrarSessao();
      } else {
        await onIniciarSessao();
      }
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível atualizar o status da sessão.';
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(`Erro ao Alterar Sessão\n\n${msg}`);
      } else {
        Alert.alert('Erro ao Alterar Sessão', msg);
      }
    } finally {
      setCarregandoStatus(false);
    }
  };

  const handleVerFichaMembro = (membro: MembroSessao) => {
    onRegistrarAtividade();
    setMembroInspecionado(membro);
    if (!isDesktop) {
      setAbaMobile('ficha');
    }
  };

  const handleFecharFichaInspecionada = () => {
    setMembroInspecionado(null);
    if (abaMobile === 'ficha') {
      setAbaMobile('jogadores');
    }
  };

  const handleAbrirAjusteRecurso = (
    membro: MembroSessao,
    recursoInicial: RecursoAjustavelKey = 'pv'
  ) => {
    onRegistrarAtividade();
    setMembroAjusteRecurso({ membro, recursoInicial });
  };

  const handleAplicarDeltaRecurso = async (
    membro: MembroSessao,
    recurso: RecursoAjustavelKey,
    delta: number
  ) => {
    if (!Number.isFinite(delta) || delta === 0 || aplicandoPv) return;
    onRegistrarAtividade();
    setAplicandoPv(true);
    try {
      const agora = Date.now();
      const deltaInt = Math.trunc(delta);
      const idAjuste = `mestre-${recurso}-${agora}-${Math.random().toString(36).slice(2, 7)}`;

      if (recurso === 'pm') {
        const novoPm = Math.max(0, Math.min(membro.pmMax + 999, membro.pmAtual + deltaInt));
        await atualizarResumoMembroSessao(mesaAtiva.id, membro.uid, {
          ...membro,
          pmAtual: novoPm,
          atualizadoEm: agora,
          ajusteMestre: {
            id: idAjuste,
            tipo: 'pm',
            deltaPm: deltaInt,
            pmAtual: novoPm,
            criadoEm: agora,
          },
        });
      } else if (recurso === 'pe') {
        const novoPe = Math.max(0, Math.min(membro.peMax + 999, membro.peAtual + deltaInt));
        await atualizarResumoMembroSessao(mesaAtiva.id, membro.uid, {
          ...membro,
          peAtual: novoPe,
          atualizadoEm: agora,
          ajusteMestre: {
            id: idAjuste,
            tipo: 'pe',
            deltaPe: deltaInt,
            peAtual: novoPe,
            criadoEm: agora,
          },
        });
      } else {
        const novoPv = Math.max(-999, Math.min(membro.pvMax + 999, membro.pvAtual + deltaInt));
        await atualizarResumoMembroSessao(mesaAtiva.id, membro.uid, {
          ...membro,
          pvAtual: novoPv,
          atualizadoEm: agora,
          ajusteMestre: {
            id: idAjuste,
            tipo: 'pv',
            deltaPv: deltaInt,
            pvAtual: novoPv,
            criadoEm: agora,
          },
        });
      }
      setMembroAjusteRecurso(null);
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível ajustar o recurso deste personagem.';
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(`Erro ao Atualizar Recurso\n\n${msg}`);
      } else {
        Alert.alert('Erro ao Atualizar Recurso', msg);
      }
    } finally {
      setAplicandoPv(false);
    }
  };

  const handleSalvarCondicoesMembro = async (novasCondicoes: string[]) => {
    if (!membroCondicoes || salvandoCondicoes) return;
    onRegistrarAtividade();
    setSalvandoCondicoes(true);
    try {
      const agora = Date.now();
      await atualizarResumoMembroSessao(mesaAtiva.id, membroCondicoes.uid, {
        ...membroCondicoes,
        condicoes: novasCondicoes,
        atualizadoEm: agora,
        ajusteMestre: {
          id: `mestre-cond-${agora}-${Math.random().toString(36).slice(2, 7)}`,
          tipo: 'condicoes',
          condicoes: novasCondicoes,
          criadoEm: agora,
        },
      });
      setMembroCondicoes(null);
    } catch (err: any) {
      const msg = err?.message || 'Não foi possível atualizar as condições deste personagem.';
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(`Erro ao Atualizar Condições\n\n${msg}`);
      } else {
        Alert.alert('Erro ao Atualizar Condições', msg);
      }
    } finally {
      setSalvandoCondicoes(false);
    }
  };

  const handleConfirmarLimparLog = async () => {
    onRegistrarAtividade();
    try {
      await onLimparLog();
    } catch (err: any) {
      Alert.alert('Erro ao Limpar Log', err?.message || 'Não foi possível limpar o histórico.');
    }
  };

  const renderCardJogador = (membro: MembroSessao) => {
    const pctPv = calcularPorcentagem(membro.pvAtual, membro.pvMax);
    const pctPm = calcularPorcentagem(membro.pmAtual, membro.pmMax);
    const pctPe = calcularPorcentagem(membro.peAtual, membro.peMax);
    const possuiFichaDisponivel = Boolean(membro.characterId);

    const estaOnline = ehMembroOnlineEfetivo(membro);

    return (
      <View
        key={membro.uid}
        style={[
          styles.playerCard,
          colunasGrid === 2 && styles.playerCardCol2,
          colunasGrid === 3 && styles.playerCardCol3,
          !estaOnline && styles.playerCardOffline,
        ]}
      >
        {/* Cabeçalho do Card */}
        <View style={styles.playerCardTop}>
          <View style={styles.playerIdentityCol}>
            <View style={styles.playerNameRow}>
              <Text style={styles.onlineDot}>{estaOnline ? '🟢' : '⚪'}</Text>
              <Text style={styles.playerCharName} numberOfLines={1}>
                {membro.nomePersonagem}
              </Text>
            </View>
            <Text style={styles.playerSubName} numberOfLines={1}>
              Jogador: {membro.jogadorNome} • {estaOnline ? 'Online' : 'Offline'}
            </Text>
          </View>

          <View style={styles.caBadge}>
            <Text style={styles.caBadgeLabel}>🛡️ CA</Text>
            <Text style={styles.caBadgeValue}>{membro.ca}</Text>
          </View>
        </View>

        {/* Barras de Recursos: PV, PM e PE */}
        <View style={styles.barsContainer}>
          {/* PV (toque para ajustar) */}
          <TouchableOpacity
            style={styles.barBlock}
            onPress={() => sessaoAoVivo && handleAbrirAjusteRecurso(membro, 'pv')}
            disabled={!sessaoAoVivo}
            activeOpacity={0.8}
          >
            <View style={styles.barHeaderRow}>
              <Text style={styles.barTitlePv}>❤️ PV</Text>
              <Text style={styles.barNumbers}>
                {membro.pvAtual} / {membro.pvMax}
              </Text>
            </View>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${pctPv}%`,
                    backgroundColor: obterCorBarraPv(membro.pvAtual, membro.pvMax, COLORS),
                  },
                ]}
              />
            </View>
          </TouchableOpacity>

          {/* PM (toque para ajustar) */}
          <TouchableOpacity
            style={styles.barBlock}
            onPress={() => sessaoAoVivo && handleAbrirAjusteRecurso(membro, 'pm')}
            disabled={!sessaoAoVivo}
            activeOpacity={0.8}
          >
            <View style={styles.barHeaderRow}>
              <Text style={styles.barTitlePm}>✨ PM</Text>
              <Text style={styles.barNumbers}>
                {membro.pmAtual} / {membro.pmMax}
              </Text>
            </View>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  { width: `${pctPm}%`, backgroundColor: '#2563EB' },
                ]}
              />
            </View>
          </TouchableOpacity>

          {/* PE (toque para ajustar) */}
          <TouchableOpacity
            style={styles.barBlock}
            onPress={() => sessaoAoVivo && handleAbrirAjusteRecurso(membro, 'pe')}
            disabled={!sessaoAoVivo}
            activeOpacity={0.8}
          >
            <View style={styles.barHeaderRow}>
              <Text style={styles.barTitlePe}>⚡ PE</Text>
              <Text style={styles.barNumbers}>
                {membro.peAtual} / {membro.peMax}
              </Text>
            </View>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  { width: `${pctPe}%`, backgroundColor: '#B45309' },
                ]}
              />
            </View>
          </TouchableOpacity>
        </View>

        {/* Resistências & Percepção */}
        <View style={styles.defensesGrid}>
          <View style={styles.defenseBox}>
            <Text style={styles.defenseLabel}>FORT</Text>
            <Text style={styles.defenseVal}>{formatarModificador(membro.fortitude)}</Text>
          </View>
          <View style={styles.defenseBox}>
            <Text style={styles.defenseLabel}>REF</Text>
            <Text style={styles.defenseVal}>{formatarModificador(membro.reflexos)}</Text>
          </View>
          <View style={styles.defenseBox}>
            <Text style={styles.defenseLabel}>VON</Text>
            <Text style={styles.defenseVal}>{formatarModificador(membro.vontade)}</Text>
          </View>
          <View style={styles.defenseBox}>
            <Text style={styles.defenseLabel}>👁️ PERC</Text>
            <Text style={styles.defenseVal}>{formatarModificador(membro.percepcao)}</Text>
          </View>
        </View>

        {/* Condições / Buffs ativos (toque no chip para abrir tooltip da regra) */}
        {membro.condicoes.length > 0 && (
          <View style={styles.condicoesWrap}>
            {membro.condicoes.map((cond) => (
              <TouchableOpacity
                key={`${membro.uid}-${cond}`}
                style={styles.condicaoTag}
                onPress={() => {
                  onRegistrarAtividade();
                  setCondicaoDetalhe({ membro, nome: cond });
                }}
                activeOpacity={0.75}
                accessibilityLabel={`Ver regra da condição ${cond}`}
              >
                <Text style={styles.condicaoTagText}>⚠️ {cond}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Ações do Mestre: Controles rápidos separados (- PV + vermelho e - PM + azul) + Condições + Ver Ficha */}
        <View style={styles.cardFooterRow}>
          <View style={styles.pvQuickRow}>
            {/* Controle rápido de PV (Vermelho) */}
            <View style={styles.pvQuickCapsule}>
              <TouchableOpacity
                style={styles.btnRecursoStepPv}
                onPress={() => handleAplicarDeltaRecurso(membro, 'pv', -1)}
                disabled={aplicandoPv || !sessaoAoVivo}
                activeOpacity={0.75}
                accessibilityLabel={`Aplicar 1 de dano em ${membro.nomePersonagem}`}
              >
                <Text style={styles.btnRecursoStepPvText}>−</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.btnRecursoCenterPv}
                onPress={() => handleAbrirAjusteRecurso(membro, 'pv')}
                disabled={aplicandoPv || !sessaoAoVivo}
                activeOpacity={0.8}
                accessibilityLabel={`Ajustar PV de ${membro.nomePersonagem}`}
              >
                <Text style={styles.btnRecursoCenterText}>PV</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.btnRecursoStepPv}
                onPress={() => handleAplicarDeltaRecurso(membro, 'pv', 1)}
                disabled={aplicandoPv || !sessaoAoVivo}
                activeOpacity={0.75}
                accessibilityLabel={`Curar 1 PV em ${membro.nomePersonagem}`}
              >
                <Text style={styles.btnRecursoStepPvText}>+</Text>
              </TouchableOpacity>
            </View>

            {/* Controle rápido de PM (Azul) */}
            <View style={styles.pmQuickCapsule}>
              <TouchableOpacity
                style={styles.btnRecursoStepPm}
                onPress={() => handleAplicarDeltaRecurso(membro, 'pm', -1)}
                disabled={aplicandoPv || !sessaoAoVivo}
                activeOpacity={0.75}
                accessibilityLabel={`Gastar 1 PM de ${membro.nomePersonagem}`}
              >
                <Text style={styles.btnRecursoStepPmText}>−</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.btnRecursoCenterPm}
                onPress={() => handleAbrirAjusteRecurso(membro, 'pm')}
                disabled={aplicandoPv || !sessaoAoVivo}
                activeOpacity={0.8}
                accessibilityLabel={`Ajustar PM de ${membro.nomePersonagem}`}
              >
                <Text style={styles.btnRecursoCenterText}>PM</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.btnRecursoStepPm}
                onPress={() => handleAplicarDeltaRecurso(membro, 'pm', 1)}
                disabled={aplicandoPv || !sessaoAoVivo}
                activeOpacity={0.75}
                accessibilityLabel={`Restaurar 1 PM de ${membro.nomePersonagem}`}
              >
                <Text style={styles.btnRecursoStepPmText}>+</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.btnCondicoesMestre}
              onPress={() => {
                onRegistrarAtividade();
                setMembroCondicoes(membro);
              }}
              disabled={salvandoCondicoes || !sessaoAoVivo}
              activeOpacity={0.8}
              accessibilityLabel={`Gerenciar condições de ${membro.nomePersonagem}`}
            >
              <Text style={styles.btnCondicoesMestreText}>
                ⚠️{membro.condicoes.length > 0 ? ` ${membro.condicoes.length}` : ''}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[
              styles.btnVerFicha,
              !possuiFichaDisponivel && styles.btnVerFichaSecundario,
            ]}
            onPress={() => handleVerFichaMembro(membro)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Ver ficha de ${membro.nomePersonagem}`}
          >
            <Text
              style={[
                styles.btnVerFichaText,
                !possuiFichaDisponivel && styles.btnVerFichaSecundarioText,
              ]}
            >
              👁️ Ver Ficha
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderPainelJogadores = () => (
    <ScrollView
      style={styles.playersScroll}
      contentContainerStyle={[
        styles.playersScrollContent,
        isDesktop && styles.playersScrollContentDesktop,
      ]}
    >
      <View style={styles.sectionTopBar}>
        <View>
          <Text style={styles.sectionTitle}>🛡️ Grupo na Mesa ({membrosJogadores.length})</Text>
          <Text style={styles.sectionSubtitle}>
            🟢 {membrosOnline} online agora • Atualização em tempo real
          </Text>
        </View>
      </View>

      {membrosJogadores.length === 0 ? (
        <View style={styles.emptyPartyCard}>
          <Text style={styles.emptyPartyTitle}>Aguardando jogadores entrarem na mesa</Text>
          <Text style={styles.emptyPartyDesc}>
            Envie o código de convite{' '}
            <Text style={styles.emptyPartyCode}>{mesaAtiva.codigoConvite}</Text> para seus
            jogadores entrarem pela aba "Mesas Online". Assim que vincularem suas fichas, todos os
            status de combate aparecerão aqui ao vivo.
          </Text>
          <TouchableOpacity
            style={styles.btnCopiarGrande}
            onPress={handleCopiarCodigo}
            activeOpacity={0.85}
          >
            <Text style={styles.btnCopiarGrandeText}>
              {codigoCopiado ? '✓ Código Copiado!' : `📋 Copiar Código (${mesaAtiva.codigoConvite})`}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={[styles.playersGrid, isDesktop && styles.playersGridDesktop]}>
          {membrosJogadores.map(renderCardJogador)}
        </View>
      )}

      {/* Seção: Monstros & NPCs Preparados na Sessão */}
      <View style={[styles.sectionTopBar, { marginTop: 20 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>
            🐉 Monstros da Sessão ({monstrosSessao.length})
          </Text>
          <Text style={styles.sectionSubtitle}>
            Prepare os monstros da aventura aqui e envie ao combate quando precisar
          </Text>
        </View>
        <View style={styles.sessaoMonstroHeaderBtns}>
          <TouchableOpacity
            style={styles.sessaoMonstroAddBtn}
            onPress={() => {
              setBuscaBestiarioSessao('');
              void carregarMonstrosCustomizados(usuarioAtual?.uid).then(setMonstrosCustomizados);
              setModalBestiarioSessaoVisivel(true);
            }}
          >
            <Text style={styles.sessaoMonstroAddBtnText}>+ Do Bestiário</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.sessaoMonstroAddBtn, styles.sessaoMonstroAddBtnPrimary]}
            onPress={() => setModalEditorMonstroSessaoVisivel(true)}
          >
            <Text style={styles.sessaoMonstroAddBtnPrimaryText}>+ Criar</Text>
          </TouchableOpacity>
        </View>
      </View>

      {monstrosSessao.length === 0 ? (
        <View style={styles.emptyPartyCard}>
          <Text style={styles.emptyPartyTitle}>Nenhum monstro preparado nesta sessão</Text>
          <Text style={styles.emptyPartyDesc}>
            Adicione criaturas do Bestiário ou crie monstros personalizados para tê-los à mão e
            enviá-los ao combate com 1 clique.
          </Text>
        </View>
      ) : (
        <View style={[styles.playersGrid, isDesktop && styles.playersGridDesktop]}>
          {monstrosSessao.map((monstro) => {
            const enviado = feedbackEnvioId === monstro.id;
            return (
              <View
                key={`sessao_monstro_${monstro.id}`}
                style={[styles.sessaoMonstroCard, isDesktop && styles.sessaoMonstroCardDesktop]}
              >
                <View style={styles.sessaoMonstroHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sessaoMonstroNome} numberOfLines={1}>
                      {monstro.nome}
                    </Text>
                    <Text style={styles.sessaoMonstroMeta} numberOfLines={1}>
                      ND {monstro.nd} • {monstro.dadosVida || monstro.tipo} • {monstro.tamanho}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.sessaoMonstroRemoveBtn}
                    onPress={() => void handleRemoverMonstroDaListaSessao(monstro.id)}
                  >
                    <Text style={styles.sessaoMonstroRemoveText}>✕</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.sessaoMonstroStats}>
                  <Text style={styles.sessaoMonstroStatText}>PV {monstro.pv}</Text>
                  <Text style={styles.sessaoMonstroStatText}>• CA {monstro.ca}</Text>
                  <Text style={styles.sessaoMonstroStatText}>
                    • Ini {monstro.iniciativa >= 0 ? `+${monstro.iniciativa}` : monstro.iniciativa}
                  </Text>
                </View>

                {monstro.ataquesCorpoACorpo.length > 0 && (
                  <Text style={styles.sessaoMonstroMeta} numberOfLines={1}>
                    ⚔️ {formatarAtaqueMonstro(monstro.ataquesCorpoACorpo[0])}
                  </Text>
                )}

                <View style={styles.sessaoMonstroActions}>
                  <TouchableOpacity
                    style={[styles.sessaoMonstroSendBtn, enviado && styles.sessaoMonstroSendBtnDone]}
                    onPress={() => void handleEnviarMonstroAoCombate(monstro, false)}
                  >
                    <Text style={styles.sessaoMonstroSendText}>
                      {enviado ? '✓ Enviado!' : '⚔️ Enviar ao Combate'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.sessaoMonstroGhostBtn}
                    onPress={() => void handleEnviarMonstroAoCombate(monstro, true)}
                  >
                    <Text style={styles.sessaoMonstroGhostText}>👻 Oculto</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );

  const painelMesaIntegrado = (
    <PainelMesa
      mesaAtiva={mesaAtiva}
      papelNaMesa="mestre"
      estadoConexao={estadoConexao}
      membrosAoVivo={membrosJogadores}
      rolagensAoVivo={rolagensAoVivo}
      usuarioAtual={usuarioAtual}
      ocultarCabecalho={true}
      preferenciaAnimacao={preferenciaAnimacao}
      onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
      somAtivo={somAtivo}
      onAlterarSomAtivo={onAlterarSomAtivo}
      onAnimarRolagemLocal={onAnimarRolagemLocal}
      onEnviarRolagem={onEnviarRolagem}
      onIniciarSessao={onIniciarSessao}
      onEncerrarSessao={onEncerrarSessao}
      onLimparLog={handleConfirmarLimparLog}
      onReconectar={onReconectar}
      onSairDaSessao={onSairDaSessao}
      onRecolher={isDesktop ? () => setPainelLateralRecolhido(true) : undefined}
      onRegistrarAtividade={onRegistrarAtividade}
      onInspecionarFichaMembro={handleVerFichaMembro}
      rolagensNaoLidas={rolagensNaoLidas}
      onVisualizarLog={onVisualizarLog}
      combateAoVivo={combateAoVivo}
      combatePrivadoMestre={combatePrivadoMestre}
      onSalvarCombate={onSalvarCombate}
      onSalvarCombatePrivado={onSalvarCombatePrivado}
      onAjustarPvJogador={async (uid, delta) => {
        const membro = membrosJogadores.find((m) => m.uid === uid);
        if (membro) {
          await handleAplicarDeltaRecurso(membro, 'pv', delta);
        }
      }}
    />
  );

  return (
    <View style={styles.container}>
      {/* Cabeçalho do Painel do Mestre */}
      <View style={[styles.header, isDesktop ? styles.headerDesktop : styles.headerMobile]}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerLeftGroup}>
            <TouchableOpacity
              style={styles.btnVoltarHome}
              onPress={onVoltarHome}
              activeOpacity={0.8}
            >
              <Text style={styles.btnVoltarHomeText}>← Home</Text>
            </TouchableOpacity>

            <View style={styles.headerTitleCol}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                👑 {mesaAtiva.nome}
              </Text>
              <View style={styles.headerStatusRow}>
                <View
                  style={[
                    styles.statusPill,
                    sessaoAoVivo ? styles.statusPillLive : styles.statusPillPaused,
                  ]}
                >
                  <Text style={styles.statusPillText}>
                    {sessaoAoVivo ? '🟢 Sessão Ao Vivo' : '⚪ Sessão Pausada'}
                  </Text>
                </View>

                <View style={styles.codePill}>
                  <Text style={styles.codePillText}>🔑 {mesaAtiva.codigoConvite}</Text>
                </View>

                <TouchableOpacity
                  style={styles.btnCopiarCodigo}
                  onPress={handleCopiarCodigo}
                  activeOpacity={0.8}
                >
                  <Text style={styles.btnCopiarCodigoText}>
                    {codigoCopiado ? '✓ Copiado' : 'Copiar Código'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.headerRightActions}>
            <TouchableOpacity
              style={[
                styles.btnStatusPrincipal,
                sessaoAoVivo ? styles.btnEncerrarSessao : styles.btnIniciarSessao,
              ]}
              onPress={handleAlternarStatusSessao}
              disabled={carregandoStatus}
              activeOpacity={0.85}
            >
              <Text style={styles.btnStatusPrincipalText}>
                {carregandoStatus
                  ? '...'
                  : sessaoAoVivo
                  ? '⏸️ Encerrar Sessão'
                  : '▶️ Iniciar Sessão'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.btnGerenciarHeader}
              onPress={abrirSeletorTema}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Alterar Tema (${temaMeta.nome})`}
            >
              <Text style={styles.btnGerenciarHeaderText}>🎨</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.btnGerenciarHeader}
              onPress={() => {
                onRegistrarAtividade();
                setModalGerenciarAberto(true);
              }}
              activeOpacity={0.8}
              accessibilityLabel="Gerenciar mesa"
            >
              <Text style={styles.btnGerenciarHeaderText}>⚙️</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.btnSairHeader}
              onPress={onSairDaSessao}
              activeOpacity={0.8}
            >
              <Text style={styles.btnSairHeaderText}>Sair</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Corpo Responsivo: Windows (Grade + PainelMesa Lateral) vs Celular (Alternador Jogadores | Dados & Log) */}
      {isDesktop ? (
        <View style={styles.desktopBody}>
          <View style={styles.desktopGridArea}>{renderPainelJogadores()}</View>

          {painelLateralRecolhido ? (
            <TouchableOpacity
              style={styles.expandSidebarStrip}
              onPress={() => setPainelLateralRecolhido(false)}
              activeOpacity={0.85}
              accessibilityLabel="Expandir Escudo do Mestre e Rolagens"
            >
              <Text style={styles.expandSidebarArrow}>«</Text>
              <Text style={styles.expandSidebarIcon}>🎲</Text>
              {rolagensNaoLidas > 0 && (
                <View style={styles.unreadBadgeSidebar}>
                  <Text style={styles.unreadBadgeText}>
                    {rolagensNaoLidas > 9 ? '9+' : rolagensNaoLidas}
                  </Text>
                </View>
              )}
              <Text style={styles.expandSidebarLabel}>Mesa</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.desktopRightPanel}>
              <View style={styles.rightPanelTopHeader}>
                <Text style={styles.rightPanelTopTitle}>🎲 Escudo do Mestre & Log</Text>
                <TouchableOpacity
                  style={styles.btnRecolherLateral}
                  onPress={() => setPainelLateralRecolhido(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.btnRecolherLateralText}>»</Text>
                </TouchableOpacity>
              </View>
              {painelMesaIntegrado}
            </View>
          )}
        </View>
      ) : (
        <View style={styles.mobileBody}>
          <View style={styles.mobileSwitchBar}>
            <TouchableOpacity
              style={[
                styles.mobileSwitchBtn,
                abaMobile === 'jogadores' && styles.mobileSwitchBtnActive,
              ]}
              onPress={() => {
                onRegistrarAtividade();
                setAbaMobile('jogadores');
              }}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.mobileSwitchText,
                  abaMobile === 'jogadores' && styles.mobileSwitchTextActive,
                ]}
                numberOfLines={1}
              >
                {membroInspecionado
                  ? `👥 Grupo (${membrosJogadores.length})`
                  : `👥 Jogadores (${membrosJogadores.length})`}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.mobileSwitchBtn,
                abaMobile === 'mesa' && styles.mobileSwitchBtnActive,
              ]}
              onPress={() => {
                onRegistrarAtividade();
                setAbaMobile('mesa');
              }}
              activeOpacity={0.8}
            >
              <View style={styles.mobileSwitchLabelRow}>
                <Text
                  style={[
                    styles.mobileSwitchText,
                    abaMobile === 'mesa' && styles.mobileSwitchTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {membroInspecionado
                    ? `🎲 Log (${rolagensAoVivo.length})`
                    : `🎲 Escudo & Log (${rolagensAoVivo.length})`}
                </Text>
                {abaMobile !== 'mesa' && rolagensNaoLidas > 0 && (
                  <View style={styles.unreadBadgeInline}>
                    <Text style={styles.unreadBadgeText}>
                      {rolagensNaoLidas > 9 ? '9+' : rolagensNaoLidas}
                    </Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>

            {membroInspecionado && (
              <View
                style={[
                  styles.mobileSwitchBtnFichaWrap,
                  abaMobile === 'ficha' && styles.mobileSwitchBtnActive,
                ]}
              >
                <TouchableOpacity
                  style={styles.mobileSwitchBtnFichaMain}
                  onPress={() => {
                    onRegistrarAtividade();
                    setAbaMobile('ficha');
                  }}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.mobileSwitchText,
                      abaMobile === 'ficha' && styles.mobileSwitchTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    👁️ {membroInspecionado.nomePersonagem}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.mobileSwitchBtnFichaClose}
                  onPress={handleFecharFichaInspecionada}
                  activeOpacity={0.75}
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
                  accessibilityLabel={`Fechar aba da ficha de ${membroInspecionado.nomePersonagem}`}
                >
                  <Text style={styles.mobileSwitchBtnFichaCloseText}>✕</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {abaMobile === 'jogadores' ? (
            renderPainelJogadores()
          ) : abaMobile === 'mesa' ? (
            painelMesaIntegrado
          ) : membroInspecionado ? (
            <View style={styles.mobileFichaEmbutidaWrap}>
              <InspecionarFichaConteudo
                membro={membroInspecionado}
                fichasLocais={fichasLocais}
                usuarioAtual={usuarioAtual}
                mesaAtiva={mesaAtiva}
                papelNaMesa="mestre"
                estadoConexao={estadoConexao}
                membrosAoVivo={membrosJogadores}
                rolagensAoVivo={rolagensAoVivo}
                entrouEmTimestampSessao={entrouEmTimestampSessao}
                rolagemLocalAnimacao={rolagemLocalAnimacao}
                preferenciaAnimacao={preferenciaAnimacao}
                onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
                somAtivo={somAtivo}
                onAlterarSomAtivo={onAlterarSomAtivo}
                onAnimarRolagemLocal={onAnimarRolagemLocal}
                onEnviarRolagemSessao={onEnviarRolagem}
                onIniciarSessao={onIniciarSessao}
                onEncerrarSessao={onEncerrarSessao}
                onLimparLogSessao={handleConfirmarLimparLog}
                onReconectarSessao={onReconectar}
                onSairDaSessao={onSairDaSessao}
                onRegistrarAtividadeSessao={onRegistrarAtividade}
                rolagensNaoLidas={rolagensNaoLidas}
                onVisualizarLog={onVisualizarLog}
                idsRolagensAnimadasRef={idsRolagensAnimadasRef}
                onBottomSheetMesaVisivelChange={onBottomSheetMesaVisivelChange}
                onExportarFicha={onExportarFicha}
                onFechar={handleFecharFichaInspecionada}
                modoEmbutido={true}
              />
            </View>
          ) : (
            renderPainelJogadores()
          )}
        </View>
      )}

      {/* Modal Reutilizável de Ajuste de Recursos (PV / PM / PE) */}
      <ModalAjusteRecursos
        alvo={
          membroAjusteRecurso
            ? {
                nome: membroAjusteRecurso.membro.nomePersonagem,
                pvAtual: membroAjusteRecurso.membro.pvAtual,
                pvMax: membroAjusteRecurso.membro.pvMax,
                pmAtual: membroAjusteRecurso.membro.pmAtual,
                pmMax: membroAjusteRecurso.membro.pmMax,
                peAtual: membroAjusteRecurso.membro.peAtual,
                peMax: membroAjusteRecurso.membro.peMax,
              }
            : null
        }
        recursoInicial={membroAjusteRecurso?.recursoInicial ?? 'pv'}
        aplicando={aplicandoPv}
        onAplicarDelta={(recurso, delta) => {
          if (!membroAjusteRecurso) return;
          return handleAplicarDeltaRecurso(membroAjusteRecurso.membro, recurso, delta);
        }}
        onFechar={() => setMembroAjusteRecurso(null)}
      />

      {/* Tooltip / Detalhe da Regra Oficial da Condição */}
      <ModalDetalheCondicao
        nomeCondicao={condicaoDetalhe?.nome ?? null}
        onFechar={() => setCondicaoDetalhe(null)}
        onEditarCondicoes={
          condicaoDetalhe && sessaoAoVivo
            ? () => setMembroCondicoes(condicaoDetalhe.membro)
            : undefined
        }
      />

      {/* Modal de Condições de Combate do Jogador (Mestre) */}
      <ModalCondicoes
        visivel={!!membroCondicoes}
        tituloPersonagem={membroCondicoes?.nomePersonagem}
        condicoesAtuais={membroCondicoes?.condicoes ?? []}
        salvando={salvandoCondicoes}
        onSalvar={handleSalvarCondicoesMembro}
        onFechar={() => setMembroCondicoes(null)}
      />

      {/* Modal de Gestão da Mesa direto do Painel do Mestre */}
      {usuarioAtual?.uid && (
        <ModalGerenciarMesa
          mesa={modalGerenciarAberto ? mesaAtiva : null}
          usuarioUid={usuarioAtual.uid}
          onFechar={() => setModalGerenciarAberto(false)}
          onMesaAtualizada={() => {
            // O listener em tempo real de `observarSessao` já atualiza mesaAtiva automaticamente
          }}
          onMesaRemovidaDaLista={() => {
            setModalGerenciarAberto(false);
            onSairDaSessao();
          }}
        />
      )}

      {/* Modal Selecionar Monstro do Bestiário para a Sessão */}
      <Modal
        visible={modalBestiarioSessaoVisivel}
        transparent
        animationType="fade"
        onRequestClose={() => setModalBestiarioSessaoVisivel(false)}
      >
        <View style={styles.sessaoModalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: '85%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>🐉 Adicionar Monstro à Sessão</Text>
            </View>
            <View style={styles.modalBody}>
              <TextInput
                style={styles.sessaoBuscaInput}
                value={buscaBestiarioSessao}
                onChangeText={setBuscaBestiarioSessao}
                placeholder="Buscar por nome, tipo ou ND..."
                placeholderTextColor={COLORS.placeholder}
              />
              <ScrollView style={{ maxHeight: 340 }}>
                {[
                  ...monstrosCustomizados.map((m) => ({ ...m, customizado: true })),
                  ...bestiarioOficial.map((m) => ({ ...m, customizado: false })),
                ]
                  .filter((m) => {
                    const t = buscaBestiarioSessao.trim().toLowerCase();
                    if (!t) return true;
                    return `${m.nome} ${m.tipo} nd ${m.nd}`.toLowerCase().includes(t);
                  })
                  .map((m) => (
                    <TouchableOpacity
                      key={`sess_pick_${m.customizado ? 'c' : 'o'}_${m.id}`}
                      style={styles.sessaoPickItem}
                      onPress={async () => {
                        await handleAdicionarMonstroNaListaSessao(m);
                        setModalBestiarioSessaoVisivel(false);
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sessaoMonstroNome}>{m.nome}</Text>
                        <Text style={styles.sessaoMonstroMeta}>
                          ND {m.nd} • PV {m.pv} • CA {m.ca} •{' '}
                          {m.customizado ? 'Meu Monstro' : m.livroFonte || 'Manual'}
                        </Text>
                      </View>
                      <Text style={styles.sessaoPickAdd}>+ Add</Text>
                    </TouchableOpacity>
                  ))}
              </ScrollView>
              <TouchableOpacity
                style={styles.sessaoMonstroAddBtn}
                onPress={() => setModalBestiarioSessaoVisivel(false)}
              >
                <Text style={[styles.sessaoMonstroAddBtnText, { textAlign: 'center' }]}>
                  Fechar
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ModalEditorMonstro
        visivel={modalEditorMonstroSessaoVisivel}
        onFechar={() => setModalEditorMonstroSessaoVisivel(false)}
        onSalvar={handleSalvarNovoMonstroSessao}
      />

      {/* Modal sob demanda de Inspeção de Ficha Completa no Desktop (no mobile, abre embutido na 3ª aba da Mesa) */}
      <ModalInspecionarFicha
        membro={isDesktop ? membroInspecionado : null}
        fichasLocais={fichasLocais}
        usuarioAtual={usuarioAtual}
        mesaAtiva={mesaAtiva}
        papelNaMesa="mestre"
        estadoConexao={estadoConexao}
        membrosAoVivo={membrosJogadores}
        rolagensAoVivo={rolagensAoVivo}
        entrouEmTimestampSessao={entrouEmTimestampSessao}
        rolagemLocalAnimacao={rolagemLocalAnimacao}
        preferenciaAnimacao={preferenciaAnimacao}
        onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
        somAtivo={somAtivo}
        onAlterarSomAtivo={onAlterarSomAtivo}
        onAnimarRolagemLocal={onAnimarRolagemLocal}
        onEnviarRolagemSessao={onEnviarRolagem}
        onIniciarSessao={onIniciarSessao}
        onEncerrarSessao={onEncerrarSessao}
        onLimparLogSessao={handleConfirmarLimparLog}
        onReconectarSessao={onReconectar}
        onSairDaSessao={onSairDaSessao}
        onRegistrarAtividadeSessao={onRegistrarAtividade}
        rolagensNaoLidas={rolagensNaoLidas}
        onVisualizarLog={onVisualizarLog}
        idsRolagensAnimadasRef={idsRolagensAnimadasRef}
        onBottomSheetMesaVisivelChange={onBottomSheetMesaVisivelChange}
        onExportarFicha={onExportarFicha}
        onFechar={handleFecharFichaInspecionada}
      />
    </View>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    backgroundColor: COLORS.primary,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.gold,
  },
  headerMobile: {
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  headerDesktop: {
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  headerLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 220,
  },
  btnVoltarHome: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  btnVoltarHomeText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12.5,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  statusPill: {
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
  },
  statusPillLive: {
    backgroundColor: 'rgba(46, 107, 62, 0.55)',
    borderColor: '#4ADE80',
  },
  statusPillPaused: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  statusPillText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: 'bold',
  },
  codePill: {
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  codePillText: {
    color: '#FFEAA7',
    fontSize: 11,
    fontWeight: 'bold',
  },
  btnCopiarCodigo: {
    backgroundColor: COLORS.gold,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  btnCopiarCodigoText: {
    color: '#1F1A17',
    fontSize: 11,
    fontWeight: 'bold',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  btnStatusPrincipal: {
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderWidth: 1,
  },
  btnIniciarSessao: {
    backgroundColor: COLORS.success,
    borderColor: '#4ADE80',
  },
  btnEncerrarSessao: {
    backgroundColor: '#B45309',
    borderColor: COLORS.gold,
  },
  btnStatusPrincipalText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 13,
  },
  btnSairHeader: {
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  btnSairHeaderText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12.5,
  },
  desktopBody: {
    flex: 1,
    flexDirection: 'row',
  },
  desktopGridArea: {
    flex: 1,
    minWidth: 0,
  },
  desktopRightPanel: {
    width: 370,
    maxWidth: '36%',
    minWidth: 320,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  rightPanelTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  rightPanelTopTitle: {
    color: '#FFEAA7',
    fontSize: 13,
    fontWeight: 'bold',
  },
  btnRecolherLateral: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRecolherLateralText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 14,
  },
  expandSidebarStrip: {
    width: 40,
    backgroundColor: COLORS.primaryDark,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  expandSidebarArrow: {
    color: COLORS.gold,
    fontSize: 16,
    fontWeight: 'bold',
  },
  expandSidebarIcon: {
    fontSize: 16,
  },
  expandSidebarLabel: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  mobileBody: {
    flex: 1,
  },
  mobileSwitchBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.primaryDark,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  mobileSwitchBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  mobileSwitchBtnActive: {
    borderBottomColor: COLORS.gold,
  },
  mobileSwitchText: {
    color: '#D6C7B2',
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  mobileSwitchTextActive: {
    color: COLORS.gold,
    fontWeight: 'bold',
  },
  mobileSwitchBtnFichaWrap: {
    flex: 1.15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    paddingLeft: 6,
    paddingRight: 4,
    gap: 2,
  },
  mobileSwitchBtnFichaMain: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
  },
  mobileSwitchBtnFichaClose: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileSwitchBtnFichaCloseText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  mobileFichaEmbutidaWrap: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  playersScroll: {
    flex: 1,
  },
  playersScrollContent: {
    padding: 12,
    paddingBottom: 28,
    gap: 12,
  },
  playersScrollContentDesktop: {
    padding: 18,
  },
  sectionTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  emptyPartyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  emptyPartyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.accentText,
    textAlign: 'center',
  },
  emptyPartyDesc: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyPartyCode: {
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  btnCopiarGrande: {
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 9,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 4,
  },
  btnCopiarGrandeText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 13.5,
  },
  playersGrid: {
    gap: 12,
  },
  playersGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  playerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 13,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  playerCardCol2: {
    width: '48.8%',
  },
  playerCardCol3: {
    width: '32%',
  },
  playerCardOffline: {
    opacity: 0.84,
  },
  playerCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  playerIdentityCol: {
    flex: 1,
    minWidth: 0,
  },
  playerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  onlineDot: {
    fontSize: 10,
  },
  playerCharName: {
    flex: 1,
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  playerSubName: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  caBadge: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignItems: 'center',
  },
  caBadgeLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  caBadgeValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  barsContainer: {
    gap: 6,
  },
  barBlock: {
    gap: 2,
  },
  barHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  barTitlePv: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.danger,
  },
  barTitlePm: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.infoText,
  },
  barTitlePe: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: '#B45309',
  },
  barNumbers: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.surfaceVariant,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  defensesGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  defenseBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 7,
    paddingVertical: 5,
    alignItems: 'center',
  },
  defenseLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  defenseVal: {
    fontSize: 13.5,
    fontWeight: 'bold',
    color: COLORS.accentDarkText,
    marginTop: 1,
  },
  condicoesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  condicaoTag: {
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  condicaoTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  cardFooterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceVariant,
    paddingTop: 9,
  },
  pvQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  pvQuickCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 7,
    borderWidth: 1,
    borderColor: COLORS.danger,
    backgroundColor: 'rgba(179, 38, 30, 0.08)',
    overflow: 'hidden',
  },
  pmQuickCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#2563EB',
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    overflow: 'hidden',
  },
  btnRecursoStepPv: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRecursoStepPvText: {
    color: COLORS.danger,
    fontWeight: 'bold',
    fontSize: 13,
  },
  btnRecursoCenterPv: {
    backgroundColor: COLORS.danger,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRecursoStepPm: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRecursoStepPmText: {
    color: COLORS.infoText,
    fontWeight: 'bold',
    fontSize: 13,
  },
  btnRecursoCenterPm: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRecursoCenterText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 11.5,
  },
  btnVerFicha: {
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 7,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  btnVerFichaSecundario: {
    backgroundColor: COLORS.surfaceVariant,
    borderColor: COLORS.border,
  },
  btnVerFichaText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12,
  },
  btnVerFichaSecundarioText: {
    color: COLORS.accentText,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.background,
    borderRadius: 12,
    maxWidth: 430,
    width: '100%',
    borderWidth: 2,
    borderColor: COLORS.gold,
    overflow: 'hidden',
  },
  modalHeader: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  modalTitle: {
    color: COLORS.white,
    fontSize: 15.5,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  modalBody: {
    padding: 16,
    gap: 12,
  },
  modalPvResumo: {
    fontSize: 14,
    color: COLORS.text,
    textAlign: 'center',
  },
  modalPvDestaque: {
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  presetsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  presetChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  presetChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.gold,
  },
  presetChipText: {
    fontWeight: 'bold',
    fontSize: 13,
    color: COLORS.text,
  },
  presetChipTextActive: {
    color: COLORS.white,
  },
  modalPvInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    height: 42,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  modalPvActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  btnAplicarDano: {
    flex: 1,
    backgroundColor: COLORS.danger,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  btnAplicarDanoText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12.5,
  },
  btnAplicarCura: {
    flex: 1,
    backgroundColor: COLORS.success,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  btnAplicarCuraText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 12.5,
  },
  btnModalCancelar: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  btnModalCancelarText: {
    color: COLORS.textSecondary,
    fontWeight: 'bold',
    fontSize: 13,
  },
  modalInfoText: {
    fontSize: 14,
    color: COLORS.text,
    lineHeight: 20,
    textAlign: 'center',
  },
  modalInfoHint: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 18,
    textAlign: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 10,
  },
  btnEntendi: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
  },
  btnEntendiText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 14,
  },
  modalFichaSafeArea: {
    flex: 1,
    backgroundColor: COLORS.primaryDark,
  },
  btnCondicoesMestre: {
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: '#D97706',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCondicoesMestreText: {
    color: COLORS.warningTextStrong,
    fontSize: 12,
    fontWeight: 'bold',
  },
  btnGerenciarHeader: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 7,
  },
  btnGerenciarHeaderText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: 'bold',
  },
  mobileSwitchLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  unreadBadgeSidebar: {
    backgroundColor: COLORS.danger,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeInline: {
    backgroundColor: COLORS.danger,
    borderRadius: 9,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  sessaoMonstroHeaderBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  sessaoMonstroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 6,
  },
  sessaoMonstroCardDesktop: {
    width: '48.5%',
  },
  sessaoMonstroHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  sessaoMonstroNome: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  sessaoMonstroMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  sessaoModalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  sessaoMonstroAddBtn: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sessaoMonstroAddBtnText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: 'bold',
  },
  sessaoMonstroAddBtnPrimary: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  sessaoMonstroAddBtnPrimaryText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  sessaoMonstroRemoveBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: COLORS.dangerBg,
  },
  sessaoMonstroRemoveText: {
    color: COLORS.dangerText,
    fontSize: 12,
    fontWeight: 'bold',
  },
  sessaoMonstroStats: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  sessaoMonstroStatText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  sessaoMonstroActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  sessaoMonstroSendBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  sessaoMonstroSendBtnDone: {
    backgroundColor: COLORS.success,
  },
  sessaoMonstroSendText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  sessaoMonstroGhostBtn: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  sessaoMonstroGhostText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: 'bold',
  },
  sessaoBuscaInput: {
    backgroundColor: COLORS.inputBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: COLORS.text,
    fontSize: 14,
  },
  sessaoPickItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
    marginBottom: 8,
  },
  sessaoPickAdd: {
    color: COLORS.accentText,
    fontSize: 12,
    fontWeight: 'bold',
  },
});
