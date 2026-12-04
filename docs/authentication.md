# Autenticação — Issue #6

## Arquitetura

- `src/domain/auth-validation.ts`: regras de e-mail, senha e confirmação.
- `src/application/auth.ts`: contrato de autenticação e estado sem tokens.
- `src/infrastructure/supabase/auth-gateway.ts`: adaptador do SDK existente.
- `src/presentation/auth`: formulário, navegação e proteção da área privada.
- `src/main.tsx`: composição com uma única instância do cliente Supabase.

Sem novas dependências. Senhas permanecem apenas no formulário e na chamada ao
SDK; não são gravadas manualmente. O SDK administra persistência e renovação de
sessões. A apresentação recebe somente identificador/e-mail, estado e mensagens.
Nunca registrar entradas do formulário, sessões, tokens ou erros brutos da API.

## Rotas

| Caminho                 | Função                                                |
| ----------------------- | ----------------------------------------------------- |
| `/entrar`               | Login por e-mail e senha                              |
| `/cadastro`             | Cadastro e orientação para confirmar e-mail           |
| `/confirmar-email`      | Retorno PKCE da confirmação                           |
| `/reenviar-confirmacao` | Reenvio do e-mail de confirmação                      |
| `/recuperar-senha`      | Solicitação de recuperação                            |
| `/redefinir-senha`      | Nova senha, somente com sessão válida                 |
| `/app`                  | Área privada inicial, ainda sem operações financeiras |

Rotas fora das públicas exigem sessão. Inicialização, sessão ausente ou expirada
nunca renderizam a área privada. O evento PASSWORD_RECOVERY tem prioridade sobre
a área privada. A rota de redefinição mantém o formulário após recarga.
O adaptador mantém a sessão atualizada pelos eventos do SDK e bloqueia a UI ao
atingir a expiração, inclusive se a renovação falhar. RLS continua sendo a barreira
de autorização dos dados; proteção visual não substitui autorização no servidor.

Logout usa escopo local: encerra este aparelho, preservando sessões de outros
dispositivos. O SDK remove a sessão local antes de solicitar revogação remota.
Falha na revogação é informada sem restaurar acesso local. JWT já emitido pode
continuar válido até expirar; não prometer revogação instantânea de access tokens.

Cadastro, recuperação e reenvio usam resposta neutra sobre existência da conta.
Falhas operacionais/rate limit são informadas em português. Senha nova exige
8–128 caracteres e confirmação; login aceita senhas antigas mais curtas.

## Configuração necessária antes da publicação

Manter `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` conforme
`docs/supabase.md`. Nunca usar chaves privilegiadas no navegador.

No projeto Supabase hospedado, revisar manualmente, com autorização:

1. Habilitar confirmação de e-mail; configurar senha mínima de pelo menos 8 caracteres.
2. Configurar Site URL para a origem HTTPS publicada.
3. Permitir redirects HTTPS exatos `/confirmar-email` e `/redefinir-senha`.
4. Verificar SMTP, remetente, limites de envio e templates padrão de confirmação.
5. Preservar o fluxo PKCE: abrir o e-mail no navegador que iniciou a solicitação.
   Outro navegador, link expirado ou verifier ausente exigem nova solicitação.
6. Configurar o host da SPA para servir `index.html` nos caminhos da aplicação.

`supabase/config.toml` configura somente desenvolvimento local. Alterá-lo não
configura o serviço remoto. Nenhum ajuste remoto foi feito por esta entrega.
Parâmetros de callback são removidos da URL após inicialização. Não configurar
analytics/telemetria para coletar URLs completas de callbacks.

## Testes e limites

`npm run coverage` executa validação, apresentação, SDK real com transporte
simulado, testes existentes e SQL/RLS em PGlite. `npm run test:e2e` usa o aplicativo
real em Chromium desktop e mobile com endpoint fictício `auth.example.test`.
As fixtures interceptam Auth e bloqueiam demais origens externas; o servidor E2E
sobrescreve URL/chave com valores sintéticos, sem utilizar `.env.local` remoto.
Os testes existentes foram preservados. Nesta retomada, nenhuma conta ou dado
remoto foi criado; isso não comprova a limpeza de execuções anteriores.

E2E cobre login incorreto/correto, recarga, logout, rotas privadas, cadastro,
confirmação PKCE, recuperação, redefinição, link expirado e refresh revogado.
Os mocks comprovam integração da interface/SDK, não entrega real de e-mail,
políticas do Auth hospedado ou isolamento remoto entre contas.

Ver plano e conferência de evidências em `docs/auth-remote-validation.md`.
Não repetir cenários remotos já comprovados por relatório anterior.

Referências oficiais:

- [Autenticação por senha](https://supabase.com/docs/guides/auth/passwords)
- [Recuperação de senha](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail)
- [Eventos de autenticação](https://supabase.com/docs/reference/javascript/auth-onauthstatechange)
