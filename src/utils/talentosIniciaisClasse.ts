import { ClasseData, getClassePorNome } from '../data/classes';
import { talentos as catalogoTalentos } from '../data/talentos';
import {
  ClassePersonagem,
  FichaPersonagem,
  HabilidadeOuTalento,
  gerarId,
  obterClassesFicha,
} from '../models/ficha';

function normalizarTexto(texto: string): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function normalizarChaveTalento(nome: string): string {
  return normalizarTexto(nome).replace(/\s*\[.*?\]/g, '').trim();
}

const mapaDescricaoTalentos = (() => {
  const mapa = new Map<string, string>();
  for (const t of catalogoTalentos) {
    const chave = normalizarChaveTalento(t.nome);
    if (chave && !mapa.has(chave)) {
      mapa.set(chave, t.beneficio || t.descricao || '');
    }
  }
  return mapa;
})();

function buscarDescricaoTalento(nomeTalento: string): string {
  const chaveExata = normalizarChaveTalento(nomeTalento);
  if (mapaDescricaoTalentos.has(chaveExata)) {
    return mapaDescricaoTalentos.get(chaveExata)!;
  }
  // Fallback para talentos parametrizados (ex: "Treino em Perícia (Sobrevivência)")
  const semParenteses = chaveExata.replace(/\s*\(.*?\)\s*/g, '').trim();
  if (semParenteses && mapaDescricaoTalentos.has(semParenteses)) {
    return mapaDescricaoTalentos.get(semParenteses)!;
  }
  return 'Talento inicial concedido pela classe inicial no 1º nível.';
}

/**
 * Extrai a lista ordenada e deduplicada dos nomes de talentos iniciais concedidos
 * por uma classe básica no 1º nível a partir do campo `proficiencias` de `classes.json`,
 * respeitando cláusulas negativas ("Não recebe ...", "Nenhuma armadura...").
 */
