# QA do Pátio — 10/12/2026

Preview Vercel do código de separação de sessões: commit `83767b0`, estado READY.

## Testado

- Quatro testes da troca de sessão com o código real do APP passaram.
- Branch Supabase `qa-acesso-patio` sem dados de produção. Como nasceu sem as tabelas do CRM, recebeu uma estrutura mínima com dados fictícios e cópias das funções atuais de retirada e dos dois gatilhos que geram a movimentação e aplicam a baixa.
- Busca por placa e saída de duas unidades: saldo passou de cinco para três; foi gravado um uso, um movimento e uma despesa. Reenvio do mesmo ID manteve o saldo. Saldo insuficiente e reenvio por outro usuário foram recusados.
- No cenário isolado, uma política restritiva de clientes negou leitura ao Pátio e preservou a leitura da Secretaria. A RPC de saída negou ao perfil Secretaria. Os registros de teste foram revertidos ao final.

## Antes de ativar

O cenário mínimo não replica toda a produção. Ainda é preciso validar o isolamento completo e a regressão do APP e CRM com as políticas reais, incluindo API, views, funções, Storage e Realtime, além do teste autenticado nas duas interfaces. A proposta de mudança global foi rejeitada pela revisão automática; não aplicar por outro caminho. Nenhuma conta real foi criada ou alterada nesta rodada. Nenhuma alteração foi feita no Supabase de produção.

## Teste adicional

Na mesma base isolada, foram simulados um Pátio bloqueado e um usuário ativo com Pátio e Admin ao mesmo tempo. As três funções (listar estoque, buscar caminhões e destinar item) recusaram as chamadas de ambos: 6 de 6 negações esperadas. A transação foi revertida. Este teste valida a autorização das funções dedicadas, não a leitura dos demais módulos em produção.

## Estrutura e papel dedicado

A branch de QA agora contém o formato das 85 tabelas públicas, reconstruído a partir do catálogo, sem registros de produção. O levantamento também identificou 13 views, 246 policies e 34 funções públicas com EXECUTE herdado de PUBLIC no projeto oficial. Views, policies e funções não foram integralmente reproduzidas na branch; não tratar esta estrutura como réplica completa.

O papel postgres experimental `patio_qa` não possui SELECT/INSERT/UPDATE/DELETE em nível de tabela nas 85 tabelas públicas, não pode consultar custo nem estornar saída e tem EXECUTE na função de destinação. A leitura de perfil e cargo foi projetada com privilégios de coluna e regras por usuário. A execução autenticada ponta a ponta com esse papel não foi validada: a conexão SQL rejeitou SET LOCAL ROLE patio_qa e o Auth Hook não está conectado ao gateway na branch. O modelo ainda precisa validar funções herdadas de PUBLIC, Storage, Realtime, Auth e as Edge Functions antes de qualquer implantação ou ativação. Produção intacta nesta rodada.

## Execução com o papel Pátio

Com a opção SET concedida ao executor só na branch de teste, o teste executou sob `patio_qa`. Leitura de preços, clientes e custos do caminhão, escrita direta de saldo e estorno foram negados. A leitura do próprio perfil e cargo, busca do destino, retirada e reenvio sem baixa duplicada passaram. Em teste separado, a função de Auth Hook atribuiu o papel restrito ao Pátio e manteve a Secretaria como authenticated. O gateway da branch recebeu permissão para assumir o papel, sem herdar privilégios.

Isso não habilita o Auth Hook no serviço de autenticação e não demonstra login HTTP, entrega do Realtime nas telas ou regressão completa do CRM. Nenhuma alteração em produção nesta rodada.
