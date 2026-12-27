import {useState} from 'react';
import {BookOpen,Check,Church,ClipboardList,Heart,MessageCircle,Moon,ShieldCheck,Sun,Users} from 'lucide-react';
import './leader-guide.css';

const tasks=[
 {title:'Encontre sua igreja e seu grupo',body:'Procure a igreja que já está cadastrada antes de criar outro registro. O vínculo com a igreja e a participação no grupo são relações diferentes.',detail:'Quem prefere ler sozinho ou com família e amigos também pode usar o LABGAME. Participar de uma igreja não é uma exigência para a leitura individual.'},
 {title:'Convide pelo próprio WhatsApp',body:'No grupo que você lidera, abra Participantes e toque em Convidar pelo WhatsApp. O LABGAME prepara o texto; você escolhe a pessoa ou a conversa e envia.',detail:'Se preferir outro canal, use Copiar link do convite. Não há disparo automático de mensagens pelo WhatsApp.'},
 {title:'Confira os pedidos antes de aprovar',body:'O link compartilhado leva a um pedido de entrada. A liderança analisa o pedido no grupo e pode aprovar ou recusar.',detail:'Aprovar alguém no grupo não significa matricular essa pessoa em uma turma de leitura. Cada inscrição precisa respeitar o consentimento do leitor.'},
 {title:'Acompanhe sem substituir a jornada pessoal',body:'Use o painel do grupo para acompanhar os leitores. A conta, a leitura e as conquistas pertencem a cada pessoa.',detail:'A saída ou remoção do grupo não deve apagar o XP nem o histórico pessoal. Não crie contas de teste dentro de um grupo real para experimentar o fluxo.'},
] as const;
const rules=[
 {title:'Começo individual, inclusive na entrada tardia',body:'Cada novo inscrito começa no Dia 1 e com zero XP naquela turma. O XP pessoal anterior permanece. A entrada tardia deve aparecer no acompanhamento sem distorcer o resultado coletivo original.'},
 {title:'Vidas pertencem à pessoa',body:'A regra aprovada prevê três vidas por mês, renovadas sem acúmulo. A mesma falta não pode ser cobrada duas vezes entre jornada individual e turma.'},
 {title:'Eliminação preserva a conta e o grupo',body:'A quarta falta no mesmo mês deve encerrar a inscrição naquela turma e reiniciar a jornada individual no Dia 1, preservando XP e histórico. O leitor permanece no grupo.'},
 {title:'Saída encerra aquela inscrição',body:'Quem sai ou é eliminado não volta para a mesma turma. Pode participar de outro ciclo. Sair e retornar ao grupo não reabre uma inscrição encerrada.'},
 {title:'O último leitor pode continuar',body:'Se restar um leitor elegível ativo, ele continua até concluir. No encerramento, a turma guarda seu resultado e o grupo pode iniciar outro ciclo.'},
] as const;