export function extrairNomesTalentosIniciaisDaClasse(
  classeInfo: Pick<ClasseData, 'nome' | 'tipo' | 'proficiencias'> | null | undefined
): string[] {
  if (!classeInfo || classeInfo.tipo === 'Prestigio') {
    return [];
  }

  const textoOriginal = (classeInfo.proficiencias || '').trim();
  if (!textoOriginal) return [];

  // Separa sentenças positivas de sentenças negativas ("Não recebe ...", "Não usa ...", "Nenhuma armadura...")
  const sentencas = textoOriginal
    .split(/(?<=[.!])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const positivas: string[] = [];
  const negativas: string[] = [];

  for (const sentenca of sentencas) {
    const norm = normalizarTexto(sentenca);
    if (
      norm.startsWith('nao recebe') ||
      norm.startsWith('nao usa') ||
      norm.startsWith('nenhuma armadura') ||
      norm.startsWith('sem armadura')
    ) {
      negativas.push(norm);
    } else {
      // Remove trechos entre parênteses que indiquem negação explícita, ex: "(não usa armaduras)"
      const semNegacaoInterna = sentenca.replace(/\([^)]*n[aã]o\s+usa[^)]*\)/gi, '');
      const negacaoInterna = sentenca.match(/\([^)]*n[aã]o\s+usa[^)]*\)/gi);
      if (negacaoInterna) {
        negacaoInterna.forEach((n) => negativas.push(normalizarTexto(n)));
      }
      positivas.push(semNegacaoInterna);
    }
  }

  const posTexto = positivas.join('. ');
  const posNorm = normalizarTexto(posTexto);
  const negNorm = negativas.join('. ');

  const talentosSet = new Map<string, string>();
  const adicionar = (nome: string) => {
    const chave = normalizarChaveTalento(nome);
    if (chave && !talentosSet.has(chave)) {
      talentosSet.set(chave, nome);
    }
  };
  const remover = (nome: string) => {
    talentosSet.delete(normalizarChaveTalento(nome));
  };

  // 1. Armaduras
  const temTodasArmaduras =
    /todas\s+as\s+armaduras/.test(posNorm) ||
    /armaduras\s*\(\s*leves\s*,\s*medias\s+e\s+pesadas\s*\)/.test(posNorm);

  if (temTodasArmaduras) {
    adicionar('Usar Armaduras Leves');
    adicionar('Usar Armaduras Médias');
    adicionar('Usar Armaduras Pesadas');
  } else {
    if (
      /armaduras\s*(?:\(\s*)?leves/.test(posNorm) ||
      /usar\s+armaduras\s*(?:\(\s*)?leves/.test(posNorm)
    ) {
      adicionar('Usar Armaduras Leves');
    }
    if (
      /armaduras\s*(?:\([^)]*)?medias/.test(posNorm) ||
      /usar\s+armaduras\s*(?:\([^)]*)?medias/.test(posNorm)
    ) {
      adicionar('Usar Armaduras Médias');
    }
    if (
      /armaduras\s*(?:\([^)]*)?pesadas/.test(posNorm) ||
      /usar\s+armaduras\s*(?:\([^)]*)?pesadas/.test(posNorm)
    ) {
      adicionar('Usar Armaduras Pesadas');
    }
  }

  // 2. Armas
  if (
    /armas\s*(?:\(\s*)?simples/.test(posNorm) ||
    /usar\s+armas\s*(?:\(\s*)?simples/.test(posNorm)
  ) {
    adicionar('Usar Armas Simples');
  }
  if (
    /armas\s*(?:\([^)]*)?marciais/.test(posNorm) ||
    /simples\s+e\s+(?:armas\s+)?marciais/.test(posNorm) ||
    /usar\s+armas\s*(?:\([^)]*)?marciais/.test(posNorm)
  ) {
    adicionar('Usar Armas Marciais');
  }

  const matchExotica = posTexto.match(
    /(?:usar\s+armas?\s+ex[oó]ticas?|armas?\s+ex[oó]ticas?)\s*(\([^)]+\))?/i
  );
  if (matchExotica) {
    const detalhe = matchExotica[1] ? ` ${matchExotica[1].trim()}` : '';
    adicionar(`Usar Arma Exótica${detalhe}`);
  }

  // 3. Escudos (ignora se negado por "nenhuma armadura ou escudo")
  if (
    /\bescudos?\b/.test(posNorm) &&
    !/nenhum[a]?\s+armadura\s+ou\s+escudo/.test(posNorm) &&
    !/sem\s+escudo/.test(posNorm)
  ) {
    adicionar('Usar Escudos');
  }

  // 4. Talentos adicionais / específicos conhecidos das classes básicas
  const talentosEspecificos: Array<{ regex: RegExp; nome: string }> = [
    { regex: /\bfortitude\s+maior\b/i, nome: 'Fortitude Maior' },
    { regex: /\breflexos\s+rapidos\b/i, nome: 'Reflexos Rápidos' },
    { regex: /\bvontade\s+de\s+ferro\b/i, nome: 'Vontade de Ferro' },
    { regex: /\bvitalidade\b/i, nome: 'Vitalidade' },
    { regex: /\bmobilidade\b/i, nome: 'Mobilidade' },
    { regex: /\bsenso\s+da\s+natureza\b/i, nome: 'Senso da Natureza' },
    { regex: /\brastrear\b/i, nome: 'Rastrear' },
    { regex: /\bataque\s+desarmado\s+aprimorado\b/i, nome: 'Ataque Desarmado Aprimorado' },
    { regex: /\bagarrar\s+aprimorado\b/i, nome: 'Agarrar Aprimorado' },
    { regex: /\bcasca\s+grossa\b/i, nome: 'Casca Grossa' },
    { regex: /\bpoder\s+magico\b/i, nome: 'Poder Mágico' },
    { regex: /\busar\s+venenos?\b/i, nome: 'Usar Venenos' },
    { regex: /\bcriar\s+obra[-\s]?prima\b/i, nome: 'Criar Obra-Prima' },
  ];

  for (const item of talentosEspecificos) {
    if (item.regex.test(posNorm)) {
      adicionar(item.nome);
    }
  }

  // Talentos parametrizados (ex: "Treino em Perícia (Sobrevivência)", "Foco em Perícia (Cura)")
  const regexParametrizados = /(Treino\s+em\s+Per[ií]cia|Foco\s+em\s+Per[ií]cia|Foco\s+em\s+Arma)\s*\(([^)]+)\)/gi;
  let matchParam: RegExpExecArray | null;
  while ((matchParam = regexParametrizados.exec(posTexto)) !== null) {
    const baseRaw = normalizarTexto(matchParam[1]);
    const baseFormatada = baseRaw.includes('treino')
      ? 'Treino em Perícia'
      : baseRaw.includes('arma')
      ? 'Foco em Arma'
      : 'Foco em Perícia';
    const paramLimpo = matchParam[2].trim();
    if (paramLimpo) {
      adicionar(`${baseFormatada} (${paramLimpo})`);
    }
  }

  // 5. Aplica exclusões explícitas ("Não recebe ...", "não usa armaduras")
  if (negNorm) {
    if (/nao\s+usa\s+armaduras/.test(negNorm)) {
      remover('Usar Armaduras Leves');
      remover('Usar Armaduras Médias');
      remover('Usar Armaduras Pesadas');
    }
    if (/nao\s+recebe[^.]*usar\s+armaduras\s*\([^)]*leves/.test(negNorm)) {
      remover('Usar Armaduras Leves');
    }
    if (/nao\s+recebe[^.]*usar\s+armaduras\s*\([^)]*medias/.test(negNorm)) {
      remover('Usar Armaduras Médias');
    }
    if (/nao\s+recebe[^.]*usar\s+armaduras\s*\([^)]*pesadas/.test(negNorm)) {
      remover('Usar Armaduras Pesadas');
    }
    if (/nao\s+recebe[^.]*usar\s+armas\s*\([^)]*simples/.test(negNorm)) {
      remover('Usar Armas Simples');
    }
    if (/nao\s+recebe[^.]*usar\s+armas\s*\([^)]*marciais/.test(negNorm)) {
      remover('Usar Armas Marciais');
    }
    if (/nao\s+recebe[^.]*usar\s+armas?\s+exotic/.test(negNorm)) {
      for (const chave of Array.from(talentosSet.keys())) {
        if (chave.startsWith('usar arma exotica')) {
          talentosSet.delete(chave);
        }
      }
    }
    if (/nao\s+recebe[^.]*usar\s+escudos/.test(negNorm)) {
      remover('Usar Escudos');
    }
    for (const item of talentosEspecificos) {
      if (item.regex.test(negNorm)) {
        remover(item.nome);
      }
    }
  }

  return Array.from(talentosSet.values());
}

/**
 * Identifica a classe inicial efetiva do personagem (a primeira classe válida de tipo Básica
 * cadastrada na lista de classes). Em Tormenta RPG, apenas a 1ª classe concede talentos iniciais.
 */
export function obterClasseInicialDaFicha(
  classesFicha: ClassePersonagem[]
): ClasseData | null {
  for (const item of classesFicha) {
    const nomeLimpo = item?.nome?.trim();
    if (!nomeLimpo) continue;
    const info = getClassePorNome(nomeLimpo);
    if (info && info.tipo !== 'Prestigio') {
      return info;
    }
  }
  return null;
}

/**
 * Sincroniza os talentos iniciais da 1ª classe do personagem preservando integralmente
 * todos os talentos adicionados manualmente (`!t.origemClasseInicial`).
 *
 * Cenários garantidos:
 * - Sem classe -> adiciona Samurai 1: inclui talentos iniciais de Samurai marcados com `origemClasseInicial: 'Samurai'`.
 * - Samurai 1 -> adiciona Mago 1: mantém apenas talentos iniciais de Samurai (veio primeiro).
 * - Remove Samurai deixando Mago 2: remove os talentos automáticos de Samurai e aplica os talentos iniciais de Mago.
 * - Talentos adicionados manualmente (sem `origemClasseInicial`) nunca são removidos nem duplicados.
 */
export function sincronizarTalentosIniciaisDeClasse(
  ficha: FichaPersonagem
): FichaPersonagem {
  const classesAtuais = obterClassesFicha(ficha);
  const classeInicial = obterClasseInicialDaFicha(classesAtuais);
  const talentosAtuais = Array.isArray(ficha.talentos) ? ficha.talentos : [];

  // Separa talentos manuais (preservados 100%) dos talentos gerenciados automaticamente pela classe inicial
  const talentosManuais = talentosAtuais.filter((t) => !t.origemClasseInicial);
  const talentosAutoAtuais = talentosAtuais.filter((t) => Boolean(t.origemClasseInicial));

  if (!classeInicial) {
    if (talentosAutoAtuais.length === 0) {
      return ficha;
    }
    return {
      ...ficha,
      talentos: talentosManuais,
    };
  }

  const nomesEsperados = extrairNomesTalentosIniciaisDaClasse(classeInicial);
  const chavesManuais = new Set(talentosManuais.map((t) => normalizarChaveTalento(t.nome)));

  // Reaproveita IDs existentes quando a classe inicial não mudou (evita re-renders/diffs desnecessários)
  const autoExistentesPorChave = new Map<string, HabilidadeOuTalento>();
  for (const t of talentosAutoAtuais) {
    if (normalizarTexto(t.origemClasseInicial || '') === normalizarTexto(classeInicial.nome)) {
      autoExistentesPorChave.set(normalizarChaveTalento(t.nome), t);
    }
  }

  const novosAutoTalentos: HabilidadeOuTalento[] = [];
  for (const nomeTalento of nomesEsperados) {
    const chave = normalizarChaveTalento(nomeTalento);
    // Se o jogador já possui este talento manualmente, não duplica
    if (chavesManuais.has(chave)) continue;

    const existente = autoExistentesPorChave.get(chave);
    if (existente) {
      novosAutoTalentos.push(existente);
    } else {
      novosAutoTalentos.push({
        id: gerarId(),
        nome: nomeTalento,
        descricao: buscarDescricaoTalento(nomeTalento),
        origemClasseInicial: classeInicial.nome,
      });
    }
  }

  const listaFinal = [...talentosManuais, ...novosAutoTalentos];

  // Evita criar novo objeto se a lista de talentos não sofreu nenhuma alteração real
  const semMudanca =
    listaFinal.length === talentosAtuais.length &&
    listaFinal.every(
      (t, i) =>
        t.id === talentosAtuais[i]?.id &&
        t.nome === talentosAtuais[i]?.nome &&
        t.origemClasseInicial === talentosAtuais[i]?.origemClasseInicial
    );

  if (semMudanca) {
    return ficha;
  }

  return {
    ...ficha,
    talentos: listaFinal,
  };
}
