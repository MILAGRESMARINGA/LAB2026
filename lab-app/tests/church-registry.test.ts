import {describe,it,expect} from "vitest";
import {registryLookup,validCnpj} from "../supabase/functions/church-registry/lookup";
describe("Consulta de igreja e endereço",()=>{
 it("confere os dígitos verificadores antes da consulta",()=>{
  expect(validCnpj("17136313000174")).toBe(true);expect(validCnpj("17136313000175")).toBe(false);expect(validCnpj("00000000000000")).toBe(false);
 });
 it("retorna somente dados institucionais",async()=>{
  const value=await registryLookup("cnpj","17136313000174",async()=>Response.json({cnpj:"17136313000174",razao_social:"Igreja",municipio:"Maringá",uf:"PR",qsa:[{}]}));
  expect(value.legal).toBe("Igreja");expect(value).not.toHaveProperty("qsa");
 });
 it("identifica CEP inexistente e CEP sem logradouro",async()=>{
  await expect(registryLookup("cep","87000000",async()=>Response.json({erro:true}))).rejects.toThrow("não encontrado");
  await expect(registryLookup("cep","87000000",async()=>Response.json({localidade:"Maringá",uf:"PR"}))).rejects.toThrow("CEP da rua");
 });
});
