# Plano e conferência remota — Issues #5 e #6

## Conferência da retomada em 03/12/2026

O material disponível neste checkout contém o plano abaixo, não um relatório de
execução remota. Foram consultados os corpos e todos os comentários das
[Issues #5](https://github.com/MicheleUai/uai-recebe/issues/5) e
[#6](https://github.com/MicheleUai/uai-recebe/issues/6): ambas abertas e sem
comentários ou evidências de execução/limpeza. `docs/supabase.md` registra
validações locais, sem comprovar o estado atual do projeto hospedado.

Nenhum teste remoto foi repetido nesta retomada. Nenhuma migração remota,
criação de usuário, inserção ou exclusão remota foi realizada.
Não foi possível confirmar se restam usuários ou registros fictícios: faltam
o relatório anterior, os identificadores das fixtures e acesso administrativo
ao projeto. A configuração local disponível contém apenas URL e chave pública;
ela não permite inventariar usuários Auth nem comprovar ausência global de dados.

Pendência: obter o relatório e o registro de limpeza, conferir os IDs de teste
e consultar seu estado em modo somente leitura. Qualquer limpeza posterior deve
limitar-se às fixtures comprovadas e respeitar o histórico financeiro.
Não interpretar ausência de evidência como falha dos testes anteriores nem como
ambiente limpo. O plano abaixo só deve preencher lacunas após essa conferência.

Este documento é um plano, não um script executado. Exige autorização específica
para criar usuários, enviar e-mails, inserir/alterar fixtures e realizar limpeza.
Não executar migrações ou ampliar grants para viabilizar os testes.

## Preparação

Preferir homologação descartável com a mesma migração e políticas. Identificar
projeto, responsável, janela e estratégia de limpeza antes de qualquer escrita.
Criar duas identidades fictícias A/B com caixas de e-mail controladas pelo operador;
endereços `.test` nos testes locais não recebem e-mail real. Senhas exclusivas
devem ser informadas por mecanismo local seguro, sem mensagens, logs ou relatório.

Abrir dois perfis de navegador isolados. Cada perfil usa apenas chave pública
e a própria sessão; não introduzir secret/service_role no frontend ou nos testes
de navegador. Aprovar a criação de fixtures para cada conta nas sete tabelas.
As cinco tabelas financeiras não aceitam escrita direta pela API: usar preparação
controlada no servidor em homologação, com autorização separada, ou fixtures já
existentes. Sem fixtures próprias e alheias, leitura vazia não comprova RLS.

## Autenticação e sessão

1. Cadastrar A/B pela interface. Antes de confirmar, login deve ser recusado.
2. Confirmar os e-mails no navegador de origem; validar callback e remoção do código.
3. Testar senha incorreta, reenvio, link expirado e abertura em outro navegador.
4. Solicitar recuperação para conta existente/inexistente: mensagem pública neutra.
5. Abrir recuperação no perfil correto, recarregar, definir senha nova e verificar
   login com a nova senha; a antiga deve ser rejeitada.
6. Verificar persistência após recarga e renovação antes da expiração. Revogar a
   sessão de teste com autorização e comprovar bloqueio ao falhar o refresh.
7. Sair, usar voltar/recarregar e abrir `/app` diretamente: sem conteúdo privado.
   Outra conta/perfil continua independente. JWT de acesso pode durar até expirar.

## Isolamento de dados

Repetir em `customers`, `products`, `sales`, `sale_items`, `installments`,
`payments` e `financial_events`. Usar IDs previamente conhecidos e registrar
somente aliases A/B, cenário, status/código e resultado booleano.

| Cenário                                       | Resultado esperado             |
| --------------------------------------------- | ------------------------------ |
| A/B consultam seus registros existentes       | Retorna o ID próprio esperado  |
| A consulta ID de B; B consulta ID de A        | Nenhuma linha alheia           |
| Filtro por owner_id alheio, joins e paginação | Nenhuma informação cruzada     |
| Sem chave ou sem sessão                       | Acesso negado                  |
| JWT adulterado/expirado                       | Rejeição de autenticação       |
| A/B inserem/editam próprios clientes/produtos | Sucesso nas colunas permitidas |
| A altera cadastro de B e vice-versa           | Zero linhas afetadas ou recusa |
| Releitura pelo proprietário após ataque       | Registro inalterado            |
| Atribuir ou trocar owner_id explicitamente    | Recusa por grant/política      |
| DELETE em qualquer tabela                     | Recusa                         |
| INSERT/UPDATE financeiro pela API             | Recusa                         |

Verificar RLS e FORCE RLS nos catálogos via acesso administrativo separado e
autorizado. Conferir grants e políticas, não só status HTTP. A negação de anon
por grant não demonstra isolamento autenticado. Recusa de escrita financeira
por grant não demonstra a FK: testar referências cruzadas em transação controlada
de homologação, revertida, se autorizado. Não aplicar novas migrações.

## Encerramento

Não salvar cabeçalhos, JWT, senhas, dumps de usuários ou traces reais com segredos.
Limpeza deve atingir exclusivamente fixtures identificadas e respeitar referências
e preservação de histórico; não habilitar DELETE para o navegador. Preferir
descarte do ambiente de homologação autorizado a apagar registros em produção.

Concluir Issue #5 somente após positivos e negativos passarem nas duas direções,
com evidência de registros existentes e ausência de mutações cruzadas. A conclusão
operacional da Issue #6 também exige confirmação, recuperação e sessão reais.
Até lá, registrar como implementação local validada e aceitação remota pendente.
