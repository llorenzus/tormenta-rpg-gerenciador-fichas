import React from 'react';
import {
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ClasseData,
  EquipamentoData,
  GolpeMarcialData,
  MagiaData,
  MonstroData,
  PosturaData,
  RacaData,
  RegraData,
  TalentoData,
  formatarAtaqueMonstro,
  formatarAtributoMonstro,
  isEquipamentoArma,
  isEquipamentoArmaduraOuEscudo,
} from '../data';
import { ThemeColors } from '../theme/colors';
import { useThemedStyles } from '../theme/ThemeContext';

export type ItemDetalheCompendio =
  | { tipo: 'talento'; dado: TalentoData }
  | { tipo: 'magia'; dado: MagiaData }
  | { tipo: 'raca'; dado: RacaData }
  | { tipo: 'classe'; dado: ClasseData }
  | { tipo: 'equipamento'; dado: EquipamentoData }
  | { tipo: 'manobra'; dado: PosturaData | GolpeMarcialData }
  | { tipo: 'regra'; dado: RegraData }
  | { tipo: 'monstro'; dado: MonstroData };

interface Props {
  item: ItemDetalheCompendio | null;
  onFechar: () => void;
}

function sinal(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

export const ModalDetalheCompendio: React.FC<Props> = ({ item, onFechar }) => {
  const styles = useThemedStyles(criarEstilos);

  if (!item) return null;

  const StatBox = ({ label, value }: { label: string; value: string | number }) => (
    <View style={styles.statBox}>
      <Text style={styles.statBoxLabel}>{label}</Text>
      <Text style={styles.statBoxValue}>{String(value)}</Text>
    </View>
  );

  const CampoLinha = ({ label, value }: { label: string; value?: string | number }) => {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    return (
      <Text style={styles.statLine}>
        <Text style={styles.statBold}>{label}: </Text>
        {String(value)}
      </Text>
    );
  };

  const renderConteudo = () => {
    switch (item.tipo) {
      case 'monstro': {
        const m = item.dado;
        return (
          <>
            <View style={styles.card}>
              <Text style={styles.metaSubtitle}>
                {m.dadosVida || m.tipo}, {m.tamanho}
                {m.tendencia ? `, ${m.tendencia}` : ''}
              </Text>
              <View style={styles.statGrid}>
                <StatBox label="ND" value={m.nd} />
                <StatBox label="PV" value={m.pv} />
                <StatBox label="CA" value={m.ca} />
                <StatBox label="Iniciativa" value={sinal(m.iniciativa)} />
              </View>
              <CampoLinha
                label="Resistências"
                value={`Fort ${sinal(m.resistencias.fortitude)}, Ref ${sinal(
                  m.resistencias.reflexos
                )}, Von ${sinal(m.resistencias.vontade)}`}
              />
              <CampoLinha label="Deslocamento" value={m.deslocamento} />
              <CampoLinha label="Sentidos" value={m.sentidos} />
              <CampoLinha
                label="Ataques Corpo-a-Corpo"
                value={m.ataquesCorpoACorpo.map(formatarAtaqueMonstro).join('; ')}
              />
              <CampoLinha
                label="Ataques à Distância"
                value={m.ataquesDistancia.map(formatarAtaqueMonstro).join('; ')}
              />
              <CampoLinha
                label="Habilidades"
                value={`For ${formatarAtributoMonstro(m.atributos.for, true)}, Des ${formatarAtributoMonstro(
                  m.atributos.des,
                  true
                )}, Con ${formatarAtributoMonstro(m.atributos.con, true)}, Int ${formatarAtributoMonstro(
                  m.atributos.int,
                  true
                )}, Sab ${formatarAtributoMonstro(m.atributos.sab, true)}, Car ${formatarAtributoMonstro(
                  m.atributos.car,
                  true
                )}`}
              />
              <CampoLinha label="Perícias" value={m.pericias.join(', ')} />
              <CampoLinha label="Tesouro" value={m.tesouro} />
            </View>

            {(() => {
              const efeitosAtaques = [
                ...m.ataquesCorpoACorpo,
                ...m.ataquesDistancia,
              ].flatMap((atk) =>
                typeof atk !== 'string' && atk.efeito_especial?.length
                  ? atk.efeito_especial.map((ef) => ({
                      ataque: atk.nome,
                      ...ef,
                    }))
                  : []
              );
              if (efeitosAtaques.length === 0) return null;
              return (
                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>Efeitos de Ataques</Text>
                  {efeitosAtaques.map((ef, idx) => (
                    <View key={`ef_atk_${idx}`} style={styles.subCard}>
                      <Text style={styles.subCardTitle}>
                        {ef.nome} ({ef.ataque})
                      </Text>
                      <Text style={styles.bodyText}>{ef.descricao}</Text>
                    </View>
                  ))}
                </View>
              );
            })()}

            {m.habilidadesEspeciais.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Habilidades Especiais</Text>
                {m.habilidadesEspeciais.map((hab, idx) => (
                  <View key={`hab_${idx}`} style={styles.subCard}>
                    <Text style={styles.subCardTitle}>{hab.nome}</Text>
                    <Text style={styles.bodyText}>{hab.descricao}</Text>
                  </View>
                ))}
              </View>
            )}

            {Boolean(m.descricao) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Descrição & Táticas</Text>
                <Text style={styles.bodyText}>{m.descricao}</Text>
              </View>
            )}
          </>
        );
      }

      case 'classe': {
        const c = item.dado;
        return (
          <>
            <View style={styles.card}>
              <Text style={styles.metaSubtitle}>
                {c.tipo === 'Prestigio' ? 'Classe de Prestígio' : 'Classe Básica'}
              </Text>
              <View style={styles.statGrid}>
                <StatBox label="PV Inicial" value={c.pvInicial} />
                <StatBox label="PV / Nível" value={`+${c.pvPorNivel}`} />
                <StatBox label="PM / Nível" value={c.pmPorNivel > 0 ? `+${c.pmPorNivel}` : '0'} />
                <StatBox label="BBA" value={c.bba} />
              </View>
              <CampoLinha label="PM Iniciais" value={c.pmInicial} />
              <CampoLinha label="Perícias Iniciais" value={c.periciasIniciais} />
              <CampoLinha
                label="Perícias de Classe"
                value={c.periciasDeClasse?.join(', ')}
              />
              <CampoLinha label="Proficiências" value={c.proficiencias} />
              <CampoLinha label="Pré-requisitos" value={c.preRequisitos} />
            </View>

            {Boolean(c.descricao) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Descrição</Text>
                <Text style={styles.bodyText}>{c.descricao}</Text>
              </View>
            )}

            {c.habilidades.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>
                  Habilidades de Classe ({c.habilidades.length})
                </Text>
                {c.habilidades.map((h, idx) => (
                  <View key={`chab_${idx}`} style={styles.subCard}>
                    <Text style={styles.subCardTitle}>
                      {h.nivel ? `${h.nivel}º Nível — ` : ''}
                      {h.nome}
                    </Text>
                    <Text style={styles.bodyText}>{h.descricao}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        );
      }

      case 'raca': {
        const r = item.dado;
        return (
          <>
            <View style={styles.card}>
              <View style={styles.statGrid}>
                <StatBox label="Tamanho" value={r.tamanho} />
                <StatBox label="Deslocamento" value={r.deslocamento} />
              </View>
              <CampoLinha label="Modificadores de Atributos" value={r.modificadoresAtributos} />
              <CampoLinha label="Visão" value={r.visao} />
            </View>

            {Boolean(r.descricao) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Descrição</Text>
                <Text style={styles.bodyText}>{r.descricao}</Text>
              </View>
            )}

            {r.tracosRaciais.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>
                  Traços Raciais ({r.tracosRaciais.length})
                </Text>
                {r.tracosRaciais.map((t, idx) => (
                  <View key={`traco_${idx}`} style={styles.subCard}>
                    <Text style={styles.subCardTitle}>{t.nome}</Text>
                    <Text style={styles.bodyText}>{t.descricao}</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        );
      }

      case 'magia': {
        const mg = item.dado;
        return (
          <>
            <View style={styles.card}>
              <View style={styles.statGrid}>
                <StatBox label="Nível" value={`${mg.nivel}º`} />
                <StatBox label="Tipo" value={mg.tipo} />
                <StatBox label="Escola" value={mg.escola} />
              </View>
              <CampoLinha label="Tempo de Execução" value={mg.tempoExecucao} />
              <CampoLinha label="Alcance" value={mg.alcance} />
              <CampoLinha label="Alvo / Área / Efeito" value={mg.alvoAreaEfeito} />
              <CampoLinha label="Duração" value={mg.duracao} />
              <CampoLinha label="Teste de Resistência" value={mg.resistencia} />
              <CampoLinha label="Componente Material" value={mg.componenteMaterial} />
              <CampoLinha label="Custo em XP" value={mg.custoXp} />
            </View>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Efeito da Magia</Text>
              <Text style={styles.bodyText}>{mg.descricao}</Text>
            </View>
          </>
        );
      }

      case 'talento': {
        const t = item.dado;
        return (
          <>
            <View style={styles.card}>
              <View style={styles.statGrid}>
                <StatBox label="Categoria" value={t.categoria} />
              </View>
              <CampoLinha label="Pré-requisitos" value={t.preRequisitos || 'Nenhum'} />
            </View>
            {Boolean(t.beneficio) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Benefício</Text>
                <Text style={styles.bodyText}>{t.beneficio}</Text>
              </View>
            )}
            {Boolean(t.descricao) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Descrição</Text>
                <Text style={styles.bodyText}>{t.descricao}</Text>
              </View>
            )}
          </>
        );
      }

      case 'equipamento': {
        const eq = item.dado;
        return (
          <>
            <View style={styles.card}>
              <Text style={styles.metaSubtitle}>
                {eq.tipo} • {eq.categoria}
              </Text>
              <View style={styles.statGrid}>
                <StatBox label="Preço" value={eq.preco || '—'} />
                <StatBox label="Peso" value={eq.peso || '—'} />
                {isEquipamentoArma(eq) && eq.dano && (
                  <StatBox label="Dano" value={eq.dano} />
                )}
                {isEquipamentoArmaduraOuEscudo(eq) && eq.bonusCa !== undefined && (
                  <StatBox label="Bônus CA" value={`+${eq.bonusCa}`} />
                )}
              </View>
              <CampoLinha label="Crítico" value={eq.critico} />
              <CampoLinha label="Alcance" value={eq.alcance} />
              <CampoLinha label="Tipo de Dano" value={eq.tipoDano} />
              <CampoLinha label="Empunhadura" value={eq.empunhadura} />
              <CampoLinha label="Destreza Máxima" value={eq.destrezaMaxima} />
              <CampoLinha
                label="Penalidade de Armadura"
                value={eq.penalidadeArmadura !== undefined ? eq.penalidadeArmadura : undefined}
              />
              <CampoLinha label="Pré-requisitos" value={eq.preRequisitos} />
              <CampoLinha label="Matéria-Prima" value={eq.custoMateriaPrima} />
              <CampoLinha label="Tempo de Fabricação" value={eq.tempoFabricacao} />
              <CampoLinha label="CD Ofício" value={eq.cdOficio} />
            </View>
            {Boolean(eq.descricao) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Descrição</Text>
                <Text style={styles.bodyText}>{eq.descricao}</Text>
              </View>
            )}
          </>
        );
      }

      case 'manobra': {
        const man = item.dado as unknown as {
          tipo?: string;
          nivel?: number;
          preRequisitos?: string;
          beneficio?: string;
          descricao?: string;
        };
        return (
          <>
            <View style={styles.card}>
              <View style={styles.statGrid}>
                <StatBox label="Tipo" value={man.tipo || 'Manobra'} />
                {man.nivel !== undefined && <StatBox label="Nível" value={`${man.nivel}º`} />}
              </View>
              <CampoLinha label="Pré-requisitos" value={man.preRequisitos} />
            </View>
            {Boolean(man.beneficio) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Benefício / Efeito</Text>
                <Text style={styles.bodyText}>{man.beneficio}</Text>
              </View>
            )}
            {Boolean(man.descricao) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Descrição</Text>
                <Text style={styles.bodyText}>{man.descricao}</Text>
              </View>
            )}
          </>
        );
      }

      case 'regra': {
        const reg = item.dado;
        return (
          <>
            <View style={styles.card}>
              <View style={styles.statGrid}>
                <StatBox label="Tipo" value={reg.tipo} />
                {reg.subtipo && <StatBox label="Subtipo" value={reg.subtipo} />}
                {reg.preco && <StatBox label="Preço" value={reg.preco} />}
                {reg.bonusEquivalente && (
                  <StatBox label="Bônus" value={reg.bonusEquivalente} />
                )}
              </View>
            </View>
            {Boolean(reg.descricao) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Descrição</Text>
                <Text style={styles.bodyText}>{reg.descricao}</Text>
              </View>
            )}
            {Boolean(reg.detalhes) && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Regras e Efeitos Mecânicos</Text>
                <Text style={styles.bodyText}>{reg.detalhes}</Text>
              </View>
            )}
          </>
        );
      }
    }
  };

  const livroFonte = item.dado.livroFonte;

  return (
    <Modal visible={Boolean(item)} animationType="slide" onRequestClose={onFechar}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onFechar} style={styles.closeBtn}>
            <Text style={styles.closeBtnText}>✕ Fechar</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {item.dado.nome}
          </Text>
          <View style={{ width: 64 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          {renderConteudo()}
          {Boolean(livroFonte) && (
            <Text style={styles.fonteText}>Fonte: {livroFonte}</Text>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const criarEstilos = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.primaryDark,
    },
    closeBtn: {
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    closeBtnText: {
      color: colors.white,
      fontWeight: '700',
      fontSize: 14,
    },
    headerTitle: {
      flex: 1,
      textAlign: 'center',
      color: colors.white,
      fontWeight: '800',
      fontSize: 16,
    },
    content: {
      padding: 14,
      paddingBottom: 40,
      maxWidth: 820,
      width: '100%',
      alignSelf: 'center',
      gap: 12,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 8,
    },
    metaSubtitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.accentText,
      fontStyle: 'italic',
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.accentText,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    statGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginVertical: 2,
    },
    statBox: {
      minWidth: 78,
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
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
      marginTop: 2,
      textAlign: 'center',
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
    bodyText: {
      fontSize: 13,
      lineHeight: 20,
      color: colors.text,
    },
    subCard: {
      backgroundColor: colors.surfaceSubtle,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 4,
    },
    subCardTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: colors.text,
    },
    fonteText: {
      fontSize: 11,
      color: colors.textSecondary,
      fontStyle: 'italic',
      textAlign: 'right',
    },
  });
