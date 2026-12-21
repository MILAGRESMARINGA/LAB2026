// Public inbox configuration. Never substitute an account email or sender address.
export function normalizeSupportEmail(value:unknown):string|null{
 if(typeof value!=="string")return null;
 const email=value.trim();
 if(email.length>254||!/^[\w.+-]+@[a-z\d](?:[a-z\d-]*[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]*[a-z\d])?)+$/i.test(email))return null;
 const local=email.split("@")[0];
 if(local.length>64||local.startsWith(".")||local.endsWith(".")||local.includes(".."))return null;
 return email;
}
export const labgameSupportEmail=normalizeSupportEmail(import.meta.env.VITE_LABGAME_SUPPORT_EMAIL);
export const labgameSupportHref=labgameSupportEmail?`mailto:${labgameSupportEmail}?subject=${encodeURIComponent("Suporte LABGAME")}`:null;
