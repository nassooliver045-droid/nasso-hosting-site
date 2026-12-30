# YourClips — preparação da beta
**Estado:** beta gratuita aberta a adultos, exclusivamente vídeos curtos (180 s, 40 MB). Render Free, Neon Postgres, bucket privado e autenticação Neon Auth por e-mail/senha e OTP. A versão original permanece isolada. Não há aplicativo nativo publicado.
## Limites de proteção nesta etapa
- Cadastro público aberto, sem limite fixo de inscritos. Verificação de e-mail e declaração de idade (18+) e aceite obrigatório. Convites anteriores são preservados; a administração pode pausar novos cadastros.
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
- Não há limite fixo de participantes. A configuração privada VERTICE_BETA_EMAILS mantém o administrador e os convites legados. Não coloque e-mails de convidados no repositório.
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
## YourClips Creator Program — pré-inscrição
- Criadores com perfil ativo podem manifestar interesse, com declaração de idade mínima de 18 anos, direitos de conteúdo, não manipulação de métricas e ciência de que não existe pagamento. A declaração não é verificação de identidade.
- Critérios provisórios para aprovação manual no piloto: 5 vídeos curtos publicados e disponíveis, 25 seguidores com perfil ativo, 250 visualizações registradas nos últimos 28 dias. A aprovação não constitui oferta, contrato ou garantia financeira. As metas não são requisitos definitivos de monetização.
- Painel privado /admin/creators: fila de pré-inscrições, critérios reais, decisões justificadas e histórico exportável pelo criador. Alertas preliminares e agregados sobre concentração e visualizações próprias nos registros disponíveis das últimas 48 horas (amostra parcial, não prova de fraude). Nenhum alerta gera punição automática.
- Receita, saldo, cobrança, carteira, lançamento contábil e pagamentos reais permanecem indisponíveis. Simulador privado de divisão 70/30 sobre receita líquida hipotética, sem gravação ou transferência. Não há integração financeira nesta etapa.
- Antes de ativar monetização: validar receita efetivamente recebida, critérios e contratos revisados, identidade/idade, direitos, retenções aplicáveis, provedor de pagamentos, reconciliação, proteção contra fraude e processo de contestação; aprovar os custos. Incluir as tabelas de pré-inscrição e revisões na exclusão administrativa de contas.
## Abertura gradual e apresentação pública
- Página /conheca apresenta o projeto sob a marca provisória YourClips, sem acesso público ao feed, contas, arquivos ou mensagens. Usuários sem sessão que abrem a raiz são direcionados à apresentação.
- Administração /admin/invites: autorizar manualmente e-mails de adultos que concordaram em participar; preservar os e-mails já autorizados na configuração original. Sem limite fixo de e-mails; decisões administrativas continuam serializadas em PostgreSQL. E-mails aprovados passam pela verificação normal do Neon Auth. Não há envio automático de e-mail nem autorização por mero pedido.
- Lista de interesse /convite (legada) redireciona ao cadastro enquanto a beta está aberta. Quando o cadastro público está pausado, a fila antiga pode ser usada. Permite até 100 registros de interesse e tem limite global de 12 solicitações por minuto; nunca cria conta ou libera vaga automaticamente. Só deve ser aberta após identificação do responsável real e revisão das informações, política de privacidade, regras de idade e capacidade operacional. Marca provisória não substitui identidade legal. O proprietário deve confirmar pessoalmente consentimento/idade antes de aprovar um pedido. Remoção de solicitações via atendimento manual.
- Monitor do administrador inclui convites dinâmicos. Continuam 40 MB por vídeo, 200 MB/conta, 3 GB para vídeos, duas transferências simultâneas, cadastro geral aberto, sem plano pago ou monetização real. Medir capacidade antes de ampliar.
- Testes: regras de acesso dinâmico, preservação de convites originais, fila fechada, consentimento, aprovação exclusiva pelo administrador, cadastro acima de 20 participantes em banco local isolado e login simulado. Aprovados só devem ser testados com e-mails reais autorizados.
## Medição de aquisição e feedback
- Painel /admin/acquisition: aberturas da apresentação por dia e origem aproximada, contas verificadas que abriram o feed no dia, primeiros acessos observados desde a coleta, perfis criados, criadores com publicações recentes. Coleta inicia nesta implantação; dias anteriores sem coleta. Aberturas não são visitantes únicos, podem incluir bots e não mensuram conversão individual. Primeiros acessos também incluem contas existentes que retornarem pela primeira vez após esta atualização.
- Link de divulgação https://vertice-beta.onrender.com/conheca?src=discord. Origem via parâmetro restrito a conhecidos ou referência de domínio conhecido. Não guarda URL de referência bruta, IP ou identificador individual de visitante público. Sem cookies analíticos. Atividade de contas verificadas deduplicada por dia, registros diários mantidos por aproximadamente 30 dias, primeiro acesso necessário à contagem de novos acessos. Incluídos na exportação de conta.
- Formulário /feedback restrito à beta autenticada: problema técnico, ideia ou experiência, de 10 a 1000 caracteres, até 3 envios por 24 horas por conta; visualização pelo autor e pelo administrador, que marca analisada/planejada. Não inclui dados de terceiros; administrador deve tratar eventuais solicitações de exclusão e incluir novas tabelas na exclusão da conta.
- Manter cadastro aberto, hospedagem gratuita e monitorar capacidade; pausar novos cadastros se necessário. Priorizar correções e funcionalidades a partir da experiência dos primeiros participantes.

