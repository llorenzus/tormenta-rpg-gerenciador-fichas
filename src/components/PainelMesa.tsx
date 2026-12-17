import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { User } from 'firebase/auth';
import { FichaPersonagem, formatarModificador, obterCondicoesFicha } from '../models/ficha';
import {
  MesaCampanha,
  MembroSessao,
  RolagemSessao,
  VisibilidadeFichaSessao,
  ehMembroOnlineEfetivo,
  normalizarVisibilidadeFicha,
  podeVerFichaDoMembro,
} from '../models/sessao';
import { EstadoConexaoSessao, PapelNaMesa } from '../services/sessaoAtivaManager';
import { NovaRolagemSessaoInput } from '../services/sessionService';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import { copiarOuCompartilharCodigoMesa } from '../utils/copiarCodigoMesa';
import { ModalCondicoes } from './ModalCondicoes';
import { ModalDetalheCondicao } from './ModalDetalheCondicao';
import { ModalVisibilidadeFicha } from './ModalVisibilidadeFicha';
import { AbaBatalhaMesa } from './AbaBatalhaMesa';
import {
  ESTADO_COMBATE_INICIAL,
  ESTADO_COMBATE_PRIVADO_INICIAL,
  EstadoCombatePrivadoMestre,
  EstadoCombateSessao,
} from '../models/combate';
import {
  MAX_DADOS_POR_ROLAGEM,
  ResultadoRolagem,
  montarFormulaDaBandeja,
  rolarFormula,
} from '../utils/diceRoller';
import {
  OPCOES_PREFERENCIA_ANIMACAO,
  PreferenciaAnimacaoDados,
} from '../utils/animacaoDadosUtils';

export type AbaPainelMesa = 'rolar' | 'log' | 'grupo' | 'batalha';

export const DADOS_BANDEJA = [4, 6, 8, 10, 12, 20, 100] as const;

export interface PainelMesaProps {
  mesaAtiva: MesaCampanha;
  papelNaMesa: PapelNaMesa;
  estadoConexao: EstadoConexaoSessao;
  membrosAoVivo: MembroSessao[];
  rolagensAoVivo: RolagemSessao[];
  usuarioAtual?: User | null;
  fichaAtual?: FichaPersonagem | null;
  abaInicial?: AbaPainelMesa;
  modoCompacto?: boolean;
  ocultarCabecalho?: boolean;
  preferenciaAnimacao?: PreferenciaAnimacaoDados;
  onAlterarPreferenciaAnimacao?: (pref: PreferenciaAnimacaoDados) => void;
  somAtivo?: boolean;
  onAlterarSomAtivo?: (ativo: boolean) => void;
  onAnimarRolagemLocal?: (rolagem: RolagemSessao) => void;
  onEnviarRolagem: (rolagem: NovaRolagemSessaoInput) => Promise<RolagemSessao | null>;
  onIniciarSessao?: () => Promise<void> | void;
  onEncerrarSessao?: () => Promise<void> | void;
  onLimparLog?: () => Promise<void> | void;
  onReconectar?: () => Promise<void> | void;
  onSairDaSessao?: () => void;
  onRecolher?: () => void;
  onRegistrarAtividade?: () => void;
  onAtualizarCondicoes?: (novasCondicoes: string[]) => void;
  onAlterarVisibilidadeFicha?: (
    visibilidade: VisibilidadeFichaSessao,
    autorizadosUids: string[]
  ) => Promise<void> | void;
  onInspecionarFichaMembro?: (membro: MembroSessao) => void;
  fichasDisponiveis?: FichaPersonagem[];
  onTrocarFichaNaSessao?: (novaFicha: FichaPersonagem) => Promise<void> | void;
  rolagensNaoLidas?: number;
  onVisualizarLog?: () => void;
  combateAoVivo?: EstadoCombateSessao;
  combatePrivadoMestre?: EstadoCombatePrivadoMestre;
  onSalvarCombate?: (estado: EstadoCombateSessao) => Promise<void> | void;
  onSalvarCombatePrivado?: (privado: EstadoCombatePrivadoMestre) => Promise<void> | void;
  onAjustarPvJogador?: (uid: string, delta: number) => Promise<void> | void;
}

