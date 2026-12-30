# YourClips — beta independente
Use Node 24, Render Web Service Free, npm install && npm run build:render, npm run start:render.
Banco: projeto Neon separado; PostgreSQL, migrações em postgres/.
Vídeos: bucket privado Neon Object Storage, limite conservador de 4 GB por beta, máximo por upload e duração definidos no worker.
Autenticação: Neon Auth gerenciado, e-mail, senha e código de verificação; acesso ao app restrito à lista beta.
Variáveis exclusivamente no painel do Render: DATABASE_URL, NEON_AUTH_BASE_URL, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION, VERTICE_BUCKET, VERTICE_BETA_EMAILS, VERTICE_ADMIN_EMAIL.
PUBLIC_ORIGIN pode ser definido explicitamente ou usa RENDER_EXTERNAL_URL.
Não copie a base de dados do ambiente original. Nunca publique segredos. Não use dados reais no teste.
Plano Free tem limites de uso e pode suspender/iniciar lentamente; não é infraestrutura de produção em escala.
A autenticação e os uploads precisam ser validados ponta a ponta antes de liberar convites adicionais.

### Mercado Pago — homologação do YourClips, exclusivamente administrativa

O painel `/admin/mp-sandbox` fica bloqueado por padrão. Não reutilize nenhuma
credencial do VibePass, nem do ambiente Produção. Crie uma aplicação exclusiva
YourClips Ads com Checkout Pro (Orders) no portal do Mercado Pago e selecione
**Teste**. Configure no serviço Render do YourClips, pelo painel privado de
variáveis de ambiente:

- `VERTICE_MP_TEST_TOKEN`: Access Token do ambiente Teste (secreto; jamais no Git ou no chat).
- `VERTICE_MP_TEST_SELLER_ID`: ID do vendedor de teste brasileiro.
- `VERTICE_MP_TEST_BUYER_EMAIL`: e-mail do comprador de teste brasileiro, domínio testuser.com.
- `VERTICE_MP_TEST_ENABLED`: 1, somente após verificar que todas são credenciais de teste.

A verificação de identidade falha fechada se o provedor não confirmar o ID do
vendedor, país BR e e-mail testuser.com. Pedidos externos só são reconhecidos
quando têm ID de teste ORDTST, valor em BRL e referência local correspondente.
Os limites locais de homologação são de R$ 1 a R$ 10. Não escaneie/pague PIX
com conta real nem utilize cartão real. O retorno do checkout é apenas um
gatilho para consultar a order na API autenticada; não confia no status da URL.
O fluxo não credita carteiras, receita, orçamento de campanhas ou a plataforma.
Webhooks, taxas comerciais, reconciliação e distribuição real não estão ativos.
O teste automatizado usa respostas simuladas do provedor; a validação externa
depende das credenciais de teste e da compatibilidade dos campos da API.

Referências oficiais:
- https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/create-order
- https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/resources/credentials
- https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/web-integration/configure-back-urls