## YourClips V3 — interface e confiabilidade
- Identidade visual grafite e verde, navegação e cartões responsivos, contadores reais de visualizações/curtidas, nova apresentação e telas de autenticação. No celular, a abertura do feed imersivo passa a ser voluntária.
- Renderização em lotes de 18 cartões no feed e Explorar, sobre a lista existente (até 200 candidatos; não é paginação de banco). O modo opcional de economia desativa prévias automáticas dos cartões, não a reprodução voluntária. A preferência fica no navegador; não guarda dados de conta.
- Feedback de carregamento, ausência de vídeos reais, falha de atualização com preservação da lista anterior, aviso offline e atualização ao reconectar. Requisições de feed mais antigas não podem sobrescrever a atualização mais recente.
- Consulta direta de vídeo compartilhado fora do conjunto atual, para contas autenticadas; aplica as mesmas regras de publicação, perfil ativo, formato e bloqueios. Sem acesso anônimo aos vídeos.
- Sem alterações em banco, cotas, cadastro público, moderação, pagamentos ou infraestrutura. Testes de API e sintaxe com dados sintéticos; testar interface autenticada e dispositivos reais.

## YourClips V4 — descoberta e preparação de monetização
- Ranking inicial: a cada quatro posições, se houver alternativa elegível, oportunidade para um autor ainda não exibido e um vídeo de até 100 visualizações publicado nos últimos 14 dias; se não houver, descoberta normal. Evita três vídeos seguidos do mesmo autor quando há alternativa compatível. Personalização continua opcional; a ordenação adaptativa da sessão pode variar. Não há promessa de alcance.
- Aba Novos talentos: até 30 vídeos reais, um por autor, até 100 visualizações registradas, publicação nos últimos 14 dias, da lista limitada (até 200 candidatos) já filtrada por moderação/bloqueios. Exclui vídeos próprios; quando personalização está ativa respeita a opção de não interesse. Não é classificação por seguidores nem prova de que sejam contas novas. Resultados podem ser vazios; sem conteúdo inventado.
- Área Monetização independente do carregamento de analytics, acessível pelo menu, conta e estúdio. Metas reais pré-existentes (5 vídeos publicados, 25 seguidores ativos, 250 visualizações registradas em 28 dias), metas restantes, status da pré-inscrição e etapas. Critérios provisórios, revisão manual e declarações existentes preservadas.
- Simulador de divisão 70/30 sobre valor líquido hipotético, em centavos, sem persistência, sem CPM projetado, faturamento, saldo ou pagamento. Painel de administração mostra totais reais por status de pré-inscrição, independentemente do limite de 50 itens da fila. Nenhum contrato nem política de repasse vigente.
- Sem mudança de esquema ou de infraestrutura, sem cobranças, sem dados novos, sem alteração de cotas ou acesso público. Testes sintéticos de ordenação, descoberta, privacidade, status reais de API com banco simulado, simulação de divisão e sintaxe. Impacto sobre retenção e criação ainda precisa de dados reais.

## YourClips V5 — desempenho e estabilidade
- Reprodução portátil: GET de mídia reutiliza tamanho e tipo MIME imutáveis do registro de upload validado, evitando HEAD S3 a cada faixa. Faixas únicas e limites inteiros são validados; resposta do bucket é conferida quando informa comprimento/faixa. HEAD explícito confirma existência do objeto. Acesso autenticado, moderação e bloqueios continuam verificados antes da mídia, sem cache público ou conteúdo privado persistido no navegador.
- Prévia de cartões extraída localmente para um quadro estático (canvas), no máximo 2 carregamentos simultâneos, cancelados fora da área visível ou ao atualizar a página. Economia de dados e conexões 2G desativam prévias. Pode mostrar cartão sem quadro se falhar ou expirar. Não é CDN de miniaturas nem promessa de economia de banda medida.
- Limites temporários por instância: 12 streams de mídia (4 por conta), 6 consultas de feed/busca (2 por conta), 2 envios (1 por conta). Resposta 429 com Retry-After quando ocupado; liberação em finally inclusive em falhas; nenhuma mudança no número de inscritos. Verificações de sessão simultâneas com o mesmo cookie são agrupadas apenas enquanto em andamento, sem cache de autorização ou persistência. Monitor administrativo exibe utilização, pico e rejeições desde o último restart.
- Upload com tamanho conhecido usa buffer pré-alocado dentro da cota, evitando acumular e concatenar cópias de chunks. Limite de corpo segue 40 MiB, validação do upload e cotas permanecem iguais. Informa quando terminou transferência e aguarda validação; timeout e falhas orientam consultar Estúdio antes de repetir para evitar duplicidade, pois resultado de uma conexão interrompida pode ser incerto.
- Exportação local opcional com 360p (economia), 540p (equilíbrio), 720p (qualidade) ou automático. Mantém proporção, dimensões pares, não aumenta resolução original; resolução e bitrate limitados. WebM/VP8/Opus via MediaRecorder em navegador compatível. Quando a opção automática apenas comprime, mantém original menor dentro do limite. Não é streaming adaptativo/HLS; vídeo publicado continua em uma única resolução. Reprodução lenta oferece tentativa manual de retomar do ponto aproximado, sem insistir automaticamente.
- Sem alterações em registros, schema, hospedagem, configuração de monetização ou cotas. Testes unitários/simulados de concorrência, faixas, controle de acesso, leitura limitada e perfis de resolução; reprodução e exportação reais devem ser validadas em navegadores/dispositivos e storage de produção, assim como impacto de desempenho em carga real.

