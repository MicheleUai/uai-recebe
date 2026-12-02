# Política de commits

Cada commit deve ter responsabilidade única, mensagem Conventional Commits e,
quando aplicável, `Refs #N` no corpo. Prefira 50–150 linhas; o limite é **200**,
somando adições e exclusões. Commits menores são permitidos.

Antes de confirmar uma alteração:

```sh
git diff --cached --check
git diff --cached --numstat
git diff --cached
```

Some as duas primeiras colunas para todos os arquivos. Não use apenas o saldo
líquido nem o diff acumulado do PR. Uma alteração revertida posteriormente
continua contando no commit original. A revisão humana avalia atomicidade,
responsabilidade, mensagem e referência à Issue; a automação valida tamanho.

## Contagem e histórico

- Arquivos gerados, incluindo `package-lock.json`, contam integralmente.
  Não há lista de caminhos isentos nem autorização por label do próprio autor.
- Binários (`-` no numstat) exigem exceção, mesmo sem linhas de texto alteradas.
  Alterações de binários existentes e exclusões seguem a mesma regra.
- Renomeações contam como exclusão mais adição, sem detecção de renames.
- Cada commit não merge alcançável pelo HEAD e ausente da base é validado.
- Commits de merge são ignorados, mas seus ancestrais novos são validados.
- O marco histórico é `171dfb40146670c86da250c59ecef85f0244ffdb`.
  Seus ancestrais ficam isentos; datas e mensagens não concedem isenção.
- Nenhum histórico é reescrito. Preserve commits individuais ao integrar PRs;
  use merge commit, sem squash ou rebase.

## Exceções independentes

Uma revisão **APPROVED**, feita sobre o HEAD atual, deve conter uma linha por
commit autorizado, com SHA completo e justificativa não vazia:

```text
Commit-Policy-Exception: <SHA completo de 40 caracteres> <justificativa>
```

O revisor deve ser uma pessoa com permissão atual `write`, `maintain` ou `admin`.
Não pode ser o autor do PR, o autor ou o committer do commit. Identidades de
commit não associadas a contas GitHub impedem a exceção. Bots, labels, comentários
comuns e aprovações do próprio autor não concedem exceções.

A última revisão submetida de cada pessoa substitui as anteriores; revisões
pendentes são ignoradas. Aprovações antigas não servem para um novo HEAD.
Após aprovar, revogar ou substituir uma revisão, reexecute o workflow mais recente
ou use **Run workflow** na branch padrão, informando o número do PR.
Eventos de revisão não disparam automaticamente `pull_request_target`.
Antes do merge, revalide após qualquer alteração das aprovações.

## Execução confiável e ativação

O workflow usa `pull_request_target`, permissões mínimas de leitura e escrita
somente de status. Executa os scripts da branch padrão, sem instalar dependências,
fazer checkout ou executar código do PR. Busca apenas objetos Git para calcular
o diff. O status **Commit policy** é publicado no SHA efetivamente validado.
Falhas de API, histórico ausente ou mudança de base/HEAD durante a validação
reprovam a execução; nenhum erro concede exceção.

A política entra em operação após workflow e scripts chegarem à branch padrão.
Sua implantação inicial não pode depender de um workflow ainda inexistente nessa
branch: os testes locais e a revisão independente validam essa primeira entrega.
Um administrador deverá configurar **Commit policy** como status obrigatório nas
proteções de `develop`, `test` e `main`, exigir revisão independente e impedir
bypass. Deve também desabilitar squash/rebase nas opções de merge do repositório.
Essas configurações remotas não são alteradas pela implementação local.

Testes: `npm test` e `npm run coverage` executam também os testes Node da política,
incluindo repositórios Git temporários e respostas simuladas da API. Não chamam
o GitHub nem modificam branches do projeto.

Referências: [segurança de pull_request_target](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target)
e [API de revisões](https://docs.github.com/en/rest/pulls/reviews).
