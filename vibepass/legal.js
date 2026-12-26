'use strict';

const pages = {
  '/termos-de-uso': {
    title: 'Termos de uso',
    intro: 'Estes termos descrevem a utilização do VibePass e as condições para a compra de ingressos de revenda.',
    sections: [
      ['Sobre o VibePass', 'O VibePass atua como revendedor independente de ingressos, sem vínculo com os artistas, produtores, organizadores ou bilheterias oficiais. A oferta deve identificar o evento, setor, data, condições de entrada e preço total. O preço de revenda pode diferir do valor de face, respeitadas as regras aplicáveis.'],
      ['Conta e compra', 'Forneça dados corretos e mantenha suas credenciais seguras. A disponibilidade e o valor são verificados antes da confirmação da compra. A reserva é temporária; a compra só é confirmada após a validação do pagamento pelo provedor.'],
      ['Pagamento e entrega', 'Os pagamentos são processados pelo Mercado Pago. Após a confirmação, o VibePass envia ao e-mail informado o ingresso original atribuído ao pedido, observando o prazo de entrega informado antes da compra. Consulte a identificação do evento e as instruções de acesso. Se o ingresso não for recebido no prazo, contate o atendimento.'],
      ['Autenticidade e transferência', 'Somente devem ser ofertados ingressos cuja autenticidade e possibilidade de transferência tenham sido verificadas. Não compartilhe o QR Code ou o PDF com terceiros; isso pode permitir utilização indevida. Se houver problema de validade ou de entrada não causado pelo comprador, o VibePass deverá prestar atendimento e oferecer a solução prevista na legislação.'],
      ['Alterações do evento', 'Datas, local e programação podem mudar por decisão do organizador. O VibePass comunicará as alterações de que tiver conhecimento e prestará atendimento sobre os direitos e alternativas cabíveis, inclusive reembolso quando devido.'],
      ['Direitos e atendimento', 'Estes termos não excluem direitos previstos no Código de Defesa do Consumidor nem a responsabilidade legal do vendedor. Consulte também a política de reembolso e a política de privacidade. Alterações dos termos valem para compras posteriores à sua divulgação.']
    ]
  },
  '/politica-de-privacidade': {
    title: 'Política de privacidade',
    intro: 'Entenda como os dados pessoais necessários ao funcionamento do VibePass são tratados.',
    sections: [
      ['Dados tratados', 'Podemos tratar nome, e-mail, identificador de conta, informações do pedido, status e referência do pagamento e registros técnicos de segurança. O formulário de cartão é processado pelo Mercado Pago; o VibePass não deve armazenar o número completo do cartão nem seu código de segurança.'],
      ['Finalidades e bases legais', 'Usamos dados para autenticar a conta, processar e acompanhar pedidos, enviar ingressos, prestar atendimento, prevenir fraudes e cumprir obrigações legais. O tratamento pode se apoiar na execução do contrato, em obrigações legais e em interesses legítimos quando aplicáveis, respeitando os direitos do titular. Quando necessário, solicitaremos consentimento específico.'],
      ['Compartilhamento e armazenamento', 'Os dados necessários podem ser tratados pelos serviços de autenticação Firebase, processamento de pagamentos Mercado Pago, hospedagem Render, banco de dados e provedores de e-mail usados para a entrega e atendimento. Poderão ocorrer transferências internacionais ligadas a esses serviços, observadas as garantias aplicáveis. Dados também poderão ser compartilhados com autoridades quando exigido pela lei.'],
      ['Retenção e proteção', 'Os dados são conservados pelo período necessário à finalidade informada, à execução do pedido, ao cumprimento de obrigações legais e à defesa de direitos. Após esse período, devem ser eliminados ou anonimizados quando cabível. Aplicamos medidas de segurança proporcionais ao risco; nenhum serviço digital é isento de riscos.'],
      ['Cookies e autenticação', 'O site pode utilizar armazenamento local e recursos de sessão necessários à autenticação e ao funcionamento do checkout. A análise de audiência pelo Google Analytics é opcional e depende de sua aceitação nas preferências de cookies. Pode registrar visitas, origem geral do acesso e interesse em eventos; não enviamos dados de cadastro ou pagamento nos eventos analíticos. Você pode recusar ou alterar a escolha a qualquer momento no rodapé da página inicial. A recusa não impede o uso do site.'],
      ['Seus direitos', 'Você pode solicitar confirmação do tratamento, acesso, correção, informações sobre compartilhamento, eliminação, bloqueio ou anonimização quando cabíveis, portabilidade nos termos da regulamentação e revogação de consentimento. Entre em contato pelos canais abaixo. Também é possível recorrer à ANPD, conforme o procedimento aplicável.']
    ]
  },
  '/politica-de-reembolso': {
    title: 'Política de reembolso e cancelamento',
    intro: 'Esta política explica como solicitar cancelamentos, exercer direitos do consumidor e receber reembolsos.',
    sections: [
      ['Arrependimento em compras online', 'Nas hipóteses previstas no art. 49 do Código de Defesa do Consumidor, o consumidor pode desistir da contratação no prazo legal de sete dias, contado da assinatura ou do recebimento do produto ou serviço. O exercício desse direito não deve acarretar ônus, e os valores pagos devem ser restituídos conforme a legislação.'],
      ['Como solicitar', 'Envie ao canal de atendimento o número do pedido, o e-mail da compra e a solicitação. O VibePass confirmará o recebimento e informará o andamento. Não envie senha, código de segurança do cartão ou credenciais bancárias.'],
      ['Evento cancelado ou alterado', 'Em caso de cancelamento, alteração relevante, ingresso inválido ou descumprimento da oferta, o VibePass analisará a situação e oferecerá os direitos e soluções cabíveis, incluindo restituição quando devida, sem impor crédito em loja em substituição a reembolso obrigatório.'],
      ['Pix e cartão', 'Pedidos pendentes podem ser cancelados quando o provedor permitir. Reembolsos de pagamentos confirmados serão solicitados ao Mercado Pago pelo meio original quando disponível. O processamento e a exibição do crédito podem depender do meio de pagamento e da instituição financeira; o atendimento acompanhará o pedido.'],
      ['Ingressos já enviados', 'Se for necessário reembolsar um ingresso já entregue, o VibePass orientará sobre a invalidação ou devolução conforme as regras do emissor. Essa análise não elimina os direitos legais do consumidor. Não utilize um ingresso cujo cancelamento tenha sido confirmado.'],
      ['Atendimento e solução de conflitos', 'Em caso de dúvida, solicite assistência pelo canal abaixo. Esta política preserva os direitos previstos no Código de Defesa do Consumidor e outros direitos aplicáveis.']
    ]
  }
};
const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const links = Object.entries(pages).map(([path,p])=>'<a href="'+path+'">'+escape(p.title)+'</a>').join('');
function renderLegal(path, env = process.env) {
  const p = pages[path]; if (!p) return null;
  const fields = [['Vendedor / controlador',env.VP_SELLER_LEGAL_NAME],['Identificação comercial',env.VP_SELLER_TAX_ID],['Endereço comercial',env.VP_SELLER_ADDRESS],['E-mail de atendimento e privacidade',env.VP_SUPPORT_EMAIL]];
  const complete = fields.every(([,v])=>String(v||'').trim());
  const draft = env.VP_ENV_LABEL !== 'production' || !complete || (env.VP_COMMERCE_MODE !== 'live' || !require('./commerce').readiness(env, !!env.DATABASE_URL).enabled);
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="'+(draft?'noindex,nofollow':'index,follow')+'"><title>'+escape(p.title)+' | VibePass</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f7fb;color:#192438;font:16px/1.65 system-ui,sans-serif}header{background:#172a48;color:white;padding:20px max(5%,24px)}header a{font-weight:800;color:white;text-decoration:none;font-size:24px}main{max-width:850px;margin:36px auto;padding:0 22px}article{background:white;border:1px solid #dce2ec;border-radius:16px;padding:clamp(22px,5vw,46px)}h1{font-size:clamp(28px,5vw,40px);line-height:1.2;margin:0 0 15px}h2{font-size:20px;line-height:1.4;margin:28px 0 6px}p{margin:0 0 12px}a{color:#2459b4}nav{display:flex;gap:14px;flex-wrap:wrap;margin:20px 0;color:#334}dl{margin:10px 0}dt{font-weight:650}dd{margin:0 0 12px;overflow-wrap:anywhere}.notice{background:#fff7de;border:1px solid #dbcba2;padding:12px 15px;border-radius:8px;margin:16px 0}footer{color:#526078;margin:24px 0;font-size:14px}</style></head><body><header><a href="/">VibePass</a></header><main><nav aria-label="Documentos">'+links+'</nav><article><h1>'+escape(p.title)+'</h1><p>'+escape(p.intro)+'</p>'+(draft?'<p class="notice">Minuta para revisão antes do início das vendas reais. A identificação e as condições operacionais devem ser confirmadas pelo responsável.</p>':'')+p.sections.map(([h,t])=>'<section><h2>'+escape(h)+'</h2><p>'+escape(t)+'</p></section>').join('')+'<section><h2>Identificação e atendimento</h2><dl>'+fields.map(([k,v])=>'<dt>'+escape(k)+'</dt><dd>'+escape(v||'A configurar antes das vendas reais')+'</dd>').join('')+'</dl></section></article><footer>VibePass · Revendedor independente de ingressos</footer></main></body></html>';
}
function register(app) { for (const path of Object.keys(pages)) app.get(path,(req,res)=>{res.set('Cache-Control','no-store');res.type('html').send(renderLegal(path));}); }
module.exports = { renderLegal, register, pages };
