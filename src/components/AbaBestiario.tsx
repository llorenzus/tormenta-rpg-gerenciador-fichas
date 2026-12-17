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
  View,
} from 'react-native';
import {
  bestiarioOficial,
  formatarAtaqueMonstro,
  formatarAtributoMonstro,
  getLivrosFonteMonstro,
  MonstroData,
  TIPOS_CRIATURA_BESTIARIO,
} from '../data/bestiario';
import { clonarMonstroParaCustomizado } from '../storage/bestiarioStorage';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import { ModalEditorMonstro } from './ModalEditorMonstro';

export type FiltroOrigemBestiario = 'todos' | 'oficial' | 'customizado';

interface Props {
  monstrosCustomizados: MonstroData[];
  isDesktop?: boolean;
  onSalvarMonstroCustomizado: (monstro: MonstroData) => Promise<void> | void;
  onExcluirMonstroCustomizado: (id: string) => Promise<void> | void;
  /** Quando há uma mesa/sessão onde o usuário é Mestre, permite adicionar direto ao combate */
  podeAdicionarNaSessao?: boolean;
  onAdicionarMonstroNaSessao?: (monstro: MonstroData) => Promise<void> | void;
}

function formatarMod(valor: number): string {
  const mod = Math.floor((valor - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export const AbaBestiario: React.FC<Props> = ({
  monstrosCustomizados,
  isDesktop = false,
  onSalvarMonstroCustomizado,
  onExcluirMonstroCustomizado,
  podeAdicionarNaSessao = false,
  onAdicionarMonstroNaSessao,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(criarEstilos);

  const [busca, setBusca] = useState('');
  const [tipoCriaturaSel, setTipoCriaturaSel] = useState<string>('Todos');
  const [monstroDetalhe, setMonstroDetalhe] = useState<MonstroData | null>(null);
  const [modalClonarManualVisivel, setModalClonarManualVisivel] = useState(false);
  const [buscaManual, setBuscaManual] = useState('');
  const [editorVisivel, setEditorVisivel] = useState(false);
  const [monstroEmEdicao, setMonstroEmEdicao] = useState<MonstroData | null>(null);

  const todosMonstros = useMemo(() => {
    const custom = monstrosCustomizados.map((m) => ({ ...m, customizado: true }));
    const termo = busca.trim().toLowerCase();
    const tipoAlvo = tipoCriaturaSel.trim().toLowerCase();
    return custom.filter((m) => {
      if (tipoCriaturaSel !== 'Todos') {
        const tipoMonstro = (m.tipo || '').trim().toLowerCase();
        if (!tipoMonstro.includes(tipoAlvo)) return false;
      }
      if (!termo) return true;
      const alvo = `${m.nome} ${m.tipo} ${m.tamanho} nd ${m.nd}`.toLowerCase();
      return alvo.includes(termo);
    }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { ignorePunctuation: true }));
  }, [monstrosCustomizados, busca, tipoCriaturaSel]);

  const handleAbrirNovo = () => {
    setMonstroEmEdicao(null);
    setEditorVisivel(true);
  };

  const handleEditar = (monstro: MonstroData) => {
    setMonstroDetalhe(null);
    setMonstroEmEdicao(monstro);
    setEditorVisivel(true);
  };

  const handleClonar = (monstro: MonstroData) => {
    const clone = clonarMonstroParaCustomizado(monstro);
    setMonstroDetalhe(null);
    setMonstroEmEdicao(clone);
    setEditorVisivel(true);
  };

  const handleExcluir = (monstro: MonstroData) => {
    const executar = async () => {
      await onExcluirMonstroCustomizado(monstro.id);
      setMonstroDetalhe(null);
    };
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Excluir "${monstro.nome}"?`)) {
        void executar();
      }
      return;
    }
    Alert.alert('Excluir monstro', `Deseja excluir "${monstro.nome}" do seu bestiário?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => void executar() },
    ]);
  };

  const handleAdicionarSessao = async (monstro: MonstroData) => {
    if (!onAdicionarMonstroNaSessao) return;
    await onAdicionarMonstroNaSessao(monstro);
    setMonstroDetalhe(null);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.toolbarWrap, isDesktop && styles.desktopMaxWidth]}>
        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            value={busca}
            onChangeText={setBusca}
            placeholder="Buscar nos meus monstros por nome, tipo ou ND..."
            placeholderTextColor={colors.placeholder}
          />
          <TouchableOpacity
            style={styles.btnClonarManual}
            onPress={() => {
              setBuscaManual('');
              setModalClonarManualVisivel(true);
            }}
          >
            <Text style={styles.btnClonarManualText}>📖 Clonar Manual</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.btnCriar} onPress={handleAbrirNovo}>
            <Text style={styles.btnCriarText}>+ Criar Monstro</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.filterRow}>
          {(['Todos', ...TIPOS_CRIATURA_BESTIARIO] as const).map((tipo) => (
            <TouchableOpacity
              key={`meu_tipo_${tipo}`}
              style={[
                styles.filterChip,
                tipoCriaturaSel === tipo && styles.filterChipActive,
              ]}
              onPress={() => setTipoCriaturaSel(tipo)}
            >
              <Text
                style={[
                  styles.filterChipText,
                  tipoCriaturaSel === tipo && styles.filterChipTextActive,
                ]}
              >
                {tipo}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView
        style={styles.listScroll}
        contentContainerStyle={[
          styles.listContent,
          isDesktop && styles.desktopMaxWidth,
        ]}
      >
        {todosMonstros.length === 0 ? (
          <View style={styles.emptyWrap}>
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>🐉 Nenhum monstro criado ainda</Text>
              <Text style={styles.emptyDesc}>
                Crie monstros personalizados para suas sessões ou clone criaturas dos manuais para adaptar.
                Os monstros oficiais ficam disponíveis para consulta no Compêndio de Regras.
              </Text>
              <View style={styles.emptyActionsRow}>
                <TouchableOpacity style={styles.btnCriar} onPress={handleAbrirNovo}>
                  <Text style={styles.btnCriarText}>+ Criar Monstro</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.btnClonarManual}
                  onPress={() => {
                    setBuscaManual('');
                    setModalClonarManualVisivel(true);
                  }}
                >
                  <Text style={styles.btnClonarManualText}>📖 Clonar dos Manuais</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : (
          <View style={[styles.grid, isDesktop && styles.gridDesktop]}>
            {todosMonstros.map((monstro) => (
              <TouchableOpacity
                key={`${monstro.customizado ? 'c' : 'o'}_${monstro.id}`}
                style={[styles.card, isDesktop && styles.cardDesktop]}
                onPress={() => setMonstroDetalhe(monstro)}
                activeOpacity={0.85}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {monstro.nome}
                    </Text>
                    <Text style={styles.cardSub} numberOfLines={1}>
                      {monstro.dadosVida || monstro.tipo} • {monstro.tamanho}
                    </Text>
                  </View>
                  <View style={styles.ndBadge}>
                    <Text style={styles.ndBadgeText}>ND {monstro.nd}</Text>
                  </View>
                </View>

                <View style={styles.statsRow}>
                  <View style={styles.statPill}>
                    <Text style={styles.statPillText}>PV {monstro.pv}</Text>
                  </View>
                  <View style={styles.statPill}>
                    <Text style={styles.statPillText}>CA {monstro.ca}</Text>
                  </View>
                  <View style={styles.statPill}>
                    <Text style={styles.statPillText}>
                      Ini {monstro.iniciativa >= 0 ? `+${monstro.iniciativa}` : monstro.iniciativa}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.origemBadge,
                      monstro.customizado ? styles.origemCustom : styles.origemOficial,
                    ]}
                  >
                    <Text
                      style={[
                        styles.origemBadgeText,
                        monstro.customizado
                          ? styles.origemCustomText
                          : styles.origemOficialText,
                      ]}
                    >
                      {monstro.customizado ? 'Custom' : 'Manual'}
                    </Text>
                  </View>
                </View>

                {monstro.ataquesCorpoACorpo.length > 0 && (
                  <Text style={styles.cardAttack} numberOfLines={1}>
                    ⚔️ {formatarAtaqueMonstro(monstro.ataquesCorpoACorpo[0])}
                  </Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Modal de Detalhe / Stat Block do Monstro */}
      <Modal
        visible={Boolean(monstroDetalhe)}
        animationType="slide"
        onRequestClose={() => setMonstroDetalhe(null)}
      >
        {monstroDetalhe && (
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setMonstroDetalhe(null)}
                style={styles.modalBackBtn}
              >
                <Text style={styles.modalBackText}>✕ Fechar</Text>
              </TouchableOpacity>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {monstroDetalhe.nome} (ND {monstroDetalhe.nd})
              </Text>
              <View style={{ width: 64 }} />
            </View>

            <ScrollView contentContainerStyle={styles.modalContent}>
              <View style={styles.statBlockCard}>
                <Text style={styles.statBlockMeta}>
                  {monstroDetalhe.dadosVida || monstroDetalhe.tipo}, {monstroDetalhe.tamanho}
                  {monstroDetalhe.tendencia ? `, ${monstroDetalhe.tendencia}` : ''}
                </Text>

                <View style={styles.statGrid}>
                  <View style={styles.statBox}>
                    <Text style={styles.statBoxLabel}>PV</Text>
                    <Text style={styles.statBoxValue}>{monstroDetalhe.pv}</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statBoxLabel}>CA</Text>
                    <Text style={styles.statBoxValue}>{monstroDetalhe.ca}</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statBoxLabel}>Iniciativa</Text>
                    <Text style={styles.statBoxValue}>
                      {monstroDetalhe.iniciativa >= 0
                        ? `+${monstroDetalhe.iniciativa}`
                        : monstroDetalhe.iniciativa}
                    </Text>
                  </View>
                </View>

                <Text style={styles.statLine}>
                  <Text style={styles.statBold}>Resistências: </Text>
                  Fort {monstroDetalhe.resistencias.fortitude >= 0 ? '+' : ''}
                  {monstroDetalhe.resistencias.fortitude}, Ref{' '}
                  {monstroDetalhe.resistencias.reflexos >= 0 ? '+' : ''}
                  {monstroDetalhe.resistencias.reflexos}, Von{' '}
                  {monstroDetalhe.resistencias.vontade >= 0 ? '+' : ''}
                  {monstroDetalhe.resistencias.vontade}
                </Text>

                {Boolean(monstroDetalhe.deslocamento) && (
                  <Text style={styles.statLine}>
                    <Text style={styles.statBold}>Deslocamento: </Text>
                    {monstroDetalhe.deslocamento}
                  </Text>
                )}

                {Boolean(monstroDetalhe.sentidos) && (
                  <Text style={styles.statLine}>
                    <Text style={styles.statBold}>Sentidos: </Text>
                    {monstroDetalhe.sentidos}
                  </Text>
                )}

                {monstroDetalhe.ataquesCorpoACorpo.length > 0 && (
                  <Text style={styles.statLine}>
                    <Text style={styles.statBold}>Ataques Corpo-a-Corpo: </Text>
                    {monstroDetalhe.ataquesCorpoACorpo.map(formatarAtaqueMonstro).join('; ')}
                  </Text>
                )}

                {monstroDetalhe.ataquesDistancia.length > 0 && (
                  <Text style={styles.statLine}>
                    <Text style={styles.statBold}>Ataques à Distância: </Text>
                    {monstroDetalhe.ataquesDistancia.map(formatarAtaqueMonstro).join('; ')}
                  </Text>
                )}

                <Text style={styles.statLine}>
                  <Text style={styles.statBold}>Habilidades: </Text>
                  For {formatarAtributoMonstro(monstroDetalhe.atributos.for, true)},{' '}
                  Des {formatarAtributoMonstro(monstroDetalhe.atributos.des, true)},{' '}
                  Con {formatarAtributoMonstro(monstroDetalhe.atributos.con, true)},{' '}
                  Int {formatarAtributoMonstro(monstroDetalhe.atributos.int, true)},{' '}
                  Sab {formatarAtributoMonstro(monstroDetalhe.atributos.sab, true)},{' '}
                  Car {formatarAtributoMonstro(monstroDetalhe.atributos.car, true)}
                </Text>

                {monstroDetalhe.pericias.length > 0 && (
                  <Text style={styles.statLine}>
                    <Text style={styles.statBold}>Perícias: </Text>
                    {monstroDetalhe.pericias.join(', ')}
                  </Text>
                )}

                {[...monstroDetalhe.ataquesCorpoACorpo, ...monstroDetalhe.ataquesDistancia].flatMap(
                  (atk, aIdx) =>
                    typeof atk !== 'string' && atk.efeito_especial?.length
                      ? atk.efeito_especial.map((ef, eIdx) => (
                          <Text
                            key={`det_ef_${aIdx}_${eIdx}`}
                            style={styles.statLine}
                          >
                            <Text style={styles.statBold}>
                              {ef.nome} ({atk.nome}):{' '}
                            </Text>
                            {ef.descricao}
                          </Text>
                        ))
                      : []
                )}

                {monstroDetalhe.habilidadesEspeciais.map((hab, idx) => (
                  <Text key={`det_hab_${idx}`} style={styles.statLine}>
                    <Text style={styles.statBold}>{hab.nome}: </Text>
                    {hab.descricao}
                  </Text>
                ))}

                {Boolean(monstroDetalhe.tesouro) && (
                  <Text style={styles.statLine}>
                    <Text style={styles.statBold}>Tesouro: </Text>
                    {monstroDetalhe.tesouro}
                  </Text>
                )}

                {Boolean(monstroDetalhe.descricao) && (
                  <View style={styles.loreBox}>
                    <Text style={styles.loreTitle}>Descrição & Táticas</Text>
                    <Text style={styles.loreText}>{monstroDetalhe.descricao}</Text>
                  </View>
                )}

                {(getLivrosFonteMonstro(monstroDetalhe).length > 0 || Boolean(monstroDetalhe.aventuras?.length)) && (
                  <Text style={styles.fonteText}>
                    {[
                      getLivrosFonteMonstro(monstroDetalhe).length > 0
                        ? `Fonte: ${getLivrosFonteMonstro(monstroDetalhe).join(', ')}`
                        : null,
                      monstroDetalhe.aventuras?.length
                        ? `${monstroDetalhe.aventuras.length > 1 ? 'Aventuras' : 'Aventura'}: ${monstroDetalhe.aventuras.join(', ')}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                )}
              </View>

              <View style={styles.detailActions}>
                {podeAdicionarNaSessao && onAdicionarMonstroNaSessao && (
                  <TouchableOpacity
                    style={[styles.detailBtn, styles.detailBtnPrimary]}
                    onPress={() => void handleAdicionarSessao(monstroDetalhe)}
                  >
                    <Text style={styles.detailBtnPrimaryText}>
                      ⚔️ Adicionar à Sessão Ativa
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.detailBtn}
                  onPress={() => handleClonar(monstroDetalhe)}
                >
                  <Text style={styles.detailBtnText}>
                    📋 Clonar / Criar Variante
                  </Text>
                </TouchableOpacity>

                {monstroDetalhe.customizado && (
                  <>
                    <TouchableOpacity
                      style={styles.detailBtn}
                      onPress={() => handleEditar(monstroDetalhe)}
                    >
                      <Text style={styles.detailBtnText}>✏️ Editar Monstro</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.detailBtn, styles.detailBtnDanger]}
                      onPress={() => handleExcluir(monstroDetalhe)}
                    >
                      <Text style={styles.detailBtnDangerText}>🗑️ Excluir</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>

      {/* Modal Clonar dos Manuais */}
      <Modal
        visible={modalClonarManualVisivel}
        transparent
        animationType="fade"
        onRequestClose={() => setModalClonarManualVisivel(false)}
      >
        <View style={styles.clonarBackdrop}>
          <View style={styles.clonarCard}>
            <Text style={styles.clonarTitle}>📖 Clonar Monstro dos Manuais</Text>
            <TextInput
              style={styles.searchInput}
              value={buscaManual}
              onChangeText={setBuscaManual}
              placeholder="Buscar no bestiário oficial..."
              placeholderTextColor={colors.placeholder}
            />
            <ScrollView style={{ maxHeight: 320, marginVertical: 10 }}>
              {bestiarioOficial
                .filter((m) => {
                  const t = buscaManual.trim().toLowerCase();
                  if (!t) return true;
                  return `${m.nome} ${m.tipo} nd ${m.nd}`.toLowerCase().includes(t);
                })
                .map((m) => (
                  <TouchableOpacity
                    key={`clonar_${m.id}`}
                    style={styles.clonarItem}
                    onPress={() => {
                      setModalClonarManualVisivel(false);
                      handleClonar(m);
                    }}
                  >
                    <View style={styles.cardHeader}>
                      <Text style={styles.cardTitle}>{m.nome}</Text>
                      <View style={styles.ndBadge}>
                        <Text style={styles.ndBadgeText}>ND {m.nd}</Text>
                      </View>
                    </View>
                    <Text style={styles.cardSub}>
                      {m.dadosVida || m.tipo} • PV {m.pv} • CA {m.ca}
                    </Text>
                  </TouchableOpacity>
                ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.detailBtn}
              onPress={() => setModalClonarManualVisivel(false)}
            >
              <Text style={styles.detailBtnText}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ModalEditorMonstro
        visivel={editorVisivel}
        monstroInicial={monstroEmEdicao}
        onFechar={() => setEditorVisivel(false)}
        onSalvar={onSalvarMonstroCustomizado}
      />
    </View>
  );
};

const criarEstilos = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    desktopMaxWidth: {
      maxWidth: 1120,
      width: '100%',
      alignSelf: 'center',
    },
    toolbarWrap: {
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 8,
      gap: 8,
    },
    searchRow: {
      flexDirection: 'row',
      gap: 8,
      alignItems: 'center',
    },
    searchInput: {
      flex: 1,
      backgroundColor: colors.inputBg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: Platform.OS === 'web' ? 9 : 8,
      color: colors.text,
      fontSize: 14,
    },
    btnCriar: {
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
    },
    btnCriarText: {
      color: colors.white,
      fontWeight: '700',
      fontSize: 13,
    },
    btnClonarManual: {
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: 10,
    },
    btnClonarManualText: {
      color: colors.text,
      fontWeight: '700',
      fontSize: 13,
    },
    emptyWrap: {
      paddingTop: 12,
    },
    emptyActionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
      marginTop: 14,
      justifyContent: 'center',
    },
    clonarBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16,
    },
    clonarCard: {
      width: '100%',
      maxWidth: 520,
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 8,
    },
    clonarTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    clonarItem: {
      padding: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceSubtle,
      marginBottom: 8,
      gap: 4,
    },
    filterRow: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
    },
    filterChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    filterChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    filterChipTextActive: {
      color: colors.white,
    },
    listScroll: {
      flex: 1,
    },
    listContent: {
      padding: 14,
      paddingBottom: 40,
    },
    grid: {
      gap: 10,
    },
    gridDesktop: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 8,
    },
    cardDesktop: {
      width: '48.8%',
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: 8,
    },
    cardTitleWrap: {
      flex: 1,
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    cardSub: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    ndBadge: {
      backgroundColor: colors.primaryDark,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    ndBadgeText: {
      color: colors.gold,
      fontWeight: '800',
      fontSize: 12,
    },
    statsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      alignItems: 'center',
    },
    statPill: {
      backgroundColor: colors.surfaceVariant,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    statPillText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.text,
    },
    origemBadge: {
      marginLeft: 'auto',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      borderWidth: 1,
    },
    origemOficial: {
      backgroundColor: colors.infoBg,
      borderColor: colors.infoBorder,
    },
    origemCustom: {
      backgroundColor: colors.purpleBg,
      borderColor: colors.purpleBorder,
    },
    origemBadgeText: {
      fontSize: 11,
      fontWeight: '700',
    },
    origemOficialText: {
      color: colors.infoText,
    },
    origemCustomText: {
      color: colors.purpleText,
    },
    cardAttack: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    emptyBox: {
      padding: 28,
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 6,
    },
    emptyDesc: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    modalContainer: {
      flex: 1,
      backgroundColor: colors.background,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.primaryDark,
    },
    modalBackBtn: {
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    modalBackText: {
      color: colors.white,
      fontWeight: '700',
      fontSize: 14,
    },
    modalTitle: {
      flex: 1,
      textAlign: 'center',
      color: colors.white,
      fontWeight: '800',
      fontSize: 16,
    },
    modalContent: {
      padding: 14,
      paddingBottom: 40,
      maxWidth: 820,
      width: '100%',
      alignSelf: 'center',
      gap: 12,
    },
    statBlockCard: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 8,
    },
    statBlockMeta: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.accentText,
      fontStyle: 'italic',
    },
    statGrid: {
      flexDirection: 'row',
      gap: 8,
      marginVertical: 4,
    },
    statBox: {
      flex: 1,
      backgroundColor: colors.surfaceVariant,
      borderRadius: 8,
      padding: 8,
      alignItems: 'center',
    },
    statBoxLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    statBoxValue: {
      fontSize: 16,
      fontWeight: '800',
      color: colors.text,
    },
    statLine: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.text,
    },
    statBold: {
      fontWeight: '800',
      color: colors.text,
    },
    loreBox: {
      marginTop: 6,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: 4,
    },
    loreTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.accentText,
    },
    loreText: {
      fontSize: 13,
      lineHeight: 20,
      color: colors.textSecondary,
    },
    fonteText: {
      fontSize: 11,
      color: colors.textSecondary,
      fontStyle: 'italic',
      marginTop: 4,
    },
    detailActions: {
      gap: 8,
    },
    detailBtn: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: 'center',
    },
    detailBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    detailBtnPrimary: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    detailBtnPrimaryText: {
      fontSize: 14,
      fontWeight: '800',
      color: colors.white,
    },
    detailBtnDanger: {
      backgroundColor: colors.dangerBg,
      borderColor: colors.dangerBorder,
    },
    detailBtnDangerText: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.dangerText,
    },
  });
