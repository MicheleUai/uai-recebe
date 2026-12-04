# Supabase — infraestrutura inicial (Issue #5)

## Escopo e arquitetura

A migração em `supabase/migrations/202612020001_initial_schema.sql` prepara o banco.
O cliente e a validação de ambiente estão em `src/infrastructure/supabase`.
Domínio e aplicação não importam Supabase. A fábrica é explícita e não conecta ao
importar o módulo. A futura composição da aplicação deve criar uma única instância
com `createSupabaseBrowserClient(import.meta.env)` e injetar adaptadores nos casos
de uso. Não há interface de login ou CRUD nesta entrega.

Dependências: `@supabase/supabase-js` em execução; `@electric-sql/pglite` somente
em desenvolvimento para testar SQL e RLS no motor PostgreSQL sem Docker.
`@types/emscripten` fornece as declarações exigidas por esse motor nos testes;
a checagem TypeScript continua estrita, sem `skipLibCheck`.
PGlite não faz parte da aplicação nem substitui o banco remoto.

## Modelo proposto para revisão

```mermaid
erDiagram
  AUTH_USERS ||--o{ CUSTOMERS : owns
  AUTH_USERS ||--o{ PRODUCTS : owns
  CUSTOMERS ||--o{ SALES : has
  SALES ||--|{ SALE_ITEMS : contains
  PRODUCTS ||--o{ SALE_ITEMS : referenced
  SALES ||--o{ INSTALLMENTS : schedules
  SALES ||--o{ PAYMENTS : receives
  INSTALLMENTS o|--o{ PAYMENTS : settles
  SALES ||--o{ FINANCIAL_EVENTS : records
```

A obrigatoriedade de itens e a consistência entre linhas serão garantidas pelas
futuras operações transacionais de confirmação. O esquema inicial sozinho não
garante essas cardinalidades mínimas.

| Tabela           | Conteúdo e decisões                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| customers        | Nome, telefone internacional normalizado, situação ativa, proprietário e criação. Inativação preserva referências.  |
| products         | Nome, preço em centavos e situação ativa. Incluída para atender RF-03 e itens de venda.                             |
| sales            | Cliente, cópia de nome/telefone, modalidade, total original, entrada e data da venda.                               |
| sale_items       | Produto e cópia do nome/preço, quantidade inteira positiva; alterações no produto não reescrevem a venda.           |
| installments     | Número, valor e vencimento originais, valor e vencimento vigentes.                                                  |
| payments         | Recebimentos separados por parcela, entrada ou venda à vista; valor, data efetiva, criação e chave de idempotência. |
| financial_events | Eventos por venda, autoria e payload JSON para histórico futuro.                                                    |

Todas as tabelas têm UUID como PK e `owner_id` obrigatório referenciando
`auth.users(id)`, com exclusão restrita. FKs compostas incluem `owner_id`,
impedindo ligações entre contas. O pagamento referencia a parcela da mesma venda.
Não há exclusões em cascata do histórico financeiro.

O domínio SQL `public.cents` usa NUMERIC **sem escala**, com CHECK de integralidade,
valor não negativo e teto 9007199254740991. Valores positivos são exigidos nas
colunas financeiras, exceto a entrada. Isso mantém centavos inteiros e rejeita
frações, sem o arredondamento implícito que uma conversão para BIGINT ou
NUMERIC(...,0) poderia produzir. A aplicação continua usando inteiros seguros.
A quantidade de itens também rejeita frações antes de qualquer arredondamento.

Vencimentos e datas efetivas usam DATE (0001–9999); timestamps de registro usam
TIMESTAMPTZ. O padrão da data da venda é America/Sao_Paulo. Saldo e situação não
são duplicados em colunas: serão derivados dos valores e recebimentos.

Índices cobrem proprietário, cadastros ativos, cliente/período da venda,
itens/produtos, vencimentos, recebimentos por período/parcela e eventos por venda.
Há unicidade do número de parcela por venda, chave de pagamento por conta e
um recebimento inicial por venda/tipo.

## Políticas de acesso propostas para aprovação

| Papel/operação                           | Regra                                                                                                                        |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| anon                                     | Nenhum acesso às tabelas.                                                                                                    |
| authenticated SELECT                     | Apenas linhas com `owner_id = (select auth.uid())`. Sem identidade, nenhuma linha.                                           |
| authenticated INSERT/UPDATE de cadastros | Apenas clientes e produtos do próprio usuário; USING e WITH CHECK verificam o proprietário.                                  |
| Colunas de cadastro                      | INSERT/UPDATE apenas de nome, telefone/preço e active. IDs, proprietário e timestamps não podem ser atribuídos pelo cliente. |
| Escrita financeira                       | Sem grants nem políticas de INSERT/UPDATE/DELETE para o cliente nesta etapa.                                                 |
| DELETE/TRUNCATE                          | Sem permissão para papéis da API; inativação disponível nos cadastros.                                                       |
| Administração                            | Credenciais privilegiadas ficam exclusivamente no ambiente servidor; nunca em VITE_* ou no navegador.                        |

