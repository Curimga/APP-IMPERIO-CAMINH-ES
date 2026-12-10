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