### YourClips V6 — Social e Estúdio
- Republicações referenciam o vídeo original e aparecem no perfil e na área Seguindo. Playlists de vídeos próprios, com 12 listas e até 60 itens por lista. Visibilidade de conteúdo/moderação/bloqueios aplicada novamente a cada leitura.
- Mensagens e notificações preservam regras existentes; filtros de não lidas/interações/mensagens adicionados. Respostas em vídeo vinculadas a comentários raiz de vídeos próprios.
- Legenda opcional em WebVTT por proprietário, validação de texto e horários, faixa acionável no player. Não há transcrição automática por IA.
- Agenda de 1 minuto a 30 dias; arquivo já enviado ao armazenamento privado, estado scheduled não aparece no feed nem pode ser reproduzido por link. Registro publicado após horário por verificação em requisição autenticada (até 15 s entre verificações enquanto ativo); Render Free pode adormecer, portanto não oferece garantia de publicação pontual. Botão publicar agora apenas para dono ativo e estado scheduled.
- Migração PostgreSQL aditiva 0019; exportação de dados inclui os novos registros; FK remove legendas/republicações/itens de playlist quando vídeo é excluído. Métricas de republicação agregadas no Estúdio e CSV. Não altera pagamentos ou planos.

### YourClips V7 — Perfil, descoberta e controle do Estúdio
- Foto de perfil opcional, recortada no navegador em JPEG 256×256, com limite de 60 KB antes da remoção de metadados e uma foto por perfil. API autenticada, sem cache persistente, bloqueios respeitados, administradores podem revisar/remover mediante justificativa e auditoria. Exportação de dados inclui a foto.
- Três posições de vídeos fixados por criador (restrição única no Postgres); somente vídeos publicados aparecem no perfil, ordenados antes dos demais. Fixação de comentário raiz próprio ou de visitante em vídeo do criador, desde que visível, ativo e sem bloqueio. Não altera a moderação.
- Edição de título/descrição/categoria e permissão de novos comentários sem reenviar nem resetar métricas. Comentários antigos seguem disponíveis conforme regras de moderação. Estúdio com filtro por estado e ordenação por recente, visualizações e curtidas.
- Explorar por interesses explicitamente selecionados, sem usar histórico para este filtro. Histórico opcional para contas com personalização ativa; mostra maior progresso registrado, não posição exata para continuar. Até 40 itens, filtrados pelas mesmas regras de visibilidade do feed; função limpar preserva curtidas e seguidores.
- Migração aditiva 0020; dados e plano anteriores preservados. Legendas automáticas por IA, vídeo longo e pagamentos reais continuam fora do escopo.

### YourClips V8 — Capas, biblioteca privada e reprodução
- Capas JPEG verticais 270×480, até 36 KB antes da limpeza de metadados; geração local a partir do quadro selecionado do arquivo final quando o navegador consegue decodificá-lo. Criação da capa é opcional e nunca bloqueia a publicação. Estúdio permite substituir/remover, e a moderação pode revisar/remover capa com justificativa. Capas autenticadas, sem cache persistente, respeitam bloqueio/visibilidade; fallback para as prévias anteriores nos vídeos sem capa.
- Limite na beta de 800 capas via posições únicas no banco, além do limite por criador de 100 (verificação antes de inserir). Não são armazenadas cópias do vídeo nem transcodificações adicionais. Duração validada no envio é exibida nos novos vídeos; não inventada para os antigos.
- Até 12 pastas privadas por perfil, agrupando vídeos salvos, com criação/renomeação/exclusão e retirada de itens. Excluir pasta preserva salvos; dessalvar remove a associação por FK. Nenhum perfil público exibe essas pastas.
- Um rascunho de texto por conta (título, descrição, categoria), explicitamente salvo; não armazena arquivo de vídeo nem agenda, requer selecionar arquivo para publicar. Exportação de dados inclui os novos registros.
- Controle de velocidade 0,75×/1×/1,25×/1,5×/2× e repetição; repetição e avanço automático se excluem mutuamente. Preferência local. Corrigida a seleção do campo de comentário no player (input em vez de textarea).
- Migração aditiva 0021. Hospedagem e monetização inalteradas; sem IA de transcrição, vídeos longos ou pagamentos reais.

## V9 — descoberta e retenção
- Seleção limitada de fontes: recentes, baixo alcance (prioridade a até 100 seguidores ativos), atividade recente e seguidos (personalização ativa). Seguindo é uma página independente, até 200 vídeos.
- Busca literal sem distinção de acentos portugueses, filtros e ordenação; aproximação de um erro em palavra única quando não há correspondência, em até 120 vídeos recentes. Resultados limitados, não exaustivos.
- Subindo: média recente de até dois dias UTC comparada aos dias anteriores, com pelo menos três visualizações recentes. Não são visitantes únicos.
- Retenção por marcos: maior progresso registrado, personalização ativa, exclui autor, mínimo de 10 contas distintas por agregado. Sem promessa de alcance ou pagamentos reais; mantém beta gratuita e apenas vídeos curtos.

