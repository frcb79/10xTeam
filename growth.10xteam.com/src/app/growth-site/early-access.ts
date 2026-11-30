export const EARLY_ACCESS_STYLES = `
<style>
#welcome-popup{display:none!important}#early-access-modal[hidden]{display:none!important}#fomo-count,#tx-fomo-count,#popup-fomo-count{visibility:hidden}
#early-access-modal{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:20px;background:rgba(4,6,12,.82);backdrop-filter:blur(12px)}
.ea-card{position:relative;width:min(560px,100%);max-height:min(760px,92vh);overflow:auto;border:1px solid rgba(123,92,255,.32);border-radius:20px;background:#11141c;box-shadow:0 28px 100px rgba(0,0,0,.55);padding:28px}
.ea-close{position:absolute;right:16px;top:14px;border:0;background:transparent;color:#8f98aa;font-size:22px;cursor:pointer}
.ea-kicker{margin:0 0 10px;color:#3ddc97;font-family:var(--tx-font-mono);font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.ea-card h2{margin:0;color:#f2f4f8;font-family:var(--tx-font-display);font-size:clamp(26px,5vw,38px);line-height:1.08}
.ea-lead{margin:12px 0 18px;color:#a8b0bf;font-size:14px;line-height:1.65}
.ea-urgency{border:1px solid rgba(61,220,151,.20);border-radius:13px;background:rgba(61,220,151,.06);padding:14px;margin-bottom:18px}
.ea-count{display:flex;justify-content:space-between;gap:16px;color:#dce3ee;font-size:13px}.ea-count strong{color:#3ddc97;font-family:var(--tx-font-mono)}
.ea-bar{height:5px;margin-top:9px;border-radius:99px;background:#252a37;overflow:hidden}.ea-fill{height:100%;width:0;background:linear-gradient(90deg,#7b5cff,#3ddc97);transition:width .4s ease}
.ea-recent,.ea-stage-note{margin:8px 0 0;color:#8e98aa;font-size:12px;line-height:1.5}
.ea-form{display:grid;grid-template-columns:1fr 1fr;gap:12px}.ea-field{display:flex;flex-direction:column;gap:6px}.ea-field.ea-full{grid-column:1/-1}.ea-field label{color:#aab3c2;font-size:12px;font-weight:600}.ea-field input{width:100%;border:1px solid #2a3040;border-radius:10px;background:#0b0d12;color:#fff;padding:12px 13px;font:inherit;outline:none}.ea-field input:focus{border-color:#7b5cff;box-shadow:0 0 0 3px rgba(123,92,255,.12)}
.ea-consent{grid-column:1/-1;display:flex;align-items:flex-start;gap:9px;color:#7f899c;font-size:11px;line-height:1.5}.ea-consent input{margin-top:2px}.ea-consent a{color:#aab6ff}
.ea-submit{grid-column:1/-1;border:0;border-radius:11px;background:linear-gradient(90deg,#7b5cff,#6d5dfc);color:#fff;padding:14px 16px;font-weight:800;font-size:14px;cursor:pointer;box-shadow:0 12px 36px rgba(123,92,255,.25)}.ea-submit:disabled{opacity:.6;cursor:wait}
.ea-note{grid-column:1/-1;margin:0;text-align:center;color:#697387;font-size:11px}.ea-error{grid-column:1/-1;margin:0;color:#ff9da8;font-size:12px;display:none}
.ea-plan-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;border:1px solid rgba(123,92,255,.32);border-radius:12px;background:rgba(123,92,255,.08);padding:11px 14px;margin-bottom:16px}
.ea-plan-bar[hidden]{display:none!important}
.ea-plan-label{color:#dce3ee;font-size:12.5px;line-height:1.35}.ea-plan-label strong{color:#fff}
.ea-plan-pills{display:inline-flex;gap:5px;flex-wrap:wrap}
.ea-plan-pill{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);color:#b7c0d1;border-radius:999px;padding:5px 10px;font:600 11.5px/1 inherit;cursor:pointer}
.ea-plan-pill.is-on{background:#3ddc97;border-color:#3ddc97;color:#0b1019}
@media(max-width:600px){.ea-card{padding:24px 18px}.ea-form{grid-template-columns:1fr}.ea-field,.ea-field.ea-full,.ea-consent,.ea-submit,.ea-note,.ea-error{grid-column:1}}
</style>`;

