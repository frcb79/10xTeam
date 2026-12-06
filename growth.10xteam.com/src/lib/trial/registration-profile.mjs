// Self-reported profile, not identity proof beyond verified email.
export function verifiedRegistration(r){
 const p=r?.registration;
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==3)throw Error('invalid_registration_profile');
 for(const [key,min,max] of [['name',2,160],['company',2,200],['phone',0,40]]){
  const v=p[key];if(typeof v!=='string'||v!==v.trim()||v.length<min||v.length>max||/[\x00-\x1f\x7f]/.test(v))throw Error('invalid_registration_profile');
 }
 return {name:p.name,company:p.company,phone:p.phone};
}
