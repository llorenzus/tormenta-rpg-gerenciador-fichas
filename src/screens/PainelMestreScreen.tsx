import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View,
} from 'react-native';
import { User } from 'firebase/auth';
import { PainelMesa } from '../components/PainelMesa';
import { ModalCondicoes } from '../components/ModalCondicoes';
import { FichaPersonagem, formatarModificador } from '../models/ficha';
import {
  MesaCampanha,
  MembroSessao,
  RolagemSessao,
  ehMembroOnlineEfetivo,
} from '../models/sessao';
import { EstadoConexaoSessao } from '../services/sessaoAtivaManager';
import {
  NovaRolagemSessaoInput,
  atualizarResumoMembroSessao,
} from '../services/sessionService';
import { COLORS } from '../theme/colors';
import { copiarOuCompartilharCodigoMesa } from '../utils/copiarCodigoMesa';
import {
  PreferenciaAnimacaoDados,
  SolicitacaoRolagemRapida,
} from '../utils/animacaoDadosUtils';
import { FichaDetalheScreen } from './FichaDetalheScreen';

export interface PainelMestreScreenProps {
  mesaAtiva: MesaCampanha;
  estadoConexao: EstadoConexaoSessao;
  membrosAoVivo: MembroSessao[];
  rolagensAoVivo: RolagemSessao[];
  usuarioAtual: User | null;
  fichasCompartilhadas: FichaPersonagem[];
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
  idsRolagensAnimadasRef?: React.MutableRefObject<Set<string>>;
  onBottomSheetMesaVisivelChange?: (visivel: boolean) => void;
}

function calcularPorcentagem(atual: number, maximo: number): number {
  if (!Number.isFinite(maximo) || maximo <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((atual / maximo) * 100)));
}

function obterCorBarraPv(atual: number, maximo: number): string {
  const pct = calcularPorcentagem(atual, maximo);
  if (atual <= 0) return '#7F1D1D';
  if (pct <= 25) return COLORS.danger;
  if (pct <= 55) return '#D97706';
  return COLORS.success;
}