function formatarHoraCurta(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
  const data = new Date(timestamp);
  const hh = String(data.getHours()).padStart(2, '0');
  const mm = String(data.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function calcularPorcentagemBarra(atual: number, maximo: number): number {
  if (!Number.isFinite(maximo) || maximo <= 0) return 0;
  const pct = (atual / maximo) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

function corBarraPv(atual: number, maximo: number, colors: ThemeColors): string {
  const pct = calcularPorcentagemBarra(atual, maximo);
  if (atual <= 0) return '#7F1D1D';
  if (pct <= 25) return colors.danger;
  if (pct <= 55) return '#D97706';
  return colors.success;
}

export const PainelMesa: React.FC<PainelMesaProps> = ({
  mesaAtiva,
  papelNaMesa,
  estadoConexao,
  membrosAoVivo,
  rolagensAoVivo,
  usuarioAtual,
  fichaAtual,
  abaInicial = 'rolar',
  modoCompacto = false,
  ocultarCabecalho = false,
  preferenciaAnimacao = 'todas',
  onAlterarPreferenciaAnimacao,
  somAtivo = true,
  onAlterarSomAtivo,
  onAnimarRolagemLocal,
  onEnviarRolagem,
  onIniciarSessao,
  onEncerrarSessao,
  onLimparLog,
  onReconectar,
  onSairDaSessao,
  onRecolher,
  onRegistrarAtividade,
  onAtualizarCondicoes,
  onAlterarVisibilidadeFicha,
  onInspecionarFichaMembro,
  fichasDisponiveis = [],
  onTrocarFichaNaSessao,
  rolagensNaoLidas = 0,
  onVisualizarLog,
  combateAoVivo = ESTADO_COMBATE_INICIAL,
  combatePrivadoMestre = ESTADO_COMBATE_PRIVADO_INICIAL,
  onSalvarCombate,
  onSalvarCombatePrivado,
  onAjustarPvJogador,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [abaAtiva, setAbaAtiva] = useState<AbaPainelMesa>(abaInicial);
  useEffect(() => {
    setAbaAtiva(abaInicial);
  }, [abaInicial]);
  const [bandeja, setBandeja] = useState<Record<number, number>>({});
  const [modificador, setModificador] = useState<number>(0);
  const [formulaLivre, setFormulaLivre] = useState<string>('');
  const [origemRolagem, setOrigemRolagem] = useState<string>('');
  const [rolagemSecreta, setRolagemSecreta] = useState<boolean>(false);
  const [enviandoRolagem, setEnviandoRolagem] = useState<boolean>(false);
  const [erroRolagem, setErroRolagem] = useState<string | null>(null);
  const [ultimoResultadoLocal, setUltimoResultadoLocal] = useState<ResultadoRolagem | null>(null);
  const [codigoCopiado, setCodigoCopiado] = useState<boolean>(false);
  const [acaoMestreCarregando, setAcaoMestreCarregando] = useState<boolean>(false);
  const [modalCondicoesAberto, setModalCondicoesAberto] = useState<boolean>(false);
  const [modalVisibilidadeAberto, setModalVisibilidadeAberto] = useState<boolean>(false);
  const [salvandoVisibilidade, setSalvandoVisibilidade] = useState<boolean>(false);
  const [modalTrocarFichaAberto, setModalTrocarFichaAberto] = useState<boolean>(false);
  const [trocandoFicha, setTrocandoFicha] = useState<boolean>(false);
  const [condicaoDetalhe, setCondicaoDetalhe] = useState<{
    nome: string;
    podeEditar: boolean;
  } | null>(null);

  const ultimoTimestampRolagem = useMemo(
    () => rolagensAoVivo.reduce((max, r) => Math.max(max, Number(r.criadoEm) || 0), 0),
    [rolagensAoVivo]
  );

  useEffect(() => {
    if (abaAtiva === 'log') {
      onVisualizarLog?.();
    }
  }, [abaAtiva, ultimoTimestampRolagem, onVisualizarLog]);

  const totalDadosBandeja = useMemo(
    () => Object.values(bandeja).reduce((acc, qtd) => acc + (qtd || 0), 0),
    [bandeja]
  );

  const formulaBandeja = useMemo(
    () => montarFormulaDaBandeja(bandeja, modificador),
    [bandeja, modificador]
  );

  const formulaEfetiva = formulaLivre.trim() || formulaBandeja;
  const estaConectado = estadoConexao === 'conectado';

  const handleTrocarAba = (novaAba: AbaPainelMesa) => {
    setAbaAtiva(novaAba);
    onRegistrarAtividade?.();
  };

  const handleAdicionarDado = (lados: number) => {
    onRegistrarAtividade?.();
    setErroRolagem(null);
    if (totalDadosBandeja >= MAX_DADOS_POR_ROLAGEM) {
      setErroRolagem(`Limite de ${MAX_DADOS_POR_ROLAGEM} dados por rolagem atingido.`);
      return;
    }
    if (formulaLivre.trim()) {
      setFormulaLivre('');
    }
    setBandeja((anterior) => ({
      ...anterior,
      [lados]: (anterior[lados] || 0) + 1,
    }));
  };

  const handleRemoverUmDado = (lados: number) => {
    onRegistrarAtividade?.();
    setErroRolagem(null);
    setBandeja((anterior) => {
      const atual = anterior[lados] || 0;
      if (atual <= 1) {
        const copia = { ...anterior };
        delete copia[lados];
        return copia;
      }
      return { ...anterior, [lados]: atual - 1 };
    });
  };

  const handleAjustarModificador = (delta: number) => {
    onRegistrarAtividade?.();
    setErroRolagem(null);
    if (formulaLivre.trim()) {
      setFormulaLivre('');
    }
    setModificador((atual) => Math.max(-99, Math.min(99, atual + delta)));
  };

  const handleLimparBandeja = () => {
    onRegistrarAtividade?.();
    setBandeja({});
    setModificador(0);
    setFormulaLivre('');
    setOrigemRolagem('');
    setErroRolagem(null);
  };

  const handleCopiarCodigo = async () => {
    onRegistrarAtividade?.();
    const resultado = await copiarOuCompartilharCodigoMesa(
      mesaAtiva.codigoConvite,
      mesaAtiva.nome
    );
    if (resultado === 'copiado') {
      setCodigoCopiado(true);
      setTimeout(() => setCodigoCopiado(false), 1800);
    }
  };

  const handleRolar = async () => {
    onRegistrarAtividade?.();
    if (!formulaEfetiva) {
      setErroRolagem('Toque nos dados acima ou digite uma fórmula (ex: 1d20+5).');
      return;
    }

    let resultado: ResultadoRolagem;
    try {
      resultado = rolarFormula(formulaEfetiva);
    } catch (err: any) {
      setErroRolagem(err?.message || 'Fórmula de dados inválida.');
      return;
    }

    setErroRolagem(null);
    setUltimoResultadoLocal(resultado);

    const autorNome =
      usuarioAtual?.displayName?.trim() ||
      usuarioAtual?.email?.split('@')[0]?.trim() ||
      (papelNaMesa === 'mestre' ? 'Mestre' : 'Jogador');
    const personagemNome =
      papelNaMesa === 'mestre'
        ? 'Mestre'
        : fichaAtual?.nomePersonagem?.trim() || autorNome;

    if (!estaConectado || !usuarioAtual?.uid) {
      onAnimarRolagemLocal?.({
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        autorUid: usuarioAtual?.uid || 'local-solo',
        autorNome,
        personagemNome,
        origem: origemRolagem.trim() || 'Rolagem livre',
        formula: resultado.formulaNormalizada,
        dados: resultado.dados,
        modificador: resultado.modificador,
        total: resultado.total,
        critico: resultado.critico,
        falhaCritica: resultado.falhaCritica,
        secreta: rolagemSecreta,
        criadoEm: Date.now(),
      });
      return;
    }

    setEnviandoRolagem(true);
    try {
      const enviada = await onEnviarRolagem({
        autorUid: usuarioAtual.uid,
        autorNome,
        personagemNome,
        origem: origemRolagem.trim() || 'Rolagem livre',
        formula: resultado.formulaNormalizada,
        dados: resultado.dados,
        modificador: resultado.modificador,
        total: resultado.total,
        critico: resultado.critico,
        falhaCritica: resultado.falhaCritica,
        secreta: rolagemSecreta,
      });
      if (!enviada) {
        onAnimarRolagemLocal?.({
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          autorUid: usuarioAtual.uid,
          autorNome,
          personagemNome,
          origem: origemRolagem.trim() || 'Rolagem livre',
          formula: resultado.formulaNormalizada,
          dados: resultado.dados,
          modificador: resultado.modificador,
          total: resultado.total,
          critico: resultado.critico,
          falhaCritica: resultado.falhaCritica,
          secreta: rolagemSecreta,
          criadoEm: Date.now(),
        });
      }
    } catch (err: any) {
      setErroRolagem(err?.message || 'Não foi possível enviar a rolagem para a mesa.');
      onAnimarRolagemLocal?.({
        id: `local-err-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        autorUid: usuarioAtual.uid,
        autorNome,
        personagemNome,
        origem: origemRolagem.trim() || 'Rolagem livre',
        formula: resultado.formulaNormalizada,
        dados: resultado.dados,
        modificador: resultado.modificador,
        total: resultado.total,
        critico: resultado.critico,
        falhaCritica: resultado.falhaCritica,
        secreta: rolagemSecreta,
        criadoEm: Date.now(),
      });
    } finally {
      setEnviandoRolagem(false);
    }
  };

  const handleAlternarStatusMestre = async () => {
    if (acaoMestreCarregando) return;
    setAcaoMestreCarregando(true);
    try {
      if (mesaAtiva.status === 'ao_vivo' && estaConectado) {
        await onEncerrarSessao?.();
      } else {
        await onIniciarSessao?.();
      }
    } finally {
      setAcaoMestreCarregando(false);
    }
  };

  const handleLimparLogClick = async () => {
    if (!onLimparLog || acaoMestreCarregando) return;
    setAcaoMestreCarregando(true);
    try {
      await onLimparLog();
    } finally {
      setAcaoMestreCarregando(false);
    }
  };

  const membrosJogadores = useMemo(
    () => membrosAoVivo.filter((m) => m.uid !== mesaAtiva.mestreUid),
    [membrosAoVivo, mesaAtiva.mestreUid]
  );
  const membrosOnline = membrosJogadores.filter((m) => ehMembroOnlineEfetivo(m)).length;
  const membroProprio = useMemo(
    () =>
      usuarioAtual?.uid ? membrosJogadores.find((m) => m.uid === usuarioAtual.uid) ?? null : null,
    [membrosJogadores, usuarioAtual?.uid]
  );
  const colegasParaVisibilidade = useMemo(
    () => membrosJogadores.filter((m) => m.uid !== usuarioAtual?.uid),
    [membrosJogadores, usuarioAtual?.uid]
  );

  const obterRotuloVisibilidade = (membro: MembroSessao): string => {
    const modo = normalizarVisibilidadeFicha(membro.visibilidadeFicha);
    if (modo === 'grupo') return '👥 Grupo vê ficha';
    if (modo === 'selecionados') {
      const qtd = membro.autorizadosVerFichaUids?.length || 0;
      return qtd > 0 ? `👤 ${qtd} colega(s)` : '🔒 Só Mestre';
    }
    return '🔒 Só Mestre';
  };

  return (
    <View style={[styles.container, modoCompacto && styles.containerCompacto]}>
      {/* Cabeçalho do Painel da Mesa */}
      {!ocultarCabecalho && (
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTitleCol}>
            <View style={styles.titleRow}>
              <Text style={styles.statusDot}>
                {estaConectado ? '🟢' : estadoConexao === 'encerrada_mestre' ? '🛑' : '⏸️'}
              </Text>
              <Text style={styles.mesaNome} numberOfLines={1}>
                {mesaAtiva.nome}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <View
                style={[
                  styles.roleBadge,
                  papelNaMesa === 'mestre' ? styles.roleBadgeMestre : styles.roleBadgeJogador,
                ]}
              >
                <Text style={styles.roleBadgeText}>
                  {papelNaMesa === 'mestre' ? '👑 Mestre' : '🛡️ Jogador'}
                </Text>
              </View>

              {mesaAtiva.codigoConvite ? (
                <TouchableOpacity
                  style={styles.codeBadge}
                  onPress={handleCopiarCodigo}
                  activeOpacity={0.75}
                  accessibilityLabel="Código de convite da mesa"
                >
                  <Text style={styles.codeBadgeText}>
                    {codigoCopiado ? '✓ Copiado!' : `🔑 ${mesaAtiva.codigoConvite}`}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <View style={styles.headerBtns}>
            {papelNaMesa === 'mestre' && (onIniciarSessao || onEncerrarSessao) && (
              <TouchableOpacity
                style={[
                  styles.btnHeaderAction,
                  mesaAtiva.status === 'ao_vivo' && estaConectado
                    ? styles.btnPausarMestre
                    : styles.btnIniciarMestre,
                ]}
                onPress={handleAlternarStatusMestre}
                disabled={acaoMestreCarregando}
                activeOpacity={0.8}
              >
                <Text style={styles.btnHeaderActionText}>
                  {mesaAtiva.status === 'ao_vivo' && estaConectado ? '⏸️ Pausar' : '▶️ Ao Vivo'}
                </Text>
              </TouchableOpacity>
            )}

            {!estaConectado && onReconectar && papelNaMesa !== 'mestre' && (
              <TouchableOpacity
                style={[styles.btnHeaderAction, styles.btnReconectarHeader]}
                onPress={() => onReconectar()}
                activeOpacity={0.8}
              >
                <Text style={styles.btnReconectarHeaderText}>↻ Reconectar</Text>
              </TouchableOpacity>
            )}

            {onSairDaSessao && (
              <TouchableOpacity
                style={[styles.btnHeaderAction, styles.btnSairHeader]}
                onPress={onSairDaSessao}
                activeOpacity={0.8}
                accessibilityLabel="Sair da sessão"
              >
                <Text style={styles.btnSairHeaderText}>Sair</Text>
              </TouchableOpacity>
            )}

            {onRecolher && (
              <TouchableOpacity
                style={styles.btnRecolher}
                onPress={onRecolher}
                activeOpacity={0.8}
                accessibilityLabel={modoCompacto ? 'Fechar painel da mesa' : 'Recolher painel da mesa'}
              >
                <Text style={styles.btnRecolherText}>{modoCompacto ? '✕' : '»'}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
      )}

      {/* 3 Mini-Abas Internas: Rolar | Log | Grupo */}
      <View style={styles.miniTabsBar}>
        <TouchableOpacity
          style={[styles.miniTabBtn, abaAtiva === 'rolar' && styles.miniTabBtnActive]}
          onPress={() => handleTrocarAba('rolar')}
          activeOpacity={0.8}
        >
          <Text style={[styles.miniTabText, abaAtiva === 'rolar' && styles.miniTabTextActive]}>
            🎲 Rolar
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.miniTabBtn, abaAtiva === 'log' && styles.miniTabBtnActive]}
          onPress={() => handleTrocarAba('log')}
          activeOpacity={0.8}
        >
          <View style={styles.miniTabLabelRow}>
            <Text
              style={[styles.miniTabText, abaAtiva === 'log' && styles.miniTabTextActive]}
              numberOfLines={1}
            >
              📜 Log ({rolagensAoVivo.length})
            </Text>
            {abaAtiva !== 'log' && rolagensNaoLidas > 0 && (
              <View style={styles.unreadBadgeMini}>
                <Text style={styles.unreadBadgeMiniText}>
                  {rolagensNaoLidas > 9 ? '9+' : rolagensNaoLidas}
                </Text>
              </View>
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.miniTabBtn, abaAtiva === 'grupo' && styles.miniTabBtnActive]}
          onPress={() => handleTrocarAba('grupo')}
          activeOpacity={0.8}
        >
          <Text style={[styles.miniTabText, abaAtiva === 'grupo' && styles.miniTabTextActive]}>
            👥 Grupo ({membrosAoVivo.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.miniTabBtn, abaAtiva === 'batalha' && styles.miniTabBtnActive]}
          onPress={() => handleTrocarAba('batalha')}
          activeOpacity={0.8}
        >
          <Text style={[styles.miniTabText, abaAtiva === 'batalha' && styles.miniTabTextActive]}>
            {combateAoVivo.ativo ? `⚔️ R${combateAoVivo.rodadaAtual}` : '⚔️ Batalha'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Conteúdo das Mini-Abas */}
      {abaAtiva === 'rolar' && (
        <ScrollView
          style={styles.tabBodyScroll}
          contentContainerStyle={styles.tabBodyContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Toggle destacado: Escudo do Mestre (Rolagem Secreta) */}
          {papelNaMesa === 'mestre' && (
            <TouchableOpacity
              style={[
                styles.escudoMestreCard,
                rolagemSecreta && styles.escudoMestreCardAtivo,
              ]}
              onPress={() => {
                onRegistrarAtividade?.();
                setRolagemSecreta((v) => !v);
              }}
              activeOpacity={0.85}
              accessibilityRole="switch"
              accessibilityState={{ checked: rolagemSecreta }}
              accessibilityLabel="Rolagem Secreta (Escudo do Mestre)"
            >
              <View style={styles.escudoMestreLeft}>
                <Text
                  style={[
                    styles.escudoMestreTitle,
                    rolagemSecreta && styles.escudoMestreTitleAtivo,
                  ]}
                >
                  👁️‍🗨️ Rolagem Secreta (Escudo do Mestre)
                </Text>
                <Text
                  style={[
                    styles.escudoMestreDesc,
                    rolagemSecreta && styles.escudoMestreDescAtivo,
                  ]}
                >
                  {rolagemSecreta
                    ? 'ATIVO: anima e registra apenas na tela do Mestre.'
                    : 'Toque para ocultar rolagens atrás do Escudo do Mestre.'}
                </Text>
              </View>
              <View
                style={[
                  styles.escudoSwitchPill,
                  rolagemSecreta && styles.escudoSwitchPillAtivo,
                ]}
              >
                <Text
                  style={[
                    styles.escudoSwitchText,
                    rolagemSecreta && styles.escudoSwitchTextAtivo,
                  ]}
                >
                  {rolagemSecreta ? 'ON' : 'OFF'}
                </Text>
              </View>
            </TouchableOpacity>
          )}

          {/* Bandeja interativa por toque */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionLabel}>Bandeja de Dados (toque para somar)</Text>
            {totalDadosBandeja > 0 && (
              <Text style={styles.sectionHint}>Segure para remover 1</Text>
            )}
          </View>

          <View style={styles.diceGrid}>
            {DADOS_BANDEJA.map((lados) => {
              const qtd = bandeja[lados] || 0;
              return (
                <TouchableOpacity
                  key={lados}
                  style={[styles.dieBtn, qtd > 0 && styles.dieBtnSelected]}
                  onPress={() => handleAdicionarDado(lados)}
                  onLongPress={() => handleRemoverUmDado(lados)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`Adicionar d${lados}`}
                >
                  <Text style={[styles.dieBtnText, qtd > 0 && styles.dieBtnTextSelected]}>
                    d{lados}
                  </Text>
                  {qtd > 0 && (
                    <View style={styles.dieCountBadge}>
                      <Text style={styles.dieCountBadgeText}>×{qtd}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Stepper de Modificador (-) / (+) + Preview da fórmula */}
          <View style={styles.modPreviewCard}>
            <View style={styles.stepperRow}>
              <Text style={styles.stepperLabel}>Modificador</Text>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => handleAjustarModificador(-1)}
                  activeOpacity={0.75}
                  accessibilityLabel="Diminuir modificador"
                >
                  <Text style={styles.stepperBtnText}>−</Text>
                </TouchableOpacity>

                <Text style={styles.stepperValue}>{formatarModificador(modificador)}</Text>

                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => handleAjustarModificador(1)}
                  activeOpacity={0.75}
                  accessibilityLabel="Aumentar modificador"
                >
                  <Text style={styles.stepperBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.formulaPreviewBox}>
              <Text style={styles.formulaPreviewLabel}>Fórmula pronta:</Text>
              <Text style={styles.formulaPreviewText} numberOfLines={2}>
                {formulaEfetiva || 'Nenhum dado selecionado'}
              </Text>
            </View>
          </View>

          {/* Campo de fórmula livre opcional + Origem */}
          <View style={styles.inputsGroup}>
            <TextInput
              style={styles.inputField}
              value={formulaLivre}
              onChangeText={(txt) => {
                setFormulaLivre(txt);
                setErroRolagem(null);
              }}
              placeholder="Fórmula livre opcional (ex: 2d20kh1 + 5)"
              placeholderTextColor={COLORS.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.origemSecretaRow}>
              <TextInput
                style={[styles.inputField, styles.origemInput]}
                value={origemRolagem}
                onChangeText={setOrigemRolagem}
                placeholder="Origem opcional (ex: Ataque, Percepção)"
                placeholderTextColor={COLORS.textSecondary}
              />

              <TouchableOpacity
                style={[styles.secretaToggle, rolagemSecreta && styles.secretaToggleAtivo]}
                onPress={() => {
                  onRegistrarAtividade?.();
                  setRolagemSecreta((v) => !v);
                }}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.secretaToggleText,
                    rolagemSecreta && styles.secretaToggleTextAtivo,
                  ]}
                >
                  {rolagemSecreta ? '🔒 Secreta' : '🌐 Pública'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {erroRolagem && (
            <View style={styles.erroBox}>
              <Text style={styles.erroText}>⚠️ {erroRolagem}</Text>
            </View>
          )}

          {/* Botões Limpar e ROLAR */}
          <View style={styles.rollActionsRow}>
            <TouchableOpacity
              style={styles.btnLimpar}
              onPress={handleLimparBandeja}
              activeOpacity={0.8}
            >
              <Text style={styles.btnLimparText}>Limpar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.btnRolar,
                (!formulaEfetiva || enviandoRolagem) && styles.btnRolarDisabled,
              ]}
              onPress={handleRolar}
              disabled={!formulaEfetiva || enviandoRolagem}
              activeOpacity={0.85}
            >
              <Text style={styles.btnRolarText}>
                {enviandoRolagem ? 'Rolando...' : '🎲 ROLAR'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Último resultado imediato */}
          {ultimoResultadoLocal && (
            <View
              style={[
                styles.lastResultCard,
                ultimoResultadoLocal.critico && styles.rollCardCritico,
                ultimoResultadoLocal.falhaCritica && styles.rollCardFalha,
              ]}
            >
              <View style={styles.lastResultTop}>
                <Text style={styles.lastResultFormula}>
                  Última rolagem: {ultimoResultadoLocal.formulaNormalizada}
                </Text>
                <Text style={styles.lastResultTotal}>{ultimoResultadoLocal.total}</Text>
              </View>

              <View style={styles.diceResultRow}>
                {ultimoResultadoLocal.dados.map((d, idx) => (
                  <View
                    key={`${d.lados}-${idx}`}
                    style={[
                      styles.dadoChip,
                      d.descartado && styles.dadoChipDescartado,
                      !d.descartado && d.lados === 20 && d.resultado === 20 && styles.dadoChipCrit,
                      !d.descartado && d.lados === 20 && d.resultado === 1 && styles.dadoChipFail,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dadoChipText,
                        d.descartado && styles.dadoChipTextDescartado,
                      ]}
                    >
                      {d.sinal === -1 ? '−' : ''}d{d.lados}: {d.resultado}
                    </Text>
                  </View>
                ))}
                {ultimoResultadoLocal.modificador !== 0 && (
                  <View style={styles.modChip}>
                    <Text style={styles.modChipText}>
                      {formatarModificador(ultimoResultadoLocal.modificador)}
                    </Text>
                  </View>
                )}
              </View>

              {(ultimoResultadoLocal.critico || ultimoResultadoLocal.falhaCritica) && (
                <View style={styles.selosRow}>
                  {ultimoResultadoLocal.critico && (
                    <View style={styles.seloCritico}>
                      <Text style={styles.seloCriticoText}>✨ ACERTO CRÍTICO!</Text>
                    </View>
                  )}
                  {ultimoResultadoLocal.falhaCritica && (
                    <View style={styles.seloFalha}>
                      <Text style={styles.seloFalhaText}>💀 FALHA CRÍTICA!</Text>
                    </View>
                  )}
                </View>
              )}

              {!estaConectado && (
                <Text style={styles.avisoLocalOnly}>
                  Sessão pausada — resultado exibido apenas localmente.
                </Text>
              )}
            </View>
          )}

          {/* Preferência de Animação e Som dos Dados (salvas no AsyncStorage) */}
          {(onAlterarPreferenciaAnimacao || onAlterarSomAtivo) && (
            <View style={styles.prefAnimacaoCard}>
              <View style={styles.prefHeaderRow}>
                <Text style={styles.prefAnimacaoLabel}>✨ Animação e Som dos Dados</Text>
                {onAlterarSomAtivo && (
                  <TouchableOpacity
                    style={[styles.somToggleBtn, somAtivo && styles.somToggleBtnAtivo]}
                    onPress={() => {
                      onRegistrarAtividade?.();
                      onAlterarSomAtivo(!somAtivo);
                    }}
                    activeOpacity={0.8}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: somAtivo }}
                    accessibilityLabel="Efeito sonoro dos dados"
                  >
                    <Text
                      style={[
                        styles.somToggleText,
                        somAtivo && styles.somToggleTextAtivo,
                      ]}
                    >
                      {somAtivo ? '🔊 Som: ON' : '🔇 Som: OFF'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {onAlterarPreferenciaAnimacao && (
                <View style={styles.prefAnimacaoRow}>
                  {OPCOES_PREFERENCIA_ANIMACAO.map((opcao) => {
                    const ativa = preferenciaAnimacao === opcao.valor;
                    return (
                      <TouchableOpacity
                        key={opcao.valor}
                        style={[
                          styles.prefAnimacaoBtn,
                          ativa && styles.prefAnimacaoBtnAtiva,
                        ]}
                        onPress={() => {
                          onRegistrarAtividade?.();
                          onAlterarPreferenciaAnimacao(opcao.valor);
                        }}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.prefAnimacaoBtnText,
                            ativa && styles.prefAnimacaoBtnTextAtiva,
                          ]}
                          numberOfLines={1}
                        >
                          {opcao.rotulo}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          )}
        </ScrollView>
      )}

      {abaAtiva === 'log' && (
        <ScrollView
          style={styles.tabBodyScroll}
          contentContainerStyle={styles.tabBodyContent}
        >
          {papelNaMesa === 'mestre' && rolagensAoVivo.length > 0 && onLimparLog && (
            <View style={styles.logToolbar}>
              <Text style={styles.logToolbarInfo}>
                Últimas {rolagensAoVivo.length} rolagens
              </Text>
              <TouchableOpacity
                style={styles.btnLimparLog}
                onPress={handleLimparLogClick}
                disabled={acaoMestreCarregando}
                activeOpacity={0.8}
              >
                <Text style={styles.btnLimparLogText}>🗑️ Limpar Log</Text>
              </TouchableOpacity>
            </View>
          )}

          {rolagensAoVivo.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>Nenhuma rolagem registrada</Text>
              <Text style={styles.emptyDesc}>
                As rolagens da mesa aparecerão aqui em tempo real assim que alguém jogar os dados.
              </Text>
            </View>
          ) : (
            rolagensAoVivo.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.rollCard,
                  item.critico && styles.rollCardCritico,
                  item.falhaCritica && styles.rollCardFalha,
                ]}
              >
                <View style={styles.rollCardHeader}>
                  <View style={styles.rollAuthorCol}>
                    <Text style={styles.rollCharName} numberOfLines={1}>
                      {item.autorUid === mesaAtiva.mestreUid
                        ? item.personagemNome && item.personagemNome !== 'Mestre'
                          ? `👑 ${item.personagemNome}`
                          : '👑 Mestre'
                        : item.personagemNome || item.autorNome}
                    </Text>
                    <Text style={styles.rollMetaText} numberOfLines={1}>
                      {item.origem} • {item.formula}
                      {item.criadoEm ? ` • ${formatarHoraCurta(item.criadoEm)}` : ''}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.rollTotalBadge,
                      item.critico && styles.rollTotalBadgeCrit,
                      item.falhaCritica && styles.rollTotalBadgeFail,
                    ]}
                  >
                    <Text style={styles.rollTotalText}>{item.total}</Text>
                  </View>
                </View>

                <View style={styles.diceResultRow}>
                  {item.dados.map((d, idx) => (
                    <View
                      key={`${item.id}-d-${idx}`}
                      style={[
                        styles.dadoChip,
                        d.descartado && styles.dadoChipDescartado,
                        !d.descartado && d.lados === 20 && d.resultado === 20 && styles.dadoChipCrit,
                        !d.descartado && d.lados === 20 && d.resultado === 1 && styles.dadoChipFail,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dadoChipText,
                          d.descartado && styles.dadoChipTextDescartado,
                        ]}
                      >
                        {d.sinal === -1 ? '−' : ''}d{d.lados}: {d.resultado}
                      </Text>
                    </View>
                  ))}

                  {item.modificador !== 0 && (
                    <View style={styles.modChip}>
                      <Text style={styles.modChipText}>
                        {formatarModificador(item.modificador)}
                      </Text>
                    </View>
                  )}
                </View>

                {(item.critico || item.falhaCritica || item.secreta) && (
                  <View style={styles.selosRow}>
                    {item.critico && (
                      <View style={styles.seloCritico}>
                        <Text style={styles.seloCriticoText}>✨ CRÍTICO</Text>
                      </View>
                    )}
                    {item.falhaCritica && (
                      <View style={styles.seloFalha}>
                        <Text style={styles.seloFalhaText}>💀 FALHA CRÍTICA</Text>
                      </View>
                    )}
                    {item.secreta && (
                      <View style={styles.seloSecreta}>
                        <Text style={styles.seloSecretaText}>🔒 Secreta</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            ))
          )}
        </ScrollView>
      )}

      {abaAtiva === 'grupo' && (
        <ScrollView
          style={styles.tabBodyScroll}
          contentContainerStyle={styles.tabBodyContent}
        >
          <View style={styles.grupoResumoRow}>
            <Text style={styles.grupoResumoText}>
              🟢 {membrosOnline} online de {membrosJogadores.length} vinculado(s)
            </Text>

            {papelNaMesa === 'jogador' &&
              onTrocarFichaNaSessao &&
              fichasDisponiveis.length > 0 && (
                <TouchableOpacity
                  style={styles.btnTrocarFichaSessao}
                  onPress={() => {
                    onRegistrarAtividade?.();
                    setModalTrocarFichaAberto(true);
                  }}
                  activeOpacity={0.8}
                  accessibilityLabel="Trocar ficha vinculada na sessão"
                >
                  <Text style={styles.btnTrocarFichaSessaoText}>
                    {fichaAtual ? '🔄 Trocar Ficha' : '🛡️ Vincular Ficha'}
                  </Text>
                </TouchableOpacity>
              )}
          </View>

          {membrosJogadores.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>Nenhum personagem vinculado ainda</Text>
              <Text style={styles.emptyDesc}>
                Quando os jogadores entrarem na mesa com suas fichas, os status de PV, PM, PE, CA e
                condições serão atualizados aqui ao vivo.
              </Text>
            </View>
          ) : (
            membrosJogadores.map((membro) => {
              const pctPv = calcularPorcentagemBarra(membro.pvAtual, membro.pvMax);
              const pctPm = calcularPorcentagemBarra(membro.pmAtual, membro.pmMax);
              const pctPe = calcularPorcentagemBarra(membro.peAtual, membro.peMax);
              const estaOnline = ehMembroOnlineEfetivo(membro);
              const ehProprioMembro = Boolean(usuarioAtual?.uid && membro.uid === usuarioAtual.uid);

              return (
                <View key={membro.uid} style={styles.memberCard}>
                  <View style={styles.memberHeader}>
                    <View style={styles.memberNameWrap}>
                      <Text style={styles.memberOnlineDot}>{estaOnline ? '🟢' : '⚪'}</Text>
                      <View style={styles.memberTitleCol}>
                        <Text style={styles.memberCharName} numberOfLines={1}>
                          {membro.nomePersonagem}
                        </Text>
                        <Text style={styles.memberPlayerName} numberOfLines={1}>
                          {membro.jogadorNome}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.memberCaBadge}>
                      <Text style={styles.memberCaLabel}>CA</Text>
                      <Text style={styles.memberCaValue}>{membro.ca}</Text>
                    </View>
                  </View>

                  {/* Barra de PV */}
                  <View style={styles.barGroup}>
                    <View style={styles.barLabelRow}>
                      <Text style={styles.barLabel}>PV</Text>
                      <Text style={styles.barValue}>
                        {membro.pvAtual}/{membro.pvMax}
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${pctPv}%`,
                            backgroundColor: corBarraPv(membro.pvAtual, membro.pvMax, COLORS),
                          },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Barra de PM (se possuir) */}
                  {membro.pmMax > 0 && (
                    <View style={styles.barGroup}>
                      <View style={styles.barLabelRow}>
                        <Text style={styles.barLabel}>PM</Text>
                        <Text style={styles.barValue}>
                          {membro.pmAtual}/{membro.pmMax}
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
                  )}

                  {/* Barra de PE (se possuir) */}
                  {membro.peMax > 0 && (
                    <View style={styles.barGroup}>
                      <View style={styles.barLabelRow}>
                        <Text style={styles.barLabel}>PE</Text>
                        <Text style={styles.barValue}>
                          {membro.peAtual}/{membro.peMax}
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
                  )}

                  {/* Resistências e Percepção */}
                  <View style={styles.statsMiniRow}>
                    <Text style={styles.statMiniPill}>
                      Fort {formatarModificador(membro.fortitude)}
                    </Text>
                    <Text style={styles.statMiniPill}>
                      Ref {formatarModificador(membro.reflexos)}
                    </Text>
                    <Text style={styles.statMiniPill}>
                      Von {formatarModificador(membro.vontade)}
                    </Text>
                    <Text style={styles.statMiniPill}>
                      👁️ {formatarModificador(membro.percepcao)}
                    </Text>
                  </View>

                  {/* Condições ativas */}
                  {(membro.condicoes.length > 0 || (ehProprioMembro && onAtualizarCondicoes)) && (
                    <View style={styles.condicoesRow}>
                      {membro.condicoes.map((cond) => (
                        <TouchableOpacity
                          key={`${membro.uid}-${cond}`}
                          style={styles.condicaoChip}
                          onPress={() => {
                            onRegistrarAtividade?.();
                            setCondicaoDetalhe({
                              nome: cond,
                              podeEditar: Boolean(ehProprioMembro && onAtualizarCondicoes),
                            });
                          }}
                          activeOpacity={0.75}
                          accessibilityLabel={`Ver regra da condição ${cond}`}
                        >
                          <Text style={styles.condicaoChipText}>⚠️ {cond}</Text>
                        </TouchableOpacity>
                      ))}
                      {ehProprioMembro && onAtualizarCondicoes && (
                        <TouchableOpacity
                          style={styles.btnEditarCondicoes}
                          onPress={() => {
                            onRegistrarAtividade?.();
                            setModalCondicoesAberto(true);
                          }}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.btnEditarCondicoesText}>
                            {membro.condicoes.length > 0 ? '✎ Condições' : '+ Condições'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {/* Ações de Visibilidade (dono) ou Inspeção Somente Leitura (colegas autorizados / Mestre) */}
                  {(ehProprioMembro && onAlterarVisibilidadeFicha) ||
                  (!ehProprioMembro &&
                    onInspecionarFichaMembro &&
                    podeVerFichaDoMembro(membro, usuarioAtual?.uid, mesaAtiva.mestreUid)) ? (
                    <View style={styles.memberFooterActionsRow}>
                      {ehProprioMembro && onAlterarVisibilidadeFicha && (
                        <TouchableOpacity
                          style={styles.btnVisibilidadeFicha}
                          onPress={() => {
                            onRegistrarAtividade?.();
                            setModalVisibilidadeAberto(true);
                          }}
                          activeOpacity={0.8}
                          accessibilityLabel="Configurar visibilidade da ficha na mesa"
                        >
                          <Text style={styles.btnVisibilidadeFichaText}>
                            👁️ {obterRotuloVisibilidade(membro)}
                          </Text>
                        </TouchableOpacity>
                      )}

                      {!ehProprioMembro &&
                        onInspecionarFichaMembro &&
                        podeVerFichaDoMembro(membro, usuarioAtual?.uid, mesaAtiva.mestreUid) && (
                          <TouchableOpacity
                            style={styles.btnVerFichaColega}
                            onPress={() => {
                              onRegistrarAtividade?.();
                              onInspecionarFichaMembro(membro);
                            }}
                            activeOpacity={0.8}
                            accessibilityLabel={`Ver ficha de ${membro.nomePersonagem}`}
                          >
                            <Text style={styles.btnVerFichaColegaText}>👁️ Ver Ficha</Text>
                          </TouchableOpacity>
                        )}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <View style={[styles.tabBodyScroll, abaAtiva !== 'batalha' && { display: 'none' }]}>
        <AbaBatalhaMesa
          papelNaMesa={papelNaMesa}
          usuarioUid={usuarioAtual?.uid}
          usuarioNome={usuarioAtual?.displayName || usuarioAtual?.email || undefined}
          membrosAoVivo={membrosAoVivo}
          rolagensAoVivo={rolagensAoVivo}
          fichaAtual={fichaAtual}
          combateAoVivo={combateAoVivo}
          combatePrivadoMestre={combatePrivadoMestre}
          somAtivo={somAtivo}
          onAlterarSomAtivo={onAlterarSomAtivo}
          onSalvarCombate={onSalvarCombate}
          onSalvarCombatePrivado={onSalvarCombatePrivado}
          onAjustarPvJogador={onAjustarPvJogador}
          onEnviarRolagem={onEnviarRolagem}
          onRegistrarAtividade={onRegistrarAtividade}
        />
      </View>

      {onAlterarVisibilidadeFicha && (
        <ModalVisibilidadeFicha
          visivel={modalVisibilidadeAberto}
          nomePersonagem={fichaAtual?.nomePersonagem || membroProprio?.nomePersonagem}
          visibilidadeAtual={normalizarVisibilidadeFicha(membroProprio?.visibilidadeFicha)}
          autorizadosAtuais={membroProprio?.autorizadosVerFichaUids ?? []}
          colegasMesa={colegasParaVisibilidade}
          salvando={salvandoVisibilidade}
          onSalvar={async (visibilidade, autorizadosUids) => {
            setSalvandoVisibilidade(true);
            try {
              await onAlterarVisibilidadeFicha(visibilidade, autorizadosUids);
              setModalVisibilidadeAberto(false);
            } finally {
              setSalvandoVisibilidade(false);
            }
          }}
          onFechar={() => setModalVisibilidadeAberto(false)}
        />
      )}

      {onTrocarFichaNaSessao && (
        <Modal
          visible={modalTrocarFichaAberto}
          transparent
          animationType="fade"
          onRequestClose={() => setModalTrocarFichaAberto(false)}
        >
          <TouchableWithoutFeedback onPress={() => setModalTrocarFichaAberto(false)}>
            <View style={styles.trocarFichaOverlay}>
              <TouchableWithoutFeedback>
                <View style={styles.trocarFichaCard}>
                  <View style={styles.trocarFichaHeader}>
                    <Text style={styles.trocarFichaTitle}>🔄 Trocar Ficha na Sessão</Text>
                    <TouchableOpacity
                      onPress={() => setModalTrocarFichaAberto(false)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.trocarFichaClose}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView
                    style={styles.trocarFichaList}
                    contentContainerStyle={styles.trocarFichaListContent}
                  >
                    {fichasDisponiveis
                      .filter((f) => !f.isCompartilhadaComigo)
                      .map((f) => {
                        const ehAtual =
                          f.id === (fichaAtual?.id || membroProprio?.characterId);
                        return (
                          <TouchableOpacity
                            key={f.id}
                            style={[
                              styles.trocarFichaItem,
                              ehAtual && styles.trocarFichaItemAtual,
                            ]}
                            disabled={trocandoFicha}
                            onPress={async () => {
                              if (ehAtual) {
                                setModalTrocarFichaAberto(false);
                                return;
                              }
                              setTrocandoFicha(true);
                              try {
                                await onTrocarFichaNaSessao(f);
                                setModalTrocarFichaAberto(false);
                              } finally {
                                setTrocandoFicha(false);
                              }
                            }}
                            activeOpacity={0.85}
                          >
                            <View style={styles.trocarFichaItemInfo}>
                              <Text style={styles.trocarFichaItemNome} numberOfLines={1}>
                                {f.nomePersonagem?.trim() || 'Personagem Sem Nome'}
                              </Text>
                              <Text style={styles.trocarFichaItemSub} numberOfLines={1}>
                                {[f.raca?.trim(), f.classe?.trim(), `Nível ${f.nivel}`]
                                  .filter(Boolean)
                                  .join(' • ')}
                              </Text>
                            </View>
                            {ehAtual && (
                              <View style={styles.trocarFichaAtualBadge}>
                                <Text style={styles.trocarFichaAtualText}>Ativa</Text>
                              </View>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                  </ScrollView>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      )}

      {onAtualizarCondicoes && (
        <ModalCondicoes
          visivel={modalCondicoesAberto}
          tituloPersonagem={fichaAtual?.nomePersonagem || 'Meu Personagem'}
          condicoesAtuais={
            fichaAtual
              ? obterCondicoesFicha(fichaAtual)
              : membrosAoVivo.find((m) => m.uid === usuarioAtual?.uid)?.condicoes ?? []
          }
          onSalvar={(novas) => {
            onAtualizarCondicoes(novas);
            setModalCondicoesAberto(false);
          }}
          onFechar={() => setModalCondicoesAberto(false)}
        />
      )}

      <ModalDetalheCondicao
        nomeCondicao={condicaoDetalhe?.nome ?? null}
        onFechar={() => setCondicaoDetalhe(null)}
        onEditarCondicoes={
          condicaoDetalhe?.podeEditar && onAtualizarCondicoes
            ? () => setModalCondicoesAberto(true)
            : undefined
        }
      />
    </View>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderLeftWidth: 1,
    borderLeftColor: COLORS.border,
  },
  containerCompacto: {
    borderLeftWidth: 0,
  },
  header: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    fontSize: 11,
  },
  mesaNome: {
    flex: 1,
    color: COLORS.white,
    fontSize: 14,
    fontWeight: 'bold',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  roleBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  roleBadgeMestre: {
    backgroundColor: 'rgba(200, 157, 60, 0.22)',
    borderColor: COLORS.gold,
  },
  roleBadgeJogador: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  roleBadgeText: {
    color: '#FFEAA7',
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  codeBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(200, 157, 60, 0.6)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  codeBadgeText: {
    color: COLORS.white,
    fontSize: 10.5,
    fontWeight: '700',
  },
  headerBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  btnHeaderAction: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  btnPausarMestre: {
    backgroundColor: 'rgba(217, 119, 6, 0.25)',
    borderColor: COLORS.gold,
  },
  btnIniciarMestre: {
    backgroundColor: COLORS.success,
    borderColor: '#4ADE80',
  },
  btnHeaderActionText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: 'bold',
  },
  btnReconectarHeader: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  btnReconectarHeaderText: {
    color: '#1F1A17',
    fontSize: 11,
    fontWeight: 'bold',
  },
  btnSairHeader: {
    backgroundColor: 'rgba(179, 38, 30, 0.35)',
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  btnSairHeaderText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: 'bold',
  },
  btnRecolher: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRecolherText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: 'bold',
  },
  miniTabsBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceVariant,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  miniTabBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  miniTabBtnActive: {
    backgroundColor: COLORS.surface,
    borderBottomColor: COLORS.primary,
  },
  miniTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  miniTabTextActive: {
    color: COLORS.accentText,
    fontWeight: 'bold',
  },
  tabBodyScroll: {
    flex: 1,
  },
  tabBodyContent: {
    padding: 12,
    paddingBottom: 24,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  sectionHint: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  diceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  dieBtn: {
    minWidth: 56,
    flexGrow: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dieBtnSelected: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.primary,
  },
  dieBtnText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  dieBtnTextSelected: {
    color: COLORS.accentText,
  },
  dieCountBadge: {
    position: 'absolute',
    top: -6,
    right: -5,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  dieCountBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  modPreviewCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 8,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepperBtn: {
    width: 34,
    height: 32,
    borderRadius: 7,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.accentText,
    lineHeight: 20,
  },
  stepperValue: {
    minWidth: 38,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  formulaPreviewBox: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  formulaPreviewLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  formulaPreviewText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.accentText,
    marginTop: 2,
  },
  inputsGroup: {
    gap: 7,
  },
  inputField: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
    fontSize: 13,
    color: COLORS.text,
  },
  origemSecretaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  origemInput: {
    flex: 1,
  },
  secretaToggle: {
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secretaToggleAtivo: {
    backgroundColor: '#3B0764',
    borderColor: '#9333EA',
  },
  secretaToggleText: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  secretaToggleTextAtivo: {
    color: '#F3E8FF',
  },
  erroBox: {
    backgroundColor: 'rgba(179, 38, 30, 0.1)',
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 7,
    padding: 8,
  },
  erroText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '600',
  },
  rollActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  btnLimpar: {
    flex: 1,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLimparText: {
    color: COLORS.textSecondary,
    fontWeight: 'bold',
    fontSize: 13,
  },
  btnRolar: {
    flex: 2,
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 9,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRolarDisabled: {
    opacity: 0.55,
  },
  btnRolarText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: 14,
    letterSpacing: 0.4,
  },
  lastResultCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    padding: 10,
    gap: 7,
  },
  lastResultTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lastResultFormula: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    flex: 1,
  },
  lastResultTotal: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  avisoLocalOnly: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  logToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logToolbarInfo: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  btnLimparLog: {
    backgroundColor: 'rgba(179, 38, 30, 0.1)',
    borderWidth: 1,
    borderColor: COLORS.danger,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  btnLimparLogText: {
    color: COLORS.danger,
    fontSize: 11.5,
    fontWeight: 'bold',
  },
  rollCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 7,
  },
  rollCardCritico: {
    borderColor: COLORS.success,
    borderWidth: 1.5,
    backgroundColor: COLORS.successBg,
  },
  rollCardFalha: {
    borderColor: COLORS.danger,
    borderWidth: 1.5,
    backgroundColor: COLORS.dangerBg,
  },
  rollCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rollAuthorCol: {
    flex: 1,
    minWidth: 0,
  },
  rollCharName: {
    fontSize: 13.5,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  rollMetaText: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  rollTotalBadge: {
    minWidth: 38,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rollTotalBadgeCrit: {
    backgroundColor: COLORS.success,
  },
  rollTotalBadgeFail: {
    backgroundColor: COLORS.danger,
  },
  rollTotalText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  diceResultRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  dadoChip: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  dadoChipCrit: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.success,
  },
  dadoChipFail: {
    backgroundColor: COLORS.dangerBg,
    borderColor: COLORS.danger,
  },
  dadoChipDescartado: {
    opacity: 0.45,
  },
  dadoChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.text,
  },
  dadoChipTextDescartado: {
    textDecorationLine: 'line-through',
  },
  modChip: {
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  modChipText: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.warningText,
  },
  selosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  seloCritico: {
    backgroundColor: COLORS.success,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  seloCriticoText: {
    color: COLORS.white,
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  seloFalha: {
    backgroundColor: COLORS.danger,
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  seloFalhaText: {
    color: COLORS.white,
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  seloSecreta: {
    backgroundColor: '#581C87',
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  seloSecretaText: {
    color: '#F3E8FF',
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.accentText,
    marginBottom: 4,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 17,
  },
  grupoResumoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  grupoResumoText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  memberCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 6,
  },
  memberHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  memberNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  memberOnlineDot: {
    fontSize: 10,
  },
  memberTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  memberCharName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  memberPlayerName: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  memberCaBadge: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignItems: 'center',
  },
  memberCaLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  memberCaValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  barGroup: {
    gap: 2,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  barLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  barValue: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  barTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.surfaceVariant,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  statsMiniRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  statMiniPill: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
  },
  condicoesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  condicaoChip: {
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  condicaoChipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  prefAnimacaoCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 9,
    gap: 6,
  },
  prefAnimacaoLabel: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  prefHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  somToggleBtn: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  somToggleBtnAtivo: {
    backgroundColor: '#1B4332',
    borderColor: COLORS.success,
  },
  somToggleText: {
    fontSize: 10.5,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  somToggleTextAtivo: {
    color: '#D8F3DC',
  },
  prefAnimacaoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  prefAnimacaoBtn: {
    flexGrow: 1,
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 5,
    alignItems: 'center',
  },
  prefAnimacaoBtnAtiva: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.gold,
  },
  prefAnimacaoBtnText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  prefAnimacaoBtnTextAtiva: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  escudoMestreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  escudoMestreCardAtivo: {
    backgroundColor: '#3B0764',
    borderColor: COLORS.gold,
  },
  escudoMestreLeft: {
    flex: 1,
    minWidth: 0,
  },
  escudoMestreTitle: {
    fontSize: 12.5,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  escudoMestreTitleAtivo: {
    color: '#FFEAA7',
  },
  escudoMestreDesc: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  escudoMestreDescAtivo: {
    color: '#E9D5FF',
  },
  escudoSwitchPill: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  escudoSwitchPillAtivo: {
    backgroundColor: COLORS.gold,
    borderColor: '#FEF08A',
  },
  escudoSwitchText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  escudoSwitchTextAtivo: {
    color: '#1F1A17',
  },
  btnEditarCondicoes: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  btnEditarCondicoesText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accentText,
  },
  memberFooterActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  btnVisibilidadeFicha: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  btnVisibilidadeFichaText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accentDarkText,
  },
  btnVerFichaColega: {
    backgroundColor: COLORS.primary,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  btnVerFichaColegaText: {
    fontSize: 11.5,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  btnTrocarFichaSessao: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primary,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  btnTrocarFichaSessaoText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  trocarFichaOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  trocarFichaCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '75%',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  trocarFichaHeader: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trocarFichaTitle: {
    color: COLORS.white,
    fontSize: 14.5,
    fontWeight: 'bold',
  },
  trocarFichaClose: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: 'bold',
    paddingHorizontal: 4,
  },
  trocarFichaList: {
    maxHeight: 340,
  },
  trocarFichaListContent: {
    padding: 12,
    gap: 8,
  },
  trocarFichaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  trocarFichaItemAtual: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.warningBgSoft,
  },
  trocarFichaItemInfo: {
    flex: 1,
    minWidth: 0,
  },
  trocarFichaItemNome: {
    fontSize: 13.5,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  trocarFichaItemSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  trocarFichaAtualBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  trocarFichaAtualText: {
    color: COLORS.white,
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  miniTabLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  unreadBadgeMini: {
    backgroundColor: COLORS.danger,
    borderRadius: 9,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeMiniText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
});
