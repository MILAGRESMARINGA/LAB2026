import {BookOpen,CalendarDays,Download,ExternalLink,Flame,ShieldCheck,Users} from "lucide-react";
import {useAppearance} from "./Appearance";
import {InstallApp} from "./InstallApp";
import {labgameSupportEmail} from "../features/support-contact";
import edition from "../data/onbv.json";
import "./launch-website.css";

const brazilLaw="https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm";
const translation="https://open.bible/bibles/biblica-open-nova-b%C3%ADblia-viva-2007";

export default function LaunchWebsite({page}:{page:"install"|"privacy"|"credits"}){
 const appearance=useAppearance();
 return <main className="launch-site" data-theme={appearance.theme}>
  <header className="launch-header"><a href="/instalar" aria-label="LABGAME, página de instalação"><img src="/icons/labgame.svg" alt="" width="39" height="39"/> LABGAME</a>{appearance.control}</header>
  {page==="install"?<>
   <section className="launch-hero">
    <div>
     <p className="launch-eyebrow"><Flame size={16} aria-hidden="true"/> LEITURA ANUAL DA BÍBLIA</p>
     <h1>Um dia de cada vez.<br/><span>A Bíblia inteira.</span></h1>
     <p className="launch-intro">Leia em 365 etapas e acompanhe a história do começo ao fim. Comece sozinho ou participe de uma turma do seu GC. O Dia 1 é sempre seu.</p>
     <div className="launch-actions">
      <a className="launch-primary" href="#instalacao"><Download size={19} aria-hidden="true"/> Instalar no celular</a>
      <a className="launch-secondary" href="/">Abrir o LABGAME <ExternalLink size={16} aria-hidden="true"/></a>
     </div>
    </div>
    <img className="launch-mark" src="/icons/labgame.svg" alt="Símbolo do LABGAME: Bíblia aberta e chama" width="240" height="240"/>
   </section>
   <section className="launch-benefits" aria-label="Recursos do LABGAME">
    <article><CalendarDays aria-hidden="true"/><h2>365 etapas</h2><p>Do primeiro capítulo de Gênesis ao último de Apocalipse.</p></article>
    <article><BookOpen aria-hidden="true"/><h2>Leia entendendo</h2><p>Estudos e contexto para conectar os livros à história bíblica.</p></article>
    <article><Users aria-hidden="true"/><h2>No seu ritmo</h2><p>Acompanhe seu progresso sem precisar entrar em um grupo ou igreja.</p></article>
   </section>
   <section id="instalacao" className="launch-panel">
    <p className="launch-eyebrow">GUIA DE INSTALAÇÃO</p><h2>Adicione à tela inicial</h2>
    <p>Instale a versão web sem baixar um APK. Se abriu pelo WhatsApp ou Instagram, escolha <strong>Abrir no navegador</strong> antes de instalar.</p>
    <InstallApp/>
   </section>
  </>:page==="privacy"?<article className="launch-panel launch-document">
   <p className="launch-eyebrow"><ShieldCheck size={17} aria-hidden="true"/> DADOS PESSOAIS</p>
   <h1>Aviso de privacidade</h1>
   <p className="launch-note"><strong>Minuta em revisão.</strong> Este texto não é o aviso definitivo para o lançamento. A identidade do responsável, o canal e o fluxo de atendimento precisam estar confirmados.</p>
   <h2>O que você pode fazer sem conta</h2><p>Você pode consultar as páginas públicas, os créditos e o calendário sem se cadastrar. Para guardar sua leitura, usar o perfil ou participar de um GC, é preciso entrar na sua conta.</p>
   <h2>Cadastro e uso do jogo</h2><p>O app pode solicitar nome exibido, CPF, e-mail, telefone e credenciais de acesso conforme o fluxo utilizado. Esses dados são distintos das leituras, pontos, preferências e registros técnicos. Sua conta registra as ações necessárias para mostrar seu progresso e para operar o jogo e o suporte.</p>
   <h2>Igreja, turmas e visibilidade</h2><p>Você não precisa declarar vínculo com igreja para ler individualmente. A adesão a um GC é opcional e pode revelar informação religiosa. Antes de informar esse vínculo, verifique a finalidade e quem pode ver os dados. Não envie CPF, senha ou códigos pelo chat de grupo ou por e-mail.</p>
   <h2>Compartilhamento e armazenamento</h2><p>O serviço usa fornecedores para hospedagem, contas e e-mails. Ao abrir uma plataforma de vídeo ou outro link externo, vale também o aviso desse serviço. No seu aparelho, o navegador pode guardar a sessão e preferências como o modo Dia/Noite.</p>
   <p>Antes da publicação: confirmar bases legais por finalidade, tratamento de dados sensíveis e de menores, transferências internacionais, fornecedores, prazos de retenção, regras de exclusão e canais de exercício de direitos.</p>
   <h2>Seus direitos e seu contato</h2><p>Você pode solicitar informações sobre seus dados, acesso, correção e outros direitos nos termos da <a href={brazilLaw}>Lei Geral de Proteção de Dados</a>.</p>
   {labgameSupportEmail?<p>Escreva para <a href={"mailto:"+labgameSupportEmail+"?subject=Privacidade%20LABGAME"}>{labgameSupportEmail}</a>. Não inclua senha, códigos nem foto de documentos.</p>:<p>O endereço institucional de atendimento será divulgado após validação.</p>}
  </article>:<article className="launch-panel launch-document">
   <p className="launch-eyebrow"><BookOpen size={17} aria-hidden="true"/> ATRIBUIÇÃO</p>
   <h1>Créditos e licenças</h1>
   <h2>Texto bíblico em português</h2>
   <p>{edition.notice.map((line,index)=><span key={line}>{index>0&&<br/>}{line}</span>)}</p>
   <p>Edição disponível na <a href={translation}>Open.Bible</a>, sob a licença <a href={edition.licenseUrl}>Creative Commons Atribuição–CompartilhaIgual 4.0 Internacional (CC BY-SA 4.0)</a>. O LABGAME adapta a estrutura do arquivo para navegação e exibição de capítulos e versos.</p>
   <h2>Panorama bíblico</h2>
   <p>Os vídeos são conteúdo de seus respectivos criadores, incluindo o <a href="https://bibleproject.com/portuguese/">BibleProject</a> onde indicado. Abrir ou assistir a um vídeo não transfere direitos de uso ou publicação.</p>
   <h2>Outras traduções e materiais</h2>
   <p>Estudos, traduções adicionais, imagens e marcas têm atribuições e condições próprias. A licença do texto da Bíblia Viva não se estende automaticamente a outros materiais.</p>
   <p><a href="/sobre">Ver os créditos no leitor bíblico</a></p>
  </article>}
  <footer className="launch-footer"><strong>LABGAME</strong><nav aria-label="Informações do site">
   <a href="/instalar">Instalação</a><a href="/privacidade">Privacidade</a><a href="/creditos">Créditos</a>
   {labgameSupportEmail&&<a href={"mailto:"+labgameSupportEmail+"?subject=Suporte%20LABGAME"}>Suporte por e-mail</a>}
  </nav></footer>
 </main>;
}