## V10 — comunidade
- Desafio editorial semanal (segunda a domingo UTC), escolha do servidor, hashtag exata e vídeos públicos do período, seleção limitada a 200 candidatos e 60 cartões. Sem prêmios.
- Ranking semanal de até 20 criadores visíveis, por visualizações registradas no período dos vídeos atualmente públicos, mínimo 3; não são pessoas únicas, empates compartilham posição, sem premiação nem prova de fraude.
- Conquistas privadas recalculadas conforme vídeos publicados, seguidores ativos e visualizações acumuladas; não são títulos permanentes ou saldo.
- Meta de publicações por 7/28 dias, preservadas as metas existentes. Exportação de privacidade inclui o novo campo.
- Guia de próximos passos do Creator Program mantém critérios e pré-inscrição manual, sem pagamentos ou estimativa de receita por visualização.

## V11 — editor local e reprodução
- Gravação opcional de câmera, microfone desligado por padrão, contagem regressiva de três segundos; vídeo WebM local, usuário precisa selecionar e publicar explicitamente. Permissões somente no app autenticado; cancelar/fechar/sair da página interrompe captura. Chrome/Edge com MediaRecorder e câmera física; outros navegadores têm fallback para importar arquivo.
- Filtros adicionais, velocidade 0,5× a 2×, som opcional na prévia e texto incorporado com estilos, posição, tamanho e intervalo no tempo final. Exportação por MediaRecorder preserva limite de 3 minutos e 40 MB; edição em tempo real, possíveis diferenças de qualidade. Legendas opcionais WebVTT continuam separadas.
- Reprodução prioriza somente o vídeo ativo, evita prévias concorrentes, carrega a capa pronta quando disponível, mostra buffer real e resolução de origem, busca posição ao confirmar em vez de solicitar a cada movimento. Estilos locais de legenda opcional (padrão, alto contraste, maior). Não há transcodificação adaptativa no servidor nem garantia de velocidade.

## V12 — montagem local
- Até seis clipes (120 MB cada, 240 MB somados); reordenação, recorte, volume individual e transições de corte, fade pelo preto e fade pelo branco.
- Três templates originais com proporções 9:16, 1:1 e 16:9; enquadramento preserva o conteúdo. Resolução 360/540/720, não adaptativa.
- Áudio próprio opcional de até 30 MB, início e volume ajustáveis; mistura com áudio dos clipes. Até oito textos com intervalos não sobrepostos, estilo e posição.
- Prévia e exportação WebM em tempo real no navegador; tela cheia e parada. Projetos temporários, sem upload de fontes; saída selecionada no editor existente para publicação explícita. Limite de projeto 178 s, arquivo final 40 MB. Sem biblioteca de músicas ou processamento adicional no servidor.

## V13 — estabilidade e recuperação
- Projetos temporários da montagem podem ser gravados/restaurados explicitamente no IndexedDB deste navegador, um por conta, com os arquivos de origem e configurações. Sem sincronização, criptografia adicional ou upload de fontes; limite de armazenamento do navegador, opção de excluir na Central de privacidade.
- Recuperação guarda o arquivo final na sessão (opcionalmente no IndexedDB) e identifica cada tentativa por UUID. Consulta autenticada da confirmação, reenvio manual do arquivo inteiro com a mesma chave; recibo transacional por conta impede publicação duplicada, inclusive se o vídeo já foi removido. Não é retomada de bytes. Arquivo e metadados removidos localmente após confirmação; sem envio automático em segundo plano.
- Menos decodificadores simultâneos (clipe ativo e próximo), prévia de montagem com resolução reduzida, prévias de feed limitadas no celular e suspensas em abas ocultas ou durante edição. Atualização de feed cancela solicitação anterior.
- Monitoramento administrativo por grupo de rota, latência média e faixa p95, interrupções, erros e memória do processo, sem identificadores individuais. Contadores reiniciam com o processo. Sem novas assinaturas ou aumento de capacidade contratada.

## V14 — validação, fila de segurança e observabilidade
- A versão Render exige o ffprobe do ambiente nativo no build e no startup. Antes de gravar novos vídeos, valida contêiner MP4/MOV ou WebM, faixa de vídeo real, codec, dimensões limitadas, pacotes, seus timestamps e duração máxima. O ffprobe roda em processo separado, sem as variáveis de credenciais do servidor, com arquivo temporário privado, demuxer fixado, protocolo file, uma thread, timeout de 25s e saída/alloc limitadas. Um exame por vez por instância; ocupação ou indisponibilidade causa recusa explícita, não publicação silenciosa. O caminho de recuperação de recibo V13 permanece. Não é sandbox de segurança completa, decodificação integral, antivírus ou análise de conteúdo. Arquivos existentes não são alterados.
- Rotas administrativas verificam conta e e-mail autenticado antes da leitura de qualquer corpo; mutações requerem Origin exata e uma operação administrativa por vez. MFA obrigatório ainda não foi implementado; requer configuração e teste do provedor de autenticação para evitar bloquear o responsável.
- Fila de denúncias abre com categorias de violência/perigo, assédio/ódio e spam/golpe prioritárias; dentro de cada grupo, mais antigas primeiro. Painel mostra pendentes prioritárias, pendências há mais de 24h, idade da mais antiga, inspeções de mídia e reservas de upload sem vídeo correspondente. Prioridade é classificação do relato, não veredito; não há remoção automática.
- Reconciliação é somente diagnóstico: reservas acima de 1h sem linha de vídeo aparecem para revisão. Não exclui mídia nem reserva, inclusive em caso de commit ambíguo. Não é backup de objetos.
- Runbook: antes de mudanças irreversíveis, verificar no painel Neon janela de histórico e possibilidade de recuperação em branch isolada; verificar também cópia independente e restauração de objetos de mídia. Nunca restaurar diretamente sobre produção sem validar dados em ambiente isolado, nem apagar objetos antigos sem comprovar que não há vídeo ou upload ativo associado. Teste de restauração, cópia independente dos vídeos, análise automatizada de conteúdo, MFA e testes reais de carga continuam pendentes. Não altera políticas de pagamento, capacidade contratada, vídeos longos ou VibePass.

