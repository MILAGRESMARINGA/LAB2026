export function validCnpj(value:string){
 if(!/^[A-Z0-9]{12}[0-9]{2}$/.test(value)||/^(.)\1+$/.test(value))return false;
 return [12,13].every(end=>{
  let sum=0,weight=2;
  for(let i=end-1;i>=0;i--){sum+=(value.charCodeAt(i)-48)*weight;weight=weight===9?2:weight+1}
  return Number(value[end])===(sum%11<2?0:11-sum%11);
 });
}

export async function registryLookup(kind:"cnpj"|"cep",key:string,fetcher:typeof fetch=fetch){
 if(kind==="cnpj"?!validCnpj(key):!/^\d{8}$/.test(key))throw Error("Confira o número informado.");
 const url=kind==="cnpj"?"https://brasilapi.com.br/api/cnpj/v1/"+key:"https://viacep.com.br/ws/"+key+"/json/";
 const response=await fetcher(url,{signal:AbortSignal.timeout(8000),redirect:"error"});
 if(response.status===404)throw Error("Cadastro não encontrado.");
 if(!response.ok)throw Error("Consulta indisponível. Tente novamente em instantes.");
 const data=await response.json();
 if(data.erro||kind==="cnpj"&&data.cnpj!==key)throw Error("Cadastro não encontrado.");
 const text=(value:unknown)=>typeof value==="string"?value.trim():"";
 const result=kind==="cnpj"?{
  legal:text(data.razao_social),trade:text(data.nome_fantasia),cep:text(data.cep),
  street:[data.descricao_tipo_de_logradouro,data.logradouro].map(text).filter(Boolean).join(" "),
  number:text(data.numero),district:text(data.bairro),city:text(data.municipio),state:text(data.uf),
 }:{cep:key,street:text(data.logradouro),district:text(data.bairro),city:text(data.localidade),state:text(data.uf)};
 if(!result.city||!result.state||kind==="cnpj"&&!result.legal)throw Error("O cadastro retornou incompleto.");
 if(kind==="cep"&&(!result.street||!result.district))throw Error("Este CEP é geral. Informe o CEP da rua da congregação.");
 return result;
}
