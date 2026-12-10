import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { buscarRegraCondicao } from '../data/regras';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';

export { buscarRegraCondicao };

export interface ModalDetalheCondicaoProps {
  nomeCondicao: string | null;
  onFechar: () => void;
  onEditarCondicoes?: () => void;
}

export const ModalDetalheCondicao: React.FC<ModalDetalheCondicaoProps> = ({
  nomeCondicao,
  onFechar,
  onEditarCondicoes,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  if (!nomeCondicao) return null;

  const regra = buscarRegraCondicao(nomeCondicao);

  return (
    <Modal
      visible={!!nomeCondicao}
      transparent
      animationType="fade"
      onRequestClose={onFechar}
    >
      <TouchableWithoutFeedback onPress={onFechar}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.card}>
              <View style={styles.header}>
                <View style={styles.headerCol}>
                  <Text style={styles.title} numberOfLines={2}>
                    ⚠️ {regra?.nome || nomeCondicao}
                  </Text>
                  <Text style={styles.subtitle}>
                    {regra ? `${regra.tipo} • ${regra.livroFonte}` : 'Condição / Efeito personalizado da mesa'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.btnClose}
                  onPress={onFechar}
                  activeOpacity={0.8}
                  accessibilityLabel="Fechar detalhe da condição"
                >
                  <Text style={styles.btnCloseText}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.body}>
                <ScrollView style={styles.descScroll}>
                  <Text style={styles.desc}>
                    {regra
                      ? regra.descricao
                      : 'Esta condição foi adicionada manualmente na mesa e não consta no catálogo padrão de condições oficiais do Tormenta RPG.'}
                  </Text>
                </ScrollView>

                <View style={styles.footerRow}>
                  {onEditarCondicoes && (
                    <TouchableOpacity
                      style={styles.btnEditar}
                      onPress={() => {
                        onFechar();
                        onEditarCondicoes();
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.btnEditarText}>✎ Gerenciar Condições</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.btnFechar}
                    onPress={onFechar}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.btnFecharText}>Fechar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '84%',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D97706',
    overflow: 'hidden',
  },
  header: {
    backgroundColor: '#78350F',
    paddingHorizontal: 15,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerCol: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    color: '#FEF3C7',
    fontSize: 15.5,
    fontWeight: 'bold',
  },
  subtitle: {
    color: '#FDE68A',
    fontSize: 11.5,
    marginTop: 2,
  },
  btnClose: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCloseText: {
    color: COLORS.white,
    fontSize: 13.5,
    fontWeight: 'bold',
  },
  body: {
    padding: 15,
    gap: 14,
    flexShrink: 1,
  },
  descScroll: {
    maxHeight: 280,
  },
  desc: {
    fontSize: 13.5,
    color: COLORS.text,
    lineHeight: 20,
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
  },
  btnEditar: {
    backgroundColor: COLORS.surfaceVariant,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  btnEditarText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.accentDarkText,
  },
  btnFechar: {
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  btnFecharText: {
    fontSize: 12.5,
    fontWeight: 'bold',
    color: COLORS.white,
  },
});