## V15 — crescimento e comunidade
- Página pública responsiva redesenhada, com imagens originais ilustrativas já existentes no projeto (não são conteúdo dos usuários). Apenas o ativo estático ilustrativo foi tornado público; chamadas de mídia e feed continuam exigindo sessão. Cadastro aberto respeita o controle administrativo; quando pausado, a página anterior de convites permanece.
- Guia opcional de primeiros passos baseado em perfil, interesses explicitamente escolhidos e vídeos próprios publicados; é possível ocultar ou reabrir o guia. Não exige personalização ou publicação para assistir.
- Explorar exibe categorias e perfis reais na seleção atual do feed, sem números simulados e sem ampliar escopo das consultas de mídia. Não representa catálogo exaustivo.
- Criadores fundadores: adesão privada e voluntária após criar perfil ativo, com confirmação explícita; retirada a qualquer tempo, inclusive durante suspensão. Migração aditiva 0025 com FK, exportação de privacidade e total agregado no painel. Sem selo público, vagas fictícias, pagamentos, privilégios, garantia de alcance ou aprovação no Creator Program. Ferramenta de cópia de convites com origem agregada permitida; nenhum envio externo automático.
- Preserva os controles de segurança V14, a hospedagem gratuita, os limites de vídeos curtos, a pré-inscrição financeira e a base existente.

## V16 — preparação comercial, integridade e conciliação
- Nova Central comercial em /admin/commercial, protegida pelo acesso administrativo da V14. Exibe dados operacionais dos pilotos existentes, contagens de integridade e sinais agregados para revisão manual. Amostra de até 50 criadores inscritos no piloto com registros nas duas datas UTC mais recentes. Não declara fraude ou elegibilidade financeira; não altera decisões do Creator Program.
- Razão exclusivamente fictícia, separada de anúncios, laboratório anterior, carteira de usuário e checkout. O administrador registra receita bruta e taxas hipotéticas em centavos inteiros, líquido e divisão proposta 70/30; arredondamento preserva o total. Estorno integral cria outro registro, uma reversão por referência; não altera o original. Identificadores idempotentes, constraints de consistência, reconciliação de referências e relatório CSV explícito de teste. Limite de 500 liquidações fictícias; sem exclusão automática. Nenhum pagamento, transferência, dado bancário, conexão de provedor ou saldo real decorre deste razão.
- Contabilização de reproduções no adaptador Render: registro diário deduplicado e incremento do contador vitalício no mesmo statement/transaction (gatilho diário existente preservado), com perfil ativo, visibilidade, bloqueio e autovisualização checados no SQL. Compatível com rollback da aplicação; não altera métricas antigas. Tokens de reprodução e deduplicação não comprovam atenção humana ou legitimidade comercial.
- Painel de criadores explica que visualizações não geram saldo, com links para os pilotos. A migração 0026 é aditiva. Não há liberação de cobranças, receita, pagamentos, saques, impostos, contrato comercial ou novas credenciais. Confirmar documentação, segurança, validação operacional, provedor e receita real antes de qualquer lançamento comercial.

## V17 — recomendações e diversidade
- Seleção de candidatos inclui até 40 vídeos de interesses escolhidos, com limite por categoria, somente para perfil ativo com personalização habilitada. Limite total de 270 candidatos; filtros de publicação, vídeos curtos, bloqueios e perfis ativos preservados.
- Ordenação combina conclusão e segundos assistidos (sinais limitados), retenção coletiva com no mínimo cinco contas consentidas não autoras, tendência recente real e penalidade maior para revisitas. A cada quatro posições, busca oportunidades de descoberta para criadores ainda não incluídos, priorizando vídeos novos de baixo alcance. Evita três vídeos seguidos do mesmo criador quando há alternativa e prefere variar assunto após três quando viável na seleção elegível.
- Reordenação adaptativa do player limitada às próximas posições não visitadas, preservando slots de exploração, vídeo atual, próximo e histórico da sessão. Nenhum dado novo persistido; personalização desativada ignora histórico e interesses no ranking. Sem estimativa de alcance, remuneração ou alegação de eficácia de retenção; pesos heurísticos a validar com uso real.
- Sem migração de banco, alteração de pagamentos, permissões ou custo de infraestrutura.

