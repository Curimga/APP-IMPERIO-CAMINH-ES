# Estado do Supabase — acesso Pátio

Projeto oficial: `lzortptqkhpapzegdftz`.

Aplicadas: `add_patio_app_role` (enum) e `add_patio_inventory_endpoints_without_enabling_accounts` (validação de perfil ativo e exclusivo, pesquisa de itens e destinos, destinação pela operação existente do CRM). A escrita reaproveita o trigger de `inventory_truck_usage`. Testado no projeto: execução direta pelo papel authenticated sem identidade Pátio negada para as três operações; anon sem EXECUTE. Isso não é um teste de login nem de saída com Pátio ativo.

Ainda não liberar contas: as regras existentes para usuários ativos continuam permitindo acesso além do Estoque. O sinal de Realtime dedicado, o bloqueio de rotas no CRM, a validação de permissões e o teste funcional de ponta a ponta seguem pendentes. Não atribuir outros papéis como alternativa. O PR segue em rascunho.
