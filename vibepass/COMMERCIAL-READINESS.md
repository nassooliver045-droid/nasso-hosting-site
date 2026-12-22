# VibePass — integração comercial: estado, operação e pendências

> **Cobranças reais permanecem bloqueadas por padrão.** Nada aqui ativa produção. Para liberar é preciso
> `VP_COMMERCE_MODE=live` **e** todos os requisitos abaixo (o servidor lista o que falta em
> `GET /api/admin/commerce/readiness` e no banner do `/admin`).

## Modos (`VP_COMMERCE_MODE`)
| Valor | Efeito |
|---|---|
| ausente / `off` | Bloqueado. Checkout e webhook comercial respondem 503; nenhuma chamada ao provedor. |
| `sandbox` | Só com `VP_ENV_LABEL=staging`, `MP_TEST_ACCESS_TOKEN` (TEST-/APP_USR- de teste, diferente de `MP_ACCESS_TOKEN`) e `MP_TEST_PUBLIC_KEY`. Respostas com `live_mode=true` são rejeitadas. |
| `live` | Só com `VP_ENV_LABEL=production`, `MP_ACCESS_TOKEN` (APP_USR-, diferente do de teste), `MP_PUBLIC_KEY` e `VP_LIVE_ACK=I_CONFIRM_STAGING_TESTS_AND_OPERATIONS_COMPLETE`. Respostas com `live_mode=false` são rejeitadas. |

Requisitos comuns: `DATABASE_URL`, `VP_ADMIN_UID`, `MP_WEBHOOK_SECRET`, `VP_SELLER_LEGAL_NAME`, `VP_SELLER_TAX_ID`,
`VP_SUPPORT_EMAIL`, `VP_SELLER_ADDRESS`, `VP_TERMS_URL`, `VP_PRIVACY_URL`, `VP_REFUND_POLICY_URL`. Opcionais: `VP_TERMS_VERSION`,
`VP_LATE_AUTO_REFUND=enabled` (reembolso automático de pagamento tardio sem estoque; padrão desligado),
`VP_BLOCKED_SKU_PREFIXES` (padrão `shakira-`), `FIREBASE_WEB_API_KEY`.

## Fluxo implementado
1. **Habilitar vendas por setor** (admin): exige preço, ao menos 1 ingresso conferido, **todos** os PDFs revisados individualmente e cada aceite com *transferência permitida* confirmada. Auditado. Pode ser fechado a qualquer momento.
2. **Checkout** `POST /api/checkout/orders` (Pix ou cartão): preço/total/estoque lidos do banco (valores do cliente são ignorados); reserva + pedido na mesma transação, idempotente por `requestId`; aceite de termos e do aviso de revendedor independente registrado no pedido; token de cartão vai direto ao Mercado Pago e nunca é gravado/logado.
3. **Webhook** (assinatura HMAC já existente) → consulta o pedido no provedor → **máquina de estados única** (`applyProvider`): valida `external_reference`, `live_mode`, valor e id; trava inventário→pedido→reserva; aloca ingressos uma única vez; eventos repetidos são idempotentes (`vp_payment_events`).
4. **Pagamento atrasado**: se a reserva expirou, aloca somente se houver ingresso livre **descontadas as reservas ativas de terceiros** e vendas habilitadas; senão `late_review` (admin reembolsa) ou reembolso automático opcional. Varredura (`sweep`, a cada 60 s e em `POST /api/admin/commerce/sweep`) cancela Pix expirados no provedor.
5. **Cancelamento** (comprador, Pix pendente), **reembolso total** (admin, idempotente, consulta o provedor antes/depois) e **contestação** (status do provedor ou registro manual aberta/ganha/perdida). Antes da entrega o ingresso volta ao estoque; **após a entrega é invalidado** e o painel exige ação no emissor. Entrega bloqueada em contestação aberta/reembolso.
6. **Painel admin**: pedidos com novos status, sinalizações, reconciliar, reembolsar, contestar, texto do e-mail e "marcar entregue". **Os PDFs originais nunca passam pelo servidor** (só nome e SHA-256); o envio é manual pelo administrador.

## Testes
`npm test` (Node ≥ 20, PostgreSQL local descartável em `TEST_DATABASE_URL`, nunca remoto): 37 testes — bloqueio fail-closed, preço no servidor, concorrência (10 compradores/3 ingressos), idempotência, pagamentos atrasados, varredura, cancelamento, reembolso (antes/depois da entrega), chargeback, webhook adulterado, divergência de valor/`live_mode`/status, PII em logs, páginas e rotas legadas. O provedor nos testes é um **servidor falso local** (não valida o contrato real). Foi feito teste de mutação (8 defeitos injetados; todos detectados).

`node scripts/provider-contract-check.js` valida o **contrato real do sandbox** (status, `live_mode`, `expiration_time`, cancelar, reembolsar). **Precisa ser executado por você com credenciais de teste.**

## Pendências reais antes de liberar `live`
1. Rodar `scripts/provider-contract-check.js` com credenciais de teste e corrigir `classify()`/payloads se algum nome de status ou campo divergir.
2. Homologação ponta a ponta no Render (staging) com `VP_COMMERCE_MODE=sandbox`: Pix e cartão reais de teste, webhook real, reembolso, expiração; o front-end de checkout só foi validado por sintaxe e pelos endpoints, **não em navegador**.
3. Chargeback: o tópico/payload de notificação de contestação do Mercado Pago não foi validado; hoje reage ao status do pedido ou ao registro manual do admin.
4. Textos jurídicos (Termos, Privacidade/LGPD, Reembolso/arrependimento) e identificação do vendedor (razão social, CNPJ) — revisão por advogado; as URLs são requisito de ativação.
5. **Autenticidade e transferibilidade**: o sistema só registra a conferência humana de cada PDF. Ninguém conferiu os PDFs reais aqui. Estoques declarados (≈1.200 por evento) exigem conferência individual antes de qualquer venda; revenda pode violar regras do emissor/lei estadual (limites de ágio/meia-entrada) — validar por evento. Setores `shakira-*` seguem bloqueados.
6. Limites de plano gratuito do Render (suspensão por inatividade pode atrasar webhook/varredura); considerar plano pago/cron externo chamando `/api/admin/commerce/sweep`.
7. Restringir a chave web do Firebase por domínio (é pública por desenho, mas aceita uso externo); CSP não aplicada (as páginas usam scripts inline); rate limit em memória (não compartilhado entre instâncias); política de retenção/eliminação de dados de compradores.
8. Revisão de segurança independente e teste de carga antes do primeiro dia de vendas.

## Páginas jurídicas
Minutas em /termos-de-uso, /politica-de-privacidade e /politica-de-reembolso. Em homologação sempre aparece aviso de revisão. Configure os dados reais do vendedor, endereço comercial, canal de atendimento e URLs de produção após revisão jurídica. Não confirme VP_LIVE_ACK antes de finalizar os requisitos operacionais e legais.
