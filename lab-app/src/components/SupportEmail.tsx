import {labgameSupportEmail,labgameSupportHref} from "../features/support-contact";

export function SupportEmailLink(){
 return labgameSupportHref&&labgameSupportEmail
  ?<a href={labgameSupportHref}>{labgameSupportEmail}</a>
  :<span>Suporte por e-mail indisponível no momento.</span>;
}
export function SupportEmail(){
 return <div><p>O atendimento do LABGAME é feito por e-mail.</p><p><SupportEmailLink/></p>
  {labgameSupportEmail&&<p>Descreva o que aconteceu e em qual tela. Não envie sua senha, CPF ou códigos de acesso.</p>}</div>;
}
