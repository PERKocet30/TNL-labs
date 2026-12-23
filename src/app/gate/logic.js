function wireGate(){
  const G=GFLOW;if(!G)return;const f=G.f;
  if(G.step==="tour")return wireTour(G);   // app/gate/tour.js
  const on=(sel,fn)=>{const el=$(sel);if(el)el.onclick=fn};
  const nx=()=>$("#gxnext");
  const emailOk=()=>/^\S+@\S+\.\S+$/.test(f.email.trim());
  on("#gatex",()=>{gateClose();render()});
  on("#gxback",()=>{if(G.depth>0){history.back();return}gateBack();render()});
  on("#gxlogin",()=>{G.mode="login";G.err="";G.sent=false;G.resetUrl=null;GATE="login";G.src=GATE;render()});
  on("#sw",()=>{G.mode="register";G.step="email";G.err="";GATE="join";G.src=GATE;render()});
  on("#fp",()=>{G.mode="forgot";G.err="";G.sent=false;G.resetUrl=null;if(/@/.test(f.username))f.email=f.username;gxForward();render()});

  /* Typed values live in GFLOW, and Next lights up the moment the answer is valid. */
  const bind=(id,key,valid)=>{const el=$("#"+id);if(!el)return;
    el.oninput=()=>{f[key]=el.value;if(G.err){G.err="";const e=$(".gx-err");if(e)e.remove()}
      const b=nx();if(b&&valid)b.disabled=!valid()}};
  bind("u","username");bind("p","password");bind("fe","email");
  bind("gxig","ig");
  {const ta=$("#gxbio");if(ta)ta.oninput=()=>{f.bio=ta.value;const c=$("#biocount");if(c)c.textContent=f.bio.length+" / 150"}}
  bind("em","email",emailOk);bind("pw","password",()=>pwOk(f));
  {const pi=$("#pw"),pr=$("#pwr");if(pi&&pr){const was=pi.oninput;pi.oninput=e=>{was(e);pr.innerHTML=pwRulesHTML(f)}}}bind("dn","displayName",()=>!!f.displayName.trim());
  document.querySelectorAll("[data-showpw]").forEach(b=>b.onclick=()=>{G.showpw=!G.showpw;
    const i=$("#p")||$("#pw");if(i){i.type=G.showpw?"text":"password";b.textContent=G.showpw?"Hide":"Show";i.focus()}});
  document.querySelectorAll(".gxf-in").forEach(el=>el.onkeydown=e=>{
    if(e.key!=="Enter")return;e.preventDefault();const b=$("#go")||$("#fgo")||nx();if(b&&!b.disabled)b.click()});

  /* The first field of a new screen gets focus once — never on a background redraw. */
  const here=G.mode+":"+G.step;
  if(G.focused!==here){G.focused=here;const first=$(".gxf-in");if(first)setTimeout(()=>{try{first.focus()}catch(e){}},30)}

  /* ── log in ── */
  on("#go",async()=>{
    if(!f.username.trim()||!f.password){G.err="Enter your username or email, and your password.";return render()}
    G.busy=true;G.err="";render();
    try{const d=await api.login({identifier:f.username.trim(),username:f.username.trim().toLowerCase(),password:f.password});
      TOKEN=d.token;localStorage.setItem("tnl-token",TOKEN);ME=d.user;
      if(GNEXT){location.replace(GNEXT);return}   // sent here to log in (Admin's Log in): straight back
      gateClose();
      applyAccent(ME.accentHex);startStream();refreshBadges();loadUnreads();if(!labNext()&&!evBackTo())render()}   // signed in from "Sign up to vote": that piece, with what this member may do
    catch(e){G.busy=false;G.err=e.message||"Couldn't log in. Try again.";render()}});

  /* ── forgot ── */
  on("#fgo",async()=>{
    if(!emailOk()){G.err="Enter the email on your account.";return render()}
    G.busy=true;G.err="";render();
    try{const d=await api.forgot(f.email.trim());G.busy=false;
      if(d.resetUrl)G.resetUrl=d.resetUrl;else G.sent=true;render()}
    catch(e){G.busy=false;G.err=e.message;render()}});

  /* ── username: lowercase as you type, checked live ── */
  const un=$("#un");
  if(un){un.oninput=()=>{const v=un.value.toLowerCase().replace(/\s+/g,"");if(v!==un.value)un.value=v;f.username=v;gxCheck()};
    if(f.username&&!G.un.state)gxCheck()}
  document.querySelectorAll("[data-sugg]").forEach(b=>b.onclick=()=>{f.username=b.dataset.sugg;if(un)un.value=f.username;gxCheck()});

  /* ── roles: the search hides what doesn't match (chosen ones always show), never repaints ── */
  const rq=$("#gxrq");if(rq)rq.oninput=()=>{const q=rq.value.trim().toLowerCase();let any=false;
    document.querySelectorAll("#gxroles [data-rgrp]").forEach(g=>{let n=0;
      g.querySelectorAll("[data-r]").forEach(b=>{const show=!q||b.classList.contains("on")||b.dataset.r.toLowerCase().split(/[\s/&'-]+/).some(w=>w.startsWith(q))||b.dataset.r.toLowerCase().startsWith(q);b.hidden=!show;if(show)n++});
      g.hidden=!n;if(n)any=true});
    const no=$("#gxrnone");if(no)no.hidden=any};
  /* ── roles: toggled in place so the long list keeps its scroll ── */
  document.querySelectorAll("[data-r]").forEach(b=>b.onclick=()=>{const r=b.dataset.r;
    if(f.roles.includes(r))f.roles=f.roles.filter(x=>x!==r);
    else if(f.roles.length<5)f.roles=[...f.roles,r];
    else{toast("You can add up to 5.");return}
    b.classList.toggle("on",f.roles.includes(r));
    const c=$("#rcount");if(c){c.textContent=f.roles.length+" of 5 selected";gxBump(c)}
    const n=nx();if(n)n.disabled=!f.roles.length});

  /* ── Next, per screen ── */
  on("#gxnext",async()=>{G.err="";
    if(G.step==="email"){if(!emailOk()){G.err="Enter a valid email address.";return render()}
      f.email=f.email.trim();G.step="password";gxForward();return render()}
    if(G.step==="password"){if(!pwOk(f)){G.err="Your password doesn't meet all the requirements.";return render()}
      G.step="name";gxForward();return render()}
    if(G.step==="name"){if(!f.displayName.trim()){G.err="Enter your name.";return render()}
      f.displayName=f.displayName.trim();
      if(!f.username){f.username=gxSlug(f.displayName);G.un={state:"",msg:"",sugg:[]}}
      G.step="username";gxForward();render();return gxCheck()}
    if(G.step==="username"){if(G.un.state!=="ok"){G.err=G.un.msg||"Choose an available username.";return render()}
      G.step="roles";gxForward();return render()}
    if(G.step==="roles"){if(!f.roles.length){G.err="Choose at least one.";return render()}
      return gxCreate()}
    if(G.step==="photo"){if(!(ME&&ME.avatarUrl)){const fi=$("#gxfile");if(fi)fi.click();return}
      return gxAfterPhoto()}
    if(G.step==="verify")return gxVerified(true);
    if(G.step==="colour"){G.step="bio";return render()}
    if(G.step==="bio")return gxSaveBio();
    if(G.step==="follow"){G.step="tour";G.ti=0;return render()}
  });
  /* your colour: on at once, everywhere (saved straight away) */
  document.querySelectorAll("[data-gxacc]").forEach(b=>b.onclick=()=>{const k=b.dataset.gxacc,a=ACCENTS[k];if(!a||!ME)return;
    ME.accent=k;ME.accentHex=a.hex;try{applyAccent(a.hex);localStorage.setItem("tnl-gs-colour","1")}catch(e){}
    document.querySelectorAll("[data-gxacc]").forEach(x=>x.classList.toggle("on",x===b));
    const t=$(".gx-tint");if(t){t.style.setProperty("--ring",accFill(a.hex));gxBump(t)}
    api.updateMe({accent:k}).then(d=>{if(d&&d.user)ME=d.user}).catch(e=>toast(e.message))});
  on("#gxchange",()=>{const fi=$("#gxfile");if(fi)fi.click()});
  const fi=$("#gxfile");
  if(fi)fi.onchange=async()=>{const file=fi.files[0];if(!file)return;
    G.busy=true;G.err="";render();
    try{const data=await compressImage(file,500,.85);const d=await api.avatar(data);
      if(d&&d.user)ME=d.user;   // the server answers with the whole account (2026-10-19: the photo never showed here)
      if(!ME.avatarUrl)throw new Error("Couldn't upload this photo. Try another one.")}
    catch(e){G.err=e.message||"Couldn't upload this photo. Try another one."}
    G.busy=false;render()};
  on("#gxresend",async()=>{G.err="";G.note="";
    try{const d=await api.resend();G.note=d&&d.already?"Already confirmed.":"Email sent. Check your inbox and spam folder."}catch(e){G.err=e.message}
    render()});
  /* the link is usually tapped in the mail app: when they come back, this moves on by itself */
  clearInterval(GXPOLL);if(G.step==="verify")GXPOLL=setInterval(()=>{if(GFLOW!==G||G.step!=="verify")return clearInterval(GXPOLL);gxVerified(false)},4000);
  on("#gxskip",()=>{if(G.step==="verify"){G.step="photo";G.err="";return render()}if(G.step==="photo")return gxAfterPhoto();if(G.step==="colour"){G.step="bio";return render()}
    if(G.step==="bio")return gxAfterBio();G.step="tour";G.ti=0;render()});
  document.querySelectorAll("[data-fol]").forEach(b=>b.onclick=async()=>{const u=b.dataset.fol;
    const was=!!G.following[u];G.following[u]=!was;b.classList.toggle("on",!was);b.textContent=!was?"Following":"Follow";
    try{const d=await api.follow(u);G.following[u]=!!d.following}
    catch(e){G.following[u]=was;toast(e.message)}
    b.classList.toggle("on",!!G.following[u]);b.textContent=G.following[u]?"Following":"Follow"});
  on("#gxdone",()=>{gateClose();if(!labNext()&&!evBackTo()){TAB="showroom";render()}setTimeout(maybeOfferInstall,600)});   // joined from a shared lab: into that lab
}

/* Debounced availability check; paints only the username bits so the field keeps focus. */
/* a little "that worked" bump on an element changed in place (the count, the colour ring) — the app's mvBump */
function gxBump(el){if(el)mvBump(el)}
function gxCheck(){
  const G=GFLOW;if(!G)return;const u=G.f.username;
  const paint=()=>{if(GFLOW!==G)return;
    const st=$("#unst"),msg=$("#unmsg"),sg=$("#unsugg"),url=$("#unurl"),b=$("#gxnext");
    if(url)url.textContent=u||"username";
    if(st){st.className="gxf-st "+G.un.state;st.innerHTML=gxUnStatus(G)}
    if(msg){msg.textContent=G.un.msg||"";msg.className="gx-hint"+(G.un.state==="ok"?"":" bad")}
    if(sg){sg.innerHTML=(G.un.sugg||[]).map(s=>`<button class="chip" data-sugg="${esc(s)}">${esc(s)}</button>`).join("");
      sg.querySelectorAll("[data-sugg]").forEach(x=>x.onclick=()=>{G.f.username=x.dataset.sugg;const i=$("#un");if(i)i.value=G.f.username;gxCheck()})}
    if(b)b.disabled=G.un.state!=="ok"};
  clearTimeout(GXT);
  if(!u){G.un={state:"",msg:"",sugg:[]};return paint()}
  if(!/^[a-z0-9._]{2,20}$/.test(u)){G.un={state:"bad",msg:"2–20 characters: lowercase letters, numbers, . and _",sugg:[]};return paint()}
  if(u.endsWith(".")){G.un={state:"bad",msg:"Usernames can't end with a period.",sugg:[]};return paint()}
  G.un={state:"wait",msg:"",sugg:[]};paint();
  GXT=setTimeout(async()=>{
    try{const d=await api.usernameCheck(u);if(GFLOW!==G||G.f.username!==u)return;
      G.un=d.available?{state:"ok",msg:"",sugg:[]}:{state:"taken",msg:"That username isn't available.",sugg:d.suggestions||[]}}
    catch(e){if(GFLOW!==G||G.f.username!==u)return;G.un={state:"ok",msg:"",sugg:[]}} // the server has the final say on create
    paint()},350);
}

/* person check, public/human.js */
const gxHuman=()=>new Promise(ok=>{const go=()=>window.labsHuman(SITE.turnstile).then(ok,()=>ok(""));if(window.labsHuman)return go();
  const s=document.createElement("script");s.src="/human.js?v=1";s.onload=go;s.onerror=()=>ok("");document.head.appendChild(s)});
async function gxCreate(){
  const G=GFLOW,f=G.f;G.busy=true;G.err="";render();
  try{const ts=!G.oauth&&SITE&&SITE.turnstile?await gxHuman():"";
    const d=await api.register(G.oauth?{displayName:f.displayName,username:f.username,roles:f.roles,oauth:G.oauth,src:landedSrc(G)}   // Google / Apple: the ticket stands in
      :{displayName:f.displayName,username:f.username,email:f.email,password:f.password,roles:f.roles,src:landedSrc(G),turnstile:ts||undefined});
    TOKEN=d.token;localStorage.setItem("tnl-token",TOKEN);ME=d.user;if(d.verifyUrl)VERIFYURL=d.verifyUrl;
    G.made={mailSent:!!d.mailSent};G.busy=false;
    G.step=d.mailSent&&!(ME&&ME.emailVerified)?"verify":"photo";   // confirm your email first (2026-10-19), then the profile
    try{applyAccent(ME.accentHex)}catch(e){}
    G.peopleP=api.builders().then(b=>{G.people=((b&&b.builders)||[]).filter(x=>x.username!==ME.username).slice(0,8)})
      .catch(()=>{G.people=[]});
    startStream();refreshBadges();render();
  }catch(e){
    G.busy=false;const m=String(e.message||"");
    if(GFLOW!==G){try{toast("Something went wrong. Reload the page.")}catch(x){}throw e}
    if(G.oauth&&/expired/i.test(m)){G.err=m}
    else if(/username/i.test(m)){G.step="username";G.un={state:"taken",msg:"That username is no longer available.",sugg:[]};render();return gxCheck()}
    if(/email/i.test(m)){G.step="email";G.err=/already/i.test(m)?"An account with this email already exists. Log in instead.":"Enter a valid email address."}
    else if(/password/i.test(m)){G.step="password";G.err=m}   // the server's rule, in its words (server/auth/passwords)
    else if(/name/i.test(m)){G.step="name";G.err="Enter your name."}
    else G.err=m||"Something went wrong. Try again.";
    render();
  }
}
async function gxVerified(asked){
  const G=GFLOW;if(!G||G.step!=="verify")return;
  if(asked){if(G.checking)return;G.checking=true;const b=document.getElementById("gxnext");if(b){b.disabled=true;b.textContent="Checking…"}}   // it answers: no more tapping into silence (2026-11-15)
  try{const d=await api.authStatus();if(asked)G.checking=false;if(GFLOW!==G||G.step!=="verify")return;
    if(d&&d.verified){clearInterval(GXPOLL);if(ME)ME.emailVerified=true;G.err="";G.note="";G.step="photo";return render()}
    if(asked){G.note="";G.err="Not confirmed yet. Open the email from LABS and tap the link (check spam too).";render()}}
  catch(e){if(asked){G.checking=false;G.err=e.message;render()}}
}
function gxAfterPhoto(){const G=GFLOW;if(!G)return;G.step="colour";render()}
/* a line about you, and where else to find you; then people to follow */
async function gxSaveBio(){
  const G=GFLOW;if(!G)return;const f=G.f,ig=f.ig.trim().replace(/^@/,"").replace(/^https?:\/\/(www\.)?instagram\.com\//i,"").replace(/[/?#].*$/,"");
  if(ig&&!/^[A-Za-z0-9._]{1,30}$/.test(ig)){G.err="Enter a valid Instagram username.";return render()}
  G.busy=true;G.err="";render();
  try{const body={bio:f.bio.trim()};if(ig)body.links=[{url:"https://instagram.com/"+ig}];
    const d=await api.updateMe(body);if(d&&d.user)ME=d.user;G.busy=false;return gxAfterBio()}
  catch(e){G.busy=false;G.err=e.message||"Couldn't save. Try again.";render()}
}
async function gxAfterBio(){
  const G=GFLOW;if(!G)return;
  if(G.people===null&&G.peopleP){try{await G.peopleP}catch(e){}}
  G.step=(G.people&&G.people.length)?"follow":"tour";G.ti=0;render();
}
/* Sent here just to log in (2026-10-11): /?login=1&next=/admin#system from
   Admin's "Log in". No door, the log-in form at once, and back to next after.
   Only a path on this site — never "//elsewhere" or a full address. */
const gxNext=n=>typeof n==="string"&&/^\/(?![\/\\])[\w\-./#?=&%]*$/.test(n)?n:null;
