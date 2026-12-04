# Validação local — Issue #6

Retomada em 03/12/2026 na branch `feature/authentication`, a partir de
`709d70a`. Os seis commits existentes foram preservados. Escopo: testes de
interface, E2E, documentação e conferência das evidências remotas.

| Verificação            | Resultado                                    |
| ---------------------- | -------------------------------------------- |
| `npm run lint`         | Aprovado, sem warnings                       |
| `npm run typecheck`    | Aprovado                                     |
| `npm run format:check` | Aprovado                                     |
| `npm test`             | 155 testes Vitest e 20 testes Node aprovados |
| `npm run coverage`     | 155 testes Vitest e 20 testes Node aprovados |
| `npm run test:e2e`     | 18 testes aprovados: 9 desktop e 9 mobile    |
| `npm run build`        | Aprovado, 81 módulos transformados           |
| `npm audit`            | Zero vulnerabilidades reportadas             |

Cobertura V8 geral: 90,62% instruções, 87,16% ramificações, 94,59% funções
e 94,44% linhas. Domínio: 100% nas quatro métricas, acima do mínimo de 80%.
A composição em `main.tsx` é exercitada pelos E2E, não pela cobertura unitária.
Cobertura de SQL/RLS é medida por cenários locais em PGlite.

Os sete testes de interface verificam inicialização/rota protegida, validação,
envio duplicado, recuperação, remoção de conteúdo privado, logout e histórico.
Os E2E cobrem login incorreto/correto, persistência, logout, cadastro, reenvio,
recuperação, callbacks PKCE, redefinição, link expirado e refresh revogado.
Usam exclusivamente Auth simulado e identidades sintéticas.

No Windows foi utilizado `npm.cmd`, pois a política do PowerShell bloqueou
`npm.ps1`. As primeiras tentativas de testes, cobertura, E2E e build falharam
no sandbox por acesso negado do esbuild; passaram fora dele após autorização.
A auditoria também exigiu acesso externo ao registro npm.
O teste negativo de revisão Git inexistente imprime `fatal: bad object`;
o cenário passou, sem falhas ou testes desabilitados. Avisos de conflito entre
`NO_COLOR` e `FORCE_COLOR` não impediram os E2E.

Não houve push, merge, reescrita do histórico ou migração remota.
Conferência remota e limpeza anterior permanecem sem comprovação: consultar
`auth-remote-validation.md`. Estes resultados locais não encerram a aceitação
remota nem comprovam entrega real de e-mail ou configuração do Auth hospedado.