## V18 — Estúdio de desempenho
- Janela padrão de 7 dias (28 disponível). Comparativo de dois períodos de mesma duração com datas UTC concluídas, excluindo hoje e o primeiro dia de coleta parcial. Contagens disponíveis são exibidas com cobertura de dias; diferenças e percentuais só aparecem com as duas janelas completas, e percentual exige base anterior positiva. Variação de saldo de seguidores separada de seguidores atuais.
- Comparação interativa de duas publicações da própria conta (até 200 vídeos da seleção existente): visualizações no período/acumuladas, curtidas e salvos atuais, tempo médio, conclusão estimada e marcos 25/50/75/95 quando elegíveis. Proteção de amostra permanece: mínimo cinco contas distintas consentidas para médias e dez para marcos, sem identidades de espectadores.
- Destaques de alcance registrado e de retenção, sugestões editoriais para experimentação, sem previsão de alcance ou causalidade. Sem dados suficientes, indica isso explicitamente. Relatório CSV sob demanda de 7/28 dias, resumo, cobertura dos períodos, métricas diárias e comparação; não é envio semanal automático. Exportação por vídeo anterior preservada. Nenhuma mudança de infraestrutura, monetização, permissões ou migração.

## V19 — comunidade e usuários únicos
- Painel administrativo: total de contas distintas com acesso conhecido (registro histórico de primeiro feed ou criação de perfil, mais entradas verificadas V19), ativos por sinal autenticado nos últimos 5 minutos, 24h e 7 dias. A migração aditiva 0027 usa uma linha por ID de conta, sem estimar uma última atividade histórica a partir de datas; os indicadores recentes começam na V19. Não são pessoas únicas, visitantes anônimos ou presença exata; contas múltiplas pertencentes à mesma pessoa continuam distintas. Contagem persiste após reinícios e não multiplica abas/dispositivos, sem IP, cookies extras ou impressão digital. Sinal periódico apenas com app visível e interação recente ou reprodução; atualização administrativa agregada a cada 30 segundos. Exportação individual inclui os próprios timestamps. A exclusão permanece sujeita ao processo de privacidade existente; a revisão formal de retenção continua pendente.
- Menções em comentários com até três contas distintas elegíveis por comentário, sem automenção, duplicação com avisos de criador/resposta ou contas bloqueadas. Texto escapado e menções navegáveis. Filtro separado para menções e respostas em vídeo; resposta em vídeo já existente ganha aviso ao autor do comentário quando o upload imediato é confirmado (não cobre agendamentos ou recuperação de envio). Avisos respeitam a visibilidade da reprodução.
- Criadores ativos podem ocultar comentários em vídeos próprios, usando status creator_hidden; a ação não apaga o comentário e a restauração só alcança o status creator_hidden (nunca hidden da administração). Respostas a um comentário raiz ocultado deixam de aparecer; comentário continua disponível para revisão administrativa. Estúdio lista até 50 comentários ocultados pelo criador por vídeo, respeitando bloqueios. A plataforma mantém suas ferramentas e autoridade de moderação.
- Conversas: leitura só quando há mensagens novas, paginação com timestamp e ID para mensagens com horário igual, acesso ao perfil e notificações deduplicadas no carregamento. Não há criptografia de ponta a ponta, novas permissões ou mudança da política de mensagens.
- Sem alteração financeira, capacidade contratada, vídeos longos ou VibePass.

## V20 — compartilhamento e entrada
- Links de vídeo, perfil e hashtag preservam o destino durante entrada, cadastro, confirmação/reenvio de e-mail e recuperação de senha. Página de chegada genérica, sem expor conteúdo nem confirmar sua existência. Apenas destinos canônicos na raiz do próprio site, com um parâmetro permitido; nenhuma URL externa. A autorização e disponibilidade do conteúdo continuam verificadas depois da entrada. Cadastro público pausado continua respeitado.

## V21 — crescimento administrativo
- Nova seção Crescimento no painel administrativo: atividade por dia UTC, 7/28 dias, contas distintas no período, primeiro acesso conhecido no período, contas anteriores e recorrentes (dois ou mais dias). CSV agregado, sem nomes, e-mails ou IPs. Um registro por conta/dia, deduplicado no banco mesmo após reinícios. A contagem diária começa na migração 0028; dias anteriores ficam sem coleta, primeiro dia e hoje são parciais. As contas únicas do período não são a soma dos dias, e não equivalem necessariamente a pessoas únicas.
- Exportação individual inclui dias de acesso (dias desde 1970-01-01 UTC); política atualizada. Sem novas permissões, cobrança, plano, vídeos longos ou alteração no VibePass.

## V22 — central de notificações
- Paginação por data e ID, com cursor estável quando chegam novas notificações ou várias compartilham timestamp; índices aditivos 0029. Mantém filtro de bloqueio e escopo da conta, e acrescenta filtro de moderação. Contagem não lida continua atualizada; a lista é atualizada sob demanda para não retirar páginas antigas durante a leitura. Marcar todas como lidas atualiza a lista não lida. Sem novas permissões ou alteração no push.

## V23 — enquadramento da montagem
- Cada clipe pode manter o quadro completo, preencher a tela com corte central ou usar fundo desfocado, além de espelhamento horizontal opcional. Mesmas transformações no preview e exportação local; novos campos preservados no projeto local e compatíveis com projetos antigos. Limites de arquivos, duração, privacidade e publicação existentes preservados.

