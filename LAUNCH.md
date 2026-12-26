# Vértice — preparação da beta
**Estado:** beta gratuita privada, exclusivamente vídeos curtos (180 s, 40 MB). Render Free, Neon Postgres, bucket privado e autenticação Neon Auth por e-mail/senha e OTP. A versão original permanece isolada. Não há aplicativo nativo publicado.
## Limites de proteção nesta etapa
- Cadastros somente por convite; a lista fica na configuração privada do Render. Abrir cadastro indiscriminado não faz parte deste deploy.
- Sessão verificada antes de ler o corpo de um upload; apenas duas transferências simultâneas de até 40 MiB por instância; limites menores para autenticação e JSON.
- Cota preventiva: 200 MB por conta e 3 GB para os vídeos na beta, incluindo reservas de envio. As cotas não garantem que franquias externas de tráfego/computação não se esgotem.
- Reservas ambíguas são mantidas até reconciliação manual; não apague registros sem checar o bucket. Nunca libere espaço contabilizado de objeto cuja exclusão não foi comprovada.
- Assets de instalação públicos; feeds, mídia, dados sociais e administração protegidos. Miniaturas carregam somente perto da tela; Data Saver evita carregamento de prévias.
- Índices adicionais para feed, curtidas, seguidores e comentários.
## Validação antes de ampliar a beta
- Testar autenticação, upload, reprodução, interações e moderação com contas convidadas, incluindo Android e iOS físico, conexão instável, concorrência e sessão expirada.
- Monitorar consumo Render e Neon, erros, armazenamento/egress. Não é infraestrutura para escala de massa.
- Definir responsável legal, canais de denúncias, revisão jurídica dos termos e privacidade, idade mínima e segurança de menores, direitos autorais e tratamento de solicitações. O e-mail de suporte é nassooliver045@gmail.com. A exportação de dados está disponível; exclusão integral ainda requer processo administrativo.
- Validar SMTP próprio e capacidade de envio antes de cadastrar usuários em escala. Não confundir beta com produção pública.
- Planejar backup, restauração, streaming adaptativo, abuso de uploads e moderação humana.
- Lançar primeiro para um grupo pequeno de convidados; só ampliar depois de aprovação do proprietário.
- Vídeos longos permanecem desativados.