export const EARLY_ACCESS_MODAL = `
<div id="early-access-modal" hidden role="dialog" aria-modal="true" aria-labelledby="ea-title">
  <div class="ea-card">
    <button class="ea-close" type="button" aria-label="Cerrar Early Access">×</button>
    <p class="ea-kicker">Early Access · Cupo limitado</p>
    <h2 id="ea-title">Asegura las condiciones que después ya no estarán disponibles.</h2>
    <p class="ea-lead">Solicita Early Access y continúa directamente al wizard. Las condiciones de lanzamiento desaparecen cuando esta etapa llega a su límite.</p>
    <div class="ea-urgency">
      <div class="ea-count"><span id="ea-count-label">Cupo etapa Early Access</span><strong id="ea-count-val">1,000 lugares disponibles</strong></div>
      <div class="ea-bar" aria-hidden="true"><div class="ea-fill" id="ea-fill" style="width:0%"></div></div>
      <p class="ea-stage-note">El acceso se está liberando progresivamente durante el lanzamiento. Los beneficios de esta etapa desaparecen al llegar al límite.</p>
      <p class="ea-recent" id="ea-recent" hidden></p>
    </div>
    <div class="ea-plan-bar" id="ea-plan-bar" hidden>
      <div class="ea-plan-label"><span id="ea-plan-prefix">Plan seleccionado:</span> <strong id="ea-plan-name">Por definir en diagnóstico</strong></div>
      <div class="ea-plan-pills" role="group" aria-label="Cambiar plan seleccionado">
        <button type="button" class="ea-plan-pill" data-ea-set-plan="neutral" id="ea-pill-neutral">Por definir</button>
        <button type="button" class="ea-plan-pill" data-ea-set-plan="growth">Growth</button>
        <button type="button" class="ea-plan-pill" data-ea-set-plan="scale">Scale</button>
        <button type="button" class="ea-plan-pill" data-ea-set-plan="multi" id="ea-pill-multi">Multinegocio</button>
      </div>
    </div>
    <form class="ea-form" id="early-access-form">
      <input type="hidden" id="ea-plan" name="plan" value="">
      <input type="hidden" id="ea-source" name="source" value="">
      <div class="ea-field"><label for="ea-name">Nombre</label><input id="ea-name" name="name" autocomplete="name" required></div>
      <div class="ea-field"><label for="ea-company">Empresa</label><input id="ea-company" name="company" autocomplete="organization" required></div>
      <div class="ea-field"><label for="ea-email">Email</label><input id="ea-email" name="email" type="email" autocomplete="email" required></div>
      <div class="ea-field"><label for="ea-phone">WhatsApp <span style="font-weight:400;color:#697387">(opcional)</span></label><input id="ea-phone" name="phone" type="tel" autocomplete="tel"></div>
      <label class="ea-consent"><input type="checkbox" required> <span>He leído el <a href="https://10xteam.com.mx/legal/aviso" target="_blank" rel="noopener">Aviso de Privacidad</a> y solicito acceso anticipado.</span></label>
      <p class="ea-error" id="ea-error"></p>
      <button class="ea-submit" id="ea-submit" type="submit">Quiero asegurar mi lugar →</button>
      <p class="ea-note">No necesitas esperar un correo: al registrarte entras inmediatamente al wizard.</p>
    </form>
  </div>
</div>
<script>
(function(){
  var modal=document.getElementById('early-access-modal');
  var form=document.getElementById('early-access-form');
  var closeBtn=modal&&modal.querySelector('.ea-close');
  var nameInput=document.getElementById('ea-name');
  var submit=document.getElementById('ea-submit');
  var errorEl=document.getElementById('ea-error');
  var countLabelEl=document.getElementById('ea-count-label');
  var countValEl=document.getElementById('ea-count-val');
  var fillEl=document.getElementById('ea-fill');
  var recentEl=document.getElementById('ea-recent');
  var planBar=document.getElementById('ea-plan-bar');
  var planNameEl=document.getElementById('ea-plan-name');
  var planInput=document.getElementById('ea-plan');
  var sourceInput=document.getElementById('ea-source');
  var isEn=(document.documentElement.lang||'').toLowerCase().indexOf('en')===0;

  var PLAN_LABELS=isEn
    ? {neutral:'Decide during diagnosis',growth:'Growth ($2,990 MXN/mo)',scale:'Scale ($4,290 MXN/mo)',multi:'Multi-business (custom quote)'}
    : {neutral:'Por definir en diagnóstico',growth:'Growth ($2,990 MXN/mes)',scale:'Scale ($4,290 MXN/mes)',multi:'Multinegocio (cotización personalizada)'};

  if(isEn&&modal){
    var kicker=modal.querySelector('.ea-kicker'); if(kicker)kicker.textContent='Early Access · Limited spots';
    var title=document.getElementById('ea-title'); if(title)title.textContent='Lock in launch terms before this stage closes.';
    var lead=modal.querySelector('.ea-lead'); if(lead)lead.textContent='Request Early Access and move straight into the diagnostic wizard. Launch pricing disappears once this stage reaches capacity.';
    if(countLabelEl)countLabelEl.textContent='Early Access launch stage';
    var stNote=modal.querySelector('.ea-stage-note'); if(stNote)stNote.textContent='Access is opening progressively during launch. Benefits for this stage end once capacity is reached.';
    var pfx=document.getElementById('ea-plan-prefix'); if(pfx)pfx.textContent='Selected plan:';
    var pn=document.getElementById('ea-pill-neutral'); if(pn)pn.textContent='Undecided';
    var pm=document.getElementById('ea-pill-multi'); if(pm)pm.textContent='Multi-business';
    var lName=modal.querySelector('label[for="ea-name"]'); if(lName)lName.textContent='Name';
    var lComp=modal.querySelector('label[for="ea-company"]'); if(lComp)lComp.textContent='Company';
    var lPhone=modal.querySelector('label[for="ea-phone"]'); if(lPhone)lPhone.innerHTML='WhatsApp <span style="font-weight:400;color:#697387">(optional)</span>';
    var cons=modal.querySelector('.ea-consent span'); if(cons)cons.innerHTML='I have read the <a href="https://10xteam.com.mx/legal/privacy" target="_blank" rel="noopener">Privacy Notice</a> and request early access.';
    if(submit)submit.textContent='Secure my spot →';
    var note=modal.querySelector('.ea-note'); if(note)note.textContent='No waiting for an email: right after signing up you enter the wizard immediately.';
  }

  function applySelectedPlan(plan, source, keepBarVisible){
    var valid=plan==='growth'||plan==='scale'||plan==='multi';
    var effective=valid?plan:'neutral';
    if(planInput)planInput.value=valid?plan:'';
    if(sourceInput)sourceInput.value=source||'';
    if(planBar){
      planBar.hidden=!valid&&!keepBarVisible;
      if(planNameEl)planNameEl.textContent=PLAN_LABELS[effective]||PLAN_LABELS.neutral;
      planBar.querySelectorAll('[data-ea-set-plan]').forEach(function(b){
        b.classList.toggle('is-on',b.getAttribute('data-ea-set-plan')===effective);
      });
    }
    try{
      if(valid){
        sessionStorage.setItem('tx_growth_pricing_handoff_v1',JSON.stringify({
          plan:plan,
          source:source||'early_access_modal',
          savedAt:new Date().toISOString()
        }));
      } else {
        sessionStorage.removeItem('tx_growth_pricing_handoff_v1');
      }
    }catch(_){}
  }

  if(planBar){
    planBar.querySelectorAll('[data-ea-set-plan]').forEach(function(btn){
      btn.addEventListener('click',function(){
        var nextPlan=btn.getAttribute('data-ea-set-plan');
        applySelectedPlan(nextPlan==='neutral'?'':nextPlan, sourceInput&&sourceInput.value, true);
      });
    });
  }

  var CAMPAIGN_CAPACITY=1000;

  function renderStats(data){
    var realTotal=Math.max(0,Number(data&&data.total)||0);
    var capacity=Math.max(1,Number(data&&data.capacity)||CAMPAIGN_CAPACITY);
    var remaining=Math.max(0,capacity-realTotal);
    var pct=Math.min(100,realTotal/capacity*100);
    var loc=isEn?'en-US':'es-MX';
    if(countValEl){
      countValEl.textContent=realTotal>0
        ? realTotal.toLocaleString(loc)+' / '+capacity.toLocaleString(loc)+(isEn?' registered':' registrados')
        : capacity.toLocaleString(loc)+(isEn?' spots available':' lugares disponibles');
    }
    if(fillEl)fillEl.style.width=pct+'%';
    if(recentEl){
      var recent=Math.max(0,Number(data&&data.recent24h)||0);
      recentEl.hidden=recent<1;
      if(recent>0){
        recentEl.textContent=isEn
          ? recent+(recent===1?' person signed up':' people signed up')+' in the last 24 hours.'
          : recent+' '+(recent===1?'persona se registró':'personas se registraron')+' en las últimas 24 horas.';
      }
    }
    [
      ['fomo-count','fomo-fill',false],
      ['tx-fomo-count','tx-fomo-fill',true],
      ['popup-fomo-count','popup-fomo-fill',true]
    ].forEach(function(ids){
      var countNode=document.getElementById(ids[0]);
      var fillNode=document.getElementById(ids[1]);
      if(countNode){
        if(ids[2]){
          countNode.innerHTML=realTotal>0
            ? realTotal.toLocaleString(loc)+' <span class="tx-fomo-suffix">/ '+capacity.toLocaleString(loc)+(isEn?' registered spots':' lugares registrados')+'</span>'
            : remaining.toLocaleString(loc)+' <span class="tx-fomo-suffix">'+(isEn?'launch spots available':'lugares disponibles · etapa abierta')+'</span>';
        } else {
          countNode.textContent=realTotal.toLocaleString(loc);
        }
        countNode.style.visibility='visible';
      }
      if(fillNode)fillNode.style.width=pct+'%';
    });
  }

  async function loadStats(){
    try{var r=await fetch('/api/waitlist',{headers:{Accept:'application/json'}});if(r.ok)renderStats(await r.json());}catch(_){}
  }
  function openEarlyAccess(e){
    if(e)e.preventDefault();
    if(!modal)return;
    var trigger=e&&e.currentTarget;
    var picked=trigger&&trigger.getAttribute?trigger.getAttribute('data-pick-plan'):'';
    var src=trigger&&trigger.getAttribute?trigger.getAttribute('data-pick-source'):'';
    if(picked){
      applySelectedPlan(picked,src||'pricing_cta',true);
    } else {
      applySelectedPlan('',src||'neutral_cta',false);
    }
    modal.hidden=false;document.body.style.overflow='hidden';loadStats();
    setTimeout(function(){if(nameInput)nameInput.focus();},40);
  }
  function closeEarlyAccess(){
    if(!modal)return;
    modal.hidden=true;document.body.style.overflow='';
  }

  document.querySelectorAll('a[href="#early-access"]').forEach(function(a){a.addEventListener('click',openEarlyAccess);});
  if(closeBtn)closeBtn.addEventListener('click',closeEarlyAccess);
  if(modal)modal.addEventListener('click',function(e){if(e.target===modal)closeEarlyAccess();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&modal&&!modal.hidden)closeEarlyAccess();});

  if(form)form.addEventListener('submit',async function(e){
    e.preventDefault();
    if(errorEl){errorEl.style.display='none';errorEl.textContent='';}
    if(submit){submit.disabled=true;submit.textContent=isEn?'Reserving your spot…':'Reservando tu lugar…';}
    var fd=new FormData(form);
    var chosenPlan=fd.get('plan')||'';
    try{
      var response=await fetch('/api/waitlist',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          name:fd.get('name'),
          company:fd.get('company'),
          email:fd.get('email'),
          phone:fd.get('phone'),
          plan:chosenPlan||'neutral',
          source:fd.get('source')||undefined
        })
      });
      var data=await response.json();
      if(!response.ok)throw new Error(data.error||(isEn?'We could not complete your registration.':'No pudimos registrar tu lugar.'));
      renderStats(data);
      window.location.href=data.nextUrl||(chosenPlan?'/wizard/step/1?early_access=1&plan='+encodeURIComponent(chosenPlan):'/wizard/step/1?early_access=1');
    }catch(err){
      if(errorEl){errorEl.textContent=err&&err.message?err.message:(isEn?'We could not complete your registration.':'No pudimos registrar tu lugar.');errorEl.style.display='block';}
      if(submit){submit.disabled=false;submit.textContent=isEn?'Secure my spot →':'Quiero asegurar mi lugar →';}
    }
  });
  renderStats({total:0,recent24h:0});
  loadStats();
})();
</script>`;