## V24 — economia e estabilidade
- Coalescência de registros concorrentes do primeiro feed por conta/dia, cache em memória limitado e limpeza da janela antiga uma vez por dia/processo, após a transação de registro. A unicidade continua assegurada pelo banco. Em rede 3G, reduz paralelismo de prévias e solicita metadados no player; ao ficar offline, pausa com aviso para retomada manual. Sem garantia de velocidade ou nova transcodificação adaptativa; medir em dispositivos reais.

## V25 — operação comercial
- A central comercial mostra fila real de pré-inscrições (pendentes há sete dias ou mais, aprovadas com perfil ativo ou indisponível, não aprovadas e retiradas), com atalho para revisão. Criador recebe próximo passo conforme as metas e o estado da pré-inscrição. Nada habilita cobrança real, saldo, saque ou aprovação automática; os cenários monetários continuam exclusivamente fictícios.

## V26 — níveis privados de criadores
- Seis níveis derivados das conquistas atuais: Iniciante, Explorador, Criador, Autor em evolução, Criador consistente e Criador destaque. Novos marcos de 20 vídeos, 500 seguidores ativos e 10.000 visualizações registradas; progresso e próximo nível no estúdio. O nível pode diminuir quando os dados mudam; perfil indisponível não tem nível. Sem pontuação inventada, benefícios financeiros, alteração do ranking ou premiação.

## V27 — reprodução de vídeos curtos
- Botões de avançar/voltar cinco segundos e atalhos de setas esquerda/direita; deslocamento limitado à duração válida. Ajuste de enquadramento inteiro ou preenchido com possível corte central, preferido localmente, sem modificar o arquivo publicado. Preserva limpeza do único player ativo, acessibilidade, pausa offline e regras de contagem. Não inclui transmissões ao vivo.

## V28 — recomendação e variedade
- Faixa de exploração adicional a cada seis posições iniciais, quando existe histórico consentido e alternativas ainda não registradas como vistas; não substitui as posições existentes de descoberta de criadores. Penalização moderada de excesso de uma categoria na janela anterior de seis vídeos, com seleção de melhor candidato sem procurar seu índice a cada melhoria de pontuação. Regras de visibilidade, exclusões, privacidade, opt-out e limites mantidos. Não há medição de aumento de retenção ou alcance ainda.

## V29 — divulgação do criador
- Kit no Estúdio com perfil ativo e seleção dos próprios vídeos curtos publicados. Mensagem editável, cópia de link isolado ou mensagem com link, compartilhamento nativo quando disponível e alternativa manual. Links V20 preservam destino após autenticação. Não envia mensagens nem publica em redes automaticamente; vídeos ocultos/agendados não são selecionados.

## V30 — identidade visual
- Atualização responsiva em grafite esverdeado e lima: navegação, busca, acesso rápido a notificações, destaque do primeiro vídeo com sua capa real quando disponível ou marca abstrata, feed, cartões e painéis do estúdio. No celular, publicação continua disponível na navegação inferior; acesso rápido a notificações no topo. Mantém conteúdo real, sem exemplos artificiais publicados. Testes de sintaxe e integração com fixtures realizados; navegador local indisponível para validação visual completa. Nenhum serviço pago, vídeo longo, live, cobrança ou alteração de VibePass.

## V31 — amostras públicas voluntárias
- Somente o autor de vídeo curto publicado e perfil ativo pode autorizar o trecho inicial de até oito segundos sem áudio, com título e nome público. Geração local em FFmpeg, MP4 separado de até 512 KiB, dois por autor e 24 no total (até 12 MiB); arquivo original permanece protegido. Remoção voluntária e automática ao indisponibilizar vídeo/perfil. O trecho público pode ser copiado por terceiros; não conta como reprodução do vídeo inteiro. Nenhuma amostra ativada automaticamente.

## V32 — convites atribuídos
- Link exclusivo por criador. Novo cadastro público atribuído uma única vez, confirmado após autenticação verificada em até 30 dias. Sem retroatividade, autoindicação, dados pessoais de convidados, créditos ou recompensas.

## V33 — sugestões de criação
- Contagem de vídeos por categoria nos últimos sete dias, respeitando visibilidade e bloqueios, incluindo categorias sem publicações; informa oferta e não prova demanda. Desafio semanal existente e categoria pré-selecionável.

## V34 — funil de crescimento
- Coortes de primeiros acessos conhecidos em dias UTC completos, 7/28 dias; perfil, primeiro feed, publicação atual, indicação confirmada e retornos D1/D7 com denominadores elegíveis. Dados anteriores à coleta diária não são reconstruídos; amostras vazias sem percentual.

## V35 — redes e responsividade
- Proteções da prévia em conexão offline/alterada, leitura de amostra pública limitada e controles móveis ampliados. Sem promessa de redução mensurada de latência.

## V36 — cenários comerciais
- Simulação local de receita, taxas, custos e divisão hipotética 70/30 do resultado positivo. Sem transação, saldo, pagamento, habilitação comercial, alteração de plano ou vídeo longo.

## V37 — recomendações
- Vídeos salvos passam a contribuir para afinidade temática e de criador (peso 1,5 contra 1 da curtida), apenas com personalização ativa. Conteúdo indisponível ou criadores bloqueados não contribuem; preserva diversificação, descarte explícito e seleção geral sem personalização.

