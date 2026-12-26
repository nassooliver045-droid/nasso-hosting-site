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
## Operação do grupo piloto
- Meta inicial: até 20 e-mails de participantes que concordaram com o teste. Adicione somente endereços reais autorizados à lista privada VERTICE_BETA_EMAILS, preservando o administrador e os convites anteriores. Não coloque e-mails de convidados no repositório.
- Painel /admin: indicadores de perfis, conteúdo, denúncias e monitor de API. Aberturas do feed são eventos, não visitantes únicos; os contadores de requisições, erros 5xx, 429 e latência média são agregados por processo e reiniciam com o serviço. O espaço de armazenamento contabilizado inclui uploads pendentes sem vídeo correspondente. Não registra endereços IP ou identificadores individuais no monitor.
- Consultar métricas e logs no painel Render para histórico operacional e uso de recursos. O plano gratuito pode não expor séries HTTP.
- Antes de convidar mais pessoas, confirmar novo upload, reprodução, instalação em celular real, e tratar falhas com o proprietário. Não abrir cadastro geral nesta etapa.
## Recomendações v2
- Ranking explicável: frescor, engajamento público suavizado, interesses opcionais, curtidas por tema/criador, criadores seguidos, conclusão e breves visitas (a partir de 0,75 s). Sinais recentes perdem força com o tempo e vídeos já assistidos recebem penalidade temporária. O curto visto pelo usuário não implica uma visualização pública (regra existente permanece).
- Busca variedade de autores e temas, com oportunidade periódica para criadores ainda desconhecidos, sem garantir alcance. A opção “Não tenho interesse” exclui aquele vídeo das recomendações até a limpeza do histórico; a aba de vídeos novos permanece independente.
- Sem personalização ativada, usa apenas sinais públicos, sem histórico, curtidas pessoais, interesses ou seguidores pessoais. Não altera as regras de moderação, bloqueio ou cadastro.
- Modelo heurístico inicial, validado em cenários sintéticos. Medir resultados com usuários reais antes de alterar pesos; a beta pequena não permite afirmar ganhos de retenção.
## Tendências da beta
- A aba Em alta, acessível também em Explorar, classifica até 50 vídeos curtos entre os candidatos visíveis do feed (até 200), com pelo menos 3 visualizações registradas nos últimos 7 dias UTC, limitados ao início da coleta. Favorece visualizações dos dois dias mais recentes e comentários visíveis com contribuição limitada. Não usa total vitalício, curtidas sem data, dados individuais de reprodução ou conteúdo ilustrativo.
- Categorias mostram a soma das visualizações dos vídeos elegíveis. O ranking não mede visitantes únicos, não garante alcance e pode ficar vazio até haver atividade suficiente. Moderação e bloqueios mantêm o escopo dos resultados.
## Hashtags e descoberta
- Até 12 hashtags distintas derivadas do título e da descrição de cada vídeo, normalizadas em Unicode NFC e sem distinção de maiúsculas/minúsculas. Acentos são preservados; limite de 40 caracteres por tag. Não há migração dos vídeos anteriores.
- A busca por #tag leva a Explorar; Enter ou um chip da hashtag abre a página específica com URL /?tag=...; o usuário autenticado pode copiar o link. Tags também aparecem no modo de reprodução.
- As páginas e listas usam os candidatos de vídeos visíveis do feed (até 200 na beta). As tags em alta somam as visualizações no período dos vídeos que qualificaram no ranking Em alta (até 50). Sem atividade suficiente, não há tendência inventada. As contagens de uma tag podem compartilhar vídeos com outras tags. Não representam visitantes únicos.
- Moderação e bloqueios aplicados antes de montar o índice; não há índice público sem autenticação. Para escala maior, será necessário um índice persistente e busca paginada.
## Editor de vídeo (beta)
- Recorte, cinco opções de aparência, texto sobreposto (até 80 caracteres) e escolha do quadro de capa em segundos. A capa armazena um instante do vídeo, não uma imagem separada; os arquivos existentes recebem o valor padrão 0,1 s.
- Renderização local, via canvas e MediaRecorder WebM VP8/Opus, com áudio proveniente exclusivamente do arquivo selecionado. Navegadores compatíveis com estas APIs (prioridade Chrome/Edge). Sem processamento de edição no Render, sem novo serviço pago. Arquivos originais de até 40 MB podem ser enviados sem exportação quando não houver edição, sujeitos à validação do servidor.
- Editor aceita arquivos locais de até 120 MB, exporta até 179,5 s e até 40 MB, resolução limitada a 1280 px na maior dimensão e aproximadamente 720p. Acompanhar a exportação em tempo real, mantendo a aba ativa. O servidor continua limitando o envio ao máximo de 180 s/40 MB. Não é um editor profissional multifaixa.
- Testes locais: validação dos recortes e capas, correção de metadados de duração WebM e decodificação via FFmpeg, upload simulado, leitura por intervalo, persistência da capa e script do cliente. A captura real no navegador e a qualidade do áudio/efeitos ainda exigem um teste do usuário em Chrome/Edge.
## Estúdio de criadores v2
- Contagem diária de novos seguidores e perdas inicia na implantação dos gatilhos de banco; não reconstrói histórico anterior. O primeiro dia é parcial. O número de seguidores atual continua usando a tabela de relações. Bloqueios que removem relações também contam como perdas.
- Métricas do próprio criador: visualizações por dia, ranking de vídeos pelo período, interações por 100 visualizações acumuladas (não é percentual de pessoas e pode superar 100), retenção média estimada geral e por vídeo apenas quando existem pelo menos cinco contas distintas com personalização ativada. Não retorna identificação de espectadores.
- Metas particulares salvas por conta e período de 7/28 dias para visualizações e seguidores atuais. Zero desativa a meta. Metas e agregados de crescimento incluídos na exportação de dados; incluir as novas tabelas no processo administrativo de exclusão integral da conta.
- Monetização não disponível: sem cobranças, anúncios pagos, saldo fictício, repasses ou contratos financeiros. Futuras fases exigem receita comprovada, regras e revisão operacional antes de qualquer pagamento.
## Vértice Creator Program — pré-inscrição
- Criadores com perfil ativo podem manifestar interesse, com declaração de idade mínima de 18 anos, direitos de conteúdo, não manipulação de métricas e ciência de que não existe pagamento. A declaração não é verificação de identidade.
- Critérios provisórios para aprovação manual no piloto: 5 vídeos curtos publicados e disponíveis, 25 seguidores com perfil ativo, 250 visualizações registradas nos últimos 28 dias. A aprovação não constitui oferta, contrato ou garantia financeira. As metas não são requisitos definitivos de monetização.
- Painel privado /admin/creators: fila de pré-inscrições, critérios reais, decisões justificadas e histórico exportável pelo criador. Alertas preliminares e agregados sobre concentração e visualizações próprias nos registros disponíveis das últimas 48 horas (amostra parcial, não prova de fraude). Nenhum alerta gera punição automática.
- Receita, saldo, cobrança, carteira, lançamento contábil e pagamentos reais permanecem indisponíveis. Simulador privado de divisão 70/30 sobre receita líquida hipotética, sem gravação ou transferência. Não há integração financeira nesta etapa.
- Antes de ativar monetização: validar receita efetivamente recebida, critérios e contratos revisados, identidade/idade, direitos, retenções aplicáveis, provedor de pagamentos, reconciliação, proteção contra fraude e processo de contestação; aprovar os custos. Incluir as tabelas de pré-inscrição e revisões na exclusão administrativa de contas.
