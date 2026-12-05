/* ── LIST FROM A LINK · v1.0 — 2026-12-05 ─────────────────────────────
   "Make it easier for people and brands to list their product."
   The first screen of the sell walkthrough opens with one more way in: paste the
   link to the piece where it's already sold (a Shopify store, your own
   site, another market) and LABS fills in what it can read — title,
   description, price, brand, photos (server/market/import-link.js). Nothing
   is listed: the walkthrough carries on from the same screen with those
   answers in place, and the seller checks each one on the way to Publish.
   Photos come through the app's own upload (uploadWork), so they're LABS
   uploads like any other.
   No state of its own: what was read is noted on the form (SELLFORM._imp),
   so a draft remembers it, and the busy flag is the form's own (SELLUP). */
function swImportHTML(f){
  const im=f._imp||{}, got=im.site?[im.title?"title":"",im.desc?"description":"",im.price?"price":"",im.n?`${im.n} photo${im.n===1?"":"s"}`:""].filter(Boolean):[];
  return `<section class="pf-card sw-imp"><label class="pf-lb" for="sw-link">Already selling it somewhere?</label>
    <p class="pf-hint sw-imp-p">Paste its link and we'll fill in the title, price and photos.</p>
    <div class="sw-imp-row"><input class="pf-in" id="sw-link" type="url" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="600" placeholder="https://" value="${esc(im.url||"")}"${SELLUP?" disabled":""}>
      <button type="button" class="gx-btn sw-imp-go" id="sw-link-go"${SELLUP?" disabled":""}>${SELLUP?"Reading":"Fill in"}</button></div>
    ${im.err?`<p class="sw-imp-msg sw-imp-err" role="alert">${esc(im.err)}</p>`:""}
    ${got.length?`<p class="sw-imp-msg" role="status">Filled in from ${esc(im.site)}: ${esc(got.join(", "))}.${im.skip?` ${esc(im.skip)}`:""} Now choose what it is.</p>`:""}
  </section>`;
}
async function swImport(){
  const inp=$("#sw-link"),url=(inp&&inp.value||"").trim();
  stashSell();const f=SELLFORM=SELLFORM||{};
  if(!/^https?:\/\/\S+\.\S+/i.test(url)){f._imp={url,err:"Paste the whole link, starting with https://"};return render()}
  if(SELLUP)return;
  f._imp={url};SELLUP=true;render();
  try{
    const d=await req("/api/market/import-link",{method:"POST",body:{url}});
    const g=SELLFORM||f, usd=!d.currency||d.currency==="USD";
    if(d.title)g.title=d.title;
    if(d.description)g.description=d.description;
    if(d.price&&usd)g.price=d.price;
    if(d.brand)g.brand=d.brand;
    let n=0;
    for(const src of d.images||[]){
      if(SELLIMGS.length>=8)break;
      try{
        const r=await reqFetch(API+"/api/market/import-image?u="+encodeURIComponent(src),{headers:TOKEN?{Authorization:"Bearer "+TOKEN}:{}});
        if(!r.ok)continue;
        const b=await r.blob(), ext=(b.type.split("/")[1]||"jpg").replace("jpeg","jpg");
        const up=await uploadWork(new File([b],"import."+ext,{type:b.type||"image/jpeg"}));
        SELLIMGS=[...SELLIMGS,up.url];n++;
      }catch(e){/* one picture that won't come through doesn't stop the rest */}
    }
    g._imp={url,site:d.site||"that page",title:!!d.title,desc:!!d.description,price:!!(d.price&&usd),n,
      skip:d.price&&!usd?`The price there is in ${d.currency}, so set yours in dollars.`:""};
  }catch(e){(SELLFORM||f)._imp={url,err:e.message||"Couldn't read that page. Add the listing by hand."}}
  SELLUP=false;sdSave();render();
}
function wireSellImport(){
  const go=$("#sw-link-go");if(go)go.onclick=swImport;
  const inp=$("#sw-link");if(inp)inp.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();swImport()}};
}
