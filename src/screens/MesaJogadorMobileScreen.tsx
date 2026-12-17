import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { User } from 'firebase/auth';
import { FichaPersonagem } from '../models/ficha';
import {
  MesaCampanha,
  MembroSessao,
  RolagemSessao,
  VisibilidadeFichaSessao,
} from '../models/sessao';
import { ESTADO_COMBATE_INICIAL, EstadoCombateSessao } from '../models/combate';
import { EstadoConexaoSessao } from '../services/sessaoAtivaManager';
import { NovaRolagemSessaoInput } from '../services/sessionService';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import {
  PreferenciaAnimacaoDados,
  SolicitacaoRolagemRapida,
} from '../utils/animacaoDadosUtils';
import { copiarOuCompartilharCodigoMesa } from '../utils/copiarCodigoMesa';
import { PainelMesa } from '../components/PainelMesa';
import { InspecionarFichaConteudo } from '../components/ModalInspecionarFicha';
import { FichaDetalheScreen } from './FichaDetalheScreen';

export interface MesaJogadorMobileScreenProps {
  mesaAtiva: MesaCampanha;
  estadoConexao: EstadoConexaoSessao;
  membrosAoVivo: MembroSessao[];
  rolagensAoVivo: RolagemSessao[];
  entrouEmTimestampSessao?: number | null;
  rolagemLocalAnimacao?: RolagemSessao | null;
  usuarioAtual: User | null;
  fichaVinculada: FichaPersonagem | null;
  fichasDisponiveis: FichaPersonagem[];
  preferenciaAnimacao: PreferenciaAnimacaoDados;
  onAlterarPreferenciaAnimacao: (pref: PreferenciaAnimacaoDados) => void;
  somAtivo?: boolean;
  onAlterarSomAtivo?: (ativo: boolean) => void;
  onAnimarRolagemLocal: (rolagem: RolagemSessao) => void;
  onRolarRapido: (solicitacao: SolicitacaoRolagemRapida) => void;
  onEnviarRolagem: (rolagem: NovaRolagemSessaoInput) => Promise<RolagemSessao | null>;
  onReconectar: () => Promise<void> | void;
  onSairDaSessao: () => void;
  onVoltarHome: () => void;
  onRegistrarAtividade: () => void;
  onAtualizarFicha: (nova: FichaPersonagem) => void;
  onSalvarManual: () => Promise<boolean> | boolean;
  onExportarFicha: (ficha: FichaPersonagem) => void;
  onAtualizarCondicoes?: (novasCondicoes: string[]) => void;
  onAlterarVisibilidadeFicha?: (
    visibilidade: VisibilidadeFichaSessao,
    autorizadosUids: string[]
  ) => Promise<void> | void;
  onTrocarFichaNaSessao?: (novaFicha: FichaPersonagem) => Promise<void> | void;
  rolagensNaoLidas?: number;
  onVisualizarLog?: () => void;
  idsRolagensAnimadasRef?: React.MutableRefObject<Set<string>>;
  combateAoVivo?: EstadoCombateSessao;
}

type AbaMesaJogadorMobile = 'mesa' | 'minha_ficha' | 'colega';

/**
 * Tela principal de Sessão Online para o Jogador no Mobile:
 * - Abre diretamente NA MESA (cabeçalho fixo da campanha + Rolar / Log / Grupo).
 * - Permite alternar em 1 toque entre `🎲 Mesa`, `📋 Minha Ficha` (editável e embutida)
 *   e uma aba dinâmica `👁️ <Colega> ✕` ao consultar a ficha de um aliado, sem jamais
 *   perder o contexto da mesa nem cobrir a tela com modais.
 */
