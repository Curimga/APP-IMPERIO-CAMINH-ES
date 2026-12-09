# Acesso Pátio (Gustavo e Bruno)

Mesmo aplicativo e mesma sessão Supabase. O perfil `patio` abre somente `/estoque`, incluindo se houver outro papel por engano na interface. No provisionamento, atribuir exclusivamente `patio`, com contas individuais e perfis ativos. Não ativar antes da validação no banco real.

## Contrato pendente no Supabase

Projeto: `lzortptqkhpapzegdftz`. Verificar primeiro políticas efetivas, grants, views, APIs de Storage e funções expostas a qualquer usuário autenticado. O guard do aplicativo só controla navegação. Conferir também caminhos diretos no CRM; o perfil não deve ser ativado enquanto o CRM puder expor outros módulos ou dados. A extensão do enum e as políticas que dependem do novo valor precisam ser aplicadas na ordem correta.

- `list_yard_stock(p_search text)`: retorna exclusivamente id, name, quantity, unit, internal_code e storage_location. Pesquisa por nome/código, paginação ou limite no servidor, com ordenação estável.
- `list_yard_trucks(p_search text)`: retorna exclusivamente id, plate, brand e model. Pesquisa com mínimo de dois caracteres. Respeitar os destinos elegíveis conforme o fluxo real do CRM. Nunca retornar a ficha completa do veículo.
- `assign_yard_stock_to_truck(p_request_id uuid, p_item_id uuid, p_truck_id uuid, p_quantity numeric)`: retorna apenas o identificador da retirada. Validar usuário ativo com perfil exclusivo, item e destino. Conferir precisão/limites e validar o saldo dentro da transação sob bloqueio da linha. Calcular custo com os dados internos. Reusar a operação real de destinação do CRM (`inventory_truck_usage` no código consultado), verificando em produção as automações que baixam o saldo, registram o histórico e alimentam as despesas. Não baixar saldo nem lançar despesa duas vezes. Deduplicar a solicitação com chave única atômica e conferir autor e parâmetros no reenvio.
- `yard_stock_changes`: canal de invalidação via Postgres Changes com linha técnica sem valores, detalhes de entidades ou PII. Restringir sua leitura e publicação; gerar o sinal somente no mesmo commit da alteração de estoque ou de destinos elegíveis. O APP também reconcilia periodicamente enquanto a tela está visível.
- O perfil não recebe leitura/escrita direta nas tabelas sensíveis. RPCs devem ser restritas a usuários autenticados e validar o papel ativo no servidor. Sem alteração de preço, ajuste avulso, cadastro ou exclusão.

## Critérios para ativar

1. Com contas de teste Pátio, abrir `/estoque`; conferir que links diretos para rotas de outros módulos e `/estoque/novo` são recusados.
2. Conferir a mesma restrição na API e no CRM, incluindo views, RPCs, Storage e Realtime. Verificar que nenhuma resposta inclui preço, custo ou dados financeiros.
3. Confirmar uma saída real controlada pelo APP. Ver o saldo e a movimentação no CRM sem F5 e validar que automações de custo rodaram uma vez.
4. Confirmar o sentido CRM → APP sem F5, saldo insuficiente, dupla confirmação com o mesmo ID e duas retiradas simultâneas.
5. Conferir as contas e os acessos existentes antes de cadastrar Gustavo e Bruno. Não incluir senhas, chaves ou e-mails em commits.
