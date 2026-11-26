import {settings, routeInfo} from "./core.js";
import {initTelegram} from "./telegram-ui.js";
const $=id=>document.getElementById(id);
let tabId, initialized=false, pending=false, saving=false, dirty=false, lastSaved="";
const titles={idle:"Takip kapalı",waiting:"Takip açık",reloading:"Tarih değiştirilip yenileniyor",paused:"Müdahale gerekiyor",found:"Normal koltuk bulundu"};
const dateText=d=>d?d.split("-").reverse().join("."):"";
const clock=ms=>ms?new Date(ms).toLocaleTimeString("tr-TR",{hour:"2-digit",minute:"2-digit",second:"2-digit"}):"";
async function send(type,extra={}) {
  const reply=await chrome.runtime.sendMessage({type,tabId,...extra});
  if(!reply?.ok) throw new Error(reply?.error || "Eklentiye ulaşılamadı.");
  return reply.result;
}
function error(message="") {$("error").textContent=message;$("error").hidden=!message;}
function renderRoute(from,to) {
  if(!to) {
    $("routeTitle").textContent=from;
    return;
  }
  const sep=document.createElement("span");
  sep.className="route-sep";
  sep.textContent="/";
  $("routeTitle").replaceChildren(from,sep,to);
}
function renderTimeRanges(ranges) {
  const list = Array.isArray(ranges) && ranges.length ? ranges : [{start: "00:00", end: "23:59"}];
  const container = $("timeRanges");
  container.replaceChildren();
  for (const r of list) {
    const row = document.createElement("div");
    row.className = "range-row";
    const startInput = document.createElement("input");
    startInput.type = "time";
    startInput.className = "range-start";
    startInput.required = true;
    startInput.value = r.start || "00:00";
    startInput.setAttribute("aria-label", "Başlangıç saati");
    const sep = document.createElement("span");
    sep.className = "range-sep";
    sep.textContent = "–";
    const endInput = document.createElement("input");
    endInput.type = "time";
    endInput.className = "range-end";
    endInput.required = true;
    endInput.value = r.end || "23:59";
    endInput.setAttribute("aria-label", "Bitiş saati");
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn-remove-range";
    removeBtn.textContent = "×";
    removeBtn.title = "Aralığı kaldır";
    removeBtn.setAttribute("aria-label", "Aralığı kaldır");
    removeBtn.disabled = list.length <= 1;
    removeBtn.addEventListener("click", () => {
      if (container.children.length <= 1) return;
      row.remove();
      syncRemoveButtons();
      changed();
    });
    startInput.addEventListener("input", changed);
    startInput.addEventListener("change", changed);
    endInput.addEventListener("input", changed);
    endInput.addEventListener("change", changed);
    row.append(startInput, sep, endInput, removeBtn);
    container.append(row);
  }
  syncRemoveButtons();
}
function syncRemoveButtons() {
  const rows = $("timeRanges").querySelectorAll(".range-row");
  for (const row of rows) {
    const btn = row.querySelector(".btn-remove-range");
    if (btn) btn.disabled = rows.length <= 1;
  }
}
function readTimeRanges() {
  const rows = Array.from($("timeRanges").querySelectorAll(".range-row"));
  if (!rows.length) throw new Error("En az bir kalkış saat aralığı girin.");
  const ranges = rows.map(row => ({
    start: row.querySelector(".range-start")?.value || "",
    end: row.querySelector(".range-end")?.value || ""
  }));
  if (ranges.some(r => !r.start || !r.end)) throw new Error("Kalkış saatlerini tamamlayın.");
  return ranges;
}
function readConfig() {
  return settings({
    interval: Number($("interval").value),
    timeRanges: readTimeRanges(),
    seatTypes: {
      ekonomi: $("typeEkonomi").checked,
      business: $("typeBusiness").checked,
      loca: $("typeLoca").checked,
      wheelchair: $("typeWheelchair").checked
    },
    sound: $("sound").checked,
    stopOnFound: $("stopOnFound").checked,
    autoSelect: $("autoSelect").checked,
    gender: $("gender").value
  });
}
async function applyChanges() {
  if(saving || pending || !tabId)return;
  let config;
  try {
    config=readConfig();
  } catch(e) {$("applyStatus").textContent=e.message;return;}
  const signature=JSON.stringify(config);
  if(signature===lastSaved) {dirty=false;$("applyStatus").textContent="Ayarlar güncel.";return;}
  saving=true;dirty=false;$("applyStatus").textContent="Ayarlar uygulanıyor…";error();
  try {
    const result=await send("UPDATE_CONFIG",{config});lastSaved=signature;
    $("applyStatus").textContent=result.active?"Ayarlar otomatik uygulandı.":"Ayarlar kaydedildi; Başlatınca kullanılacak.";
  } catch(e) {error(e.message);$("applyStatus").textContent="Ayarlar uygulanamadı.";}
  finally {saving=false;if(dirty)await applyChanges();else await refresh();}
}
function changed() {initialized=true;dirty=true;void applyChanges();}
async function refresh() {
  if(pending || saving || !tabId) return;
  try {
    const {state,preview,preferences}=await send("VIEW");
    if(pending || saving)return;
    const own=state.tabId===tabId && preview.matchesWatch!==false;
    if(preview.ok) renderRoute(preview.from,preview.to);
    else if(own && state.search?.searchRoutes?.[0]) {
      const r=routeInfo(state.search);
      renderRoute(r.from,r.to);
    } else renderRoute("Açık sefer yok");
    $("date").textContent=preview.ok?dateText(preview.day):own && state.day?dateText(state.day):"—";
    $("statusTitle").textContent=own?titles[state.phase] || "Takip kapalı":preview.ok?"Başlamaya hazır":"Sefer listesi bekleniyor";
    $("message").textContent=own?state.message:!preview.ok?preview.message:state.enabled?"Başlatırsanız takip bu sekmeye geçer.":"Açık sefer ve tarih izlenecek.";
    $("diagnosticsBox").hidden=preview.ok || !preview.diagnostics;
    $("diagnostics").value=preview.diagnostics?JSON.stringify(preview.diagnostics,null,2):"";
    const badgeState=own && state.phase==="found"?"found":own && state.phase==="paused"?"paused":own && state.enabled?"active":"idle";
    $("badge").dataset.state=badgeState;
    $("badge").textContent=badgeState==="found"?"Yer bulundu":badgeState==="paused"?"Duraklatıldı":badgeState==="active"?"Takip açık":"Hazır";
    $("dot").style.background=badgeState==="paused"?"#d97706":badgeState==="active" || badgeState==="found"?"#059669":"#9ca3af";
    const rangesText = state.config?.timeRanges?.length
      ? state.config.timeRanges.map(r => `${r.start}–${r.end}`).join(", ")
      : state.config ? `${state.config.start}–${state.config.end}` : "";
    const timingText=own?[rangesText?`Saat: ${rangesText}`:"",state.count?`${state.count}. kontrol`:"",state.lastCheck?`Son: ${clock(state.lastCheck)}`:"",state.nextCheck?`Sonraki: ${clock(state.nextCheck)}`:""].filter(Boolean).join(" · "):"";
    $("timing").textContent=timingText;
    $("timing").hidden=!timingText;
    $("startButton").disabled=!preview.ok || (own && state.enabled);
    $("startLabel").textContent=own && state.enabled?"Takip açık":"Başlat";
    $("stopButton").disabled=!state.enabled;
    if(!initialized) {
      const c=preferences || state.config;
      if(c) {
        const ranges = Array.isArray(c.timeRanges) && c.timeRanges.length ? c.timeRanges : [{start:c.start || "00:00", end:c.end || "23:59"}];
        renderTimeRanges(ranges);
        if(c.seatTypes) {
          $("typeEkonomi").checked = c.seatTypes.ekonomi !== false;
          $("typeBusiness").checked = c.seatTypes.business !== false;
          $("typeLoca").checked = c.seatTypes.loca !== false;
          $("typeWheelchair").checked = Boolean(c.seatTypes.wheelchair);
        }
        for(const key of ["interval","sound","stopOnFound","autoSelect","gender"]) {
          if(c[key]===undefined) continue;
          if(typeof c[key]==="boolean") $(key).checked=c[key]; else $(key).value=c[key];
        }
      } else {
        renderTimeRanges([{start:"00:00",end:"23:59"}]);
      }
      initialized=true;
      lastSaved=JSON.stringify(readConfig());
    }
    $("results").hidden=!own || !state.trips?.length;
    $("trips").replaceChildren();
    if(own) for(const t of state.trips || []) {
      const row=document.createElement("div");row.className="trip";
      const count = Number.isInteger(t.selected) ? t.selected : t.normal;
      const normalCls=count>0?"counts has-seat":"counts";
      for(const [tag,text,cls] of [["b",t.time,""],["span",t.name,"train"],["span",`${count} seçili`,normalCls],["span",`${t.wheelchair} engelli`,"excluded"]]) {
        const el=document.createElement(tag);el.textContent=text;el.className=cls;row.append(el);
      }
      $("trips").append(row);
    }
    if(state.warning && own) error(state.warning);
  } catch(e) {error(e.message);}
}
async function action(work) {if(pending)return;pending=true;$("startButton").disabled=true;$("stopButton").disabled=true;error();try{while(saving)await new Promise(resolve=>setTimeout(resolve,10));await work();}catch(e){error(e.message);}finally{pending=false;if(dirty)await applyChanges();else await refresh();}}
$("form").addEventListener("submit",e=>{
  e.preventDefault();
  action(()=>send("START",{config:readConfig()}));
});
$("addRange").addEventListener("click", () => {
  const current = Array.from($("timeRanges").querySelectorAll(".range-row")).map(row => ({
    start: row.querySelector(".range-start")?.value || "00:00",
    end: row.querySelector(".range-end")?.value || "23:59"
  }));
  current.push({start: "15:00", end: "20:00"});
  renderTimeRanges(current);
  changed();
});
for(const id of ["interval","typeEkonomi","typeBusiness","typeLoca","typeWheelchair","sound","stopOnFound","autoSelect","gender"]) {
  $(id).addEventListener("input",changed);$(id).addEventListener("change",changed);
}
$("stopButton").addEventListener("click",()=>action(()=>send("STOP")));
$("test").addEventListener("click",()=>action(()=>send("TEST_ALERT")));
const tabs=await chrome.tabs.query({active:true,currentWindow:true});
tabId=tabs[0]?.id;
await refresh();
initTelegram(send);
if(dirty)await applyChanges();
setInterval(refresh,2500);
