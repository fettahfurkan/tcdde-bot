// Chrome bu fonksiyonu sayfanın MAIN dünyasında çalıştırır. Dış değişken kullanmaz.
export function readPage() {
  const cycleKey = globalThis.__tcddSeatWatchCycleKey || "0";
  const documentKey = `${performance.timeOrigin}:${cycleKey}`;
  const text = document.body?.innerText || "";
  if (/Güvenlik Doğrulaması|İşleminizi tamamlamak için lütfen aşağıdaki doğrulamayı/i.test(text)) {
    return {status:"challenge", documentKey, message:"TCDD güvenlik doğrulaması istiyor. Elle tamamlayıp Başlat'a basın."};
  }
  if (globalThis.__tcddSeatWatchCycling) {
    return {status:"loading", documentKey, message:"Sonraki tarihe geçilip tekrar eski tarihe dönülüyor…"};
  }
  const access=globalThis.__tcddSeatWatchAccess?.find();
  const diagnostics=access?.diagnostics || {hasStore:false,hasList:false,readyState:document.readyState,path:location.pathname};
  const store=access?.store,list=access?.listData;
  if (!store) {
    const waiting=document.readyState!=="complete" || performance.now()<8000;
    return {status:waiting?"loading":"unsupported", documentKey, diagnostics,
      message:waiting?"TCDD sayfası yükleniyor…":"Sayfa açık, ancak sefer arayüzü okunamadı. Aşağıdaki tanı bilgisini kontrol edin."};
  }
  const search = store.getters.getSeferSearchInformation;
  if (!search?.searchRoutes?.length || !list) return {status:"no-search", documentKey, diagnostics, message:"TCDD'de sefer listesini açın. Liste zaten açıksa tanı bilgisini paylaşın."};
  if (list.loadingSearch || list.loadingSeferList || list.loadingStations || list.loadingAllStations || list.loadingCities) return {status:"loading", documentKey, message:"Seferler yükleniyor…"};
  const clean = t => ({id:t.id, number:t.number, name:t.name,
    departureStationId:t.departureStationId, arrivalStationId:t.arrivalStationId,
    segments:(t.segments || []).map(s=>({departureTime:s.departureTime})),
    availableFareInfo:(t.availableFareInfo || []).map(f=>({cabinClasses:(f.cabinClasses || []).map(c=>({
      cabinClass:{id:c.cabinClass?.id, code:c.cabinClass?.code}, availabilityCount:c.availabilityCount
    }))}))});
  // Yalnızca güzergâh/tarih/yolcu adetleri ve koltuk sayıları okunur; kimlik veya çerez alınmaz.
  return JSON.parse(JSON.stringify({status:"ready", documentKey, diagnostics,
    search:{searchRoutes:search.searchRoutes.map(r=>({departureStationId:r.departureStationId,
      arrivalStationId:r.arrivalStationId, departureStationName:r.departureStationName || "",
      arrivalStationName:r.arrivalStationName || "", departureDate:r.departureDate})),
      passengerTypeCounts:(search.passengerTypeCounts || []).map(p=>({id:p.id,count:p.count}))},
    trips:list.departureTrainList.map(c=>({trains:(c.trains || []).map(clean)}))}));
}

