# Plano de Refatoração Firestore — Coleção Raiz `characters`

> **Arquivo temporário de handoff** criado na branch `refactor-characters-firestore` para continuar a conversa e implementação em outro computador. **Remover este arquivo antes do merge final na `main`.**

---

## 1. Contexto e Objetivo

Atualmente (v1.4.0 na `main`), o armazenamento de fichas no Cloud Firestore utiliza 3 coleções relacionadas a usuários/personagens:
- `users/{userId}/characters/{characterId}` — fichas privadas do proprietário.
- `users_profiles/{userId}` — diretório público/buscável (`uid`, `email`, `username`, `displayName`) para busca de jogadores no compartilhamento.
- `shared_characters/{characterId}` — cópia espelhada das fichas compartilhadas (duplicação de dados e escrita dupla em cada salvamento).

### Nova Arquitetura Proposta
Unificar todas as fichas em uma **coleção raiz `characters/{characterId}`** como fonte única da verdade:

```text
users_profiles/{uid}           -> Perfil público/buscável (inalterado)
characters/{characterId}       -> Todas as fichas (ownerId + sharedWithUids[])
sessions/{sessionId}           -> Mesas online (+ subcoleções members e rolls) (inalterado)
session_invites/{codigo}       -> Índice leve de convites (inalterado)
```
*(A coleção `users/{uid}` não precisa existir vazia enquanto não houver dados privados da conta fora das fichas.)*

---

## 2. Motivações e Análise Técnica

- **Fonte única da verdade:** elimina a coleção espelho `shared_characters` e o risco de dessincronização entre a cópia do dono e a cópia compartilhada (inclusive em falhas de rede durante save/delete).
- **Redução de 50% nas escritas (cota gratuita Spark):** editar, compartilhar, revogar ou excluir uma ficha compartilhada passa a custar **1 operação** em vez de 2.
- **Mesma latência de leitura e zero índices compostos novos:**
  - Minhas fichas: `where('ownerId', '==', uid)` (índice automático de campo único).
  - Compartilhadas comigo: `where('sharedWithUids', 'array-contains', uid)` (índice automático de campo único).
- **Acesso direto por ID:** integra melhor com `Sessão Online` / `PainelMestreScreen`, pois o documento está sempre em `characters/{characterId}` sem depender do `ownerId` no caminho.
- **Privacidade futura por campo (se necessário):** caso existam notas privadas do jogador invisíveis para convidados no futuro, podem ficar em subcoleção `characters/{id}/private/notes`.

---

## 3. Regras de Segurança Planejadas (`firestore.rules`)

```javascript
match /characters/{characterId} {
  allow read: if isAuthenticated() && (
    resource.data.ownerId == request.auth.uid ||
    ('sharedWithUids' in resource.data && request.auth.uid in resource.data.sharedWithUids)
  );

  allow create: if isAuthenticated() &&
    request.resource.data.ownerId == request.auth.uid &&
    isValidCharacter(characterId);

  allow update: if isAuthenticated() &&
    resource.data.ownerId == request.auth.uid &&
    request.resource.data.ownerId == resource.data.ownerId &&
    isValidCharacter(characterId);

  allow delete: if isAuthenticated() &&
    resource.data.ownerId == request.auth.uid;
}
```

### Validações obrigatórias em `isValidCharacter(characterId)`
- `data.ownerId is string && data.ownerId == request.auth.uid`
- `data.sharedWithUids is list && data.sharedWithUids.size() <= 50`
- Manter os limites existentes de chaves (`<= 60` ou ajustar se novos campos forem adicionados) e tamanhos máximos de arrays (`armas`, `magias`, `talentos`, etc.).
- **Transição/Migração:** manter temporariamente as regras legadas de `users/{userId}/characters/{characterId}` e `shared_characters/{characterId}` até que todas as contas em produção tenham migrado.

---

## 4. Plano de Implementação Passo a Passo

### Passo 1 — Modelo de Ficha (`src/models/ficha.ts`)
- Fortalecer `gerarId()` para maior entropia global (evitar colisão de IDs na coleção raiz `characters`, ex: timestamp + 16+ chars aleatórios ou UUID).
- Em `normalizarFicha()`:
  - Garantir `sharedWithUids: Array.isArray(ficha.sharedWithUids) ? ficha.sharedWithUids : []` (nunca `undefined` ao ir para o Firestore, evitando erro nas rules).
  - Padronizar `ownerId` (mantendo compatibilidade com `userId` / `donoId` para fichas locais e JSONs exportados antigos).

