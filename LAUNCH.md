# Vértice — checklist de lançamento

## Estado desta versão
- Vídeos exclusivamente curtos (até 180 segundos e 40 MB).
- Aplicativo web progressivo (PWA) com instalação pelo navegador; não é um binário Android/iOS.
- A autenticação permanece gerenciada pela hospedagem (Sign in with ChatGPT). Não há cadastro com senha independente.
- A publicação permanece privada; o servidor exige identidade nas operações de escrita, e o painel administrativo mantém a autorização do proprietário.
- Métricas: visualizações reconhecidas diariamente (UTC, a partir de 26/12/2026), totais acumulados, interações, seguidores e retenção amostral de contas com personalização habilitada. A retenção só é exibida a partir de cinco contas diferentes e não identifica espectadores. O service worker não armazena conteúdo privado.

## Antes de abrir ao público
- Escolher infraestrutura/autenticação que permita cadastro independente, recuperação de conta, verificação de e-mail, revogação de sessões e proteção contra abuso. Planejar migração segura de identidades sem associar contas por e-mail sem verificação. Não inventar um segundo login sobre o bloqueio da hospedagem.
- Definir entidade responsável, canais oficiais de suporte e denúncias, termos de uso, política de privacidade, regras da comunidade e tratamento de menores. Validar obrigações aplicáveis com profissional qualificado.
- Desenvolver fluxos de exportação/exclusão integral da conta e políticas de retenção dos dados.
- Testar celulares reais, upload em redes instáveis, instalação, login e sessão expirada. Realizar testes de carga, recuperação de banco/arquivos, controles de moderação e auditoria de segurança.
- Definir limites de custos de tráfego de vídeo, processamento e armazenamento; planejar transcodificação, streaming adaptativo e observabilidade conforme demanda.
- Liberar uma beta com grupo pequeno; ajustar moderação e monitoramento. Só então decidir sobre abertura pública e distribuição nas lojas.
- Manter a funcionalidade de vídeos longos desativada até decisão expressa.

## Atualização da preparação de lançamento
- Minutas de termos, privacidade e regras da comunidade publicáveis na versão privada; contato de suporte informado: nassooliver045@gmail.com; responsável legal pendente.
- Central de privacidade: exportação JSON de dados disponíveis (não inclui binários de vídeos) e solicitação de exclusão com fila administrativa; processamento integral de exclusão ainda manual.
- Código de beta independente para Node.js/Render em portable/ com fluxo de e-mail verificado, recuperação de senha, sessão e integração Google condicionada a segredos. Não altera o login atual. Consulte RENDER.md.