export function cycleDateRefresh(expectedSearch, cycleId) {
  const access = globalThis.__tcddSeatWatchAccess?.find();
  const store = access?.store, list = access?.list, listData = access?.listData;
  if (!store?.commit || typeof list?.fetchSeferList !== "function" || !listData) {
    return {ok: false};
  }
  const route = expectedSearch?.searchRoutes?.[0];
  if (!route?.departureDate) return {ok: false};
  const currentStoreSearch = store.getters?.getSeferSearchInformation;
  const currentRoute = currentStoreSearch?.searchRoutes?.[0];
  if (!currentRoute || currentStoreSearch.searchRoutes.length !== 1 ||
      currentRoute.departureStationId !== route.departureStationId ||
      currentRoute.arrivalStationId !== route.arrivalStationId ||
      currentRoute.departureDate !== route.departureDate) {
    return {ok: false};
  }

  function shiftDate(departureDate, deltaDays) {
    const [d, m, y, h, mi, s] = departureDate.match(/\d+/g).map(Number);
    const utcMs = Date.UTC(y, m - 1, d, h, mi, s) + deltaDays * 86400000;
    const dt = new Date(utcMs);
    const pad = n => String(n).padStart(2, "0");
    return {
      departureDate: `${pad(dt.getUTCDate())}-${pad(dt.getUTCMonth() + 1)}-${dt.getUTCFullYear()} ${pad(dt.getUTCHours())}:${pad(dt.getUTCMinutes())}:${pad(dt.getUTCSeconds())}`,
      trDay: new Date(utcMs + 3 * 3600000).toISOString().slice(0, 10)
    };
  }

  function highlightSlide(trDay) {
    try {
      const [ty, tm, td] = trDay.split("-").map(Number);
      const dates = Array.isArray(list.sliderGidisDates) ? list.sliderGidisDates : [];
      const idx = dates.findIndex(item => {
        const dt = item instanceof Date ? item : new Date(item);
        return dt.getFullYear() === ty && dt.getMonth() + 1 === tm && dt.getDate() === td;
      });
      const btn = idx >= 0 && typeof document.getElementById === "function" ? document.getElementById(`btnSlickGidis${idx}`) : null;
      const slide = btn?.closest?.(".slick-slide");
      const track = slide?.parentElement;
      if (slide && track) {
        for (const el of track.querySelectorAll(".slick-current, .slick-center")) {
          el.classList.remove("slick-current", "slick-center");
        }
        slide.classList.add("slick-current", "slick-center");
      }
    } catch {}
  }

  function isBusy() {
    return Boolean(list.loadingSearch || listData.loadingSearch || list.loadingSeferList || listData.loadingSeferList);
  }

  function waitIdle(timeoutMs = 25000) {
    const deadline = Date.now() + timeoutMs;
    return new Promise(resolve => {
      const check = () => {
        if (globalThis.__tcddSeatWatchActiveToken !== cycleId || Date.now() >= deadline || !isBusy()) {
          resolve();
        } else {
          setTimeout(check, 50);
        }
      };
      check();
    });
  }

  async function queryDate(searchObj, trDay) {
    highlightSlide(trDay);
    const payload = JSON.parse(JSON.stringify(searchObj));
    store.commit("setSeferSearchInformation", payload);
    try {
      await Promise.resolve(list.fetchSeferList(JSON.parse(JSON.stringify(payload))));
    } catch {}
    await waitIdle();
  }

  const target = shiftDate(route.departureDate, 0);
  let neighbor = shiftDate(route.departureDate, 1);
  if (list.dayMeta?.[neighbor.trDay]?.available === false) {
    const prev = shiftDate(route.departureDate, -1);
    const todayTr = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
    if (prev.trDay >= todayTr && list.dayMeta?.[prev.trDay]?.available !== false) {
      neighbor = prev;
    }
  }

  const baseSearch = JSON.parse(JSON.stringify(currentStoreSearch));
  const neighborSearch = JSON.parse(JSON.stringify(baseSearch));
  neighborSearch.searchRoutes[0].departureDate = neighbor.departureDate;

  globalThis.__tcddSeatWatchActiveToken = cycleId;
  globalThis.__tcddSeatWatchCycling = true;

  (async () => {
    try {
      await waitIdle(10000);
      if (globalThis.__tcddSeatWatchActiveToken !== cycleId) return;
      await queryDate(neighborSearch, neighbor.trDay);
      if (globalThis.__tcddSeatWatchActiveToken !== cycleId) return;
      await new Promise(r => setTimeout(r, 120));
      if (globalThis.__tcddSeatWatchActiveToken !== cycleId) return;
      await queryDate(baseSearch, target.trDay);
    } finally {
      highlightSlide(target.trDay);
      const activeRoute = store.getters?.getSeferSearchInformation?.searchRoutes?.[0];
      if (activeRoute && activeRoute.departureDate !== target.departureDate) {
        try {
          store.commit("setSeferSearchInformation", JSON.parse(JSON.stringify(baseSearch)));
          await Promise.resolve(list.fetchSeferList(JSON.parse(JSON.stringify(baseSearch))));
          await waitIdle(15000);
        } catch {}
      }
      if (globalThis.__tcddSeatWatchActiveToken === cycleId) {
        globalThis.__tcddSeatWatchCycleKey = String(cycleId);
        globalThis.__tcddSeatWatchCycling = false;
        window.dispatchEvent(new CustomEvent("tcdd-watch-ready"));
      }
    }
  })();

  return {ok: true};
}

