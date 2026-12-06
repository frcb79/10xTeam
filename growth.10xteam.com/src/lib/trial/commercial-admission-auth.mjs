// Shared by the real Next service and isolated Auth/SMTP integration test.
import {unavailable} from './commercial-admission-budget.mjs';
export function createAdmissionAuth({client}){
 return {
  async request({email,shouldCreateUser}){
   const result=await client().auth.signInWithOtp({email,options:{shouldCreateUser}});
   if(!result||!Object.hasOwn(result,'error'))unavailable();
   if(result.error){
    // A missing account must not turn recovery into an account-enumeration endpoint.
    if(!shouldCreateUser&&['otp_disabled','user_not_found','signup_disabled'].includes(result.error.code))return;
    unavailable();
   }
  },
  async verify({email,token}){
   const {data,error}=await client().auth.verifyOtp({email,token,type:'email'});
   if(error||!data?.user||!data?.session||data.session.user.id!==data.user.id)return null;
   return {id:data.user.id,email:data.user.email,emailConfirmedAt:data.user.email_confirmed_at};
  }
 };
}