export const MesaJogadorMobileScreen: React.FC<MesaJogadorMobileScreenProps> = ({
  mesaAtiva,
  estadoConexao,
  membrosAoVivo,
  rolagensAoVivo,
  entrouEmTimestampSessao = null,
  rolagemLocalAnimacao = null,
  usuarioAtual,
  fichaVinculada,
  fichasDisponiveis,
  preferenciaAnimacao,
  onAlterarPreferenciaAnimacao,
  somAtivo = true,
  onAlterarSomAtivo,
  onAnimarRolagemLocal,
  onRolarRapido,
  onEnviarRolagem,
  onReconectar,
  onSairDaSessao,
  onVoltarHome,
  onRegistrarAtividade,
  onAtualizarFicha,
  onSalvarManual,
  onExportarFicha,
  onAtualizarCondicoes,
  onAlterarVisibilidadeFicha,
  onTrocarFichaNaSessao,
  rolagensNaoLidas = 0,
  onVisualizarLog,
  idsRolagensAnimadasRef,
  combateAoVivo = ESTADO_COMBATE_INICIAL,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  // Ao entrar na mesa pelo mobile, sempre abre na aba da Mesa primeiro
  const [abaAtiva, setAbaAtiva] = useState<AbaMesaJogadorMobile>('mesa');
  const [colegaInspecionado, setColegaInspecionado] = useState<MembroSessao | null>(null);
  const [codigoCopiado, setCodigoCopiado] = useState(false);

  // Se a mesa mudar, volta para a aba principal da Mesa e limpa inspeção anterior
  useEffect(() => {
    setAbaAtiva('mesa');
    setColegaInspecionado(null);
  }, [mesaAtiva.id]);

  // Se a ficha vinculada for removida/desvinculada enquanto estava na aba Minha Ficha, volta para a Mesa
  useEffect(() => {
    if (!fichaVinculada && abaAtiva === 'minha_ficha') {
      setAbaAtiva('mesa');
    }
  }, [fichaVinculada, abaAtiva]);

  const estaConectado = estadoConexao === 'conectado';

  const handleCopiarCodigo = async () => {
    onRegistrarAtividade();
    const res = await copiarOuCompartilharCodigoMesa(mesaAtiva.codigoConvite, mesaAtiva.nome);
    if (res === 'copiado') {
      setCodigoCopiado(true);
      setTimeout(() => setCodigoCopiado(false), 1800);
    }
  };

  const handleInspecionarColega = (membro: MembroSessao) => {
    onRegistrarAtividade();
    setColegaInspecionado(membro);
    setAbaAtiva('colega');
  };

  const handleFecharColega = () => {
    setColegaInspecionado(null);
    if (abaAtiva === 'colega') {
      setAbaAtiva('mesa');
    }
  };

  const rotuloMinhaFicha = fichaVinculada?.nomePersonagem?.trim()
    ? colegaInspecionado
      ? '📋 Ficha'
      : `📋 ${fichaVinculada.nomePersonagem.trim()}`
    : '📋 Minha Ficha';

  return (
    <View style={styles.container}>
      {/* Cabeçalho fixo da Mesa Online */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={styles.btnVoltarHome}
            onPress={onVoltarHome}
            activeOpacity={0.8}
            accessibilityLabel="Voltar para a Home mantendo a sessão conectada"
          >
            <Text style={styles.btnVoltarHomeText}>← Home</Text>
          </TouchableOpacity>

          <View style={styles.headerTitleCol}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {estaConectado ? '🟢' : estadoConexao === 'encerrada_mestre' ? '🛑' : '⏸️'}{' '}
              {mesaAtiva.nome}
            </Text>
            <View style={styles.headerMetaRow}>
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>🛡️ Jogador</Text>
              </View>
              {mesaAtiva.codigoConvite ? (
                <TouchableOpacity
                  style={styles.codePill}
                  onPress={handleCopiarCodigo}
                  activeOpacity={0.8}
                  accessibilityLabel="Copiar código de convite da mesa"
                >
                  <Text style={styles.codePillText}>
                    {codigoCopiado ? '✓ Copiado' : `🔑 ${mesaAtiva.codigoConvite}`}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <TouchableOpacity
            style={styles.btnSairHeader}
            onPress={onSairDaSessao}
            activeOpacity={0.8}
            accessibilityLabel="Sair da sessão"
          >
            <Text style={styles.btnSairHeaderText}>Sair</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Barra fixa de alternância: Mesa | Minha Ficha | (Colega ✕) */}
      <View style={styles.switchBar}>
        <TouchableOpacity
          style={[styles.switchBtn, abaAtiva === 'mesa' && styles.switchBtnActive]}
          onPress={() => {
            onRegistrarAtividade();
            setAbaAtiva('mesa');
          }}
          activeOpacity={0.8}
        >
          <View style={styles.switchLabelRow}>
            <Text
              style={[styles.switchText, abaAtiva === 'mesa' && styles.switchTextActive]}
              numberOfLines={1}
            >
              🎲 Mesa
            </Text>
            {abaAtiva !== 'mesa' && rolagensNaoLidas > 0 && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>
                  {rolagensNaoLidas > 9 ? '9+' : rolagensNaoLidas}
                </Text>
              </View>
            )}
          </View>
        </TouchableOpacity>

        {fichaVinculada && (
          <TouchableOpacity
            style={[styles.switchBtn, abaAtiva === 'minha_ficha' && styles.switchBtnActive]}
            onPress={() => {
              onRegistrarAtividade();
              setAbaAtiva('minha_ficha');
            }}
            activeOpacity={0.8}
          >
            <Text
              style={[styles.switchText, abaAtiva === 'minha_ficha' && styles.switchTextActive]}
              numberOfLines={1}
            >
              {rotuloMinhaFicha}
            </Text>
          </TouchableOpacity>
        )}

        {colegaInspecionado && (
          <View
            style={[styles.switchBtnColegaWrap, abaAtiva === 'colega' && styles.switchBtnActive]}
          >
            <TouchableOpacity
              style={styles.switchBtnColegaMain}
              onPress={() => {
                onRegistrarAtividade();
                setAbaAtiva('colega');
              }}
              activeOpacity={0.8}
            >
              <Text
                style={[styles.switchText, abaAtiva === 'colega' && styles.switchTextActive]}
                numberOfLines={1}
              >
                👁️ {colegaInspecionado.nomePersonagem}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.switchBtnColegaClose}
              onPress={handleFecharColega}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
              accessibilityLabel={`Fechar ficha de ${colegaInspecionado.nomePersonagem}`}
            >
              <Text style={styles.switchBtnColegaCloseText}>✕</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Conteúdo da aba selecionada */}
      <View style={styles.body}>
        {abaAtiva === 'mesa' ? (
          <PainelMesa
            mesaAtiva={mesaAtiva}
            papelNaMesa="jogador"
            estadoConexao={estadoConexao}
            membrosAoVivo={membrosAoVivo}
            rolagensAoVivo={rolagensAoVivo}
            rolagensNaoLidas={rolagensNaoLidas}
            onVisualizarLog={onVisualizarLog}
            usuarioAtual={usuarioAtual}
            fichaAtual={fichaVinculada}
            ocultarCabecalho={true}
            modoCompacto={true}
            preferenciaAnimacao={preferenciaAnimacao}
            onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
            somAtivo={somAtivo}
            onAlterarSomAtivo={onAlterarSomAtivo}
            onAnimarRolagemLocal={onAnimarRolagemLocal}
            onEnviarRolagem={onEnviarRolagem}
            onReconectar={onReconectar}
            onSairDaSessao={onSairDaSessao}
            onRegistrarAtividade={onRegistrarAtividade}
            onAtualizarCondicoes={onAtualizarCondicoes}
            onAlterarVisibilidadeFicha={onAlterarVisibilidadeFicha}
            onInspecionarFichaMembro={handleInspecionarColega}
            fichasDisponiveis={fichasDisponiveis}
            onTrocarFichaNaSessao={onTrocarFichaNaSessao}
            combateAoVivo={combateAoVivo}
          />
        ) : abaAtiva === 'minha_ficha' && fichaVinculada ? (
          <FichaDetalheScreen
            ficha={fichaVinculada}
            somenteLeitura={false}
            modoEmbutido={true}
            usuarioAtual={usuarioAtual}
            mesaAtiva={mesaAtiva}
            papelNaMesa="jogador"
            estadoConexaoSessao={estadoConexao}
            membrosAoVivo={membrosAoVivo}
            rolagensAoVivo={rolagensAoVivo}
            entrouEmTimestampSessao={entrouEmTimestampSessao}
            rolagemLocalAnimacao={rolagemLocalAnimacao}
            preferenciaAnimacao={preferenciaAnimacao}
            onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
            somAtivo={somAtivo}
            onAlterarSomAtivo={onAlterarSomAtivo}
            onAnimarRolagemLocal={onAnimarRolagemLocal}
            onRolarRapido={onRolarRapido}
            onEnviarRolagemSessao={onEnviarRolagem}
            onReconectarSessao={onReconectar}
            onSairDaSessao={onSairDaSessao}
            onRegistrarAtividadeSessao={onRegistrarAtividade}
            onAlterarVisibilidadeFicha={onAlterarVisibilidadeFicha}
            onInspecionarFichaMembro={handleInspecionarColega}
            fichasDisponiveis={fichasDisponiveis}
            onTrocarFichaNaSessao={onTrocarFichaNaSessao}
            rolagensNaoLidas={rolagensNaoLidas}
            onVisualizarLog={onVisualizarLog}
            idsRolagensAnimadasRef={idsRolagensAnimadasRef}
            onChange={onAtualizarFicha}
            onSalvarManual={onSalvarManual}
            onExportar={() => onExportarFicha(fichaVinculada)}
            onVoltar={() => setAbaAtiva('mesa')}
            rotuloVoltar="← Mesa"
          />
        ) : colegaInspecionado ? (
          <InspecionarFichaConteudo
            membro={colegaInspecionado}
            fichasLocais={fichasDisponiveis}
            usuarioAtual={usuarioAtual}
            mesaAtiva={mesaAtiva}
            papelNaMesa="jogador"
            estadoConexao={estadoConexao}
            membrosAoVivo={membrosAoVivo}
            rolagensAoVivo={rolagensAoVivo}
            entrouEmTimestampSessao={entrouEmTimestampSessao}
            rolagemLocalAnimacao={rolagemLocalAnimacao}
            preferenciaAnimacao={preferenciaAnimacao}
            onAlterarPreferenciaAnimacao={onAlterarPreferenciaAnimacao}
            somAtivo={somAtivo}
            onAlterarSomAtivo={onAlterarSomAtivo}
            onAnimarRolagemLocal={onAnimarRolagemLocal}
            onEnviarRolagemSessao={onEnviarRolagem}
            onReconectarSessao={onReconectar}
            onSairDaSessao={onSairDaSessao}
            onRegistrarAtividadeSessao={onRegistrarAtividade}
            rolagensNaoLidas={rolagensNaoLidas}
            onVisualizarLog={onVisualizarLog}
            idsRolagensAnimadasRef={idsRolagensAnimadasRef}
            onExportarFicha={onExportarFicha}
            onFechar={handleFecharColega}
            modoEmbutido={true}
          />
        ) : null}
      </View>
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
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  btnVoltarHome: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  btnVoltarHomeText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: 'bold',
  },
  headerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  rolePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  rolePillText: {
    color: '#FFEAA7',
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  codePill: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  codePillText: {
    color: '#FFEAA7',
    fontSize: 10.5,
    fontWeight: 'bold',
  },
  btnSairHeader: {
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  btnSairHeaderText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  switchBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.primaryDark,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  switchBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  switchBtnActive: {
    borderBottomColor: COLORS.gold,
  },
  switchLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  switchText: {
    color: '#D6C7B2',
    fontSize: 12.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  switchTextActive: {
    color: COLORS.gold,
    fontWeight: 'bold',
  },
  unreadBadge: {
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
  switchBtnColegaWrap: {
    flex: 1.1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    paddingLeft: 6,
    paddingRight: 4,
    gap: 2,
  },
  switchBtnColegaMain: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
  },
  switchBtnColegaClose: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchBtnColegaCloseText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
  body: {
    flex: 1,
  },
});