export function armReload(search, runId) {
  sessionStorage.setItem("__tcddSeatWatchResume_v1", JSON.stringify({search, runId, expiresAt:Date.now()+90000}));
}

export function clearResume() {
  globalThis.__tcddSeatWatchActiveToken = null;
  globalThis.__tcddSeatWatchCycling = false;
  sessionStorage.removeItem("__tcddSeatWatchResume_v1");
}

// Yakalanan seferde seçili koltuk tipini seçip Devam Et ile koltuk haritasına geçer,
// uygun vagonda müsait koltuğu ve cinsiyeti seçerek koltuğu kilitler.
export async function autoSelectSeat(targetTrip, options = {}) {
  const gender = options?.gender === "FEMALE" ? "FEMALE" : "MALE";
  const neededSeats = Math.max(1, Number(options?.passengerCount) || 1);
  const seatTypes = {
    ekonomi: options?.seatTypes?.ekonomi !== false,
    business: options?.seatTypes?.business !== false,
    loca: options?.seatTypes?.loca !== false,
    wheelchair: Boolean(options?.seatTypes?.wheelchair)
  };
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const isVisible = el => {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && el.getClientRects().length > 0;
  };
  async function waitFor(check, timeoutMs = 15000, stepMs = 100) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const value = check();
      if (value) return value;
      await sleep(stepMs);
    }
    return null;
  }

  let selectedWheelchairCabin = false;

  try {
    // 1. Adım: /sefer-listesi üzerinde sefer, seçili vagon tipi, Seçin ve Devam Et
    if (location.pathname === "/sefer-listesi") {
      const access = globalThis.__tcddSeatWatchAccess?.find();
      const listData = access?.listData || document.querySelector("main")?.__vue__;
      const trainId = targetTrip?.trainId;
      let tripIndex = -1;
      if (Array.isArray(listData?.departureTrainList) && trainId != null) {
        tripIndex = listData.departureTrainList.findIndex(
          item => Array.isArray(item?.trains) && item.trains.length === 1 && String(item.trains[0]?.id) === String(trainId)
        );
      }

      let expandBtn = tripIndex >= 0 ? document.getElementById(`gidis${tripIndex}btn`) : null;
      if (!expandBtn && trainId != null) {
        expandBtn = document.querySelector(`button[aria-controls="collapse${trainId}-"]`);
      }
      if (!expandBtn) {
        return {ok: false, reason: "Hedef sefer kartı sayfada bulunamadı."};
      }

      const cardIdx = expandBtn.id.match(/^gidis(\d+)btn$/)?.[1] ?? (tripIndex >= 0 ? String(tripIndex) : null);
      if (expandBtn.getAttribute("aria-expanded") !== "true") {
        expandBtn.scrollIntoView({block: "center", inline: "nearest"});
        const collapseTrigger = expandBtn.querySelector('[data-toggle="collapse"]') || expandBtn;
        collapseTrigger.click();
      }

      const cardBody = await waitFor(() => {
        const body = (cardIdx != null && document.getElementById(`collapseBodygidis${cardIdx}`)) ||
          expandBtn.closest(".card")?.querySelector(".card-body");
        if (!body || !isVisible(body)) return null;
        return body.querySelector('button[id*="vagonType-"], button.btnTicketType') ? body : null;
      }, 10000);
      if (!cardBody) {
        return {ok: false, reason: "Sefer detayları açılamadı."};
      }

      const cabinBtns = Array.from(cardBody.querySelectorAll('button[id*="vagonType-"]'));
      const allowedIds = new Set((targetTrip?.normalCabinIds || []).map(String));
      const classifyCabin = btn => {
        const idMatch = btn.id.match(/vagonType-(\d+)-/);
        const cabinId = idMatch ? idMatch[1] : "";
        const txt = (btn.textContent || "").toLocaleUpperCase("tr-TR");
        if (cabinId === "12" || /TEKERLEKLİ|ENGELLİ/.test(txt)) return "wheelchair";
        if (/LOCA/.test(txt)) return "loca";
        if (cabinId === "1" || /BUS[İI]NESS/.test(txt)) return "business";
        return "ekonomi";
      };
      const candidates = cabinBtns.filter(btn => {
        if (!isVisible(btn) || btn.disabled || btn.classList.contains("disabled")) return false;
        const cat = classifyCabin(btn);
        if (!seatTypes[cat]) return false;
        const emptyText = btn.querySelector(".emptySeat")?.textContent || "";
        const countMatch = emptyText.match(/\d+/);
        if (countMatch) return Number(countMatch[0]) > 0;
        const idMatch = btn.id.match(/vagonType-(\d+)-/);
        return allowedIds.size && idMatch ? allowedIds.has(idMatch[1]) : true;
      });
      if (!candidates.length) {
        return {ok: false, reason: "Seferde seçili koltuk tipine uygun müsait vagon bulunamadı."};
      }

      const priority = ["ekonomi", "business", "loca", "wheelchair"];
      candidates.sort((a, b) => priority.indexOf(classifyCabin(a)) - priority.indexOf(classifyCabin(b)));
      const preferredCabin = candidates[0];
      selectedWheelchairCabin = classifyCabin(preferredCabin) === "wheelchair";
      if (!preferredCabin.classList.contains("active") && preferredCabin.getAttribute("aria-pressed") !== "true") {
        preferredCabin.click();
        await sleep(180);
      }

      const selectBtn = await waitFor(() => {
        const btns = Array.from(cardBody.querySelectorAll("button.btn-danger, button"));
        return btns.find(b => isVisible(b) && !b.disabled && /^\s*Seçin\s*$/i.test(b.textContent || "")) ||
          cardBody.querySelector("button.btn.btn-danger.btn-lg");
      }, 5000);
      if (!selectBtn || selectBtn.disabled) {
        return {ok: false, reason: "Seçin düğmesi bulunamadı."};
      }
      selectBtn.click();

      const continueBtn = await waitFor(() => {
        const btns = Array.from(document.querySelectorAll("button.btnContinue, button.btn-danger"));
        return btns.find(b => isVisible(b) && !b.disabled && /Devam\s*Et/i.test(b.textContent || ""));
      }, 10000);
      if (!continueBtn) {
        return {ok: false, reason: "Devam Et düğmesi görünmedi."};
      }
      continueBtn.click();

      const onSeatMap = await waitFor(
        () => location.pathname === "/koltuk-haritasi" &&
          (document.querySelector("section.wagonMapArea button.btn.btnWagon") ||
           document.querySelector('div.seatMapClick[id^="wagonTooltip-"][aria-label]')),
        20000
      );
      if (!onSeatMap) {
        return {ok: false, reason: "Koltuk haritası sayfası yüklenemedi."};
      }
    } else if (location.pathname !== "/koltuk-haritasi") {
      return {ok: false, reason: "Otomatik seçim için sefer listesi veya koltuk haritası açık olmalı."};
    }

    // 2. Adım: /koltuk-haritasi üzerinde uygun vagon, müsait koltuk ve cinsiyet seçimi
    await waitFor(() => document.querySelector('div.seatMapClick[id^="wagonTooltip-"][aria-label]'), 12000);

    const getSeatSalesVm = () => document.querySelector("main")?.__vue__ || null;
    const getWagonVm = () => document.querySelector("section.wagonMapArea")?.__vue__ || null;
    const getDisabledIds = () => {
      const ids = getSeatSalesVm()?.engelliFilteredIds;
      return Array.isArray(ids) && ids.length ? ids.map(Number) : [12];
    };
    const allowWheelchair = selectedWheelchairCabin || seatTypes.wheelchair;
    const isAvailableSeat = el => {
      if (!el || !el.isConnected || el.getAttribute("aria-disabled") === "true") return false;
      const label = el.getAttribute("aria-label") || "";
      if (!/boş/i.test(label) || /dolu|seçildi/i.test(label)) return false;
      const isWheelchairSeat = /ENGELLİ|TEKERLEKLİ/i.test(label);
      if (selectedWheelchairCabin) return isWheelchairSeat;
      if (isWheelchairSeat) return allowWheelchair;
      return true;
    };
    const isSeatSelected = el => /sizin için seçildi|için seçildi/i.test(el?.getAttribute("aria-label") || "");
    const isAllSelected = () => {
      const btn = document.querySelector('button.btn.btnGreen[selenium-test="departure-0"]');
      return Boolean(btn && isVisible(btn));
    };
    const extractSeatNo = el => {
      const label = el?.getAttribute("aria-label") || "";
      return label.match(/^([0-9A-Za-z]+)\s+numaralı/i)?.[1] || "Koltuk";
    };
    const findGenderBtn = popover => {
      const altRe = gender === "FEMALE" ? /Kadın/i : /Erkek/i;
      const srcRe = gender === "FEMALE" ? /gender-women|woman|female/i : /gender-man|man|male/i;
      return Array.from(popover.querySelectorAll("button.popoverBtn, button")).find(btn => {
        const img = btn.querySelector("img");
        const alt = img?.getAttribute("alt") || "";
        const src = img?.getAttribute("src") || "";
        return altRe.test(alt) || srcRe.test(src) || altRe.test(btn.textContent || "");
      });
    };
    const closePopovers = () => {
      try { document.querySelector("div.row.seatMapCanvas")?.__vue__?.closeAllPopover?.(); } catch {}
      document.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape", bubbles: true}));
    };

    const allWagonBtns = Array.from(document.querySelectorAll("section.wagonMapArea button.btn.btnWagon"));
    const disabledIds = getDisabledIds();
    const cars = getWagonVm()?.train?.cars;
    const eligibleWagons = allWagonBtns.filter((btn, idx) => {
      if (!isVisible(btn) || btn.disabled) return false;
      if (Array.isArray(cars) && cars[idx]?.availabilities) {
        return cars[idx].availabilities.some(a => {
          const isDis = disabledIds.includes(Number(a?.cabinClass?.id));
          if (selectedWheelchairCabin) return isDis && Number(a?.availability) > 0;
          if (isDis && !allowWheelchair) return false;
          return Number(a?.availability) > 0;
        });
      }
      return !/\b0\s+Boş\s+Koltuk/i.test(btn.textContent || "");
    });
    const orderedWagons = [
      ...eligibleWagons.filter(b => b.classList.contains("active") || b.getAttribute("aria-current") === "true"),
      ...eligibleWagons.filter(b => !b.classList.contains("active") && b.getAttribute("aria-current") !== "true")
    ];
    const wagonsToTry = orderedWagons.length ? orderedWagons : [null];

    const selectedSeats = [];
    let selectedWagon = "";

    for (const wagonBtn of wagonsToTry) {
      if (selectedSeats.length >= neededSeats || isAllSelected()) break;
      if (wagonBtn && !wagonBtn.classList.contains("active") && wagonBtn.getAttribute("aria-current") !== "true") {
        wagonBtn.scrollIntoView({block: "center", inline: "nearest"});
        wagonBtn.click();
        await waitFor(() => wagonBtn.classList.contains("active") || wagonBtn.getAttribute("aria-current") === "true", 5000);
        await sleep(350);
        await waitFor(() => document.querySelector('div.seatMapClick[id^="wagonTooltip-"][aria-label]'), 8000);
      }

      const wagonLabel = (wagonBtn?.textContent || "").replace(/\s+/g, " ").trim().match(/^\d+\.\s*Vagon/i)?.[0] || "";
      const seatMapVm = document.querySelector("div.row.seatMapCanvas")?.__vue__;
      const seats = Array.from(document.querySelectorAll('div.seatMapClick[id^="wagonTooltip-"][aria-label]')).filter(isAvailableSeat);

      for (const seatEl of seats) {
        if (selectedSeats.length >= neededSeats || isAllSelected()) break;
        if (!isAvailableSeat(seatEl)) continue;

        const rc = seatEl.id.match(/^wagonTooltip-\d\d(\d+)-(\d+)$/);
        if (rc && seatMapVm?.seatMapMaps) {
          const vmSeat = seatMapVm.seatMapMaps[Number(rc[1])]?.[Number(rc[2])];
          if ((vmSeat?.genderRestriction === "MALE" || vmSeat?.genderRestriction === "FEMALE") && vmSeat.genderRestriction !== gender) continue;
        }

        seatEl.scrollIntoView({block: "center", inline: "center"});
        const prevAlloc = getSeatSalesVm()?.allocationId || "";
        seatEl.click();

        const outcome = await waitFor(() => {
          if (isSeatSelected(seatEl) || isAllSelected()) return {kind: "selected"};
          const popover = document.querySelector(".popover.wagonGenderPopover");
          if (popover && isVisible(popover)) return {kind: "popover", popover};
          const modalOk = Array.from(document.querySelectorAll(".modal.show button, .modal-footer button"))
            .find(b => isVisible(b) && !b.disabled && /Evet|Tamam|Onay|Devam/i.test(b.textContent || ""));
          if (modalOk && allowWheelchair) return {kind: "modal", button: modalOk};
          return null;
        }, 2500, 80);

        if (!outcome) continue;

        if (outcome.kind === "modal") {
          outcome.button.click();
          const afterModal = await waitFor(() => {
            if (isSeatSelected(seatEl) || isAllSelected()) return {kind: "selected"};
            const popover = document.querySelector(".popover.wagonGenderPopover");
            if (popover && isVisible(popover)) return {kind: "popover", popover};
            return null;
          }, 3000, 80);
          if (!afterModal) continue;
          if (afterModal.kind === "selected") {
            selectedSeats.push(extractSeatNo(seatEl));
            if (!selectedWagon) selectedWagon = wagonLabel;
            continue;
          }
          outcome.popover = afterModal.popover;
        } else if (outcome.kind === "selected") {
          selectedSeats.push(extractSeatNo(seatEl));
          if (!selectedWagon) selectedWagon = wagonLabel;
          continue;
        }

        const genderBtn = findGenderBtn(outcome.popover);
        if (!genderBtn || genderBtn.disabled || genderBtn.classList.contains("disabled") || genderBtn.getAttribute("aria-disabled") === "true") {
          closePopovers();
          await sleep(150);
          continue;
        }

        genderBtn.click();
        const confirmed = await waitFor(() => {
          if (isSeatSelected(seatEl) || isAllSelected()) return true;
          const alloc = getSeatSalesVm()?.allocationId || "";
          if (alloc && alloc !== prevAlloc) return true;
          return false;
        }, 5000, 100);

        if (confirmed) {
          selectedSeats.push(extractSeatNo(seatEl));
          if (!selectedWagon) selectedWagon = wagonLabel;
        } else {
          closePopovers();
          await sleep(200);
        }
      }
    }

    if (selectedSeats.length) {
      return {
        ok: true,
        seats: selectedSeats,
        seat: selectedSeats.join(", "),
        wagon: selectedWagon,
        gender,
        train: targetTrip?.name || "",
        time: targetTrip?.time || ""
      };
    }
    return {ok: false, reason: "Koltuk haritasında seçilebilir uygun koltuk bulunamadı."};
  } catch (e) {
    return {ok: false, reason: e?.message || "Koltuk seçimi sırasında hata oluştu."};
  }
}