export function LeaderGuide(){
 const [dark,setDark]=useState(false);
 return <div className="leader-public-guide" data-tone={dark?'night':'day'}>
  <a className="leader-guide-skip" href="#conteudo-guia">Pular para o conteúdo</a>
  <header className="leader-guide-header">
   <a className="leader-guide-brand" href="/" aria-label="Abrir LABGAME"><span><BookOpen size={23} aria-hidden="true"/></span>LABGAME</a>
   <div className="leader-guide-header-actions"><button type="button" onClick={()=>setDark(!dark)} aria-label={dark?'Ativar modo Dia':'Ativar modo Noite'}>{dark?<Sun size={18} aria-hidden="true"/>:<Moon size={18} aria-hidden="true"/>}<span>{dark?'Dia':'Noite'}</span></button><a href="/?tab=groups">Abrir meus grupos</a></div>
  </header>
  <main id="conteudo-guia" className="leader-guide-main">
   <section className="leader-guide-intro" aria-labelledby="leader-guide-title">
    <p className="leader-guide-kicker">GUIA DA LIDERANÇA</p>
    <h1 id="leader-guide-title">Cuidar de quem lê<br/>com você.</h1>
    <p>Um guia simples para organizar seu grupo, acolher os participantes e acompanhar a leitura, sem confundir grupo com turma.</p>
    <nav className="leader-guide-index" aria-label="Neste guia"><a href="#estrutura">Entenda a estrutura</a><a href="#disponivel">O que já funciona</a><a href="#turmas">Turmas em validação</a><a href="#duvidas">Dúvidas frequentes</a></nav>
   </section>
   <section id="estrutura" className="leader-guide-section" aria-labelledby="structure-title">
    <p className="leader-guide-kicker">CADA COISA NO SEU LUGAR</p><h2 id="structure-title">Igreja, grupo e turma.</h2>
    <div className="leader-guide-entities">
     <article><Church size={25} aria-hidden="true"/><h3>Igreja</h3><p>Um cadastro reutilizável. Um novo grupo ou ano de leitura não exige cadastrar a mesma igreja novamente.</p></article>
     <article><Users size={25} aria-hidden="true"/><h3>Grupo</h3><p>A comunidade: GC, célula, pequeno grupo, família ou amigos. Continua até a gestão decidir encerrá-lo.</p></article>
     <article><BookOpen size={25} aria-hidden="true"/><h3>Turma de leitura</h3><p>Um ciclo com início, inscritos e término. O histórico de uma turma não deve ser substituído pelo ciclo seguinte.</p></article>
    </div>
    <p className="leader-guide-caption">Grupos de família e independentes também podem ter seus ciclos de leitura, sem vínculo obrigatório com uma igreja.</p>
   </section>
   <section id="disponivel" className="leader-guide-section" aria-labelledby="available-title">
    <div className="leader-guide-section-top"><div><p className="leader-guide-kicker">NO APP PUBLICADO</p><h2 id="available-title">O que você já pode fazer.</h2></div><span className="leader-guide-status"><Check size={16} aria-hidden="true"/>Disponível</span></div>
    <div className="leader-guide-tasks">{tasks.map((task,index)=><article key={task.title}><span className="leader-guide-step">{index+1}</span><div><h3>{task.title}</h3><p>{task.body}</p><details><summary>Saiba mais</summary><p>{task.detail}</p></details></div></article>)}</div>
   </section>
   <section id="turmas" className="leader-guide-section leader-guide-validation" aria-labelledby="cohort-title">
    <div className="leader-guide-section-top"><div><p className="leader-guide-kicker">SEM CONFUNDIR PRÉVIA E PRODUÇÃO</p><h2 id="cohort-title">Turmas competitivas: em validação.</h2></div><span className="leader-guide-status leader-guide-status-pending"><ClipboardList size={16} aria-hidden="true"/>Em validação</span></div>
    <p>Na versão pública documentada, a liderança pode salvar um <strong>rascunho privado de turma</strong>. Ele não inicia a leitura, não envia convites, não inscreve participantes e não concede XP. Não há promoção desse rascunho pela interface atual.</p>
    <p>O próximo fluxo previsto cria uma turma efetiva, com início e inscrições próprios. A integração completa com XP pessoal, vidas e encerramento precisa ser validada no servidor antes da ativação.</p>
    <h3>Regras aprovadas para o ciclo completo</h3>
    <div className="leader-guide-rules">{rules.map(rule=><details key={rule.title}><summary>{rule.title}</summary><p>{rule.body}</p></details>)}</div>
    <p className="leader-guide-caption">Estas regras orientam a implementação; esta página não comprova que a competição esteja ativa. As ações aceleradas da prévia usam dados fictícios.</p>
    <a className="leader-guide-primary" href="/previa-dot">Conhecer a prévia das turmas</a>
   </section>
   <section id="duvidas" className="leader-guide-section" aria-labelledby="faq-title">
    <h2 id="faq-title">Respostas rápidas.</h2>
    <div className="leader-guide-rules">
     <details><summary>O link coloca a pessoa no grupo automaticamente?</summary><p>Não. O link compartilhado gera um pedido. A liderança aprova ou recusa. Não adicione alguém sem sua solicitação ou aceite.</p></details>
     <details><summary>Posso usar a mesma igreja no próximo ano?</summary><p>Sim. Localize o cadastro existente. Uma nova turma não é uma nova igreja, nem um novo grupo.</p></details>
     <details><summary>Estudo, Panorama e Pão Diário pontuam da mesma forma?</summary><p>Não. Estudo da etapa e Panorama têm confirmações elegíveis e créditos próprios. Pão Diário e Formação Cristã são recursos de aprendizado e não concedem XP por si mesmos.</p></details>
     <details><summary>Um teste na prévia altera meu progresso?</summary><p>Não. A prévia das melhorias usa nomes, valores e um relógio de demonstração. Ela não acessa sua conta nem registra XP real.</p></details>
     <details><summary>Onde peço ajuda?</summary><p>Abra Perfil → Suporte no LABGAME ou escreva para <a href="mailto:suporte@institutoavivamento.com.br">suporte@institutoavivamento.com.br</a>. Nunca envie senha, CPF ou código de acesso em mensagens de grupo.</p></details>
    </div>
   </section>
   <aside className="leader-guide-care"><Heart size={23} aria-hidden="true"/><div><h2>A leitura vem primeiro.</h2><p>Pontos e indicadores ajudam a acompanhar a caminhada. Acolhimento, comunhão e perseverança na Palavra continuam sendo o propósito.</p></div></aside>
  </main>
  <footer className="leader-guide-footer"><span><ShieldCheck size={17} aria-hidden="true"/>Guia público · sem acesso aos dados da sua conta</span><a href="/sobre">Créditos e fontes</a><a href="/?tab=groups">Voltar ao LABGAME</a></footer>
 </div>;
}
