// Local encryption only. A passphrase and, optionally, a passkey can each
// unlock the same randomly generated data key. Neither is saved in storage.
const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
const encode=v=>new TextEncoder().encode(v)
function b64(v){
  const a=new Uint8Array(v)
  let str=''
  for(let i=0;i<a.length;i+=8192) str+=String.fromCharCode(...a.subarray(i,i+8192))
  return btoa(str)
}
const bin=v=>Uint8Array.from(atob(v),c=>c.charCodeAt(0))
const aes=key=>crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt','decrypt'])
async function encrypt(key,input){
  const iv=bytes(12)
  return {iv:b64(iv),body:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,input))}
}
const decrypt=(key,box)=>crypto.subtle.decrypt({name:'AES-GCM',iv:bin(box.iv)},key,bin(box.body))
async function derive(password,salt){
  const base=await crypto.subtle.importKey('raw',encode(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:bin(salt),iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function setup(password){
  const salt=b64(bytes(16)),secret=bytes(32)
  const wrap=await encrypt(await derive(password,salt),secret)
  return {meta:{locked:1,salt,wrap},key:await aes(secret)}
}
export async function seal(session,data){
  return {...session.meta,payload:await encrypt(session.key,encode(JSON.stringify(data)))}
}
export async function openBox(box,password){
  if(box.locked!==1) throw Error('Unrecognized version')
  const {payload,...meta}=box
  const wrapping=password===undefined?await prf(meta.passkey):await derive(password,meta.salt)
  const key=await aes(await decrypt(wrapping,password===undefined?meta.passkey.wrap:meta.wrap))
  const data=JSON.parse(new TextDecoder().decode(await decrypt(key,payload)))
  return {data,session:{key,meta}}
}
export async function register(){
  const account='NetMonth '+crypto.randomUUID().slice(0,8)
  const c=await navigator.credentials.create({publicKey:{
    challenge:bytes(32),rp:{name:'NetMonth'},user:{id:bytes(32),name:account,displayName:account},
    pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
    authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'required',userVerification:'required'},
    extensions:{prf:{}},timeout:60000
  }})
  if(!c || c.getClientExtensionResults().prf?.enabled===false) throw Error('Unsupported passkey')
  return {id:b64(c.rawId),salt:b64(bytes(32))}
}
async function prf(passkey){
  const c=await navigator.credentials.get({publicKey:{
    challenge:bytes(32),allowCredentials:[{type:'public-key',id:bin(passkey.id)}],
    userVerification:'required',extensions:{prf:{eval:{first:bin(passkey.salt)}}},timeout:60000
  }})
  const secret=c?.getClientExtensionResults().prf?.results?.first
  if(!secret || b64(c.rawId)!==passkey.id || !(new Uint8Array(c.response.authenticatorData)[32]&4)) throw Error('Passkey unavailable')
  return aes(secret)
}
export async function enable(session,password,info){
  const result=await prf(info)
  const secret=await decrypt(await derive(password,session.meta.salt),session.meta.wrap)
  const wrap=await encrypt(result,secret)
  return {...session,meta:{...session.meta,passkey:{...info,wrap}}}
}
