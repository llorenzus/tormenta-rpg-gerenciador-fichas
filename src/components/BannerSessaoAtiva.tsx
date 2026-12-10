import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { MesaCampanha } from '../models/sessao';
import { EstadoConexaoSessao } from '../services/sessaoAtivaManager';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';

interface BannerSessaoAtivaHomeProps {
  mesaAtiva: MesaCampanha | null;
  estadoConexao: EstadoConexaoSessao;
  onVoltarParaMesa?: () => void;
  onSairDaSessao?: () => void;
}

/**
 * Faixa fina exibida no topo da Home (ListaFichasScreen) caso o usuário volte
 * para a lista de fichas mantendo uma sessão online conectada.
 */
export const BannerSessaoAtivaHome: React.FC<BannerSessaoAtivaHomeProps> = ({
  mesaAtiva,
  estadoConexao,
  onVoltarParaMesa,
  onSairDaSessao,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 800;

  if (!mesaAtiva || estadoConexao !== 'conectado') {
    return null;
  }

  return (
    <View style={styles.homeBannerWrap}>
      <View style={[styles.bannerContent, isDesktop && styles.desktopMaxWidth]}>
        <Text style={styles.homeBannerText} numberOfLines={1}>
          🟢 Sessão ativa: <Text style={styles.homeBannerNome}>{mesaAtiva.nome}</Text>
        </Text>

        <View style={styles.actionsRow}>
          {onVoltarParaMesa && (
            <TouchableOpacity
              style={styles.btnVoltarMesa}
              onPress={onVoltarParaMesa}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Voltar para a Mesa"
            >
              <Text style={styles.btnVoltarMesaText}>Voltar para a Mesa</Text>
            </TouchableOpacity>
          )}

          {onSairDaSessao && (
            <TouchableOpacity
              style={styles.btnSairHome}
              onPress={onSairDaSessao}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Sair da Sessão"
            >
              <Text style={styles.btnSairHomeText}>Sair</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
};

interface BannerEstadoConexaoSessaoProps {
  mesaAtiva: MesaCampanha | null;
  estadoConexao: EstadoConexaoSessao;
  ehMestre?: boolean;
  avisoSessao?: string | null;
  onReconectar: () => void;
  onSairDaSessao: () => void;
}

/**
 * Faixa global de aviso para as travas de economia de cota:
 * - Trava 1 (`encerrada_mestre`): aviso amigável quando o Mestre pausa/encerra a sessão.
 * - Trava 2 (`pausado_inatividade`): "Conexão pausada por inatividade — [Reconectar]".
 * - Trava 3 (`pausado_background`): aviso com reconexão manual caso ainda pausada.
 */
export const BannerEstadoConexaoSessao: React.FC<BannerEstadoConexaoSessaoProps> = ({
  mesaAtiva,
  estadoConexao,
  ehMestre = false,
  avisoSessao,
  onReconectar,
  onSairDaSessao,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 800;

  if (
    !mesaAtiva ||
    estadoConexao === 'conectado' ||
    estadoConexao === 'desconectado'
  ) {
    return null;
  }

  const isInatividade = estadoConexao === 'pausado_inatividade';
  const isEncerradaMestre = estadoConexao === 'encerrada_mestre';

  const mensagem = isInatividade
    ? '⏸️ Conexão pausada por inatividade'
    : isEncerradaMestre
    ? `🛑 ${
        avisoSessao ||
        `A sessão "${mesaAtiva.nome}" foi pausada pelo Mestre. A conexão em tempo real foi encerrada.`
      }`
    : '🌙 Conexão pausada em segundo plano';

  return (
    <View
      style={[
        styles.statusBannerWrap,
        isEncerradaMestre ? styles.statusBannerEncerrada : styles.statusBannerPausada,
      ]}
    >
      <View style={[styles.bannerContent, isDesktop && styles.desktopMaxWidth]}>
        <Text style={styles.statusBannerText} numberOfLines={2}>
          {mensagem}
        </Text>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={styles.btnReconectar}
            onPress={onReconectar}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={
              ehMestre && isEncerradaMestre ? 'Retomar sessão como Mestre' : 'Reconectar à sessão'
            }
          >
            <Text style={styles.btnReconectarText}>
              {ehMestre && isEncerradaMestre ? '▶️ Retomar Sessão' : 'Reconectar'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnSairStatus}
            onPress={onSairDaSessao}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Sair da sessão"
          >
            <Text style={styles.btnSairStatusText}>Sair</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  desktopMaxWidth: {
    maxWidth: 1300,
    alignSelf: 'center',
  },
  homeBannerWrap: {
    backgroundColor: '#1B4332',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.success,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  statusBannerWrap: {
    borderBottomWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  statusBannerPausada: {
    backgroundColor: '#78350F',
    borderBottomColor: COLORS.gold,
  },
  statusBannerEncerrada: {
    backgroundColor: '#6B1414',
    borderBottomColor: '#C43030',
  },
  bannerContent: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  homeBannerText: {
    flex: 1,
    minWidth: 160,
    color: '#D8F3DC',
    fontSize: 13,
    fontWeight: '600',
  },
  homeBannerNome: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  statusBannerText: {
    flex: 1,
    minWidth: 180,
    color: '#FEF3C7',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  btnVoltarMesa: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 6,
  },
  btnVoltarMesaText: {
    color: '#1F1A17',
    fontSize: 12,
    fontWeight: 'bold',
  },
  btnSairHome: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  btnSairHomeText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
  btnReconectar: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 6,
  },
  btnReconectarText: {
    color: '#1F1A17',
    fontSize: 12,
    fontWeight: 'bold',
  },
  btnSairStatus: {
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  btnSairStatusText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: 'bold',
  },
});