### Passo 2 — Regras do Firestore (`firestore.rules`)
- Adicionar `match /characters/{characterId}` com as validações descritas na Seção 3.
- Preservar temporariamente `users/{userId}/characters/{characterId}` e `shared_characters/{characterId}` para permitir migração automática sem perda de dados.

### Passo 3 — Sincronização & Migração Transparente (`src/services/syncService.ts`)
- Alterar leituras e escritas principais para `collection(db, 'characters')`:
  - `sincronizarPrimeiroLogin(userId)`:
    1. Buscar fichas em `query(collection(db, 'characters'), where('ownerId', '==', userId))`.
    2. **Migração lazy do legado:** ler também `collection(db, 'users', userId, 'characters')`; qualquer ficha legada que ainda não exista em `characters` é incluída no merge e enviada para `characters/{id}` com `ownerId: userId` e `sharedWithUids: [...]`.
    3. Manter a lógica offline-first de `mesclarFichasLocalENuvem` e isolamento multi-usuário.
  - `enviarFichaParaNuvem(userId, ficha)`:
    - Gravar diretamente em `doc(db, 'characters', ficha.id)` com `ownerId: userId` e `sharedWithUids: ficha.sharedWithUids || []`.
    - Remover a escrita duplicada em `shared_characters`.
  - `excluirFichaDaNuvem(userId, fichaId)`:
    - Excluir `doc(db, 'characters', fichaId)`.
    - Opcionalmente, limpar legado (`users/{userId}/characters/{fichaId}` e `shared_characters/{fichaId}`) em best-effort com `.catch(() => {})` durante o período de transição.

### Passo 4 — Compartilhamento (`src/services/sharingService.ts`)
- `compartilharFichaComUsuario`: atualizar apenas `doc(db, 'characters', ficha.id)` (1 única escrita) com `ownerId`, `donoId`, `donoNome`, `sharedWithUids` e `compartilhadaCom`.
- `removerCompartilhamentoFicha`: atualizar apenas `doc(db, 'characters', ficha.id)` removendo o UID de `sharedWithUids` e `compartilhadaCom`.
- `observarFichasCompartilhadasComigo`: trocar a coleção observada de `shared_characters` para `characters` mantendo `query(collection(db, 'characters'), where('sharedWithUids', 'array-contains', myUid))`.
- Remover/deprecar `atualizarFichaCompartilhadaSeHouver` e `removerFichaCompartilhadaAoExcluir` (não serão mais necessárias).

### Passo 5 — Testes & Validação
- Atualizar e expandir `tests/syncService.test.ts` e `tests/sharingService.test.ts` cobrindo:
  - `ownerId` e `sharedWithUids: []` sempre normalizados/sanitizados.
  - Geração de IDs com alta entropia.
  - Compartilhamento e revogação operando sobre documento único.
  - Merge e migração de fichas legadas sem perda de dados.
- Rodar toda a suíte: `npm test` (estado atual na `main`: **155/155 testes passando** em 34 suítes).
- Publicar as novas `firestore.rules` no Firebase Console e testar em dois logins reais (dono + convidado + Painel do Mestre).

---

## 5. Comando de Retomada no Outro Computador

```bash
git fetch origin
git checkout refactor-characters-firestore
```

Prompt sugerido para continuar a conversa no Antigravity:
> Leia `PLANO_FIRESTORE_CHARACTERS.md` e continue a implementação na branch `refactor-characters-firestore`.

---

## 6. Notas Paralelas (Fora do Escopo desta Branch)
Encontradas durante a leitura geral do repositório (para tratar depois em outra branch, se desejado):
- `src/storage/fichaPdfGenerator.ts` (linhas 89–92): cálculo de total de perícias no PDF usa `meioNivel + modAtr + (treinada ? 4 : 0) + outros` em vez de reutilizar `calcularTotalPericia` de `src/models/ficha.ts` (`nivel + 3` se treinada / `⌊nivel / 2⌋` se não-treinada).
- `README.md`: ainda documenta até v1.3.1, sem os recursos da v1.4.0 (Sessão Online, Painel do Mestre, rolagem/animação/som de dados e talentos iniciais de classe).
