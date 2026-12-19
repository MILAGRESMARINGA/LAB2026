import assert from "node:assert/strict";
import {randomInt} from "node:crypto";

function fixtureCpf(){
 const digits=String(randomInt(100_000_000,999_999_999));
 const check=value=>{
  const sum=[...value].reduce((total,digit,index)=>total+Number(digit)*(value.length+1-index),0);
  return (sum*10)%11%10;
 };
 const first=digits+check(digits);
 return first+check(first);
}

export async function createLocalAccount(admin,{email,password}){
 assert.ok(email.endsWith("@example.test"),"Use a disposable local test address");
 const {data:claim,error}=await admin.rpc("lab_cpf_prepare_signup",{
  p_cpf:fixtureCpf(),
  p_phone:"+55449"+String(randomInt(10_000_000,100_000_000)),
  p_email:email,
 });
 assert.ifError(error);
 assert.ok(claim,"The local test account must have a CPF registration claim");
 return admin.auth.admin.createUser({
  email,password,email_confirm:true,user_metadata:{lab_cpf_signup_token:claim},
 });
}