## V38 — interação com enquetes
- Uma enquete de duas opções por vídeo curto publicado, criada pelo dono na tela de reprodução. Voto por conta ativa, alterável até encerramento, sem voto próprio; totais agregados após voto/encerramento, ou para autor. Autor pode encerrar ou remover; remoção do vídeo/enquete elimina votos. Menções e comentários fixados existentes permanecem. Exportação individual inclui enquetes e votos; denúncia do vídeo continua disponível.

## V39 — alcance recente
- Estúdio mostra contas distintas ativas com registros disponíveis de visualização no dia UTC atual e anterior, excluindo autoria; não é alcance histórico, pessoas únicas nem soma das contagens por vídeo. Contagens inferiores a cinco não são exibidas. Limites de coleta da beta preservados.

## V40 — metas coletivas
- Desafio semanal existente ganha metas simbólicas de cinco vídeos e três criadores elegíveis na seleção visível. Progresso a partir de dados reais, sem pagamento/prêmio e sem anúncios automáticos.

## V41 — preparação comercial
- Checklist administrativo dos indicadores reais do piloto: aprovação de criador e campanha, impressão/clique de teste, conciliação fictícia e integridade de contadores. Pagamentos e saques permanecem desativados, independentemente do checklist.

## V42 — proteção adicional
- Supressão atômica de comentários com texto normalizado idêntico na mesma conta/vídeo/janela fixa de cinco minutos; novo índice sem backfill. Até 600 tentativas válidas de registro de visualização por conta/dia UTC, após verificação do token, além de deduplicação e limites existentes. Não prova que visualizações são humanas nem bloqueia automaticamente contas.

## V43 — editor local
- Formatos de enquadramento 9:16, 1:1, 16:9 e original, encaixe integral ou preenchimento por recorte central. Geometria compartilhada por prévia e exportação local. Não amplia o limite de duração de vídeos publicados.

## V44 — moderação
- Fila administrativa com contagem real de denúncias abertas, prioridade por categoria, idade superior a 24h, denúncia mais antiga e filtro por tipo. Nenhuma ação de moderação automática ou mudança na autorização de administrador.

## V45 — rascunho de legendas
- Geração local experimental da transcrição em português com SpeechRecognition, exclusivamente quando a API de reconhecimento no dispositivo e o pacote pt-BR estiverem disponíveis. Usa uma faixa do arquivo escolhido, não chama getUserMedia; negar qualquer pedido de microfone. Não faz upload ao serviço de transcrição. Alternativa: colar texto e gerar tempos aproximados WebVTT por tamanho dos blocos. Revisão e salvamento manual obrigatórios; não é sincronização precisa nem suporte universal. API real do navegador ainda não testada de ponta a ponta.

## V46 — distribuição
- Oportunidades adicionais nas posições 2 e 10 para candidatos frescos, de baixo alcance e pequenos criadores ainda não selecionados, quando disponíveis. Preserva restrições de visibilidade, descarte, diversidade e opt-out; não promete aumento de alcance.

## V47 — central de anúncios
- Indicadores de revisão, aprovação e taxa de cliques com dados reais do piloto entre as campanhas listadas, filtro por status e CSV seguro (sem fórmulas originadas em texto). Sem cobranças, saldo ou pagamentos.

## V48 — preparação de monetização
- Relatório local exportável de metas provisórias, lacunas e estado de revisão, sem dados bancários nem autorização financeira. Nenhuma mudança de plano, novos serviços, abertura de vídeos longos ou VibePass.

## V49 — marca YourClips
- Nova identidade pública, ícones e manifesto do app instalável, páginas públicas, textos da interface, notificações e painéis. Mantidos os mesmos endereços, identificadores técnicos, contas, dados e limites de beta. Sem domínio novo ou alterações financeiras. O nome comercial não substitui o responsável legal.

## V50 — identidade definitiva do YourClips
- Novo monograma YC, ícones com novo endereço, manifesto sem cache persistente, favicon e título específicos. Mantidas as rotas antigas como aliases para o aplicativo já instalado, com identidade nova, e os identificadores técnicos e dados existentes. Nomes padrão de arquivos e relatórios atualizados.

## V51 — logo escolhida pelo usuário
- Substituição do monograma pelo símbolo de movimento da opção 1. Novos endereços para ícones, antigos mantidos como aliases. Nenhuma alteração de dados, autenticação, finanças ou permissões.

## V52 — aprimoramento integrado
- Feed mostra atualidade da última seleção, preserva conteúdo carregado em falhas e evita requisições offline; busca cancela solicitações antigas e limita espera. Leituras sem sinal explícito têm prazo, sem reenvio automático de alterações.
- Conversas preservam até 20 rascunhos em memória por aba, evitam consultas sobrepostas em segundo plano e suspendem atualização sem conexão.
- Estúdio: estados filtráveis e busca das próprias publicações, com contagens reais. Creator Program mostra a meta proporcionalmente mais próxima, sem habilitar receitas. Administração: alertas de armazenamento, erros, cotas e reservas antigas; recomendações somente manuais. Layout responsivo e preferência de movimento reduzido. Sem mudanças de dados, planos, pagamentos ou vídeos longos.
- Upload: estimativa aproximada do tempo restante de transferência após amostra suficiente, barra acessível e pausa de novas tentativas offline. Reprodução evita repetir carregamento sem rede. Exportação pessoal interrompe consultas se fechada e rejeita cursores inválidos.
