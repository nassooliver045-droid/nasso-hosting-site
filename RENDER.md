# Vértice — beta independente
Use Node 24, Render Web Service Free, npm install && npm run build:render, npm run start:render.
Banco: projeto Neon separado; PostgreSQL, migrações em postgres/.
Vídeos: bucket privado Neon Object Storage, limite conservador de 4 GB por beta, máximo por upload e duração definidos no worker.
Autenticação: Neon Auth gerenciado, e-mail, senha e código de verificação; acesso ao app restrito à lista beta.
Variáveis exclusivamente no painel do Render: DATABASE_URL, NEON_AUTH_BASE_URL, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL_S3, AWS_REGION, VERTICE_BUCKET, VERTICE_BETA_EMAILS, VERTICE_ADMIN_EMAIL.
PUBLIC_ORIGIN pode ser definido explicitamente ou usa RENDER_EXTERNAL_URL.
Não copie a base de dados do ambiente original. Nunca publique segredos. Não use dados reais no teste.
Plano Free tem limites de uso e pode suspender/iniciar lentamente; não é infraestrutura de produção em escala.
A autenticação e os uploads precisam ser validados ponta a ponta antes de liberar convites adicionais.
