import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { ThemeColors } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeContext';
import {
  AbaKey,
  AbaInfo,
  TODAS_AS_ABAS,
  ORDEM_ABAS_PADRAO,
} from '../models/abas';

export { AbaKey, AbaInfo, TODAS_AS_ABAS, ORDEM_ABAS_PADRAO };

interface Props {
  visivel: boolean;
  ordemAtual: AbaKey[];
  abasOcultas?: string[];
  onFechar: () => void;
  onSalvarOrdem: (novaOrdem: AbaKey[]) => void;
  onSalvarAbasOcultas?: (novasOcultas: string[]) => void;
}

export const ModalReordenarAbas: React.FC<Props> = ({
  visivel,
  ordemAtual,
  abasOcultas,
  onFechar,
  onSalvarOrdem,
  onSalvarAbasOcultas,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useThemedStyles(criarStyles);
  const { height: windowHeight } = useWindowDimensions();
  const [listaOrdem, setListaOrdem] = React.useState<AbaKey[]>(ordemAtual);
  const [ocultas, setOcultas] = React.useState<string[]>(abasOcultas || []);

  React.useEffect(() => {
    if (visivel && Array.isArray(ordemAtual) && ordemAtual.length > 0) {
      setListaOrdem(ordemAtual);
    }
  }, [visivel, JSON.stringify(ordemAtual)]);

  React.useEffect(() => {
    if (visivel) {
      setOcultas(Array.isArray(abasOcultas) ? abasOcultas : []);
    }
  }, [visivel, JSON.stringify(abasOcultas)]);

  const moverParaCima = (index: number) => {
    if (index <= 0) return;
    setListaOrdem((prev) => {
      const nova = [...prev];
      const item = nova[index];
      nova[index] = nova[index - 1];
      nova[index - 1] = item;
      onSalvarOrdem(nova);
      return nova;
    });
  };

  const moverParaBaixo = (index: number) => {
    setListaOrdem((prev) => {
      if (index >= prev.length - 1) return prev;
      const nova = [...prev];
      const item = nova[index];
      nova[index] = nova[index + 1];
      nova[index + 1] = item;
      onSalvarOrdem(nova);
      return nova;
    });
  };

  const alternarOcultar = (chave: AbaKey) => {
    const jaOculta = ocultas.includes(chave);
    if (!jaOculta) {
      // Regra de segurança: não pode ocultar todas as abas (deve restar pelo menos 1 visível)
      const visiveisRestantes = listaOrdem.filter((k) => k !== chave && !ocultas.includes(k));
      if (visiveisRestantes.length === 0) {
        return;
      }
      const novas = [...ocultas, chave];
      setOcultas(novas);
      onSalvarAbasOcultas?.(novas);
    } else {
      const novas = ocultas.filter((k) => k !== chave);
      setOcultas(novas);
      onSalvarAbasOcultas?.(novas);
    }
  };

  const restaurarPadrao = () => {
    setListaOrdem(ORDEM_ABAS_PADRAO);
    setOcultas([]);
    onSalvarOrdem(ORDEM_ABAS_PADRAO);
    onSalvarAbasOcultas?.([]);
  };

  const modalBoxHeight = Math.min(windowHeight * 0.85, 640);

  return (
    <Modal
      visible={visivel}
      transparent
      animationType="fade"
      onRequestClose={onFechar}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <View style={[styles.modalBox, { height: modalBoxHeight, maxHeight: windowHeight * 0.9 }]}>
          {/* Cabeçalho */}
          <View style={styles.header}>
            <View style={styles.headerInfo}>
              <Text style={styles.titulo}>⚙️ Organizar e Ocultar Abas</Text>
              <Text style={styles.subtitulo}>
                Personalize a sequência das abas ou oculte aquelas que seu personagem não utiliza.
              </Text>
            </View>
            <TouchableOpacity style={styles.btnFechar} onPress={onFechar}>
              <Text style={styles.btnFecharText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Lista Reordenável e Ocultável */}
          <ScrollView
            style={styles.listaScroll}
            contentContainerStyle={styles.listaContent}
            keyboardShouldPersistTaps="handled"
          >
            {listaOrdem.map((chave, index) => {
              const info = TODAS_AS_ABAS[chave];
              if (!info) return null;
              const isFirst = index === 0;
              const isLast = index === listaOrdem.length - 1;
              const isOculta = ocultas.includes(chave);

              return (
                <View key={chave} style={[styles.itemRow, isOculta && styles.itemRowOculta]}>
                  <View style={[styles.posicaoBadge, isOculta && styles.posicaoBadgeOculta]}>
                    <Text style={[styles.posicaoText, isOculta && styles.posicaoTextOculta]}>
                      {isOculta ? '—' : `${index + 1}º`}
                    </Text>
                  </View>

                  <View style={[styles.iconeBox, isOculta && styles.iconeBoxOculta]}>
                    <Text style={styles.iconeText}>{info.icone}</Text>
                  </View>

                  <View style={styles.infoCol}>
                    <View style={styles.abaNomeRow}>
                      <Text style={[styles.abaNomeText, isOculta && styles.abaNomeTextOculta]}>
                        {info.titulo}
                      </Text>
                      {isOculta && (
                        <View style={styles.badgeOculta}>
                          <Text style={styles.badgeOcultaText}>OCULTA</Text>
                        </View>
                      )}
                    </View>
                    <Text style={[styles.abaSubText, isOculta && styles.abaSubTextOculta]}>
                      {chave === 'atributos' ? 'PV, PM, PA, CA, Atributos e Resistências' : ''}
                      {chave === 'manobras' ? 'Posturas e Golpes Marciais (PE)' : ''}
                      {chave === 'habilidades_classe' ? 'Habilidades e características de classe' : ''}
                      {chave === 'talentos' ? 'Talentos de combate, perícia, etc.' : ''}
                      {chave === 'magias' ? 'Grimório de Magias (Níveis 0 a 9)' : ''}
                      {chave === 'equipamentos' ? 'Armas, Armaduras, Escudos e Tibares' : ''}
                      {chave === 'pericias' ? 'Lista completa de perícias do Tormenta' : ''}
                      {chave === 'dados_cadastrais' ? 'Nome, Classe, Raça, Nível...' : ''}
                      {chave === 'habilidades_raca' ? 'Traços e habilidades da raça' : ''}
                    </Text>
                  </View>

                  {/* Botão de Alternar Visibilidade */}
                  <TouchableOpacity
                    style={[styles.btnVisibilidade, isOculta && styles.btnVisibilidadeOculta]}
                    onPress={() => alternarOcultar(chave)}
                    activeOpacity={0.7}
                    accessibilityLabel={isOculta ? `Exibir aba ${info.titulo}` : `Ocultar aba ${info.titulo}`}
                  >
                    <Text style={[styles.btnVisibilidadeText, isOculta && styles.btnVisibilidadeTextOculta]}>
                      {isOculta ? '🙈 Oculta' : '👁️ Visível'}
                    </Text>
                  </TouchableOpacity>

                  {/* Botões de Mover */}
                  <View style={styles.botoesMoverRow}>
                    <TouchableOpacity
                      style={[styles.btnMover, isFirst && styles.btnMoverDisabled]}
                      onPress={() => moverParaCima(index)}
                      disabled={isFirst}
                      activeOpacity={0.6}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    >
                      <Text style={[styles.btnMoverText, isFirst && styles.btnMoverTextDisabled]}>
                        ▲ Subir
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.btnMover, isLast && styles.btnMoverDisabled]}
                      onPress={() => moverParaBaixo(index)}
                      disabled={isLast}
                      activeOpacity={0.6}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    >
                      <Text style={[styles.btnMoverText, isLast && styles.btnMoverTextDisabled]}>
                        ▼ Descer
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          {/* Rodapé com Ações */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.btnRestaurar}
              onPress={restaurarPadrao}
              activeOpacity={0.7}
            >
              <Text style={styles.btnRestaurarText}>↺ Restaurar Padrão</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.btnConcluir}
              onPress={onFechar}
              activeOpacity={0.8}
            >
              <Text style={styles.btnConcluirText}>Concluir</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const criarStyles = (COLORS: ThemeColors) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  modalBox: {
    width: '100%',
    maxWidth: 620,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: COLORS.surfaceVariant,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  headerInfo: {
    flex: 1,
  },
  titulo: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.accentText,
  },
  subtitulo: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
    lineHeight: 16,
  },
  btnFechar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnFecharText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  listaScroll: {
    flex: 1,
  },
  listaContent: {
    padding: 12,
    gap: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceVariant,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  itemRowOculta: {
    opacity: 0.65,
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: COLORS.border,
  },
  posicaoBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(200,157,60,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posicaoBadgeOculta: {
    backgroundColor: 'rgba(0,0,0,0.06)',
  },
  posicaoText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.goldText,
  },
  posicaoTextOculta: {
    color: COLORS.textSecondary,
  },
  iconeBox: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconeBoxOculta: {
    opacity: 0.5,
  },
  iconeText: {
    fontSize: 18,
  },
  infoCol: {
    flex: 1,
    marginRight: 4,
  },
  abaNomeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  abaNomeText: {
    fontSize: 13.5,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  abaNomeTextOculta: {
    color: COLORS.textSecondary,
    textDecorationLine: 'line-through',
  },
  badgeOculta: {
    backgroundColor: 'rgba(198, 40, 40, 0.1)',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginLeft: 6,
    borderWidth: 1,
    borderColor: 'rgba(198, 40, 40, 0.25)',
  },
  badgeOcultaText: {
    fontSize: 9.5,
    fontWeight: 'bold',
    color: COLORS.dangerText,
  },
  abaSubText: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  abaSubTextOculta: {
    opacity: 0.6,
  },
  btnVisibilidade: {
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 6,
    backgroundColor: 'rgba(46, 125, 50, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(46, 125, 50, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 74,
  },
  btnVisibilidadeOculta: {
    backgroundColor: 'rgba(198, 40, 40, 0.1)',
    borderColor: 'rgba(198, 40, 40, 0.3)',
  },
  btnVisibilidadeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.successText,
  },
  btnVisibilidadeTextOculta: {
    color: COLORS.dangerText,
  },
  botoesMoverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  btnMover: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 36,
    minWidth: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnMoverDisabled: {
    opacity: 0.35,
    backgroundColor: 'transparent',
  },
  btnMoverText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  btnMoverTextDisabled: {
    color: COLORS.textSecondary,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    backgroundColor: COLORS.surfaceVariant,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  btnRestaurar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.06)',
  },
  btnRestaurarText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: 'bold',
  },
  btnConcluir: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
  },
  btnConcluirText: {
    fontSize: 13,
    color: COLORS.white,
    fontWeight: 'bold',
  },
});

