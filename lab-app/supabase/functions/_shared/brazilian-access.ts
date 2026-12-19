const digits=(value:string)=>value.replace(/\D/g,"");

export function formatCpf(value:string){
 return digits(value).slice(0,11)
  .replace(/^(\d{3})(\d)/,"$1.$2")
  .replace(/^(\d{3}\.\d{3})(\d)/,"$1.$2")
  .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/,"$1-$2");
}

export function validCpf(value:string){
 if(!/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(value))return false;
 const cpf=digits(value);
 if(/^(\d)\1+$/.test(cpf))return false;
 const check=(size:number)=>{
  const sum=Array.from(cpf.slice(0,size)).reduce((total,digit,index)=>total+Number(digit)*(size+1-index),0);
  return sum*10%11%10===Number(cpf[size]);
 };
 return check(9)&&check(10);
}

const brazilianAreaCodes=new Set([
 11,12,13,14,15,16,17,18,19,21,22,24,27,28,
 31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,
 51,53,54,55,61,62,63,64,65,66,67,68,69,
 71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,
 91,92,93,94,95,96,97,98,99
]);

function localMobileDigits(value:string){
 const phone=digits(value);
 return value.trim().startsWith("+55")||phone.length>=12&&phone.startsWith("55")?phone.slice(2):phone;
}

/** Registration accepts Brazilian landlines and mobile numbers with a DDD. */
export function brazilianContactPhone(value:string):string|null{
 if(!/^\+?[\d\s()-]+$/.test(value))return null;
 if(value.trim().startsWith("+")&&!value.trim().startsWith("+55"))return null;
 const phone=localMobileDigits(value);
 if(!brazilianAreaCodes.has(Number(phone.slice(0,2))))return null;
 return /^(?:\d{2}[2-5]\d{7}|\d{2}9\d{8})$/.test(phone)?"+55"+phone:null;
}

export type LoginIdentifier={kind:"cpf"|"email"|"phone";value:string};

export function parseLoginIdentifier(input:string):LoginIdentifier|null{
 const value=input.trim();
 if(value.length>254)return null;
 if(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value))return {kind:"email",value:value.toLowerCase()};
 if(!value.includes(" ")&&validCpf(value))return {kind:"cpf",value:digits(value)};
 const phone=brazilianContactPhone(value);
 return phone?{kind:"phone",value:phone}:null;
}
