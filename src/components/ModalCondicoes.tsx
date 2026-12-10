import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { condicoes as CONDICOES_OFICIAIS } from '../data/regras';
import { MAX_CONDICOES_MEMBRO } from '../services/sessionService';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';

export interface ModalCondicoesProps {
  visivel: boolean;
  tituloPersonagem?: string;
  condicoesAtuais: string[];
  salvando?: boolean;
  onSalvar: (novasCondicoes: string[]) => Promise<void> | void;
  onFechar: () => void;
}

function normalizarBusca(texto: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export const ModalCondicoes: React.FC<ModalCondicoesProps> = ({
  visivel,
  tituloPersonagem,
  condicoesAtuais,
  salvando = false,
  onSalvar,
  onFechar,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [busca, setBusca] = useState('');
  const [condicaoCustom, setCondicaoCustom] = useState('');

  useEffect(() => {
    if (visivel) {
      setSelecionadas(Array.isArray(condicoesAtuais) ? [...condicoesAtuais] : []);
      setBusca('');
      setCondicaoCustom('');
    }
  }, [visivel, condicoesAtuais]);

  const mapaSelecionadasNorm = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const item of selecionadas) {
      mapa.set(normalizarBusca(item), item);
    }
    return mapa;
  }, [selecionadas]);

  const condicoesFiltradas = useMemo(() => {
    const termo = normalizarBusca(busca);
    if (!termo) return CONDICOES_OFICIAIS;
    return CONDICOES_OFICIAIS.filter(
      (c) =>
        normalizarBusca(c.nome).includes(termo) ||
        normalizarBusca(c.descricao).includes(termo)
    );
  }, [busca]);

  const handleToggleCondicao = (nome: string) => {
    const nomeLimpo = nome.trim().slice(0, 60);
    if (!nomeLimpo) return;
    const chave = normalizarBusca(nomeLimpo);

    setSelecionadas((prev) => {
      const existe = prev.some((item) => normalizarBusca(item) === chave);
      if (existe) {
        return prev.filter((item) => normalizarBusca(item) !== chave);
      }
      if (prev.length >= MAX_CONDICOES_MEMBRO) {
        return prev;
      }
      return [...prev, nomeLimpo];
    });
  };

  const handleAdicionarCustom = () => {
    const limpo = condicaoCustom.trim().slice(0, 60);
    if (!limpo) return;
    const chave = normalizarBusca(limpo);
    if (!mapaSelecionadasNorm.has(chave) && selecionadas.length < MAX_CONDICOES_MEMBRO) {
      setSelecionadas((prev) => [...prev, limpo]);
    }
    setCondicaoCustom('');
  };

  const handleConfirmar = async () => {
    if (salvando) return;
    await onSalvar(selecionadas);
  };

  return (
    <Modal
      visible={visivel}
      transparent
      animationType="fade"
      onRequestClose={onFechar}
    >
      <TouchableWithoutFeedback onPress={onFechar}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.card}>
              <View style={styles.header}>
                <View style={styles.headerTextCol}>
                  <Text style={styles.title} numberOfLines={1}>
                    ⚠️ Condições de Combate
                  </Text>
                  {tituloPersonagem ? (
                    <Text style={styles.subtitle} numberOfLines={1}>
                      {tituloPersonagem}
                    </Text>
                  ) : null}
                </View>
                <TouchableOpacity
                  style={styles.btnClose}
                  onPress={onFechar}
                  activeOpacity={0.8}
                  accessibilityLabel="Fechar modal de condições"
                >
                  <Text style={styles.btnCloseText}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.body}>
                {/* Condições atualmente ativas */}
                <View style={styles.ativosSection}>
                  <View style={styles.ativosHeaderRow}>
                    <Text style={styles.sectionLabel}>
                      Ativas ({selecionadas.length}/{MAX_CONDICOES_MEMBRO})
                    </Text>
                    {selecionadas.length > 0 && (
                      <TouchableOpacity
                        onPress={() => setSelecionadas([])}
                        activeOpacity={0.75}
                      >
                        <Text style={styles.btnLimparText}>Limpar todas</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {selecionadas.length === 0 ? (
                    <Text style={styles.emptyAtivasText}>
                      Nenhuma condição ativa. Selecione abaixo ou adicione uma condição personalizada.
                    </Text>
                  ) : (
                    <View style={styles.chipsWrap}>
                      {selecionadas.map((cond) => (
                        <TouchableOpacity
                          key={cond}
                          style={styles.chipAtivo}
                          onPress={() => handleToggleCondicao(cond)}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.chipAtivoText}>⚠️ {cond}</Text>
                          <Text style={styles.chipAtivoRemove}>✕</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>

                {/* Condição personalizada */}
                <View style={styles.customRow}>
                  <TextInput
                    style={styles.input}
                    value={condicaoCustom}
                    onChangeText={setCondicaoCustom}
                    placeholder="Condição ou efeito personalizado (ex: Inspirado, Bênção)"
                    placeholderTextColor={COLORS.textSecondary}
                    maxLength={60}
                    onSubmitEditing={handleAdicionarCustom}
                  />
                  <TouchableOpacity
                    style={[
                      styles.btnAddCustom,
                      (!condicaoCustom.trim() || selecionadas.length >= MAX_CONDICOES_MEMBRO) &&
                        styles.btnDisabled,
                    ]}
                    onPress={handleAdicionarCustom}
                    disabled={!condicaoCustom.trim() || selecionadas.length >= MAX_CONDICOES_MEMBRO}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.btnAddCustomText}>+ Add</Text>
                  </TouchableOpacity>
                </View>

                {/* Busca no catálogo oficial de Tormenta RPG */}
                <TextInput
                  style={styles.input}
                  value={busca}
                  onChangeText={setBusca}
                  placeholder="🔍 Filtrar condições oficiais do Tormenta RPG..."
                  placeholderTextColor={COLORS.textSecondary}
                />

                <ScrollView
                  style={styles.listaScroll}
                  contentContainerStyle={styles.listaContent}
                  keyboardShouldPersistTaps="handled"
                >
                  {condicoesFiltradas.map((item) => {
                    const ativa = mapaSelecionadasNorm.has(normalizarBusca(item.nome));
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[styles.condRow, ativa && styles.condRowAtiva]}
                        onPress={() => handleToggleCondicao(item.nome)}
                        activeOpacity={0.8}
                      >
                        <View style={styles.condRowTop}>
                          <Text style={[styles.condNome, ativa && styles.condNomeAtiva]}>
                            {ativa ? '☑ ' : '☐ '}
                            {item.nome}
                          </Text>
                          <Text style={styles.condFonte}>{item.livroFonte}</Text>
                        </View>
                        <Text style={styles.condDesc} numberOfLines={3}>
                          {item.descricao}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}

                  {condicoesFiltradas.length === 0 && (
                    <Text style={styles.emptyBuscaText}>
                      Nenhuma condição oficial encontrada para "{busca}". Você pode adicioná-la
                      como condição personalizada acima.
                    </Text>
                  )}
                </ScrollView>
              </View>

              <View style={styles.footer}>
                <TouchableOpacity
                  style={styles.btnCancelar}
                  onPress={onFechar}
                  disabled={salvando}
                  activeOpacity={0.8}
                >
                  <Text style={styles.btnCancelarText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btnSalvar, salvando && styles.btnDisabled]}
                  onPress={handleConfirmar}
                  disabled={salvando}
                  activeOpacity={0.85}
                >
                  <Text style={styles.btnSalvarText}>
                    {salvando ? 'Salvando...' : '✓ Salvar Condições'}
                  </Text>
                </TouchableOpacity>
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
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  header: {
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: 'bold',
  },
  subtitle: {
    color: '#FFEAA7',
    fontSize: 12,
    marginTop: 2,
  },
  btnClose: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCloseText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: 'bold',
  },
  body: {
    padding: 14,
    gap: 10,
    flexShrink: 1,
  },
  ativosSection: {
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    gap: 6,
  },
  ativosHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  btnLimparText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.danger,
  },
  emptyAtivasText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chipAtivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipAtivoText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.warningTextStrong,
  },
  chipAtivoRemove: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.warningTextStrong,
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.text,
  },
  btnAddCustom: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
  },
  btnAddCustomText: {
    color: COLORS.white,
    fontSize: 12.5,
    fontWeight: 'bold',
  },
  listaScroll: {
    maxHeight: 280,
  },
  listaContent: {
    gap: 8,
    paddingBottom: 6,
  },
  condRow: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  condRowAtiva: {
    backgroundColor: COLORS.warningBgSoft,
    borderColor: '#D97706',
  },
  condRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  condNome: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.text,
  },
  condNomeAtiva: {
    color: COLORS.warningTextStrong,
  },
  condFonte: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
  },
  condDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  emptyBuscaText: {
    textAlign: 'center',
    fontSize: 12.5,
    color: COLORS.textSecondary,
    paddingVertical: 14,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceVariant,
  },
  btnCancelar: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  btnCancelarText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  btnSalvar: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
  },
  btnSalvarText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