RLS está habilitado e forçado em todas as sete tabelas. Políticas de leitura são
limitadas ao proprietário, sem `USING (true)`. A autoria financeira deve coincidir
com o proprietário no modelo de uma conta por operador. A migração revoga os
grants padrão dos papéis da API antes de conceder os mínimos necessários.
Não cria funções SECURITY DEFINER nem endpoints que contornem RLS.

A API deliberadamente não grava vendas incompletas ou pagamentos sem verificar
saldo. As futuras RPCs precisam confirmar atomicamente itens, soma das parcelas,
entrada/recebimento à vista, datas, produtos/clientes ativos e histórico.
Recebimentos exigirão bloqueio concorrente do saldo, resposta idempotente e
cancelamento de lembretes na quitação. A chave única sozinha não implementa RN-05.
Alteração de parcelas exigirá validação integral do plano e evento de auditoria.

## Ambiente sem segredos

Copiar `.env.example` para `.env.local` e substituir apenas os valores públicos:

- `VITE_SUPABASE_URL`: URL HTTPS do projeto; HTTP somente em loopback local.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: chave pública atual `sb_publishable_...`.

O exemplo contém placeholders, não credenciais reais. Chaves legadas JWT
(`anon` inclusive) não são suportadas pela fábrica: usar publishable key atual.
A validação rejeita chaves secret/service_role e placeholders; não inclui o valor
recebido nas mensagens de erro. O Vite valida a configuração antes de servir ou
gerar o bundle; configuração completamente ausente mantém a tela atual utilizável.
Nunca criar variáveis VITE_* adicionais com segredos: o Vite as expõe ao cliente.

`.gitignore` protege `.env`, `.env.*` (exceto o exemplo), arquivos de chaves,
`.npmrc`, estado local e variáveis do Supabase. Não copiar valores de produção
para testes, logs ou documentação. A validação é defesa adicional: ela não torna
segura uma chave privilegiada armazenada no frontend.

## Validação local e limites

`npm test` e `npm run coverage` executam as migrações reais em PostgreSQL PGlite,
com usuários fictícios e transações revertidas entre testes. O teste cria apenas
o contrato SQL mínimo de Auth (`auth.users`, `auth.uid()`, papéis anon e
authenticated). Verifica isolamento A/B, ausência de identidade, rejeição de
escrita direta, restrições financeiras e referências cruzadas.

O SDK real é testado com transporte HTTP simulado. Isso não comprova a validação
de JWT expirado/revogado, login, recuperação de senha, integração GoTrue/PostgREST,
concorrência entre conexões ou execução em Supabase hospedado. Esses cenários
precisam de validação na stack completa antes de liberar operações financeiras.

Para a stack local completa, instalar Supabase CLI e Docker e, na raiz do projeto,
executar `supabase start` e `supabase migration up --local`. Não usar `--linked`
ou fornecer credenciais remotas. O CLI pode exibir chaves locais: não copiá-las
para logs compartilhados. `supabase/config.toml` habilita confirmação de e-mail
e redirects apenas para desenvolvimento; ambientes remotos exigem URLs HTTPS
e configuração de e-mail própria.

## Aprovação necessária antes de qualquer migração remota

Revisar este modelo, grants, políticas e a restrição temporária de escrita
financeira. Confirmar projeto/ambiente de destino, plano de backup e validação
da stack completa. **Nenhuma migração remota está autorizada nesta entrega.**
Não há script de aplicação automática em produção ou no GitHub Actions.

A execução completa de Auth/API local está pendente quando CLI/Docker não
estiverem disponíveis. Commit, push, PR e CI remoto dependem de autorização
separada; esta implementação não encerra a Issue #5.

## Referências

- [RLS do Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Chaves públicas e privilegiadas](https://supabase.com/docs/guides/getting-started/api-keys)
- [API de testes PostgreSQL PGlite](https://pglite.dev/docs/api)

## Resultado da validação desta implementação

- 130 testes aprovados: 56 existentes, 51 de migração/RLS e 23 de configuração/SDK.
- 2 E2E existentes aprovados (desktop/mobile); não representam fluxos de login ou persistência.
- Lint, typecheck, Prettier e build aprovados.
- Domínio: 100% de linhas, instruções, funções e ramificações, preservados.
- Cliente/configuração: 100% de cobertura TypeScript. A cobertura SQL é por cenários, não pelo relatório V8.
- Cobertura geral: 92,85% linhas/instruções, 96,66% ramificações e 100% funções.
- Auditoria npm: zero vulnerabilidades reportadas. A checagem não substitui revisão de segurança.
- Duas tentativas de build com configuração privilegiada sintética foram rejeitadas antes de gerar bundle e sem imprimir a chave.
- gitignore verificado para ambientes, chaves e estado local; .env.example permanece versionável.
- Nenhuma migração remota, commit, push, merge ou alteração no domínio foi realizada.

## Autenticação adicionada na Issue #6

A composição do cliente, interface de acesso e sessão estão implementadas.
Ver `docs/authentication.md` e `docs/auth-remote-validation.md`. Os limites
de escrita financeira e as políticas da migração original permanecem intactos.