export const PainelMestreScreen: React.FC<PainelMestreScreenProps> = ({
  mesaAtiva,
  estadoConexao,
  membrosAoVivo,
  rolagensAoVivo,
  usuarioAtual,
  fichasCompartilhadas,
  fichasLocais = [],
  preferenciaAnimacao,
  onAlterarPreferenciaAnimacao,
  somAtivo = true,
  onAlterarSomAtivo,
  onAnimarRolagemLocal,
  onRolarRapido,
  onEnviarRolagem,
  onIniciarSessao,
  onEncerrarSessao,
  onLimparLog,
  onReconectar,
  onExportarFicha,
  onVoltarHome,
  onSairDaSessao,
  onRegistrarAtividade,
  idsRolagensAnimadasRef,
  onBottomSheetMesaVisivelChange,
}) => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const colunasGrid = width >= 1380 ? 3 : width >= 900 ? 2 : 1;

  const [abaMobile, setAbaMobile] = useState<'jogadores' | 'mesa'>('jogadores');
  const [painelLateralRecolhido, setPainelLateralRecolhido] = useState(false);
  const [codigoCopiado, setCodigoCopiado] = useState(false);
  const [carregandoStatus, setCarregandoStatus] = useState(false);

  // Modal de visualização da ficha completa do jogador (modo somente leitura)
  const [fichaInspecionadaId, setFichaInspecionadaId] = useState<string | null>(null);
  const [membroSemFichaCompartilhada, setMembroSemFichaCompartilhada] =
    useState<MembroSessao | null>(null);

  // Modal de confirmação rápida para Dano / Cura no PV de um jogador
  const [membroAjustePv, setMembroAjustePv] = useState<MembroSessao | null>(null);
  const [deltaPvInput, setDeltaPvInput] = useState<string>('5');
  const [aplicandoPv, setAplicandoPv] = useState(false);

  // Modal de gestão de condições de combate de um jogador
  const [membroCondicoes, setMembroCondicoes] = useState<MembroSessao | null>(null);
  const [salvandoCondicoes, setSalvandoCondicoes] = useState(false);

  const sessaoAoVivo = mesaAtiva.status === 'ao_vivo' && estadoConexao === 'conectado';
  const membrosOnline = membrosAoVivo.filter((m) => ehMembroOnlineEfetivo(m)).length;

  // Mantém a ficha inspecionada sincronizada ao vivo via coleção unificada `characters`
  const fichaInspecionada = useMemo(() => {
    if (!fichaInspecionadaId) return null;
    const compartilhada = fichasCompartilhadas.find((f) => f.id === fichaInspecionadaId);
    if (compartilhada) return compartilhada;
    return fichasLocais.find((f) => f.id === fichaInspecionadaId) ?? null;
  }, [fichaInspecionadaId, fichasCompartilhadas, fichasLocais]);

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
      Alert.alert(
        'Erro ao Alterar Sessão',
        err?.message || 'Não foi possível atualizar o status da sessão.'
      );
    } finally {
      setCarregandoStatus(false);
    }
  };

  const handleVerFichaMembro = (membro: MembroSessao) => {
    onRegistrarAtividade();
    if (!membro.characterId) {
      setMembroSemFichaCompartilhada(membro);
      return;
    }

    const encontrada =
      fichasCompartilhadas.find((f) => f.id === membro.characterId) ||
      fichasLocais.find((f) => f.id === membro.characterId);

    if (encontrada) {
      setFichaInspecionadaId(encontrada.id);
    } else {
      setMembroSemFichaCompartilhada(membro);
    }
  };

  const handleAbrirAjustePv = (membro: MembroSessao, valorInicial = 5) => {
    onRegistrarAtividade();
    setMembroAjustePv(membro);
    setDeltaPvInput(String(Math.abs(valorInicial)));
  };

  const handleAplicarDeltaPv = async (membro: MembroSessao, delta: number) => {
    if (!Number.isFinite(delta) || delta === 0 || aplicandoPv) return;
    onRegistrarAtividade();
    setAplicandoPv(true);
    try {
      const agora = Date.now();
      const deltaInt = Math.trunc(delta);
      const novoPv = Math.max(-999, Math.min(membro.pvMax + 999, membro.pvAtual + deltaInt));
      await atualizarResumoMembroSessao(mesaAtiva.id, membro.uid, {
        ...membro,
        pvAtual: novoPv,
        atualizadoEm: agora,
        ajusteMestre: {
          id: `mestre-pv-${agora}-${Math.random().toString(36).slice(2, 7)}`,
          tipo: 'pv',
          deltaPv: deltaInt,
          pvAtual: novoPv,
          criadoEm: agora,
        },
      });
      setMembroAjustePv(null);
    } catch (err: any) {
      Alert.alert(
        'Erro ao Atualizar PV',
        err?.message || 'Não foi possível ajustar o PV deste personagem.'
      );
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
      Alert.alert(
        'Erro ao Atualizar Condições',
        err?.message || 'Não foi possível atualizar as condições deste personagem.'
      );
    } finally {
      setSalvandoCondicoes(false);
    }
  };

  const handleConfirmarModalPv = async (sinal: 1 | -1) => {
    if (!membroAjustePv) return;
    const valor = Math.abs(Number.parseInt(deltaPvInput, 10) || 0);
    if (valor <= 0) {
      Alert.alert('Valor Inválido', 'Informe um número maior que zero.');
      return;
    }
    await handleAplicarDeltaPv(membroAjustePv, sinal * valor);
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
    const possuiFichaDisponivel = Boolean(
      membro.characterId &&
        (fichasCompartilhadas.some((f) => f.id === membro.characterId) ||
          fichasLocais.some((f) => f.id === membro.characterId))
    );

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
          {/* PV */}
          <View style={styles.barBlock}>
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
                    backgroundColor: obterCorBarraPv(membro.pvAtual, membro.pvMax),
                  },
                ]}
              />
            </View>
          </View>

          {/* PM */}
          <View style={styles.barBlock}>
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
          </View>

          {/* PE */}
          <View style={styles.barBlock}>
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
          </View>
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

        {/* Condições / Buffs ativos */}
        {membro.condicoes.length > 0 && (
          <TouchableOpacity
            style={styles.condicoesWrap}
            onPress={() => {
              if (!sessaoAoVivo) return;
              onRegistrarAtividade();
              setMembroCondicoes(membro);
            }}
            disabled={!sessaoAoVivo}
            activeOpacity={0.8}
          >
            {membro.condicoes.map((cond) => (
              <View key={`${membro.uid}-${cond}`} style={styles.condicaoTag}>
                <Text style={styles.condicaoTagText}>⚠️ {cond}</Text>
              </View>
            ))}
          </TouchableOpacity>
        )}

        {/* Ações do Mestre: Dano/Cura Rápida no PV + Condições + Ver Ficha */}
        <View style={styles.cardFooterRow}>
          <View style={styles.pvQuickRow}>
            <TouchableOpacity
              style={styles.btnPvMinus}
              onPress={() => handleAplicarDeltaPv(membro, -1)}
              disabled={aplicandoPv || !sessaoAoVivo}
              activeOpacity={0.8}
              accessibilityLabel={`Aplicar 1 de dano em ${membro.nomePersonagem}`}
            >
              <Text style={styles.btnPvMinusText}>−1</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.btnPvAjuste}
              onPress={() => handleAbrirAjustePv(membro, 5)}
              disabled={aplicandoPv || !sessaoAoVivo}
              activeOpacity={0.8}
              accessibilityLabel={`Aplicar dano ou cura em ${membro.nomePersonagem}`}
            >
              <Text style={styles.btnPvAjusteText}>± PV</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.btnPvPlus}
              onPress={() => handleAplicarDeltaPv(membro, 1)}
              disabled={aplicandoPv || !sessaoAoVivo}
              activeOpacity={0.8}
              accessibilityLabel={`Curar 1 PV em ${membro.nomePersonagem}`}
            >
              <Text style={styles.btnPvPlusText}>+1</Text>
            </TouchableOpacity>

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
          <Text style={styles.sectionTitle}>🛡️ Grupo na Mesa ({membrosAoVivo.length})</Text>
          <Text style={styles.sectionSubtitle}>
            🟢 {membrosOnline} online agora • Atualização em tempo real
          </Text>
        </View>
      </View>

      {membrosAoVivo.length === 0 ? (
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
          {membrosAoVivo.map(renderCardJogador)}
        </View>
      )}
    </ScrollView>
  );

  const painelMesaIntegrado = (
    <PainelMesa
      mesaAtiva={mesaAtiva}
      papelNaMesa="mestre"
      estadoConexao={estadoConexao}
      membrosAoVivo={membrosAoVivo}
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
              >
                👥 Jogadores ({membrosAoVivo.length})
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
              <Text
                style={[
                  styles.mobileSwitchText,
                  abaMobile === 'mesa' && styles.mobileSwitchTextActive,
                ]}
              >
                🎲 Escudo & Log ({rolagensAoVivo.length})
              </Text>
            </TouchableOpacity>
          </View>

          {abaMobile === 'jogadores' ? renderPainelJogadores() : painelMesaIntegrado}
        </View>
      )}

      {/* Modal de Ajuste Rápido de Dano / Cura no PV do Jogador */}
      <Modal
        visible={!!membroAjustePv}
        transparent
        animationType="fade"
        onRequestClose={() => setMembroAjustePv(null)}
      >
        <TouchableWithoutFeedback onPress={() => setMembroAjustePv(null)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalCard}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>
                    ❤️ Ajustar PV — {membroAjustePv?.nomePersonagem}
                  </Text>
                </View>
                <View style={styles.modalBody}>
                  <Text style={styles.modalPvResumo}>
                    PV Atual:{' '}
                    <Text style={styles.modalPvDestaque}>
                      {membroAjustePv?.pvAtual} / {membroAjustePv?.pvMax}
                    </Text>
                  </Text>

                  <View style={styles.presetsRow}>
                    {[1, 5, 10, 15, 20].map((val) => (
                      <TouchableOpacity
                        key={val}
                        style={[
                          styles.presetChip,
                          deltaPvInput === String(val) && styles.presetChipActive,
                        ]}
                        onPress={() => setDeltaPvInput(String(val))}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            deltaPvInput === String(val) && styles.presetChipTextActive,
                          ]}
                        >
                          {val}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <TextInput
                    style={styles.modalPvInput}
                    value={deltaPvInput}
                    onChangeText={(txt) => setDeltaPvInput(txt.replace(/[^0-9]/g, ''))}
                    keyboardType="numeric"
                    placeholder="Quantidade de PV"
                    placeholderTextColor={COLORS.textSecondary}
                  />

                  <View style={styles.modalPvActionsRow}>
                    <TouchableOpacity
                      style={styles.btnAplicarDano}
                      onPress={() => handleConfirmarModalPv(-1)}
                      disabled={aplicandoPv}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.btnAplicarDanoText}>
                        ⚔️ Aplicar Dano (−{deltaPvInput || '0'})
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.btnAplicarCura}
                      onPress={() => handleConfirmarModalPv(1)}
                      disabled={aplicandoPv}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.btnAplicarCuraText}>
                        💚 Aplicar Cura (+{deltaPvInput || '0'})
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.btnModalCancelar}
                    onPress={() => setMembroAjustePv(null)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.btnModalCancelarText}>Cancelar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Modal de Aviso quando o jogador ainda não compartilhou a ficha via shared_characters */}
      <Modal
        visible={!!membroSemFichaCompartilhada}
        transparent
        animationType="fade"
        onRequestClose={() => setMembroSemFichaCompartilhada(null)}
      >
        <TouchableWithoutFeedback onPress={() => setMembroSemFichaCompartilhada(null)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalCard}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>👁️ Ficha Completa Não Compartilhada</Text>
                </View>
                <View style={styles.modalBody}>
                  <Text style={styles.modalInfoText}>
                    A ficha completa de{' '}
                    <Text style={styles.modalPvDestaque}>
                      {membroSemFichaCompartilhada?.nomePersonagem}
                    </Text>{' '}
                    ainda não foi compartilhada com sua conta de Mestre.
                  </Text>
                  <Text style={styles.modalInfoHint}>
                    💡 Peça ao jogador ({membroSemFichaCompartilhada?.jogadorNome}) para abrir a
                    ficha, tocar em "👥 Compartilhar" e adicionar seu usuário (
                    {usuarioAtual?.displayName || usuarioAtual?.email || 'Mestre'}). Enquanto isso,
                    PV, PM, PE, CA, Resistências e Percepção continuam sincronizando ao vivo aqui no
                    card!
                  </Text>
                  <TouchableOpacity
                    style={styles.btnEntendi}
                    onPress={() => setMembroSemFichaCompartilhada(null)}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.btnEntendiText}>Entendi</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Modal de Condições de Combate do Jogador (Mestre) */}
      <ModalCondicoes
        visivel={!!membroCondicoes}
        tituloPersonagem={membroCondicoes?.nomePersonagem}
        condicoesAtuais={membroCondicoes?.condicoes ?? []}
        salvando={salvandoCondicoes}
        onSalvar={handleSalvarCondicoesMembro}
        onFechar={() => setMembroCondicoes(null)}
      />

      {/* Modal de Inspeção de Ficha Completa em Modo Somente Leitura (sem desconectar o Mestre) */}
      <Modal
        visible={!!fichaInspecionada}
        animationType="slide"
        onRequestClose={() => setFichaInspecionadaId(null)}
      >
        <SafeAreaView style={styles.modalFichaSafeArea}>
          {fichaInspecionada && (
            <FichaDetalheScreen
              ficha={fichaInspecionada}
              somenteLeitura={true}
              usuarioAtual={usuarioAtual}
              mesaAtiva={mesaAtiva}
              papelNaMesa="mestre"
              estadoConexaoSessao={estadoConexao}
              membrosAoVivo={membrosAoVivo}
              rolagensAoVivo={rolagensAoVivo}
              preferenciaAnimacao={preferenciaAnimacao}
              onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
              somAtivo={somAtivo}
              onAlterarSomAtivo={onAlterarSomAtivo}
              onAnimarRolagemLocal={onAnimarRolagemLocal}
              onRolarRapido={onRolarRapido}
              onEnviarRolagemSessao={onEnviarRolagem}
              onIniciarSessao={onIniciarSessao}
              onEncerrarSessao={onEncerrarSessao}
              onLimparLogSessao={handleConfirmarLimparLog}
              onReconectarSessao={onReconectar}
              onSairDaSessao={() => {
                setFichaInspecionadaId(null);
                onSairDaSessao();
              }}
              onRegistrarAtividadeSessao={onRegistrarAtividade}
              idsRolagensAnimadasRef={idsRolagensAnimadasRef}
              onBottomSheetMesaVisivelChange={onBottomSheetMesaVisivelChange}
              onChange={() => {}}
              onSalvarManual={() => true}
              onExportar={() => onExportarFicha(fichaInspecionada)}
              onVoltar={() => setFichaInspecionadaId(null)}
            />
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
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
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  mobileSwitchBtnActive: {
    borderBottomColor: COLORS.gold,
  },
  mobileSwitchText: {
    color: '#D6C7B2',
    fontSize: 13,
    fontWeight: '600',
  },
  mobileSwitchTextActive: {
    color: COLORS.gold,
    fontWeight: 'bold',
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
    color: COLORS.primary,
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
    color: COLORS.primary,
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
    color: COLORS.primary,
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
    color: COLORS.primary,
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
    color: COLORS.primary,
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
    color: '#1D4ED8',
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
    color: COLORS.primaryDark,
    marginTop: 1,
  },
  condicoesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  condicaoTag: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  condicaoTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78350F',
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceVariant,
    paddingTop: 9,
  },
  pvQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  btnPvMinus: {
    backgroundColor: 'rgba(179, 38, 30, 0.12)',
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  btnPvMinusText: {
    color: COLORS.danger,
    fontWeight: 'bold',
    fontSize: 12,
  },
  btnPvAjuste: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  btnPvAjusteText: {
    color: COLORS.primary,
    fontWeight: 'bold',
    fontSize: 12,
  },
  btnPvPlus: {
    backgroundColor: 'rgba(46, 107, 62, 0.12)',
    borderWidth: 1,
    borderColor: COLORS.success,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  btnPvPlusText: {
    color: COLORS.success,
    fontWeight: 'bold',
    fontSize: 12,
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
    color: COLORS.primary,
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
    color: COLORS.primary,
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
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#D97706',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCondicoesMestreText: {
    color: '#92400E',
    fontSize: 12,
    fontWeight: 'bold',
  },
});
