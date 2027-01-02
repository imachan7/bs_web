// UI 点検ページ：場面×画面の大きさを iframe で作って並べる（ビルド不要）
const SIZES = [
  { id: "pc", name: "PC 1280×800", w: 1280, h: 800, s: 0.3 },
  { id: "pc1440", name: "PC 1440×900", w: 1440, h: 900, s: 0.25 },
  { id: "pc1024", name: "PC 1024×768", w: 1024, h: 768, s: 0.35 },
  { id: "fhd", name: "PC 1920×1080", w: 1920, h: 1080, s: 0.2 },
  { id: "mbp", name: "MBP14 1512×860", w: 1512, h: 860, s: 0.25 },
  { id: "mbpf", name: "MBP14 全画面 1512×982", w: 1512, h: 982, s: 0.25 },
  { id: "phone", name: "スマホ 375×667", w: 375, h: 667, s: 0.6 },
  { id: "se", name: "SE Safari 375×553", w: 375, h: 553, s: 0.6 },
  { id: "pro", name: "Pro Max 430×932", w: 430, h: 932, s: 0.6 },
  { id: "and", name: "Android 412×830", w: 412, h: 830, s: 0.6 },
]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const vis = (el) => el && el.offsetParent !== null

// ---- 盤面の部品（カード ID は data/cards を python3 で照合済み） ----
const GRIP = "BS01-030" // グリプ・ハンズ spirit cost3
const NEXUS = "BS01-098" // 燃えさかる戦場 nexus cost3
const LAMP = "BS12-083" // マジックランプ magic cost3
const BRAVE1 = "BS17-057" // ギョクジーグ brave
const BRAVE2 = "BS21-055" // ゴルニック・イーグル brave
const BURST = "BS01-134" // バインディングソーン magic
const FILL = ["SD06-001", "BS17-010", "BS17-019", "BS17-046"] // 効果なしのスピリット（オードラン他）
const spirits = (n, rested = 0, cores = 2) =>
  Array.from({ length: n }, (_, i) => ({ cardId: FILL[i % FILL.length], cores, isRested: i < rested }))
const base = (o = {}) => ({
  reserve: 5, hand: [GRIP, GRIP, "SD06-001", "BS17-010", "BS17-019"],
  field: { spirits: spirits(6), nexuses: [{ cardId: NEXUS, cores: 0 }] }, ...o,
})
const standby = () => ({ me: base({ field: { spirits: spirits(9, 2), nexuses: [{ cardId: NEXUS, cores: 0 }] } }), opp: base() })
// 召喚の Lv 選択：リザーブ少なめ、場にコア（ネクサスにも2個載せて場から取る確認ができるようにする。#962）
const lvBoard = () => ({ me: base({ reserve: 1, hand: [GRIP], field: { spirits: spirits(3, 0, 4), nexuses: [{ cardId: NEXUS, cores: 2 }] } }), opp: base() })
// リザーブだけで払えて、置く数を選べる（自動のとき②から始まる）
const lvResBoard = () => ({ me: base({ reserve: 6, hand: [GRIP], field: { spirits: spirits(3, 0, 4), nexuses: [] } }), opp: base() })
const lampBoard = () => ({
  me: base({ reserve: 3, hand: [LAMP], deck: [NEXUS, GRIP, GRIP, GRIP], field: { spirits: spirits(2, 0, 3), nexuses: [] } }), opp: base(),
})
// 効果で配置するとき、リザーブが残っている（②がリザーブで埋まって始まる）
const lampResBoard = () => ({
  me: base({ reserve: 6, hand: [LAMP], deck: [NEXUS, GRIP, GRIP, GRIP], field: { spirits: spirits(2, 0, 3), nexuses: [] } }), opp: base(),
})

// ---- 操作の部品 ----
const isMobile = (c) => c.w <= 768
// 表示どうしの重なりを0.1秒ごとに測り、止めたとき一番重なった瞬間の見た目を画面に残す
function watchOverlap(doc, sels) {
  const seen = new Map(); let max = 0, shot = null
  const tick = () => {
    const els = sels.flatMap((s) => [...doc.querySelectorAll(s)].filter((e) => vis(e) && Number(doc.defaultView.getComputedStyle(e).opacity) > 0.3).map((e) => [s, e, e.getBoundingClientRect()]))
    let area = 0
    for (let i = 0; i < els.length; i++) for (let k = i + 1; k < els.length; k++) {
      const [sa, ea, a] = els[i], [sb, eb, b] = els[k]
      if (sa === sb || ea.contains(eb) || eb.contains(ea)) continue
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      if (w <= 2 || h <= 2) continue
      const key = `${sa} × ${sb}`, v = Math.round(w * h); area += v
      if (v > (seen.get(key)?.v ?? 0)) seen.set(key, { v, t: `${key}：幅${Math.round(w)}×高さ${Math.round(h)}` })
    }
    // 重なりが無ければ、表示が一番多く出ている瞬間を残す
    const score = area * 100 + els.length
    if (score <= max) return
    max = score
    shot = els.map(([, e, r]) => { const z = doc.defaultView.getComputedStyle(e).zIndex, n = e.cloneNode(true); n.style.cssText += `;position:fixed;left:${r.left}px;top:${r.top}px;right:auto;bottom:auto;width:${r.width}px;height:${r.height}px;margin:0;box-sizing:border-box;transform:none;translate:none;animation:none;opacity:1;z-index:${z === "auto" ? 60 : z}`; return [e.parentElement, n] })
  }
  const id = setInterval(tick, 100)
  return { stop() { clearInterval(id); for (const [parent, n] of shot ?? []) (parent?.isConnected ? parent : doc.body).appendChild(n); if (seen.size > 0) throw new Error(`表示が重なっている：${[...seen.values()].map((x) => x.t).join("／")}`) } }
}
async function find(doc, text, sel = "button", ms = 2000) {
  const t0 = Date.now()
  for (;;) {
    const el = [...doc.querySelectorAll(sel)].find((e) => vis(e) && (e.textContent || "").includes(text))
    if (el) return el
    if (Date.now() - t0 > ms) throw new Error(`「${text}」が見つからない`)
    await sleep(150)
  }
}
async function waitSel(doc, sel, ms = 4000) {
  for (let t = 0; t < ms; t += 200) { if ([...doc.querySelectorAll(sel)].some(vis)) return; await sleep(200) }
  throw new Error(`${sel} が見つからない`)
}
async function press(doc, text, wait = 650) { (await find(doc, text)).click(); await sleep(wait) }
async function pressOpt(doc, text, wait = 650) { try { await press(doc, text, wait); return true } catch { return false } }
// カードから選ぶ欄（CARD_PICK.md）で、名前に text を含むカードを押す。confirm なら続けて「決定」で送る
async function pickCard(doc, text, confirm = true, wait = 650) {
  ;(await find(doc, text, "#choice-options .card-pick-card")).click(); await sleep(200)
  if (confirm) await clickSel(doc, "#choice-options [data-pick-confirm]:not(:disabled)", wait)
}
// 出ている選択を、断らずに1つ進める（カードから選ぶ欄なら、選べる1枚目を決定する）
async function acceptChoice(doc) {
  const card = [...doc.querySelectorAll("#choice-options .card-pick-card:not(.is-off)")].find(vis)
  if (card) { card.click(); await sleep(200) }
  const b = card
    ? doc.querySelector("#choice-options [data-pick-confirm]:not(:disabled)")
    : [...doc.querySelectorAll("#choice-options button")].find((e) => vis(e) && !/しない|選ばない|使わない/.test(e.textContent || ""))
  if (!b) return false
  b.click(); await sleep(700)
  return true
}
// 支払うコアの場所を選ぶ欄が出ていれば、リザーブから必要な数だけ払って確定する
async function paySpreadFromReserve(doc) {
  // 1個だけのときは欄が出ず、光っているリザーブをそのまま押す
  if (!doc.querySelector("#choice-options .core-spread")) {
    const reserve = doc.querySelector("#mat-reserve-self .targetable, #mat-reserve-self.targetable")
    reserve?.click(); await sleep(700)
    return reserve !== null
  }
  for (let i = 0; i < 12; i++) {
    const ok = [...doc.querySelectorAll("#choice-options .core-spread .pay-nav button")].find((e) => (e.textContent || "").startsWith("確定する"))
    if (ok && !ok.disabled) { ok.click(); await sleep(700); return true }
    const plus = [...doc.querySelectorAll('#choice-options [data-spread-step][data-delta="1"]:not(:disabled)')].at(-1)
    ;(plus ?? doc.querySelector("#choice-options .spread-toggle"))?.click()
    await sleep(200)
  }
  throw new Error("支払うコアを選べない")
}
async function clickSel(doc, sel, wait = 650) {
  const el = [...doc.querySelectorAll(sel)].find(vis)
  if (!el) throw new Error(`${sel} が見つからない`)
  el.click(); await sleep(wait)
}
// 手札のカードを選んで使う。スマホは欄のボタン（label）、PC はカードを押すだけ（マジックは PC でも確認欄の「使う」を押す）
async function play(c, cardId, label) {
  await clickSel(c.A, `#hand .card[data-card-id="${cardId}"]`)
  if (label === "使用") {
    await pressOpt(c.A, "使う")
  } else if (isMobile(c)) {
    await press(c.A, label)
  }
}
// マジックランプ → メイン効果 → （開いた状態）
async function lampToOpen(c) {
  await clickSel(c.A, `#hand .card[data-card-id="${LAMP}"]`)
  await press(c.A, "メイン効果を使う")
  await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
}
// 効果による配置も、手札からと同じ支払いの画面（②置くコア）で開く
async function lampToPay(c) {
  await lampToOpen(c)
  await pickCard(c.A, "燃えさかる戦場")
  await waitSel(c.A, "#choice-options .pay-sheet")
}

// 魔界元帥ヴァルヴロッソの煌臨時：トラッシュの「魔界」を煌臨元に加える（49a〜49c。元の場面は originPickTrash）
const trashPickBoard = (trashCards) => ({
  me: base({ reserve: 6, soulCore: "reserve", hand: ["BS41-023"], trashCards, field: { spirits: [{ cardId: "BS41-018", cores: 3 }, { cardId: "BS41-022", cores: 3 }, { cardId: FILL[0], cores: 2 }], nexuses: [] } }),
  opp: base(),
})
async function trashPickRun(c) {
  await SCENES.find((s) => s.id === "originPickTrash").run(c)
  await waitSel(c.A, "#choice-options .card-pick-card")
}

// #1717 の表示確認用盤面（除外・デッキ表向き・六天）
const excludedBoard = () => ({
      me: base({
        soulCore: "life",
        trashCards: [GRIP],
        excludedCards: [GRIP, LAMP, "SD06-001"],
        deck: [GRIP, LAMP, NEXUS, GRIP, LAMP, NEXUS, GRIP, LAMP, NEXUS, GRIP],
        deckFaceUp: [0, 2],
        field: { spirits: [{ cardId: "BS36-X02", cores: 2 }, { cardId: "SD32-X02", cores: 2 }, { cardId: "BS35-005", cores: 1 }], nexuses: [] },
      }),
      opp: base({
        soulCore: "reserve",
        excludedCards: [LAMP, GRIP],
        field: { spirits: [{ cardId: "BS35-005", cores: 1 }, ...spirits(2)], nexuses: [] },
      }),
    })

// PC で場のカードの席・重なり・大きさ変化・列の位置・見切れ・光らせ方を検査する（CARD_UI.md §3・§4）
async function checkCardSeats(c, zones = "#my-spirits") {
  if (isMobile(c)) return
  const doc = c.A
  const win = doc.defaultView
  const zoneList = Array.isArray(zones) ? zones : [zones]

  // 選べる相手の光らせ方が .targetable だけ（CARD_UI.md §3.1・§5）
  const legacyHighlights = [...doc.querySelectorAll(".brave-dest, .awaken-target, .directed-attacker")]
  if (legacyHighlights.length > 0) {
    throw new Error(`checkCardSeats: 廃止した強調クラスが残っている: ${legacyHighlights.map((e) => e.className).join(", ")}`)
  }
  const legacyBadges = [...doc.querySelectorAll(".step-active-badge, .unexhaustable-badge, .cant-attack-badge, .as-spirit-badge")]
  if (legacyBadges.length > 0) {
    throw new Error(`checkCardSeats: 廃止した状態バッジが残っている: ${legacyBadges.map((e) => e.className).join(", ")}`)
  }

  const ovPx = (a, b) => {
    const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
    const h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
    return w > 1.5 && h > 1.5 ? { w: Math.round(w), h: Math.round(h) } : null
  }
  const isShown = (el) => {
    if (!el) return false
    const cs = win.getComputedStyle(el)
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }

  const errors = []
  let checkedCards = 0
  let checkedBtns = 0
  let checkedBadges = 0

  for (const zone of zoneList) {
    const zoneEl = doc.querySelector(zone)
    if (!zoneEl) continue
    const cards = [...zoneEl.querySelectorAll(".card")]
    if (cards.length === 0) continue

    // コア操作の列（右）とブレイヴの操作の列（左）は、合体の仕方・枚数で場所を変えない（CARD_UI.md §3 の1）
    const gaps = { core: new Set(), brave: new Set() }
    for (const card of zoneEl.querySelectorAll(".card:not(.rested)")) {
      const cr = card.getBoundingClientRect()
      const slot = card.parentElement?.classList.contains("nexus-slot") ? card.parentElement : card
      const core = slot.querySelector(":scope > .core-buttons")
      const ops = card.querySelector(":scope > .brave-ops")
      if (core) gaps.core.add(Math.round(core.getBoundingClientRect().left - cr.right))
      if (ops) gaps.brave.add(Math.round(cr.left - ops.getBoundingClientRect().right))
    }
    for (const [k, v] of Object.entries(gaps)) {
      if (v.size > 0 && Math.max(...v) - Math.min(...v) > 1) {
        errors.push(`${zone}: ${k === "core" ? "コア操作" : "ブレイヴの操作"}の列の場所がカードで違う: ${[...v].join("px, ")}px`)
      }
    }

    const isScrollX = zoneEl.dataset.pcScroll === "x"
    const origScrollLeft = zoneEl.scrollLeft

    for (let ci = 0; ci < cards.length; ci++) {
      const card = cards[ci]
      const host = card.parentElement?.classList.contains("nexus-slot") ? card.parentElement : card
      const label = `${zone}/${card.dataset.cardId || card.className}(${card.classList.contains("heavy-rested") ? "重疲労" : card.classList.contains("rested") ? "疲労" : "立ち"})`
      checkedCards++

      // 横スクロール欄では、先頭・末尾のカードは端まで、中間は中央へ寄せて見切れを測る
      if (isScrollX) {
        if (ci === 0) zoneEl.scrollLeft = 0
        else if (ci === cards.length - 1) zoneEl.scrollLeft = zoneEl.scrollWidth
        else zoneEl.scrollLeft = Math.max(0, card.offsetLeft - (zoneEl.clientWidth - card.offsetWidth) / 2)
        await new Promise((r) => win.requestAnimationFrame(r))
      }

      // 席の外にボタンが無いこと（カード内ボタンは .core-buttons / .brave-ops / .card-actions / .soul-pay-badge のみ）
      for (const b of host.querySelectorAll("button")) {
        if (!b.closest(".core-buttons, .brave-ops, .card-actions, .soul-pay-badge")) {
          errors.push(`${label}: 席の外にボタンがある (${b.className || b.textContent?.trim()})`)
        }
      }
      // 状態の札は最大3個（2つ＋「+N」）まで
      const stateItems = [...card.querySelectorAll(":scope > .state-badges > .state-badge")]
      if (stateItems.length > 3) {
        errors.push(`${label}: 状態の札が3個を超えている (${stateItems.length}個)`)
      }

      const cardBefore = card.getBoundingClientRect()
      const bravesBefore = [...card.querySelectorAll(".brave-combined")].map((b) => {
        const r = b.getBoundingClientRect()
        return { el: b, x: r.left, y: r.top, w: r.width, h: r.height }
      })
      host.classList.add("gallery-hover")
      await new Promise((r) => win.requestAnimationFrame(() => win.requestAnimationFrame(r)))

      const cardAfter = card.getBoundingClientRect()
      if (
        Math.abs(cardAfter.left - cardBefore.left) > 1.5 ||
        Math.abs(cardAfter.top - cardBefore.top) > 1.5 ||
        Math.abs(cardAfter.width - cardBefore.width) > 1.5 ||
        Math.abs(cardAfter.height - cardBefore.height) > 1.5
      ) {
        errors.push(`${label}: 載せる前後でカード位置/大きさが変化`)
      }
      for (const b of bravesBefore) {
        const r = b.el.getBoundingClientRect()
        if (Math.abs(r.left - b.x) > 1.5 || Math.abs(r.top - b.y) > 1.5 || Math.abs(r.width - b.w) > 1.5 || Math.abs(r.height - b.h) > 1.5) {
          errors.push(`${label}: 載せる前後でブレイヴ枠が変化 ${Math.round(b.w)}x${Math.round(b.h)} -> ${Math.round(r.width)}x${Math.round(r.height)}`)
        }
      }

      const btnEls = [...host.querySelectorAll(".core-buttons button, .brave-ops button, .card-actions button")].filter(isShown)
      const badgeEls = stateItems.filter(isShown)
      checkedBtns += btnEls.length
      checkedBadges += badgeEls.length

      const items = btnEls.map((el) => ({
        name: el.dataset.core ? `core:${el.dataset.core}` : el.textContent?.trim() || el.className,
        el,
        r: el.getBoundingClientRect(),
      }))
      const badges = badgeEls.map((el) => ({
        name: `札:${el.textContent?.trim()}`,
        el,
        r: el.getBoundingClientRect(),
      }))
      const obstacles = [".stat-lv", ".stat-bp", ".cores", ".cost-badge", ".symbols", ".soul-core-badge"]
        .map((sel) => card.querySelector(sel))
        .filter(isShown)
        .map((el) => ({ name: el.className.split(" ")[0], r: el.getBoundingClientRect() }))

      const zoneRect = zoneEl.getBoundingClientRect()
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const ov = ovPx(items[i].r, items[j].r)
          if (ov) errors.push(`${label}: ボタン重なり ${items[i].name} × ${items[j].name} (${ov.w}x${ov.h}px)`)
        }
        for (const ob of obstacles) {
          const ov = ovPx(items[i].r, ob.r)
          if (ov) errors.push(`${label}: ボタン×${ob.name}重なり ${items[i].name} (${ov.w}x${ov.h}px)`)
        }
        if (items[i].r.left < -2 || items[i].r.right > win.innerWidth + 2 || items[i].r.top < -2 || items[i].r.bottom > win.innerHeight + 2) {
          errors.push(`${label}: ボタン画面外 ${items[i].name} [${Math.round(items[i].r.left)},${Math.round(items[i].r.top)}..${Math.round(items[i].r.right)},${Math.round(items[i].r.bottom)}]`)
        }
        if (isScrollX && (items[i].r.left < zoneRect.left - 2 || items[i].r.right > zoneRect.right + 2)) {
          errors.push(`${label}: 横スクロール欄の端でボタン切れ ${items[i].name} (zone ${Math.round(zoneRect.left)}..${Math.round(zoneRect.right)}, btn ${Math.round(items[i].r.left)}..${Math.round(items[i].r.right)})`)
        }
      }
      for (const bd of badges) {
        for (const ob of obstacles) {
          const ov = ovPx(bd.r, ob.r)
          if (ov) errors.push(`${label}: 札×${ob.name}重なり ${bd.name} (${ov.w}x${ov.h}px)`)
        }
        if (bd.r.left < -2 || bd.r.right > win.innerWidth + 2 || bd.r.top < -2 || bd.r.bottom > win.innerHeight + 2) {
          errors.push(`${label}: 札画面外 ${bd.name}`)
        }
        if (isScrollX && (bd.r.left < zoneRect.left - 2 || bd.r.right > zoneRect.right + 2)) {
          errors.push(`${label}: 横スクロール欄の端で札切れ ${bd.name}`)
        }
      }
      // 横スクロール欄でブレイヴの絵が上下の縁で切れないこと
      if (isScrollX) {
        for (const br of card.querySelectorAll(".brave-combined")) {
          if (!isShown(br)) continue
          const brRect = br.getBoundingClientRect()
          if (zone !== "#opp-spirits" && brRect.top < zoneRect.top - 1) {
            errors.push(`${label}: 横スクロール欄の上端でブレイヴ絵切れ (zoneTop=${Math.round(zoneRect.top)}, braveTop=${Math.round(brRect.top)})`)
          }
          if (zone === "#opp-spirits" && brRect.bottom > zoneRect.bottom + 1) {
            errors.push(`${label}: 横スクロール欄の下端でブレイヴ絵切れ (zoneBottom=${Math.round(zoneRect.bottom)}, braveBottom=${Math.round(brRect.bottom)})`)
          }
        }
      }
      // ブレイヴ2枚以上の操作の列は「分離」どうし・「交換」どうし・「合体」どうしが縦にそろう
      const multiOps = card.querySelector(":scope > .brave-ops.brave-ops-multi")
      if (multiOps && isShown(multiOps)) {
        const cols = { detach: [], exchange: [], combine: [] }
        for (const b of multiOps.querySelectorAll(".brave-op-row button")) {
          if (!isShown(b)) continue
          const r = b.getBoundingClientRect()
          if (b.dataset.detach) cols.detach.push(r)
          else if (b.dataset.exchange || b.dataset.exchangeSide) cols.exchange.push(r)
          else if (b.dataset.combine) cols.combine.push(r)
        }
        for (const [k, rects] of Object.entries(cols)) {
          if (rects.length < 2) continue
          const lefts = rects.map((r) => r.left)
          const rights = rects.map((r) => r.right)
          if (Math.max(...lefts) - Math.min(...lefts) > 1.5 || Math.max(...rights) - Math.min(...rights) > 1.5) {
            errors.push(`${label}: ブレイヴ操作の「${k}」列が縦にそろっていない (left=${lefts.map((v) => Math.round(v)).join(",")})`)
          }
        }
        const order = [cols.detach, cols.exchange, cols.combine].filter((a) => a.length > 0)
        for (let oi = 0; oi + 1 < order.length; oi++) {
          const maxRight = Math.max(...order[oi].map((r) => r.right))
          const minLeft = Math.min(...order[oi + 1].map((r) => r.left))
          if (maxRight > minLeft + 1) {
            errors.push(`${label}: ブレイヴ操作の列順が崩れている (right=${Math.round(maxRight)} > nextLeft=${Math.round(minLeft)})`)
          }
        }
      }
      host.classList.remove("gallery-hover")
    }
    if (isScrollX) zoneEl.scrollLeft = origScrollLeft
  }

  c.notes.push(`cardSeats(${checkedCards}体/btn${checkedBtns}/札${checkedBadges}): ${errors.length === 0 ? "OK" : errors.join(" / ")}`)
  if (errors.length > 0) throw new Error(errors.join(" / "))
}

// ---- 場面（turn: 誰の番か／phase／ me・opp の盤面／ run: 操作。A=見る側、B=相手役） ----
// 《転醒》の選択が出るまで待つ。「どれから解決しますか」が先に出たら、《転醒》の行を選ぶ
async function reachRebirth(doc) {
  for (let i = 0; i < 60; i++) {
    if (doc.querySelector("#choice-options .card-pick.is-rebirth .card-pick-card")) return
    const row = [...doc.querySelectorAll("#choice-options button")].find((b) => b.textContent.includes("転醒") && /カウント\d+以下/.test(b.textContent))
    if (row) row.click()
    await sleep(150)
  }
  throw new Error("《転醒》の選択が出ない")
}

// 流したまま見張る：裏返る前から終わりまで、カードがどこにも無い瞬間が無いこと（2027-01-02 ユーザー指摘「何もないところから出ている」）
async function watchFlip(c, doc) {
  const t0 = performance.now()
  let overWait = 0, overLand = 0, panel = 0, gone = 0, waited = 0, flipped = 0, last = t0, prev = "", line = ""
  while (performance.now() - t0 < 8000 && !(flipped > 0 && !doc.querySelector(".pc-vfx-rebirth-move") && !doc.documentElement.classList.contains("vfx-flipping"))) {
    await new Promise((r) => setTimeout(r, 16))
    const now = performance.now(), dt = now - last
    last = now
    const still = doc.querySelector(".pc-vfx-rebirth-still"), move = doc.querySelector(".pc-vfx-rebirth-move"), hidden = doc.querySelector(".card.vfx-rebirth-hidden")
    const st = `${still ? "待" : ""}${move ? "回" : ""}${hidden ? "隠" : ""}${doc.documentElement.classList.contains("vfx-flipping") ? "欄" : ""}` || "-"
    if (st !== prev) { line += ` ${Math.round(now - t0)}:${st}`; prev = st }
    if (doc.documentElement.classList.contains("vfx-flipping")) panel += dt
    // ほかのカードとの重なり：待つ間の絵と、着いたとき（終わる直前）の絵で測る
    const faceRect = (el) => { const r = el && (el.querySelector(".pc-vfx-rebirth-card") ?? el).getBoundingClientRect(); return r && r.width > 0 ? r : null }
    const over = (r) => r === null ? 0 : Math.max(0, ...[...doc.querySelectorAll(".spirit-zone .card, .nexus-zone .card, #my-nexuses .card, #opp-nexuses .card")].filter((k) => !k.classList.contains("vfx-rebirth-hidden") && k.dataset.instanceId !== (move && move.dataset.flipInstanceId)).map((k) => {
      const q = k.getBoundingClientRect()
      return Math.min(Math.min(r.right, q.right) - Math.max(r.left, q.left), Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top))
    }))
    if (still) overWait = Math.max(overWait, over(faceRect(still)))
    if (move) overLand = over(faceRect(move))
    if (still) waited += dt
    if (move) flipped += dt
    if (hidden && !still && !move && flipped === 0) gone += dt // 裏返った後に消滅するときは、見えなくなるのが正しい
  }
  if (flipped === 0) throw new Error("裏返る演出が出なかった")
  if (gone > 60) throw new Error(`カードが見えない時間が ${Math.round(gone)}ms ある（${line}）`)
  if (doc.documentElement.classList.contains("vfx-flipping")) throw new Error(`終わった後も選択の欄が隠れたまま（${line}）`)
  if (/欄/.test(line) && panel > 2600) throw new Error(`選択の欄が ${Math.round(panel)}ms 隠れた`)
  if (overWait > 4 || overLand > 4) throw new Error(`隣のカードにかぶる：待つ間 ${Math.round(overWait)}px・着いたとき ${Math.round(overLand)}px`)
  c.notes.push(`かぶり：待つ間 ${Math.round(overWait)}px・着いたとき ${Math.round(overLand)}px・待つ間の絵 ${Math.round(waited)}ms・裏返り ${Math.round(flipped)}ms・見えない時間 ${Math.round(gone)}ms・欄を隠した時間 ${Math.round(panel)}ms`)
}

// 《転醒》の選択を決定する。候補が1つのときは初めから選ばれているので、押すと外れてしまう
async function confirmRebirth(doc) {
  const btn = () => [...doc.querySelectorAll("#choice-options button")].find((b) => b.textContent.trim() === "決定")
  if (!btn()) throw new Error("《転醒》の「決定」が無い")
  if (btn().disabled) await clickSel(doc, "#choice-options .card-pick.is-rebirth .card-pick-card")
  btn().click()
}

const SCENES = [
  { id: "idle", name: "1 待機", board: standby, run: async () => {} },
  { id: "hand", name: "2 手札を押した", board: standby, run: async (c) => clickSel(c.A, "#hand .card") },
  { id: "many", name: "2d 場にいっぱい（スピリット15・ネクサス3・バースト）", board: () => {
    const side = () => base({ burst: "BS14-092", field: { spirits: spirits(15, 3), nexuses: [{ cardId: NEXUS, cores: 1 }, { cardId: NEXUS, cores: 0 }, { cardId: NEXUS, cores: 2 }] } })
    return { me: side(), opp: side() }
  }, run: async () => {} },
  { id: "burstHand", name: "2c コストが足りないバーストのマジック（セットはできる）", board: () => ({ me: base({ reserve: 0, hand: ["BS14-092", GRIP], field: { spirits: [], nexuses: [] } }), opp: base() }), run: async () => {} }, // 烈光閃刃（バーストを持つマジック・コスト4）
  { id: "fieldReq", name: "2e 場のコアも使えば出せる手札（＋バーストのマジック）", board: () => ({ me: base({ reserve: 1, hand: [GRIP, "BS14-092"], field: { spirits: spirits(3, 0, 4), nexuses: [] } }), opp: base() }), run: async () => {} },
  { id: "short", name: "2b コアが足りない手札を押した", board: () => ({ me: base({ reserve: 1, hand: [GRIP], field: { spirits: [], nexuses: [] } }), opp: base() }), run: async (c) => clickSel(c.A, "#hand .card") },
  { id: "spirit", name: "3 場のスピリットを押した", board: standby, run: async (c) => clickSel(c.A, "#my-spirits .card") },
  // 召喚の支払いは「①コスト → ②置くコア」の2段の画面（ui/payStages.ts）。リザーブが足りないので画面が開く
  { id: "lv", name: "4 召喚の支払い①（コスト）", board: lvBoard, run: async (c) => { await play(c, GRIP, "召喚"); await waitSel(c.A, "#choice-options .pay-sheet") } },
  { id: "lvres", name: "4b リザーブで足りる召喚（②から・置く数は取った数）", board: lvResBoard, run: async (c) => { await play(c, GRIP, "召喚"); await waitSel(c.A, "#choice-options .pay-sheet"); await press(c.A, "＋") } },
  // 2段の支払いシート：リザーブ1個＋場から1個でコストを払い、「次へ」で②（置くコア）へ進む
  { id: "pay", name: "5 召喚の支払い②（リザーブ＋場から→次へ）", board: lvBoard, run: async (c) => { await play(c, GRIP, "召喚"); if (!isMobile(c)) await pressOpt(c.A, "＋"); c.A.querySelector("#my-spirits .card").click(); await sleep(300); await press(c.A, "次へ") } },
  { id: "lampStep", name: "6 効果配置の支払い（②置くコア）", board: lampBoard, run: lampToPay },
  { id: "lampPay", name: "7 6 で場から2個取った（置く数が増える）", board: lampBoard, run: async (c) => { await lampToPay(c); for (let i = 0; i < 2; i++) { c.A.querySelector("#my-spirits .card").click(); await sleep(300) } } },
  { id: "lampRes", name: "7b 効果配置でリザーブが残っている（＋で置く数が増える）", board: lampResBoard, run: async (c) => { await lampToPay(c); await press(c.A, "＋", 500) } },
  { id: "lampOpen", name: "8 自分のカードをオープン中", board: lampBoard, run: lampToOpen },
  {
    id: "orderOpen", name: "8b オープンしたカードを戻す順番選択（セカンドサイト）",
    board: () => ({ me: base({ reserve: 6, hand: ["BS06-107", GRIP], deck: ["BS01-030", "SD06-001", "BS17-010", "BS17-019", GRIP, GRIP], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS06-107"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
      await waitSel(c.A, "#choice-options .card-pick-card")
      await sleep(1200)
    },
  },
  {
    id: "orderOpenPicked", name: "8c 戻す順番選択で2枚に順番を振った状態",
    board: () => ({ me: base({ reserve: 6, hand: ["BS06-107", GRIP], deck: ["BS01-030", "SD06-001", "BS17-010", "BS17-019", GRIP, GRIP], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS06-107"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
      await waitSel(c.A, "#choice-options .card-pick-card")
      for (let i = 0; i < 2; i++) await clickSel(c.A, "#choice-options .card-pick-card:not(.is-picked)", 400)
    },
  },
  {
    id: "creationStone", name: "58a 創界石ネクサス：たまったコア（自分2個と3個・相手1個）",
    board: () => ({
      me: base({ reserve: 4, hand: [GRIP], field: { spirits: spirits(2), nexuses: [{ cardId: NEXUS, cores: 0 }], creationStones: [{ cardId: "BS54-TX03", cores: 2 }, { cardId: "BS54-TX03", cores: 3 }] } }),
      opp: base({ field: { spirits: spirits(2), nexuses: [], creationStones: [{ cardId: "BS54-TX03", cores: 1 }] } }),
    }),
    run: async (c) => { await sleep(500) },
  },
  {
    id: "nexusShade", name: "58b ネクサスの文字の下の暗い面が六角形からはみ出さない（普通・疲労・重疲労・創界神）",
    board: () => {
      const side = () => base({ reserve: 4, field: { spirits: spirits(2), nexuses: [{ cardId: NEXUS, cores: 1 }, { cardId: NEXUS, cores: 0, isRested: true }, { cardId: NEXUS, cores: 0, heavyRested: true }], grandwalkers: [{ cardId: "SD48-X03", cores: 3 }] } })
      return { me: side(), opp: side() }
    },
    run: async (c) => { await sleep(500) },
  },
  {
    id: "orderOpenFolded", name: "8c2 選ぶ画面をたたんで盤面を見る（選んだ順番は残る）",
    board: () => ({ me: base({ reserve: 6, hand: ["BS06-107", GRIP], deck: ["BS01-030", "SD06-001", "BS17-010", "BS17-019", GRIP, GRIP], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS06-107"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
      await waitSel(c.A, "#choice-options .card-pick-card")
      for (let i = 0; i < 2; i++) await clickSel(c.A, "#choice-options .card-pick-card:not(.is-picked)", 400)
      if (c.A.defaultView.innerWidth >= 1100) await clickSel(c.A, "#choice-options [data-pick-peek]", 400)
    },
  },
  {
    id: "orderConfirm", name: "8d 戻す順番を全部振って決定した後",
    board: () => ({ me: base({ reserve: 6, hand: ["BS06-107", GRIP], deck: ["BS01-030", "SD06-001", "BS17-010", "BS17-019", GRIP, GRIP], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS06-107"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
      await waitSel(c.A, "#choice-options .card-pick-card")
      for (let i = 0; i < 3; i++) await clickSel(c.A, "#choice-options .card-pick-card:not(.is-picked)", 400)
      await press(c.A, "決定（3/3）", 2000)
      if (c.A.querySelector(".card-pick")) throw new Error("順番を送ったあとも欄が残っている")
    },
  },
  {
    // BS34-079 源氏八極無双陣（源氏8体で相手のスピリット/ネクサス/バーストすべてを好きな順番でデッキの下へ）。
    // 伏せた相手バーストは裏面＋「バースト」名のボタンで出る（中身は渡らない。#1784差し戻し）
    id: "orderBurst", name: "8e 伏せた相手バーストを含む順番選択（源氏八極無双陣）",
    board: () => ({
      me: base({ reserve: 10, hand: ["BS34-079", GRIP], field: { spirits: ["BS31-041", "BS31-044", "BS32-032", "BS32-035", "BS33-038", "BS33-040", "BS34-031", "BS34-039"].map((cardId) => ({ cardId, cores: 1 })), nexuses: [] } }),
      opp: base({ burst: BURST, field: { spirits: spirits(2), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      await play(c, "BS34-079", "使用")
      for (const t of ["フラッシュ", "フラッシュ効果を使う", "この支払いで確定"]) await pressOpt(c.A, t)
      await waitSel(c.A, "#choice-options button[data-order-key]")
      await sleep(1200)
    },
  },
  {
    id: "oppOpen", name: "9 相手のカードをオープン中", turn: "opp",
    board: () => ({ me: base(), opp: base({ reserve: 3, hand: [LAMP], deck: [NEXUS, GRIP, GRIP, GRIP], field: { spirits: spirits(2, 0, 3), nexuses: [] } }) }),
    run: async (c) => { // B が打つ。B はスマホ幅なので手札を押して欄のボタン
      await clickSel(c.B, `#hand .card[data-card-id="${LAMP}"]`)
      await press(c.B, "メイン効果を使う"); await pressOpt(c.B, "この支払いで確定")
      await pickCard(c.B, "燃えさかる戦場")
      await pressOpt(c.B, "決定"); await pressOpt(c.B, "この支払いで確定"); await sleep(800)
    },
  },
  {
    id: "oppPendingChoice", name: "9c 相手の選択待ち（召喚時効果の対象選択中）", turn: "opp",
    board: () => ({ me: base(), opp: base({ burst: BURST, hand: ["BS16-001", GRIP] }) }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS16-001"]')
      await press(c.B, "召喚")
      await pressOpt(c.B, "召喚")
      await waitSel(c.B, "#opp-spirits .card.targetable")
      await waitSel(c.A, "#targeting-info .choice-ctx-badge.is-opp")
    },
  },
  // 相手がマジックを使ってすぐアタックステップへ進む（AI のように速い）。マジックの通知は、場面が進んだら 1.5 秒で閉じる（8秒残らない）
  {
    id: "oppMagicThenAttack", name: "9b 相手のマジックのあとすぐアタックステップへ", turn: "opp",
    board: () => ({ me: base(), opp: base({ hand: ["BS04-111", GRIP] }) }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS04-111"]')
      await press(c.B, "メイン効果を使う")
      await pressOpt(c.B, "この支払いで確定")
      await sleep(300)
      await press(c.B, "アタックステップへ")
    },
  },
  // 【烈神速】のコアの配分（ui/coreAllocSheet.ts。#740）。相手のアタック中に手札のセイリュービを押す。
  // たたんだまま場のスピリットへ2個置く（10b）／広げて、その1個を戻しリザーブへ2個（10c）
  {
    id: "resshinsoku", name: "10b 【烈神速】のコアの配分（たたんだまま場へ）", turn: "opp", phase: "attack",
    board: () => ({ me: base({ hand: ["BS16-X03", GRIP], trashCores: 7 }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await play(c, "BS16-X03", "召喚")
      await waitSel(c.A, "#choice-options .core-alloc")
      for (let i = 0; i < 2; i++) await clickSel(c.A, "#my-spirits .card.targetable", 400)
      if (!isMobile(c)) return
      const card = c.A.querySelector("#my-spirits .card")
      assertCoreDeltaVisible(c.A, card, card?.querySelector(".cores .spread-core-delta"), "→4", "烈神速スピリット")
    },
  },
  {
    id: "resshinsokuRest", name: "10d 【烈神速】の配分を途中で決めると、残りはリザーブへ", turn: "opp", phase: "attack",
    board: () => ({ me: base({ hand: ["BS16-X03", GRIP], trashCores: 7 }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await play(c, "BS16-X03", "召喚")
      await waitSel(c.A, "#choice-options .core-alloc")
      for (let i = 0; i < 2; i++) await clickSel(c.A, "#my-spirits .card.targetable", 400)
      await press(c.A, "この配分で置く")
      if (c.A.querySelector("#choice-options .core-alloc")) throw new Error("配分を決定できていない")
    },
  },
  {
    id: "resshinsokuOpen", name: "10c 【烈神速】のコアの配分（広げて直す）", turn: "opp", phase: "attack",
    board: () => ({ me: base({ hand: ["BS16-X03", GRIP], trashCores: 7 }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await play(c, "BS16-X03", "召喚")
      await waitSel(c.A, "#choice-options .core-alloc")
      for (let i = 0; i < 2; i++) await clickSel(c.A, "#my-spirits .card.targetable", 400)
      // PC は最初から広げて出す（renderer.ts）ので、たたむ／広げるのボタンは見えない。見えているときだけ押す
      if ([...c.A.querySelectorAll("#choice-options [data-alloc-toggle]")].some(vis)) await clickSel(c.A, "#choice-options [data-alloc-toggle]", 400)
      // PC は置き先ごとの −／＋ が場のカードの上に出る（欄の中の行は出ない）ので、欄に限らず押せる − を探す
      const minus = [...c.A.querySelectorAll('[data-alloc]:not([data-alloc="reserve"])[data-delta="-1"]')].find((e) => vis(e) && !e.disabled)
      if (!minus) throw new Error("置いたコアを戻す − が見つからない")
      minus.click(); await sleep(300)
      for (let i = 0; i < 2; i++) await clickSel(c.A, '#choice-options [data-alloc="reserve"][data-delta="1"]', 300)
    },
  },
  // コアの下限（#743）：相手のアタックで天守閣Lv2が誘発し、オープンした殻虫を召喚する支払い。リザーブ0で、緑のスピリット（コア1）は下限で取れず光らない。赤のスピリットとネクサスだけ光る
  {
    id: "coreFloor", name: "10d コアの下限（天守閣）で取れないスピリットは光らない", turn: "opp", phase: "attack",
    board: () => ({
      me: base({ reserve: 0, deck: Array.from({ length: 10 }, () => "BS01-050"), field: { spirits: [...Array.from({ length: 3 }, () => ({ cardId: "BS01-060", cores: 1 })), { cardId: "BS01-002", cores: 2 }], nexuses: [{ cardId: "BS12-065", cores: 3 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      for (let i = 0; i < 6 && !c.A.querySelector("#choice-options .pay-sheet"); i++) {
        if (!(await acceptChoice(c.A))) break
      }
      await waitSel(c.A, "#choice-options .pay-sheet")
    },
  },
  {
    id: "notice", name: "10 効果の通知（召喚直後）",
    board: () => ({ me: base({ reserve: 6, hand: [GRIP] }), opp: base() }),
    run: async (c) => {
      await play(c, GRIP, "召喚")
      await pressOpt(c.A, "コア", 400) // 「コアN個で召喚（Lv…）」が出たとき
      await pressOpt(c.A, "この支払いで確定", 300)
    },
  },
  // 任意の効果の断るボタンの文言（2026-11-28）：天守閣Lv2の「発動しますか」→「発動しない」、オープンしたカードを選ぶ→「召喚しない」
  {
    id: "declineLabels", name: "11d 任意の効果の断るボタン（天守閣）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({ reserve: 5, deck: Array.from({ length: 10 }, () => "BS01-050"), field: { spirits: spirits(3), nexuses: [{ cardId: "BS12-065", cores: 3 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await find(c.A, "発動しない")
    },
  },
  {
    id: "oppAtk", name: "11 相手のアタック", turn: "opp", phase: "attack",
    board: () => ({ me: base(), opp: base() }),
    run: async (c) => { // アタックステップでは、アタックできるスピリットは .clickable で、押すとそのままアタックする（ボタンは出ない）
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await find(c.A, "パス")
    },
  },
  // 相手のスピリットを対象に選ぶ（バインディングソーンのフラッシュ効果をメインで使う）。中央の帯の効果の通知は、相手の場に重ならないよう下へ伸びる
  {
    id: "target", name: "12 相手のスピリットを対象に選ぶ（効果の通知あり）",
    board: () => ({ me: base({ hand: [BURST, GRIP] }), opp: base() }),
    run: async (c) => {
      await play(c, BURST, "使用")
      for (const t of ["フラッシュ", "この支払いで確定"]) await pressOpt(c.A, t)
      await waitSel(c.A, "#opp-spirits .card.targetable")
    },
  },
  // 召喚時効果で相手のスピリットを選ぶ（ノデッポ：バーストをセットしていれば BP3000 以下の相手のスピリット1体を破壊）。効果の通知と案内の両方が帯に出る
  {
    id: "target2", name: "12b 召喚時効果で相手のスピリットを選ぶ（効果の通知＋案内）",
    board: () => ({ me: base({ burst: BURST, hand: ["BS16-001", GRIP] }), opp: base() }),
    run: async (c) => {
      await play(c, "BS16-001", "召喚")
      await pressOpt(c.A, "召喚")
      await waitSel(c.A, "#opp-spirits .card.targetable")
    },
  },
  // 試作：対象選択中に相手ネクサスをタップ（スマホのタップで合成される mouseover まで再現）
  {
    id: "targetDetailTap", name: "12c 対象選択中に相手ネクサスをタップ",
    board: () => ({ me: base({ burst: BURST, hand: ["BS16-001", GRIP] }), opp: base({ field: { spirits: [{ cardId: "BS02-010", cores: 1 }, ...spirits(5)], nexuses: [{ cardId: NEXUS, cores: 0 }] } }) }),
    run: async (c) => {
      await play(c, "BS16-001", "召喚")
      await pressOpt(c.A, "召喚")
      await waitSel(c.A, "#opp-spirits .card.targetable")
      const nx = c.A.querySelector("#opp-nexuses .card")
      const W = c.A.defaultView
      nx.dispatchEvent(new W.PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }))
      nx.dispatchEvent(new W.MouseEvent("mouseover", { bubbles: true }))
      nx.dispatchEvent(new W.PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }))
      if (W.innerWidth <= 768) nx.click() // PC はホバー表示のまま撮る
      await sleep(900)
    },
  },
  // 試作：対象選択中に候補スピリットを長押し（詳細だけ見て選択は決まらない）
  {
    id: "targetDetailLong", name: "12d 対象選択中に候補を長押し",
    board: () => ({ me: base({ burst: BURST, hand: ["BS16-001", GRIP] }), opp: base({ field: { spirits: [{ cardId: "BS02-010", cores: 1 }, ...spirits(5)], nexuses: [{ cardId: NEXUS, cores: 0 }] } }) }),
    run: async (c) => {
      await play(c, "BS16-001", "召喚")
      await pressOpt(c.A, "召喚")
      await waitSel(c.A, "#opp-spirits .card.targetable")
      const card = c.A.querySelector('#opp-spirits .card[data-card-id="BS02-010"]')
      const W = c.A.defaultView
      card.dispatchEvent(new W.PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }))
      await sleep(800)
      card.dispatchEvent(new W.PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }))
      card.click()
      await sleep(900)
    },
  },
  // スピリットがいっぱいで縦スクロールのとき、見えない段のスピリットがアタックしたら、そこまでスクロールして見せる
  {
    id: "oppAtkHidden", name: "11b 相手の見えない段のスピリットがアタック", turn: "opp", phase: "attack",
    board: () => ({ me: base(), opp: base({ field: { spirits: spirits(14), nexuses: [] } }) }),
    run: async (c) => { // B の手前（DOM の先頭）のスピリットは、A の画面では相手の欄の上の方（見えない段）にいる
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
    },
  },
  {
    id: "myAtkHidden", name: "11c 自分の見えない段のスピリットでアタック", phase: "attack",
    board: () => ({ me: base({ field: { spirits: spirits(14), nexuses: [] } }), opp: base() }),
    run: async (c) => { // 自分の欄の一番下（見えない段）のスピリットを押してアタックする
      const cards = [...c.A.querySelectorAll("#my-spirits .card.clickable")]
      cards[cards.length - 1]?.click(); await sleep(1500)
    },
  },
  { id: "menu", name: "13 メニューを開いた", board: standby, run: async (c) => { if (isMobile(c)) await clickSel(c.A, "#btn-status-menu") } },
  { id: "settings", name: "13b ⚙ 表示を開いた", board: standby, run: async (c) => { if (isMobile(c)) await clickSel(c.A, "#btn-status-menu"); await clickSel(c.A, "#btn-display-settings") } },
  {
    id: "trash", name: "14 トラッシュを開いた",
    board: () => ({ me: base({ trashCards: [GRIP, GRIP, "SD06-001", LAMP] }), opp: base({ trashCards: [GRIP] }) }),
    // PC の新テーマでは上の「トラッシュ」ボタン（#btn-toggle-trash）は出ず、マットのトラッシュの枠を押して開く
    run: async (c) => clickSel(c.A, "#mat-trash-self"),
  },
  {
    // #1717: 除外ゾーン（両者）・デッキ途中の表向き・六天バッジ・ステップ発動中（step:each＋封印条件）
    id: "excluded", name: "14c 除外タブと六天バッジ", turn: "opp", phase: "main",
    board: excludedBoard,
    run: async (c) => {
      await clickSel(c.A, "#mat-trash-self")
      await clickSel(c.A, "#tab-my-excluded")
    },
  },
  {
    id: "stateBadges", name: "14d 六天バッジ（パネルなし）", turn: "opp", phase: "main",
    board: excludedBoard,
    run: async () => {},
  },
  // 相手のデッキを破棄する（マジックドリル：相手の手札1枚につき1枚）。破棄したカードの欄は、選ぶ場面の前後で動かず上に出たまま
  {
    id: "mill", name: "14b 相手のデッキを破棄した（マジックドリル）",
    board: () => ({ me: base({ hand: ["BS04-111", GRIP] }), opp: base() }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS04-111"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
      await sleep(1500) // 1枚ずつ並べ終わるのを待つ（欄は position: fixed で vis() に掛からない）
    },
  },
  // スクショと同じ流れ：相手のアタックでライフが減り、賢者の樹の実（ライフが減ったときコア1個）の効果のあとに絶甲氷盾のバーストが発動する。
  // 賢者の樹の実の効果の通知に、バーストの発動と効果の行が入らないこと
  {
    id: "burstAfterEffect", name: "15c 効果のあとにバースト発動（賢者の樹の実→絶甲氷盾）", turn: "opp", phase: "attack",
    board: () => ({ me: base({ burst: "SD06-016", field: { spirits: spirits(3), nexuses: [{ cardId: "BS06-081", cores: 0 }] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      for (let i = 0; i < 12 && !(await pressOpt(c.A, "発動する", 300)); i++) {
        if (!(await pressOpt(c.A, "ライフで受ける", 300)) && !(await pressOpt(c.A, "パス", 300))) await pressOpt(c.B, "パス", 300)
      }
      await sleep(1000)
    },
  },
  // バーストの「その後コストを支払うことで」：リザーブが足りず場から取るので、コアを選ぶ支払いの画面がすぐ開く（「支払う」を挟まない。2026-12-11）
  {
    id: "burstPay", name: "15d バーストのコストを場のコアで払う（絶甲氷盾）", turn: "opp", phase: "attack",
    board: () => ({ me: base({ reserve: 1, burst: "SD06-016", field: { spirits: spirits(3, 0, 4), nexuses: [{ cardId: NEXUS, cores: 0 }] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      for (let i = 0; i < 12 && !(await pressOpt(c.A, "発動する", 300)); i++) {
        if (!(await pressOpt(c.A, "ライフで受ける", 300)) && !(await pressOpt(c.A, "パス", 300))) await pressOpt(c.B, "パス", 300)
      }
      await sleep(1500)
      for (let i = 0; i < 10 && !(await pressOpt(c.A, "発動する", 300)); i++) await sleep(300)
      await sleep(1500)
    },
  },
  // 15d の支払いの欄で「発動しない」を押すと、欄が閉じてバーストカードがトラッシュへ行きアタックステップが続くこと
  {
    id: "burstPayDecline", name: "15e バースト支払い欄で「発動しない」を押して辞退（絶甲氷盾）", turn: "opp", phase: "attack",
    board: () => ({ me: base({ reserve: 1, burst: "SD06-016", field: { spirits: spirits(3, 0, 4), nexuses: [{ cardId: NEXUS, cores: 0 }] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      for (let i = 0; i < 12 && !(await pressOpt(c.A, "発動する", 300)); i++) {
        if (!(await pressOpt(c.A, "ライフで受ける", 300)) && !(await pressOpt(c.A, "パス", 300))) await pressOpt(c.B, "パス", 300)
      }
      await sleep(1500)
      for (let i = 0; i < 10 && !(await pressOpt(c.A, "発動する", 300)); i++) await sleep(300)
      await sleep(500)
      const declineBtn = c.A.querySelector('#choice-options .pay-sheet button[data-skip-choice="1"]')
      if (!declineBtn || !vis(declineBtn) || declineBtn.textContent?.trim() !== "発動しない") {
        throw new Error(`支払い欄に「発動しない」が出ていない: text=${declineBtn?.textContent}`)
      }
      const outerSkip = c.A.querySelector("#btn-skip-choice")
      if (outerSkip && vis(outerSkip)) throw new Error("外の #btn-skip-choice が二重に表示されている")
      declineBtn.click()
      await sleep(600)
      const sheetAfter = c.A.querySelector("#choice-options .pay-sheet")
      if (sheetAfter && vis(sheetAfter)) throw new Error("「発動しない」を押しても支払い欄が閉じていない")
      const trashText = (c.A.querySelector("#mat-trash-self")?.textContent ?? "") + (c.A.querySelector("#my-info")?.textContent ?? "")
      if (!trashText.includes("1枚") && !trashText.includes("トラッシュ 1")) {
        throw new Error(`バーストカードがトラッシュへ行っていない: ${trashText}`)
      }
      const phaseText = c.A.querySelector("#phase-bar")?.textContent ?? ""
      if (!phaseText.includes("アタック")) throw new Error(`アタックステップが続いていない: ${phaseText}`)
      c.notes.push("「発動しない」押下→欄閉じる・トラッシュ1枚・アタックステップ継続 OK")
    },
  },
  { id: "burst", name: "15 バーストをセット", board: () => ({ me: base({ burst: BURST }), opp: base({ burst: BURST }) }), run: async () => {} },
  // 相手のアタックを受けるとき、デッキを6枚破棄してライフを守るかを聞かれる（BS35-X04 グロリアス・シープ）
  {
    id: "lifeGuard", name: "15a ライフを守るか聞かれる（グロリアス・シープ）", turn: "opp", phase: "attack",
    board: () => ({ me: base({ field: { spirits: [{ cardId: "BS35-X04", cores: 3 }], nexuses: [] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      const options = () => [...c.A.querySelectorAll("#choice-options button")].filter(vis)
      for (let i = 0; i < 14 && options().length === 0; i++) {
        if (!(await pressOpt(c.A, "ライフで受ける", 500)) && !(await pressOpt(c.A, "パス", 500))) await pressOpt(c.B, "パス", 500)
      }
      const guard = options().find((b) => b.textContent.includes("守る"))
      if (!guard) throw new Error("守る選択肢が出ない：" + (options().map((b) => b.textContent).join("｜") || "選択肢なし"))
    },
  },
  // グロリアスシールド（BSC33-056）：相手アタックのフラッシュで使い、ライフで受けるとデッキ上6枚除外の判定を聞かれ、すべて黄1色なら減らず、その後フィールドに置ける（#2125 F47-44）
  {
    id: "lifeGuardDeckExclude", name: "15c ライフ減少時にデッキ除外で判定（グロリアスシールド）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({ reserve: 8, hand: ["BSC33-056"], deck: Array.from({ length: 12 }, () => "BSC18-042"), field: { spirits: spirits(1), nexuses: [] } }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await pressOpt(c.B, "パス", 800)
      await play(c, "BSC33-056", "使用")
      for (const t of ["フラッシュ効果を使う", "この支払いで確定", "決定"]) await pressOpt(c.A, t, 800)
      const options = () => [...c.A.querySelectorAll("#choice-options button")].filter(vis)
      for (let i = 0; i < 16 && !options().some((b) => b.textContent.includes("ゲームから除外する")); i++) {
        if (!(await pressOpt(c.A, "ライフで受ける", 500)) && !(await pressOpt(c.B, "パス", 500))) await pressOpt(c.A, "パス", 500)
      }
      const guard = options().find((b) => b.textContent.includes("ゲームから除外する"))
      if (!guard) throw new Error("除外判定の選択肢が出ない：" + (options().map((b) => b.textContent).join("｜") || "選択肢なし"))
      guard.click(); await sleep(900)
      await press(c.A, "置く", 900)
      if (!c.A.querySelector('[data-card-id="BSC33-056"]')) throw new Error("グロリアスシールドがフィールドに置かれていない")
      if (options().length > 0) throw new Error("選択待ちが残っている：" + options().map((b) => b.textContent).join("｜"))
      c.notes.push("フラッシュ使用→ライフで受ける→デッキ6枚除外→フィールドに置くまで完走 OK")
    },
  },
  // 異魔神を片側だけ合体させたあと、もう片側に合体できるか（操作の欄に「合体」が出る）
  {
    id: "imajinSecond", name: "16h 異魔神の2体目の合体（兜魔神・右だけ合体中）",
    board: () => ({ me: base({ field: { spirits: [{ cardId: "BS27-021", cores: 2, braves: [{ cardId: "BS37-074", slot: "right", sharedKey: "imQ" }] }, { cardId: "BS27-024", cores: 3 }], nexuses: [] } }), opp: base() }),
    run: async (c) => {
      const host = [...c.A.querySelectorAll("#my-spirits .card")].find((e) => e.dataset.cardId === "BS27-021") ?? c.A.querySelector("#my-spirits .card")
      if (isMobile(c)) { host.click(); await sleep(900) } else { host.dispatchEvent(new (c.A.defaultView.MouseEvent)("mouseover", { bubbles: true })); await sleep(900) }
      const all = [...c.A.querySelectorAll("button")].filter(vis).map((b) => b.textContent.trim()).filter((t) => /合体|分離|交換/.test(t))
      c.notes.push("出ている操作: " + all.join("｜"))
      if (!all.some((t) => t === "合体")) throw new Error("「合体」が出ない：" + all.join("｜"))
    },
  },
  {
    id: "imajinSecond3", name: "16i 異魔神の2体目の合体（ブレイヴを3つ以上合体しているスピリット）",
    board: () => ({ me: base({ field: { spirits: [{ cardId: "BS27-021", cores: 2, braves: ["BS17-057", "BS21-055", { cardId: "BS37-074", slot: "right", sharedKey: "imQ" }] }, { cardId: "BS27-024", cores: 3 }], nexuses: [] } }), opp: base() }),
    run: async (c) => {
      const host = [...c.A.querySelectorAll("#my-spirits .card")].find((e) => e.dataset.cardId === "BS27-021") ?? c.A.querySelector("#my-spirits .card")
      if (isMobile(c)) { host.click(); await sleep(900) } else { host.dispatchEvent(new (c.A.defaultView.MouseEvent)("mouseover", { bubbles: true })); await sleep(900) }
      const all = [...c.A.querySelectorAll("button")].filter(vis).map((b) => b.textContent.trim()).filter((t) => /合体|分離|交換/.test(t))
      c.notes.push("出ている操作: " + all.join("｜"))
      if (!all.some((t) => t === "合体")) throw new Error("「合体」が出ない：" + all.join("｜"))
    },
  },
  // 合体しているブレイヴを直接押して選ぶ（バルムンクショット SD39-014 の「好きなだけ分離」）。ふつうの合体も、左右に合体した異魔神も押せること
  {
    id: "bravePick", name: "16j 合体しているブレイヴを選ぶ（ふつうの合体・左右の異魔神）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({ reserve: 6, hand: ["SD39-014", GRIP], field: { spirits: [
        { cardId: "BS27-021", cores: 2, braves: [BRAVE2] },
        { cardId: "BS27-021", cores: 2, braves: [{ cardId: "BS37-074", slot: "right", sharedKey: "imP" }] },
        { cardId: "BS27-024", cores: 3, braves: [{ cardId: "BS37-074", slot: "left", sharedKey: "imP" }] },
      ], nexuses: [] } }), opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await play(c, "SD39-014", "使用")
      await pressOpt(c.A, "この支払いで確定", 900)
      await clickSel(c.A, "#opp-spirits .card.targetable", 1200)
      const picks = [...c.A.querySelectorAll("#my-spirits .targetable")].filter(vis)
      c.notes.push(`押せるブレイヴ: ${picks.length}（2になるはず）`)
      if (picks.length !== 2) throw new Error(`押せるブレイヴが ${picks.length}`)
    },
  },
  // 相手のアタックをブロックせずライフが減り、自分の伏せた烈光閃刃（【バースト：自分のライフ減少後】）が発動する。PC は左に大きくカードが出る
  {
    id: "burstFire", name: "15b バースト発動（相手のアタックでライフ減少）", turn: "opp", phase: "attack",
    board: () => ({ me: base({ burst: "BS14-092" }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      // 途中で出るボタン（フラッシュのパス・ライフで受ける・バーストの発動）を押せるものから押していく
      for (let i = 0; i < 12 && ![...c.A.querySelectorAll(".burst-reveal-big, .event-detail.event-burst")].some(vis); i++) {
        if (!(await pressOpt(c.A, "発動", 400)) && !(await pressOpt(c.A, "ライフで受ける", 400)) && !(await pressOpt(c.A, "パス", 400))) await pressOpt(c.B, "パス", 400)
      }
      await waitSel(c.A, ".event-detail.event-burst", 3000)
    },
  },
  {
    id: "brave", name: "16 ブレイヴ合体（1体／2体）",
    board: () => ({
      me: base({ field: { spirits: [
        { cardId: FILL[0], cores: 3, braves: [BRAVE1] }, { cardId: FILL[1], cores: 3, braves: [BRAVE1, BRAVE2] }, ...spirits(3),
      ], nexuses: [] } }), opp: base(),
    }),
    run: async (c) => { await sleep(300); await checkCardSeats(c) },
  },
  // 神シンボルを持つブレイヴ（グラン・デーヴァ）の合体分シンボル表示（#2546）。
  // スピリット合体は紫＋神、色付与なし創界神合体は神＋神で、どちらもシンボルが2つ出ること
  {
    id: "godSymbolBrave", name: "16k 神シンボルブレイヴ合体（スピリット／創界神）",
    board: () => ({
      me: base({ field: {
        spirits: [{ cardId: "BS47-019", cores: 1, braves: ["BS48-X07"] }, ...spirits(2)],
        grandwalkers: [{ cardId: "SD48-X03", cores: 4, braves: ["BS48-X07"] }],
        nexuses: [],
      } }), opp: base(),
    }),
    run: async (c) => {
      await sleep(600)
      for (const id of ["BS47-019", "SD48-X03"]) {
        const el = [...c.A.querySelectorAll(".card")].find((e) => e.dataset.cardId === id)
        if (!el) throw new Error(`${id} が場に無い`)
        const n = el.querySelectorAll(".symbols .sym-icon").length
        c.notes.push(`${id} のシンボル表示: ${n}（2になるはず）`)
        if (n !== 2) throw new Error(`${id} のシンボル表示が ${n}`)
      }
    },
  },
  {
    id: "braveRow", name: "16c 合体スピリットが並ぶ（1枚／2枚・立ち／疲労）",
    board: () => {
      const side = () => base({ field: { spirits: [
        { cardId: FILL[0], cores: 3, braves: [BRAVE1] }, { cardId: FILL[1], cores: 3, braves: [BRAVE1, BRAVE2] },
        { cardId: FILL[2], cores: 3, braves: [BRAVE2] }, { cardId: FILL[3], cores: 3, braves: [BRAVE1, BRAVE2], isRested: true },
        { cardId: FILL[0], cores: 3, braves: [BRAVE1], isRested: true }, { cardId: FILL[1], cores: 3, braves: [BRAVE2] },
      ], nexuses: [] } })
      return { me: side(), opp: side() }
    },
    run: async () => {},
  },
  // 任意の召喚をやめる（#743）：相手のアタックで天守閣Lv2 → オープンした殻虫を召喚する置くコアの待ちに「召喚しない」が出る
  {
    id: "declineSummon", name: "17 任意の召喚の支払いで「召喚しない」（天守閣）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({ reserve: 5, deck: Array.from({ length: 10 }, () => "BS01-050"), field: { spirits: spirits(3), nexuses: [{ cardId: "BS12-065", cores: 3 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      for (let i = 0; i < 6 && !c.A.querySelector("#btn-skip-choice:not(.hidden)")?.textContent?.includes("召喚しない"); i++) {
        if (!(await acceptChoice(c.A))) break
      }
      await find(c.A, "召喚しない")
    },
  },
  {
    id: "braveRested", name: "16b 合体して疲労（1体／2体）・疲労4体",
    board: () => {
      const side = () => base({ field: { spirits: [
        { cardId: FILL[0], cores: 3, braves: [BRAVE1], isRested: true }, { cardId: FILL[1], cores: 3, braves: [BRAVE1, BRAVE2], isRested: true },
        { cardId: FILL[2], cores: 3, braves: [BRAVE1] }, ...spirits(6, 3),
      ], nexuses: [] } })
      return { me: side(), opp: side() }
    },
    run: async (c) => { await sleep(300); await checkCardSeats(c) },
  },
  // ---- スマホの場のスピリットの横の間隔（gap）確認用 ----
  {
    id: "gap1", name: "gap-1 スピリット3体（立ち）",
    board: () => {
      const side = () => base({ field: { spirits: spirits(3), nexuses: [] } })
      return { me: side(), opp: side() }
    },
    run: async (c) => {
      const card = c.A.querySelector("#my-spirits .card:not(.rested)")
      const zr = c.A.querySelector("#my-spirits")?.getBoundingClientRect()
      if (card && zr) {
        const cr = card.getBoundingClientRect()
        c.notes.push(`普段(3体): cardTop=${cr.top.toFixed(1)}px 下余裕=${(zr.bottom - cr.bottom).toFixed(1)}px 行高=${Math.round(zr.height)}px`)
      }
    },
  },
  {
    id: "gap2", name: "gap-2 スピリット5体（立ち2・疲労2・合体1）",
    board: () => {
      const side = () => base({ field: { spirits: [
        { cardId: FILL[0], cores: 3, braves: [BRAVE1] },
        { cardId: FILL[1], cores: 2, isRested: true },
        { cardId: FILL[2], cores: 2, isRested: true },
        { cardId: FILL[3], cores: 2 },
        { cardId: FILL[0], cores: 2 },
      ], nexuses: [] } })
      return { me: side(), opp: side() }
    },
    run: async () => {},
  },
  {
    id: "gap3", name: "gap-3 スピリット15体（場にいっぱい）",
    board: () => {
      const side = () => base({ burst: "BS14-092", field: { spirits: spirits(15, 3), nexuses: [{ cardId: NEXUS, cores: 1 }, { cardId: NEXUS, cores: 0 }, { cardId: NEXUS, cores: 2 }] } })
      return { me: side(), opp: side() }
    },
    run: async () => {},
  },
  // ---- #865 対戦画面の操作の不具合7件の確認用 ----
  // 1: ブラッディレインで自分のリザーブ／トラッシュが対象になり、光ったリザーブを1回押して残り1個に進む
  {
    id: "fix865_1", name: "865-1 コア置き場が光っていて押せる（ブラッディレイン）", turn: "opp",
    board: () => ({
      me: base({ reserve: 5, trashCores: 3, field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
      opp: base({ reserve: 6, hand: ["BS02-094", GRIP], field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS02-094"]')
      await press(c.B, "メイン効果を使う")
      await pressOpt(c.B, "この支払いで確定")
      await waitSel(c.A, "#mat-reserve-self[data-corezone]")
      await clickSel(c.A, "#mat-reserve-self[data-corezone]", 800)
      await waitSel(c.A, "#mat-reserve-self[data-corezone]")
    },
  },
  // 2: スピリット状態のブレイヴで「合体」を押し、合体先を選ぶ途中で「合体をやめる」が出る
  {
    id: "fix865_2", name: "865-2 合体先を選ぶ途中で「合体をやめる」",
    board: () => ({
      me: base({ field: { spirits: [{ cardId: BRAVE1, cores: 2 }, { cardId: "BS01-002", cores: 2 }, { cardId: "BS01-002", cores: 2 }], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      if (isMobile(c)) await clickSel(c.A, `#my-spirits .card[data-card-id="${BRAVE1}"]`)
      await press(c.A, "合体")
      await find(c.A, "合体をやめる")
    },
  },
  // 3: グラスバインド（2体疲労）で白いスピリット（BS01-074）を1体目に選ぶと、白枠に埋もれず選択済みの枠と「✓ 選択中」がつく
  {
    id: "fix865_3", name: "865-3 2体選ぶ効果で白スピリット1体目に選択済みの印（グラスバインド）",
    board: () => ({
      me: base({ reserve: 6, hand: ["BS23-078", GRIP], field: { spirits: spirits(2), nexuses: [] } }),
      opp: base({ field: { spirits: [{ cardId: "BS01-074", cores: 2 }, ...spirits(3)], nexuses: [] } }),
    }),
    run: async (c) => {
      await play(c, "BS23-078", "使用")
      await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
      await pressOpt(c.A, "フラッシュ")
      await waitSel(c.A, '#opp-spirits .card[data-card-id="BS01-074"].targetable')
      await clickSel(c.A, '#opp-spirits .card[data-card-id="BS01-074"].targetable', 700)
      await waitSel(c.A, '#opp-spirits .card[data-card-id="BS01-074"].choice-selected')
    },
  },
  // 4: 焔竜魔皇マ・グーのステップ開始時効果でステッパーの横に「やめる」が1つだけ出る
  {
    id: "fix865_4", name: "865-4 数を増減する画面で「やめる」が1つだけ（マ・グー）",
    board: () => ({
      me: base({ trashCores: 4, field: { spirits: [{ cardId: "BS14-011", cores: 3 }, ...spirits(2)], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await press(c.A, "アタックステップへ")
      await pressOpt(c.A, "発動する")
      await waitSel(c.A, "#choice-options .stepper-row")
      await find(c.A, "やめる")
    },
  },
  // 5: 海の主の大口Lv2の「置く／置かない」2択の横に「スキップ」が出ない
  {
    id: "fix865_5", name: "865-5 2択の横にスキップが出ない（海の主の大口）", phase: "attack",
    board: () => ({
      me: base({ reserve: 5, field: { spirits: [{ cardId: "BS01-008", cores: 2 }], nexuses: [] } }),
      opp: base({ field: { spirits: spirits(2), nexuses: [{ cardId: "BS20-072", cores: 2 }] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, "#my-spirits .card.clickable", 1000)
      await find(c.A, "置く")
    },
  },
  // 5b: バースト上書き確認（「はい（セットし直す）／いいえ」）の横に「キャンセル」が出ない
  {
    id: "fix865_5b", name: "865-5b バーストの上書き確認でキャンセルが出ない",
    board: () => ({
      me: base({ burst: "BS14-092", hand: ["BS14-092", GRIP], field: { spirits: spirits(2), nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      if (isMobile(c)) {
        await clickSel(c.A, '#hand .card[data-card-id="BS14-092"]')
        // スマホでは手札のバッジは押せない（pointer-events: none）ので、下の欄のボタンを押す。
        // 文言だけで探すとバッジの方を押してしまい、欄が閉じるだけで確認が出ない
        ;(await find(c.A, "バーストセット", "#card-dock-buttons button")).click(); await sleep(650)
      } else {
        await press(c.A, "バーストセット")
      }
      await find(c.A, "はい（セットし直す）")
    },
  },
  // 6: 支払い②でソウルコアを切り替えても、リザーブで自動調整されてそのまま「召喚」が押せる
  {
    id: "fix865_6", name: "865-6 支払い②でソウルコア切替あとも召喚できる",
    board: () => ({
      me: base({ reserve: 6, soulCore: "reserve", hand: [GRIP], field: { spirits: spirits(3, 0, 4), nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, GRIP, "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      await waitSel(c.A, '[data-souluse="cost"]')
      await clickSel(c.A, '[data-souluse="cost"]')
      await waitSel(c.A, '[data-souluse="cost"].souluse-selected')
      const btn = await find(c.A, "召喚", "#choice-options .pay-sheet button")
      if (btn.disabled) throw new Error("召喚ボタンが無効のまま")
    },
  },
  // #2140：本来のコスト（6）は払えないが、ライフをトラッシュに置いて-3すれば払える召喚。Done は最後まで押し切る
  ...[false, true].map((done) => ({
    id: done ? "preludeLifeDone" : "preludeLife", name: `2140 ライフを減らせば払える召喚（黒皇龍ダークヴルム）${done ? "：召喚まで" : ""}`,
    board: () => ({ me: base({ reserve: 4, life: 5, hand: ["BS43-RV004"], field: { spirits: [], nexuses: [] } }), opp: base() }),
    run: async (c) => {
      await play(c, "BS43-RV004", "召喚")
      await waitSel(c.A, "#choice-options .pay-prelude")
      if (!done) return
      await press(c.A, "ライフのコア1個をトラッシュへ")
      const primary = () => [...c.A.querySelectorAll('#choice-options .pay-sheet button[data-btn-role="primary"]')].find((b) => vis(b) && !b.disabled)
      for (let i = 0; i < 8 && !c.A.querySelector("#my-spirits .card"); i++) {
        const go = primary()
        if (go) { go.click(); await sleep(700) } else await press(c.A, "＋", 250)
      }
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS43-RV004"]')
    },
  })),
  // 6b: 支払い②でソウルコアをコスト支払いから維持コアへ切り替え、①コストが不足して「あと 1 個」が出る
  {
    id: "fix865_6b", name: "865-6b 支払い②でソウルコア切替あとに「あと 1 個」が出る",
    board: () => ({
      me: base({ reserve: 1, soulCore: "reserve", hand: [GRIP], field: { spirits: spirits(3, 0, 4), nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, GRIP, "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      await waitSel(c.A, '[data-souluse="cost"]')
      await clickSel(c.A, '[data-souluse="cost"]')
      for (let i = 0; i < 5; i++) {
        const next = [...c.A.querySelectorAll("#choice-options .pay-sheet button")].find((b) => vis(b) && (b.textContent || "").includes("次へ"))
        if (next && !next.disabled) break
        await clickSel(c.A, "#my-spirits .card.targetable", 350)
      }
      await press(c.A, "次へ")
      await clickSel(c.A, "#my-spirits .card.targetable", 450)
      await clickSel(c.A, '[data-souluse="maintain"]')
      await waitSel(c.A, '[data-souluse="maintain"].souluse-selected')
      await find(c.A, "あと 1 個", "#choice-options .pay-sheet *")
    },
  },
  // 7: 2体合体スピリットの表示設定を「カード全体」（data-brave="full"）と「イラストのみ」（data-brave="art"）で比較する
  // （SD06-001・BS17-010・BS17-019・BS17-057・BS21-055 はいずれも public/imgs/cards/md/ に .webp あり）
  {
    id: "brave6", name: "アルティメット1体に6色のブレイヴが合体（アヴリエル）",
    board: () => {
      const B6 = ["BS26-052", "BS26-054", "BS26-056", "BS26-058", "BS26-060", "BS24-084"] // 6色の星鎧・アームズ（画像あり）
      const side = () => base({ field: { spirits: [
        { cardId: FILL[0], cores: 3, braves: [BRAVE1, BRAVE2] }, ...spirits(3),
      ], ultimates: [{ cardId: "BS30-X06", cores: 6, braves: B6 }], nexuses: [] } })
      return { me: side(), opp: side() }
    },
    run: async (c) => { await sleep(300); await checkCardSeats(c) },
  },
  {
    id: "brave6effect", name: "6合体のアヴリエルを押し、合体中のブレイヴ1枚の行を押して大きく出す（スマホ）",
    board: () => SCENES.find((x) => x.id === "brave6").board(),
    run: async (c) => {
      c.A.querySelector('#my-spirits .card[data-card-id="BS30-X06"]')?.click(); await sleep(500)
      c.A.querySelector("#card-dock-braves .dock-brave-name")?.click(); await sleep(800)
    },
  },
  {
    id: "braveHover", name: "合体したスピリットにカーソルを乗せた（PC。説明が操作ボタンに重ならない）",
    board: () => SCENES.find((x) => x.id === "brave6").board(),
    run: async (c) => {
      const card = c.A.querySelector('#my-spirits .card[data-card-id="BS30-X06"]')
      card?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); await sleep(600)
    },
  },
  {
    id: "fix865_7", name: "865-7 2体合体の「カード全体」表示（スマホでずれない）",
    board: () => {
      const side = () => base({ field: { spirits: [
        { cardId: FILL[0], cores: 3, braves: [BRAVE1, BRAVE2] },
        { cardId: FILL[1], cores: 3, braves: [BRAVE1, BRAVE2], isRested: true },
        { cardId: FILL[2], cores: 3, braves: [BRAVE1] },
        ...spirits(3),
      ], nexuses: [] } })
      return { me: side(), opp: side() }
    },
    run: async (c) => {
      // localStorage を書き換えると他の場面の表示設定に波及するため、この iframe の属性だけ切り替える
      c.A.documentElement.dataset.brave = "full"
      const radio = c.A.querySelector('input[name="brave-style"][value="full"]')
      if (radio) radio.checked = true
      await sleep(300)
    },
  },
  {
    id: "fix865_7b", name: "865-7b 2体合体の「イラストのみ」表示（比較用）",
    board: () => {
      const side = () => base({ field: { spirits: [
        { cardId: FILL[0], cores: 3, braves: [BRAVE1, BRAVE2] },
        { cardId: FILL[1], cores: 3, braves: [BRAVE1, BRAVE2], isRested: true },
        { cardId: FILL[2], cores: 3, braves: [BRAVE1] },
        ...spirits(3),
      ], nexuses: [] } })
      return { me: side(), opp: side() }
    },
    run: async (c) => {
      c.A.documentElement.dataset.brave = "art"
      const radio = c.A.querySelector('input[name="brave-style"][value="art"]')
      if (radio) radio.checked = true
      await sleep(300)
    },
  },
  // spread の帯＋一覧（#928）：相手のブラッディレインで自分のスピリット6体＋ネクサス＋リザーブから2個選ぶ。
  // 最初は帯だけ（「ブラッディレイン：コアを取り除く 1 / 2 個」）。場を2回押して 2 / 2 にする
  // （スピリット1回＋ネクサス1回。両方に −1 のバッジが出る）。一覧は「▴ 一覧」で開く
  {
    id: "spread7", name: "18 spread 帯（8取り元・2個予定）", turn: "opp",
    board: () => ({
      me: base({ reserve: 5, trashCores: 0, field: { spirits: spirits(6, 0, 2), nexuses: [{ cardId: NEXUS, cores: 2 }] } }),
      opp: base({ reserve: 6, hand: ["BS02-094", GRIP], field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS02-094"]')
      await press(c.B, "メイン効果を使う")
      await pressOpt(c.B, "この支払いで確定")
      await waitSel(c.A, "#choice-options .core-spread")
      // 場を2回押して 2 / 2 にする（スピリット1回＋ネクサス1回）
      await clickSel(c.A, "#my-spirits .card", 800)
      await clickSel(c.A, "#my-nexuses .card", 800)
      await waitSel(c.A, "#choice-options .core-spread")
    },
  },
  // 15体の場＋リザーブから6個選ぶ（ブラッディレインは合計20以上で6個）。帯だけのときも
  // 「確定する」が見えること（一覧は「▴ 一覧」で開く）
  {
    id: "spreadMany", name: "18b spread 帯（16取り元・15体）", turn: "opp",
    board: () => ({
      me: base({ reserve: 5, trashCores: 0, field: { spirits: spirits(15, 0, 2), nexuses: [] } }),
      opp: base({ reserve: 6, hand: ["BS02-094", GRIP], field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS02-094"]')
      await press(c.B, "メイン効果を使う")
      await pressOpt(c.B, "この支払いで確定")
      await waitSel(c.A, "#choice-options .core-spread")
      await clickSel(c.A, "#mat-reserve-self[data-corezone]", 800)
      await waitSel(c.A, "#choice-options .core-spread")
    },
  },
  // ---- #972 移り変わりを見る場面（動きの点検の検出確認用） ----
  // アタック時の効果で自分を回復：隼の剣士ファルコニア BS07-052（spirit・Lv2『このスピリットのアタック時』
  // 【強襲：1】自分のネクサス1つを疲労させることで回復できる）。アタックで疲労→強襲で回復まで進める
  {
    id: "motionRefresh", motion: true, name: "19 アタック時効果で自分を回復（強襲）", phase: "attack",
    board: () => ({
      me: base({ field: { spirits: [{ cardId: "BS07-052", cores: 4 }, ...spirits(2)], nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS07-052"].clickable', 1200)
      // 強襲の確認（発動する等）→ 疲労させるネクサスを選ぶ、の順に出るものを押していく
      for (let i = 0; i < 8; i++) {
        const rested = c.A.querySelector('#my-nexuses .card.rested')
        const attacker = c.A.querySelector('#my-spirits .card[data-card-id="BS07-052"]')
        if (rested && attacker && !attacker.classList.contains("rested")) break
        if (await pressOpt(c.A, "発動する", 1700)) continue // 効果の強調が消えてから選ぶ（人の操作の間合い）
        const nx = c.A.querySelector("#my-nexuses .card.targetable")
        if (nx) { nx.click(); await sleep(600); continue }
        if (await pressOpt(c.A, "回復", 500)) continue
        await sleep(400)
      }
      await sleep(800)
    },
  },
  // 支払いの後にバーストが発動する（#923 の流れ）：相手のアタックでライフが減り、烈光閃刃 BS14-092
  // （magic・【バースト：自分のライフ減少後】BP3000以下すべて破壊、その後コストを支払うことでメイン効果）が
  // 発動し、コスト支払い→トラッシュのカードを選ぶ所まで進める
  {
    id: "motionBurstPay", motion: true, name: "19b 支払いの後にバースト発動（烈光閃刃）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({ reserve: 6, burst: "BS14-092", trashCards: [BRAVE1, GRIP], field: { spirits: spirits(3), nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      // #923 の形（演出の再生中にバーストの状態が届き、支払いの欄が演出より先に見える）を
      // 再現できるよう、ボタンは出た瞬間に押す（待ちを入れると演出が終わってしまう）
      const tap = async (doc, text) => {
        const el = [...doc.querySelectorAll("button")].find((e) => vis(e) && (e.textContent || "").includes(text))
        if (!el) return false
        el.click(); await sleep(120); return true
      }
      await clickSel(c.B, "#my-spirits .card.clickable", 500)
      for (let i = 0; i < 60; i++) {
        if (c.A.querySelector("#choice-options .pay-sheet")) break
        if (await tap(c.A, "発動する")) continue
        if (await tap(c.A, "コストを支払う")) continue
        if (await tap(c.A, "ライフで受ける")) continue
        if (await tap(c.A, "パス")) continue
        if (await tap(c.B, "パス")) continue
        await sleep(120)
      }
      await sleep(1500)
    },
  },
  // 効果で相手のスピリットが疲労し、コアが外れて Lv が下がる：
  // バインディングソーン BS01-134（magic・フラッシュ：相手のスピリット1体を疲労）→
  // クリスタルクラック BS18-076（magic・フラッシュ：相手のスピリット1体のコアを1個だけになるようにトラッシュへ）
  {
    id: "motionExhaustCore", motion: true, name: "19c 効果で相手を疲労・コア取り除きでLv低下",
    board: () => ({
      me: base({ reserve: 10, hand: [BURST, "BS18-076", GRIP], field: { spirits: spirits(2), nexuses: [] } }),
      opp: base({ field: { spirits: [{ cardId: FILL[0], cores: 3 }, { cardId: FILL[1], cores: 3 }, ...spirits(2)], nexuses: [] } }),
    }),
    run: async (c) => {
      await play(c, BURST, "使用")
      for (const t of ["フラッシュ", "この支払いで確定"]) await pressOpt(c.A, t)
      await waitSel(c.A, "#opp-spirits .card.targetable")
      await clickSel(c.A, "#opp-spirits .card.targetable", 1000)
      await play(c, "BS18-076", "使用")
      for (const t of ["フラッシュ", "この支払いで確定"]) await pressOpt(c.A, t)
      await waitSel(c.A, "#opp-spirits .card.targetable")
      // 疲労させていない2体目（Lv2・コア3）を選ぶ
      const targets = [...c.A.querySelectorAll("#opp-spirits .card.targetable")]
      ;(targets.find((el) => !el.classList.contains("rested")) || targets[0]).click()
      await sleep(1200)
    },
  },
  // アタックしてブロックされ、BP 比べで破壊される（演出があるはずの基準場面）：
  // 隼の剣士ファルコニア BS07-052（Lv2 BP8000）が、オードラン SD06-001（Lv1 BP1000）にブロックされる
  {
    id: "motionBlockDestroy", motion: true, name: "19d アタック→ブロック→BP比べで破壊", phase: "attack",
    board: () => ({
      me: base({ field: { spirits: [{ cardId: "BS07-052", cores: 4 }, ...spirits(2)], nexuses: [] } }),
      opp: base({ field: { spirits: [{ cardId: FILL[0], cores: 1 }, ...spirits(3, 3)], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS07-052"].clickable', 1200)
      // 相手役（B）がブロックする：ブロックできるスピリットを押すか「ブロック」ボタンを押す
      for (let i = 0; i < 10; i++) {
        if (!c.A.querySelector(`#opp-spirits .card[data-card-id="${FILL[0]}"]`)) break
        const blocker = c.B.querySelector("#my-spirits .card.clickable, #my-spirits .card.targetable")
        if (blocker && i === 0) { blocker.click(); await sleep(800); continue }
        if (await pressOpt(c.B, "ブロック", 500)) continue
        if (await pressOpt(c.A, "パス", 400)) continue
        if (await pressOpt(c.B, "パス", 400)) continue
        await sleep(400)
      }
      await sleep(1200)
    },
  },
  // 効果で相手のバーストを破棄する演出（#1003）：
  // ホワイトジェットドラグーン SD20-007（Lv2 コア3『このスピリットのアタック時』相手のバースト1つを破棄する）で
  // アタックし、相手のセット中の烈光閃刃 BS14-092 が表になってトラッシュへ消える演出を出す
  {
    id: "burstDiscardVfx", motion: true, name: "19e 効果で相手のバーストを破棄（ホワイトジェットドラグーン）", phase: "attack",
    board: () => ({
      me: base({ field: { spirits: [{ cardId: "SD20-007", cores: 3 }, ...spirits(2)], nexuses: [] } }),
      opp: base({ burst: "BS14-092", field: { spirits: spirits(2, 3), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="SD20-007"].clickable', 200)
      await waitSel(c.A, ".pc-vfx-burst-discard", 6000)
      await sleep(380)
    },
  },
  // 3体が同時に消滅する演出（#1006）：
  // マーク・オブ・ゾロ BS18-075（magic・コスト5・フラッシュ：コスト5以下の相手のスピリットすべてのコア1個ずつを相手のリザーブに置く）で、
  // 相手の5体［コア1, 3, 1, 3, 1］のうち1・3・5体目が同時に消滅し、演出が終わるまで残りの2体が元の位置・間隔を保つ
  {
    id: "simultaneousVanishVfx", motion: true, name: "19f 3体が同時に消滅（マーク・オブ・ゾロ）",
    board: () => ({
      me: base({ reserve: 6, hand: ["BS18-075", GRIP], field: { spirits: spirits(2), nexuses: [] } }),
      opp: base({
        field: {
          spirits: [
            { cardId: FILL[0], cores: 1 },
            { cardId: FILL[1], cores: 3 },
            { cardId: FILL[2], cores: 1 },
            { cardId: FILL[3], cores: 3 },
            { cardId: FILL[0], cores: 1 },
          ],
          nexuses: [],
        },
      }),
    }),
    run: async (c) => {
      // 残る2体（2・4体目）の位置を、消える演出が終わるまで盤面が変わるたびに測る。途中で動いたら止める
      const zone = c.A.getElementById("opp-spirits")
      const keep = () => [...zone.querySelectorAll(":scope > .card")].map((el) => Math.round(el.getBoundingClientRect().left))
      const before = keep()
      const want = JSON.stringify([before[1], before[3]])
      let maxSlots = 0, moved = null, done = false
      const check = () => {
        const slots = zone.querySelectorAll(".leave-slot").length
        maxSlots = Math.max(maxSlots, slots)
        if (maxSlots > 0 && slots === 0) { done = true; return }
        const now = keep()
        // 小数の丸めで1px は揺れるので、2px 以上動いたら止める
        if (maxSlots > 0 && now.length === 2 && now.some((x, i) => Math.abs(x - [before[1], before[3]][i]) > 1) && moved === null) moved = JSON.stringify(now)
      }
      const mo = new MutationObserver(check)
      mo.observe(zone, { childList: true, subtree: true, attributes: true })
      const iv = setInterval(check, 30)
      await clickSel(c.A, '#hand .card[data-card-id="BS18-075"]')
      await press(c.A, "フラッシュ効果を使う", 250)
      await pressOpt(c.A, "この支払いで確定", 250)
      for (let t = 0; t < 120 && !done; t++) await sleep(50)
      mo.disconnect(); clearInterval(iv)
      if (moved !== null) throw new Error(`演出の途中で残りのカードが動いた: ${want} → ${moved}`)
      if (maxSlots !== 3) throw new Error(`消える席が3つそろわなかった（最大 ${maxSlots}）`)
      await sleep(300)
    },
  },
  // 待機中にアタックステップへ移る（#1007：選ぶものが無いときは画面中央に半透明の知らせが出る）
  {
    id: "phaseNoticeIdle", motion: true, name: "19g 待機中にアタックステップへ移る（中央の知らせ）",
    board: () => ({
      me: base({ field: { spirits: spirits(3), nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.A, "#btn-attack-phase", 150)
      await waitSel(c.A, ".pc-vfx-phase-ribbon.is-center", 4000)
      await sleep(220)
    },
  },
  // 選択の欄が出ている最中にアタックステップへ移る（#1007：北風の狼ボレアースウルフ BS26-021 のステップ開始時効果で
  // 選択欄が開くため、知らせは中央に出さず上部に控えめに出す）
  {
    id: "phaseNoticeChoice", motion: true, name: "19h 選択の欄が出ている最中にアタックステップへ移る（上の知らせ）",
    board: () => ({
      me: base({ field: { spirits: [{ cardId: "BS26-021", cores: 2 }, ...spirits(2)], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.A, "#btn-attack-phase", 150)
      await waitSel(c.A, ".pc-vfx-phase-ribbon.is-top", 4000)
      await waitSel(c.A, "#choice-options button", 4000)
      await sleep(220)
    },
  },
  // メインステップで自分がコアを移して Lv が下がる（#1031：自分の操作では状態変化演出を出さない）
  {
    id: "manualCoreDown", motion: true, expectNoStateVfx: true, name: "19i メインステップで自分がコアを移して Lv が下がる（演出なし）",
    board: () => ({
      me: base({ reserve: 2, field: { spirits: [{ cardId: FILL[1], cores: 3 }, ...spirits(1)], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      const seen = []
      const iv = setInterval(() => {
        if (c.A.querySelector(".pc-vfx-state-pill, .pc-vfx-rest-arc")) seen.push("自分でコアを移したのに状態変化演出が出た")
      }, 30)
      try {
        if (isMobile(c)) {
          await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[1]}"]`, 200)
          const btn = await find(c.A, "−", "#card-dock-buttons button", 2000)
          btn.click()
        } else {
          await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[1]}"] [data-core="remove"]`, 200)
        }
        for (let t = 0; t < 2000; t += 50) {
          const lv = c.A.querySelector(`#my-spirits .card[data-card-id="${FILL[1]}"] .stat-lv`)?.textContent || ""
          if (lv.includes("1")) break
          await sleep(50)
        }
        await sleep(700)
      } finally {
        clearInterval(iv)
      }
      if (seen.length) throw new Error(seen[0])
    },
  },
  // 場のコアで払って召喚する（#1031：支払い元スピリットのコア減少・Lv低下で状態変化演出を出さない）
  {
    id: "payFromFieldSummon", motion: true, expectNoStateVfx: true, name: "19j 場のコアで払って召喚する（演出なし）",
    board: () => ({
      me: base({ reserve: 0, hand: [GRIP], field: { spirits: [{ cardId: FILL[1], cores: 4 }, ...spirits(2, 0, 4)], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      const seen = []
      let watchPay = false
      const iv = setInterval(() => {
        if (watchPay && c.A.querySelector(".pc-vfx-state-pill, .pc-vfx-rest-arc")) {
          seen.push("場のコアで支払ったのに状態変化演出が出た")
        }
      }, 30)
      try {
        await play(c, GRIP, "召喚")
        await waitSel(c.A, "#choice-options .pay-sheet")
        // リザーブ 0 なので、①コスト・②置くコアとも場のスピリットからコアを取る（865-6 と同じ押し方）
        const btnOf = (label) => [...c.A.querySelectorAll("#choice-options .pay-sheet button")].find((b) => vis(b) && !b.disabled && (b.textContent || "").includes(label))
        let submitted = false
        for (let i = 0; i < 12 && !submitted; i++) {
          const submit = btnOf("召喚")
          if (submit) { watchPay = true; submit.click(); submitted = true; break }
          const next = btnOf("次へ")
          if (next) { next.click(); await sleep(250); continue }
          await clickSel(c.A, "#my-spirits .card.targetable", 350)
        }
        if (!submitted) throw new Error("場のコアで払って召喚まで進めなかった")
        await waitSel(c.A, `#my-spirits .card[data-card-id="${GRIP}"]`, 4000)
        await sleep(800)
      } finally {
        clearInterval(iv)
      }
      if (seen.length) throw new Error(seen[0])
    },
  },
  // 相手がメインステップでコアを動かして Lv が下がる（#1031：相手の手操作でも状態変化演出を出さない）
  {
    id: "oppManualCoreDown", motion: true, expectNoStateVfx: true, turn: "opp", name: "19k 相手がメインステップでコアを動かして Lv が下がる（演出なし）",
    board: () => ({
      me: base(),
      opp: base({ reserve: 2, field: { spirits: [{ cardId: FILL[1], cores: 3 }, ...spirits(1)], nexuses: [] } }),
    }),
    run: async (c) => {
      const seen = []
      const iv = setInterval(() => {
        if (c.A.querySelector(".pc-vfx-state-pill, .pc-vfx-rest-arc")) seen.push("相手がコアを動かしたのに状態変化演出が出た")
      }, 30)
      try {
        await clickSel(c.B, `#my-spirits .card[data-card-id="${FILL[1]}"]`, 200)
        const btn = await find(c.B, "−", "#card-dock-buttons button", 2000)
        btn.click()
        for (let t = 0; t < 2000; t += 50) {
          const lv = c.A.querySelector(`#opp-spirits .card[data-card-id="${FILL[1]}"] .stat-lv`)?.textContent || ""
          if (lv.includes("1")) break
          await sleep(50)
        }
        await sleep(700)
      } finally {
        clearInterval(iv)
      }
      if (seen.length) throw new Error(seen[0])
    },
  },
  // 合体スピリットのカードから左右の列の各ボタンへ動かしても :hover が途切れない（#1045。立ち・疲労・隣カード干渉なし）
  {
    id: "braveCoreGap", name: "19l 合体スピリットのカード→左右ボタンの当たり判定（PC）",
    board: () => ({
      me: base({
        reserve: 4,
        field: {
          spirits: [
            { cardId: FILL[0], cores: 3, braves: [BRAVE1] },
            { cardId: FILL[1], cores: 3 },
            { cardId: FILL[2], cores: 3, braves: [BRAVE1], isRested: true },
          ],
          nexuses: [],
        },
      }),
      opp: base(),
    }),
    run: async (c) => {
      if (isMobile(c)) return
      const win = c.A.defaultView
      const cards = [...c.A.querySelectorAll("#my-spirits > .card")]
      const standing = cards[0], neighbor = cards[1], rested = cards[2]
      if (!standing?.classList.contains("has-brave") || !neighbor || !rested?.classList.contains("rested")) {
        throw new Error("テスト用の合体・隣・疲労スピリットが揃っていない")
      }
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
      const checkSegment = (label, card, x0, y0, x1, y1) => {
        const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4))
        for (let i = 0; i <= steps; i++) {
          const x = x0 + (x1 - x0) * (i / steps), y = y0 + (y1 - y0) * (i / steps)
          const hit = c.A.elementFromPoint(x, y)
          if (!hit || hit.closest(".card") !== card) {
            throw new Error(`${label}: (${Math.round(x)},${Math.round(y)}) で当たり判定が途切れた (${hit?.className || hit?.tagName || "null"})`)
          }
        }
      }
      const checkCardCols = async (label, card) => {
        card.classList.add("gallery-hover")
        await new Promise((r) => win.requestAnimationFrame(() => win.requestAnimationFrame(r)))
        try {
          const cr = card.getBoundingClientRect()
          const restedCard = card.classList.contains("rested")
          const btns = [...card.querySelectorAll(":scope > .core-buttons button, :scope > .brave-ops button")].filter((b) => {
            const cs = win.getComputedStyle(b)
            const r = b.getBoundingClientRect()
            return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0
          })
          if (btns.length === 0) throw new Error(`${label}: 左右の列のボタンが見つからない`)
          for (const btn of btns) {
            const br = btn.getBoundingClientRect()
            const bx = br.left + br.width / 2
            const by = br.top + br.height / 2
            const colName = btn.closest(".brave-ops") ? "左" : "右"
            const btnName = btn.dataset.core ? `core:${btn.dataset.core}` : btn.textContent?.trim() || btn.className
            // カード内でボタンに最も近い位置からボタン中央へたどる
            const sx = restedCard ? clamp(bx, cr.left + 4, cr.right - 4) : cr.left + cr.width / 2
            const sy = restedCard ? cr.top + cr.height / 2 : clamp(by, cr.top + 4, cr.bottom - 4)
            checkSegment(`${label}/${colName}[${btnName}]`, card, sx, sy, bx, by)
          }
          return btns.length
        } finally {
          card.classList.remove("gallery-hover")
        }
      }
      const checkAll = async (mode) => {
        const sc = await checkCardCols(`${mode}/立ち`, standing)
        const rc = await checkCardCols(`${mode}/疲労`, rested)
        // 隣のカードの中央はホバー中も非ホバー中も隣のカードに当たること
        const nr = neighbor.getBoundingClientRect()
        for (const hovered of [false, true]) {
          if (hovered) standing.classList.add("gallery-hover")
          const hit = c.A.elementFromPoint(nr.left + nr.width / 2, nr.top + nr.height / 2)
          standing.classList.remove("gallery-hover")
          if (!hit || hit.closest(".card") !== neighbor) {
            throw new Error(`${mode}: 隣のカードが合体スピリットの当たり判定に塞がれている (hover=${hovered})`)
          }
        }
        c.notes.push(`${mode}: 立ち${sc}ボタン・疲労${rc}ボタン到達 OK`)
      }
      await checkAll("通常表示")
      c.A.documentElement.dataset.brave = "art"
      await sleep(100)
      await checkAll("イラスト表示(art)")
      c.A.documentElement.dataset.brave = "full"
      await sleep(100)
      await checkAll("全体表示(full)")
    },
  },
  // ---- PC 画面の「位置の揺れ」計測用（記録器で毎フレームの矩形と zoom・スクロールバーを測る） ----
  {
    id: "motionHandEmpty", name: "20a 揺れ計測：手札1枚→0枚", motion: true,
    board: () => ({
      me: base({ reserve: 6, hand: [FILL[0]], field: { spirits: spirits(6), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      const rec = startLayoutRecorder(c.A)
      await play(c, FILL[0], "召喚")
      await waitSel(c.A, '#choice-options .pay-sheet button[data-btn-role="primary"]', 3000).catch(() => {})
      const sub = [...c.A.querySelectorAll('#choice-options .pay-sheet button[data-btn-role="primary"]')].find((b) => vis(b) && !b.disabled)
      if (sub) { sub.click(); await sleep(200) }
      for (let t = 0; t < 3000 && c.A.querySelectorAll("#hand .card").length > 0; t += 100) await sleep(100)
      await sleep(800)
      c.notes.push(rec.stop("手札1→0枚"))
    },
  },
  {
    id: "motionOppSummon", name: "20b 揺れ計測：相手スピリット召喚（7→8→9→10体）", turn: "opp", motion: true,
    board: () => ({
      me: base(),
      opp: base({ reserve: 12, hand: [FILL[0], FILL[1], FILL[2]], field: { spirits: spirits(7), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      for (let step = 0; step < 3; step++) {
        const before = c.A.querySelectorAll("#opp-spirits > .card[data-instance-id]").length
        await clickSel(c.B, `#hand .card[data-card-id="${FILL[step]}"]`, 200)
        await press(c.B, "召喚", 200)
        await waitSel(c.B, '#choice-options .pay-sheet button[data-btn-role="primary"]', 3000).catch(() => {})
        const rec = startLayoutRecorder(c.A)
        const sub = [...c.B.querySelectorAll('#choice-options .pay-sheet button[data-btn-role="primary"]')].find((b) => vis(b) && !b.disabled)
        if (sub) { sub.click(); await sleep(200) }
        for (let t = 0; t < 4000 && c.A.querySelectorAll("#opp-spirits > .card[data-instance-id]").length <= before; t += 100) await sleep(100)
        await sleep(800)
        c.notes.push(rec.stop(`相手召喚 ${before}→${before + 1}体`))
      }
    },
  },
  {
    id: "motionStep", name: "20c 揺れ計測：ステップ・ターン移行（リフレッシュ回復を含む）", turn: "opp", phase: "main", motion: true,
    board: () => ({
      me: base({ field: { spirits: spirits(6, 4), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      const rec1 = startLayoutRecorder(c.A)
      await press(c.B, "アタックステップへ", 200)
      await sleep(800)
      c.notes.push(rec1.stop("相手メイン→アタック"))

      const rec2 = startLayoutRecorder(c.A)
      await press(c.B, "ターン終了", 200)
      for (let t = 0; t < 8000; t += 100) {
        const isMyTurn = (c.A.querySelector("#turn-info")?.textContent || "").includes("あなた")
        const activeMain = c.A.querySelector('#phase-bar .phase-step.active[data-phase="main"]')
        if (isMyTurn && activeMain) break
        await sleep(100)
      }
      await sleep(800)
      c.notes.push(rec2.stop("ターン移行＋リフレッシュ回復"))

      const rec3 = startLayoutRecorder(c.A)
      await press(c.A, "アタックステップへ", 200)
      await sleep(800)
      c.notes.push(rec3.stop("自分メイン→アタック"))
    },
  },
  {
    id: "motionScrollbar", name: "20d 揺れ計測：高さ超過でスクロールバー出現・消失", motion: true,
    board: () => ({
      me: base({ hand: [FILL[0], FILL[1], FILL[2]], field: { spirits: spirits(6), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      // 既存の場面で使っている別IDを20枚並べて手札を2段にし、画面の高さを確実に超えさせる（手札だけ差し替えて場の個体は維持する）
      const manyHand = [
        "SD06-001", "BS17-010", "BS17-019", "BS17-046", "BS01-030", "BS01-098",
        "BS12-083", "BS17-057", "BS21-055", "BS01-134", "BS14-092", "BS04-111",
        "BS16-X03", "BS01-050", "BS01-060", "BS01-002", "BS12-065", "BS16-001",
        "SD06-016", "BS06-081",
      ]
      const rec1 = startLayoutRecorder(c.A)
      await c.setup({ me: { hand: manyHand } })
      for (let t = 0; t < 3000 && c.A.querySelectorAll("#hand .card").length < 20; t += 100) await sleep(100)
      await sleep(800)
      c.notes.push(rec1.stop("高さ超過（手札3→20枚）"))

      const rec2 = startLayoutRecorder(c.A)
      await c.setup({ me: { hand: [FILL[0], FILL[1], FILL[2]] } })
      for (let t = 0; t < 3000 && c.A.querySelectorAll("#hand .card").length > 3; t += 100) await sleep(100)
      await sleep(800)
      c.notes.push(rec2.stop("高さ復帰（手札20→3枚）"))
    },
  },
  {
    id: "motionActionBox", name: "20e 揺れ計測：操作ボタンの箱（選択待ち・メイン→アタック→フラッシュ→ブロック待ち）", motion: true,
    board: () => ({
      me: base({ reserve: 8, hand: [FILL[0]], field: { spirits: spirits(2), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ reserve: 6, field: { spirits: spirits(2), nexuses: [] } }),
    }),
    run: async (c) => {
      const rec1 = startLayoutRecorder(c.A)
      await clickSel(c.A, "#hand .card", 1000)
      await sleep(500)
      const cancelBtn = [...c.A.querySelectorAll("#choice-options button, #action-buttons > button")].find(
        (b) => vis(b) && /やめる|キャンセル/.test(b.textContent || ""),
      )
      if (cancelBtn) cancelBtn.click()
      await sleep(500)
      c.notes.push(rec1.stop("選択待ち開閉"))

      const rec2 = startLayoutRecorder(c.A)
      await press(c.A, "アタックステップへ", 200)
      await sleep(500)
      c.notes.push(rec2.stop("自分メイン→アタック"))

      const rec3 = startLayoutRecorder(c.A)
      await clickSel(c.A, "#my-spirits .card.clickable", 1000)
      await find(c.B, "パス")
      await press(c.B, "パス", 200)
      await find(c.A, "パス")
      await sleep(500)
      c.notes.push(rec3.stop("アタック宣言→フラッシュ待ち"))

      const rec4 = startLayoutRecorder(c.A)
      await press(c.A, "パス", 200)
      await find(c.B, "ライフで受ける")
      await press(c.B, "ライフで受ける", 200)
      await find(c.A, "ターン終了")
      await press(c.A, "ターン終了", 200)
      await find(c.B, "アタックステップへ")
      await press(c.B, "アタックステップへ", 200)
      await clickSel(c.B, "#my-spirits .card.clickable", 2000)
      await find(c.A, "パス")
      await press(c.A, "パス", 200)
      await find(c.B, "パス")
      await press(c.B, "パス", 200)
      await find(c.A, "ライフで受ける")
      await sleep(500)
      c.notes.push(rec4.stop("ターン移行→相手アタック→ブロック待ち"))
    },
  },
  {
    id: "motionBurstSet", name: "20f 揺れ計測：召喚→バーストセット（自分・相手）", motion: true,
    board: () => ({
      me: base({ reserve: 8, hand: [FILL[0], "BS14-092"], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ reserve: 8, hand: ["BS14-092"], field: { spirits: spirits(3), nexuses: [] } }),
    }),
    run: async (c) => {
      const rec1 = startLayoutRecorder(c.A)
      await play(c, FILL[0], "召喚")
      await waitSel(c.A, '#choice-options .pay-sheet button[data-btn-role="primary"]', 3000).catch(() => {})
      const sub = [...c.A.querySelectorAll('#choice-options .pay-sheet button[data-btn-role="primary"]')].find((b) => vis(b) && !b.disabled)
      if (sub) { sub.click(); await sleep(200) }
      for (let t = 0; t < 4000 && c.A.querySelectorAll("#my-spirits .card").length < 4; t += 100) await sleep(100)
      await sleep(900)
      c.notes.push(rec1.stop("自分スピリット召喚"))

      const rec2 = startLayoutRecorder(c.A)
      await press(c.A, "バーストセット", 200)
      for (let t = 0; t < 4000 && !c.A.querySelector("#my-burst .burst-slot"); t += 100) await sleep(100)
      await sleep(900)
      c.notes.push(rec2.stop("自分バーストセット"))

      await press(c.A, "ターン終了", 200)
      await find(c.B, "バーストセット")
      await sleep(500)

      const rec3 = startLayoutRecorder(c.A)
      await press(c.B, "バーストセット", 200)
      for (let t = 0; t < 4000 && !c.A.querySelector("#opp-burst .burst-slot"); t += 100) await sleep(100)
      await sleep(900)
      c.notes.push(rec3.stop("相手バーストセット"))
    },
  },
  // マジック確認欄の静止画点検（フラッシュ専用マジックをクリックした直後）
  {
    id: "magicConfirm", name: "21a マジック使用の確認欄（フラッシュ専用）",
    board: () => ({
      me: base({ reserve: 6, hand: [BURST, "BS14-099", LAMP, GRIP], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ field: { spirits: spirits(3), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, `#hand .card[data-card-id="${BURST}"]`)
      await find(c.A, "使う")
      await find(c.A, "やめる")
    },
  },
  // マジック確認欄（両持ち：メイン効果を使う／フラッシュ効果を使う／やめる を1回にまとめる）
  {
    id: "magicConfirmDual", name: "21b マジック使用の確認欄（メイン＋フラッシュ）",
    board: () => ({
      me: base({ reserve: 6, hand: [LAMP, BURST, "BS14-099", GRIP], deck: [NEXUS, GRIP, GRIP, GRIP], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ field: { spirits: spirits(3), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, `#hand .card[data-card-id="${LAMP}"]`)
      await find(c.A, "メイン効果を使う")
      await find(c.A, "フラッシュ効果を使う")
      await find(c.A, "やめる")
    },
  },
  // マジック確認欄の総合検証（フラッシュ専用・メイン専用・両持ち × やめる／使う ＋ 揺れ計測）
  {
    id: "motionMagicConfirm", name: "21c 揺れ計測：マジック確認欄（フラッシュ専用・メイン専用・両持ち）", motion: true,
    board: () => ({
      me: base({ reserve: 8, hand: [BURST, "BS14-099", LAMP, GRIP], deck: [NEXUS, GRIP, GRIP, GRIP], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ field: { spirits: spirits(3), nexuses: [] } }),
    }),
    run: async (c) => {
      const handCount = () => c.A.querySelectorAll("#hand .card").length
      const mobile = isMobile(c)
      const boxSel = mobile ? "#card-dock-buttons button" : "#choice-options button"
      const closeConfirm = async () => {
        if (mobile) {
          // モバイルのドックは × で閉じる仕様（「やめる」ボタンは出さない）
          const hasCancel = [...c.A.querySelectorAll(boxSel)].some((b) => b.textContent?.includes("やめる"))
          if (hasCancel) throw new Error("モバイルのマジック確認ドックに「やめる」ボタンが残っている")
          await clickSel(c.A, "#card-dock-close", 400)
          return
        }
        ;(await find(c.A, "やめる", boxSel)).click(); await sleep(400)
      }

      // 1) フラッシュ専用：開く → 閉じる（何も起きない）
      const rec1 = startLayoutRecorder(c.A)
      await clickSel(c.A, `#hand .card[data-card-id="${BURST}"]`, 400)
      await find(c.A, "使う", boxSel)
      await closeConfirm()
      if (handCount() !== 4) throw new Error(`フラッシュ専用の閉じる操作で手札が変わった: ${handCount()}`)
      c.notes.push(rec1.stop("フラッシュ専用 確認→閉じる"))

      // 2) フラッシュ専用：開く → 使う → コスト支払い後に対象選択
      await clickSel(c.A, `#hand .card[data-card-id="${BURST}"]`, 400)
      ;(await find(c.A, "使う", boxSel)).click(); await sleep(400)
      await pressOpt(c.A, "この支払いで確定", 400)
      await waitSel(c.A, "#opp-spirits .card.targetable")
      await clickSel(c.A, "#opp-spirits .card.targetable", 800)
      if (handCount() !== 3) throw new Error(`フラッシュ専用の使用後に手札が減っていない: ${handCount()}`)

      // 3) メイン専用：開く → 閉じる（何も起きない）
      const rec2 = startLayoutRecorder(c.A)
      await clickSel(c.A, '#hand .card[data-card-id="BS14-099"]', 400)
      await find(c.A, "使う", boxSel)
      await closeConfirm()
      if (handCount() !== 3) throw new Error(`メイン専用の閉じる操作で手札が変わった: ${handCount()}`)
      c.notes.push(rec2.stop("メイン専用 確認→閉じる"))

      // 4) メイン専用：開く → 使う → コスト支払い後に対象選択
      await clickSel(c.A, '#hand .card[data-card-id="BS14-099"]', 400)
      ;(await find(c.A, "使う", boxSel)).click(); await sleep(400)
      await pressOpt(c.A, "この支払いで確定", 400)
      await waitSel(c.A, "#my-spirits .card.targetable")
      await clickSel(c.A, "#my-spirits .card.targetable", 800)
      if (handCount() !== 2) throw new Error(`メイン専用の使用後に手札が減っていない: ${handCount()}`)

      // 5) 両持ち（メイン＋フラッシュ）：1回の欄にまとまり閉じる操作で何も起きない
      const rec3 = startLayoutRecorder(c.A)
      await clickSel(c.A, `#hand .card[data-card-id="${LAMP}"]`, 400)
      await find(c.A, "メイン効果を使う", boxSel)
      await find(c.A, "フラッシュ効果を使う", boxSel)
      await closeConfirm()
      if (handCount() !== 2) throw new Error(`両持ちの閉じる操作で手札が変わった: ${handCount()}`)
      c.notes.push(rec3.stop("両持ち 確認→閉じる"))

      // 6) 両持ち：メイン効果を使う → デッキオープンへ進む
      await clickSel(c.A, `#hand .card[data-card-id="${LAMP}"]`, 400)
      ;(await find(c.A, "メイン効果を使う", boxSel)).click(); await sleep(400)
      await pressOpt(c.A, "この支払いで確定", 400)
      await find(c.A, "燃えさかる戦場", "#choice-options .card-pick-card")
      c.notes.push("全3種（フラッシュ専用・メイン専用・両持ち）の「やめる」／「使う」を確認済み")
    },
  },
  // 手動支払いの総合検証（スピリット召喚・マジック・効果配置 × リザーブ/場クリック・−取り消し・DOM同一性10回・揺れ計測）
  {
    id: "motionManualPay", name: "21d 揺れ計測：手動支払い（召喚・マジック・効果配置・DOM再生成なし）", motion: true,
    board: () => ({
      me: base({
        reserve: 4,
        hand: [GRIP, BURST, LAMP],
        deck: [NEXUS, GRIP, GRIP, GRIP],
        field: { spirits: [{ cardId: "BS01-002", cores: 3 }, { cardId: "BS01-002", cores: 2 }], nexuses: [{ cardId: NEXUS, cores: 2 }] },
      }),
      opp: base({ field: { spirits: spirits(2), nexuses: [] } }),
    }),
    run: async (c) => {
      const boxSel = isMobile(c) ? "#card-dock-buttons button" : "#choice-options button"
      const cancelPay = async () => {
        const inline = c.A.querySelector('#choice-options .pay-sheet [data-ps="cancel"]')
        if (inline && vis(inline)) { inline.click(); await sleep(300); return }
        const btn = c.A.querySelector("#btn-cancel-target")
        if (btn && vis(btn)) { btn.click(); await sleep(300) }
      }
      // 支払い方式を「手動」にする
      const modeBtn = c.A.querySelector("#btn-pay-mode")
      if (modeBtn && (modeBtn.textContent || "").includes("自動")) { modeBtn.click(); await sleep(200) }

      // 0) PC: 場のスピリットのコア増減ボタン「＋」を3回連続で押しても DOM が作り直されず3回とも効くこと（「−」3回で元に戻す）
      if (!isMobile(c)) {
        const cardEl = c.A.querySelector("#my-spirits .card")
        const btnsEl = cardEl?.querySelector(":scope > .core-buttons")
        const addBtn = btnsEl?.querySelector('button[data-core="add"]')
        if (!cardEl || !btnsEl || !addBtn) throw new Error("PC のスピリットに .core-buttons の「＋」が無い")
        const readCores = () => Number((cardEl.querySelector(".cores")?.textContent || "").match(/\d+/)?.[0] ?? 0)
        const beforeCores = readCores()
        for (let i = 0; i < 3; i++) {
          addBtn.click()
          await sleep(220)
          if (c.A.querySelector("#my-spirits .card") !== cardEl) throw new Error(`「＋」${i + 1}回目でカード DOM が作り直された`)
          if (cardEl.querySelector(":scope > .core-buttons") !== btnsEl) throw new Error(`「＋」${i + 1}回目で .core-buttons が作り直された`)
          if (btnsEl.querySelector('button[data-core="add"]') !== addBtn) throw new Error(`「＋」${i + 1}回目で「＋」ボタンが作り直された`)
        }
        const afterAdd = readCores()
        if (afterAdd !== beforeCores + 3) throw new Error(`「＋」3連打のコア数が想定外: ${beforeCores} → ${afterAdd}`)
        const remBtn = btnsEl.querySelector('button[data-core="remove"]')
        for (let i = 0; i < 3; i++) { remBtn.click(); await sleep(220) }
        if (readCores() !== beforeCores) throw new Error(`「−」3連打で元のコア数に戻らない: ${readCores()} !== ${beforeCores}`)
        c.notes.push(`PC コア「＋」3連打OK（${beforeCores}→${afterAdd}→${beforeCores}、カード/.core-buttons/＋ボタンすべて同一DOM維持）`)
      }

      // 1) スピリット召喚（置くコアあり）：リザーブ直接クリック・場クリック・−取り消し・＋/−10回でDOM同一性
      const rec1 = startLayoutRecorder(c.A)
      await play(c, GRIP, "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      const sheetText1 = c.A.querySelector("#choice-options .pay-sheet")?.textContent || ""
      if (!sheetText1.includes("支払い") || !sheetText1.includes("置くコア")) throw new Error(`支払い/置くコア表示が無い: ${sheetText1}`)
      if (sheetText1.includes("残りはリザーブから")) throw new Error("「残りはリザーブから」が残っている")
      if (!c.A.querySelector("#choice-options .pay-sheet .pay-soul-slot[hidden]")) throw new Error("ソウルコア用の隠し枠が無い")
      if (isMobile(c)) {
        for (const b of c.A.querySelectorAll("#choice-options .pay-sheet button")) {
          if (!vis(b)) continue
          const h = b.getBoundingClientRect().height
          if (h < 43.5) throw new Error(`スマホの支払いボタンが44px未満: ${b.textContent} (${h.toFixed(1)}px)`)
        }
      }

      const cardsBefore = [...c.A.querySelectorAll("#my-spirits .card, #my-nexuses .card")]
      if (cardsBefore.length < 3) throw new Error(`場のカード数が想定外: ${cardsBefore.length}`)

      // 盤面リザーブ直接クリック → −1 バッジ確認
      const matRes = c.A.querySelector("#mat-reserve-self")
      if (!matRes) throw new Error("#mat-reserve-self が無い")
      // 開いた時点でリザーブ分が入っている。「やり直す」で空にしてから手で選ぶ
      if (!matRes.querySelector(".pay-take-badge")) throw new Error("開いた時点でリザーブ分が入っていない")
      c.A.querySelector('#choice-options .pay-sheet [data-ps="reset"]').click(); await sleep(120)
      if (matRes.querySelector(".pay-take-badge")) throw new Error("「やり直す」で空にならない")
      matRes.click(); await sleep(120)
      if (matRes.querySelector(".pay-take-badge")?.textContent !== "−1") throw new Error(`リザーブの −1 バッジが出ない: ${matRes.querySelector(".pay-take-badge")?.textContent}`)

      // 盤面スピリット直接クリック → −1 バッジ確認 → − ボタンで取り消し
      const sp0 = c.A.querySelector("#my-spirits .card")
      sp0.click(); await sleep(120)
      if (sp0.querySelector(".pay-badge")?.textContent !== "−1") throw new Error(`スピリットの −1 バッジが出ない: ${sp0.querySelector(".pay-badge")?.textContent}`)
      c.A.querySelector('#choice-options .pay-sheet [data-ps="fld-"]')?.click(); await sleep(120)
      if (sp0.querySelector(".pay-badge")) throw new Error("− で取り消したのにバッジが残っている")

      // ＋／− を10回押しても場のカード DOM が作り直されないことを確認
      for (let i = 0; i < 5; i++) {
        c.A.querySelector('#choice-options .pay-sheet [data-ps="res-"]')?.click(); await sleep(40)
        c.A.querySelector('#choice-options .pay-sheet [data-ps="res+"]')?.click(); await sleep(40)
      }
      const cardsAfter10 = [...c.A.querySelectorAll("#my-spirits .card, #my-nexuses .card")]
      if (cardsAfter10.length !== cardsBefore.length || !cardsBefore.every((el, i) => el === cardsAfter10[i])) {
        throw new Error("＋／− を10回押した際に場のカード DOM が作り直された")
      }

      // 払い終える → 召喚ボタンが押せる状態＆Lv＋/−でも DOM 同一性を確認
      await fillPay(c.A); await sleep(150)
      const submitBtn = c.A.querySelector('#choice-options .pay-sheet [data-ps="submit"]')
      if (!submitBtn || submitBtn.disabled) throw new Error("払い終えても召喚ボタンが有効になっていない")
      for (let i = 0; i < 2; i++) {
        c.A.querySelector('#choice-options .pay-sheet [data-ps="res+"]')?.click(); await sleep(40)
        c.A.querySelector('#choice-options .pay-sheet [data-ps="res-"]')?.click(); await sleep(40)
      }
      const cardsAfterLv = [...c.A.querySelectorAll("#my-spirits .card, #my-nexuses .card")]
      if (!cardsBefore.every((el, i) => el === cardsAfterLv[i])) {
        throw new Error("置くコアの ＋／− で場のカード DOM が作り直された")
      }
      await cancelPay()
      c.notes.push(rec1.stop("召喚 手動支払い（＋/−10回）"))

      // 2) マジック（コストのみ）：確認欄→使う→手動支払いシート
      const rec2 = startLayoutRecorder(c.A)
      await clickSel(c.A, `#hand .card[data-card-id="${BURST}"]`, 300)
      ;(await find(c.A, "使う", boxSel)).click(); await sleep(300)
      await waitSel(c.A, "#choice-options .pay-sheet")
      const magicBefore = [...c.A.querySelectorAll("#my-spirits .card, #my-nexuses .card")]
      c.A.querySelector("#mat-reserve-self").click(); await sleep(100)
      c.A.querySelector("#my-spirits .card").click(); await sleep(100)
      await fillPay(c.A); await sleep(120)
      const magicSubmit = c.A.querySelector('#choice-options .pay-sheet [data-ps="submit"]')
      if (!magicSubmit || magicSubmit.disabled) throw new Error("マジックで払い終えても決定ボタンが有効になっていない")
      const magicAfter = [...c.A.querySelectorAll("#my-spirits .card, #my-nexuses .card")]
      if (!magicBefore.every((el, i) => el === magicAfter[i])) throw new Error("マジック手動支払いで場のカード DOM が作り直された")
      await cancelPay()
      c.notes.push(rec2.stop("マジック 手動支払い"))

      // 3) 効果配置（LAMP メイン効果 → 支払いシートで確定 → ネクサス配置シート）
      await clickSel(c.A, `#hand .card[data-card-id="${LAMP}"]`, 300)
      ;(await find(c.A, "メイン効果を使う", boxSel)).click(); await sleep(300)
      await waitSel(c.A, "#choice-options .pay-sheet")
      await fillPay(c.A); await sleep(150)
      c.A.querySelector('#choice-options .pay-sheet [data-ps="submit"]')?.click(); await sleep(500)
      await pickCard(c.A, "燃えさかる戦場", true, 400)
      await waitSel(c.A, "#choice-options .pay-sheet")
      c.notes.push("DOM同一性OK（＋/−10回・Lv操作・マジック・効果配置すべて再生成なし）")
    },
  },
  // 通知が消えた後に残る「通知履歴」の札が、相手の情報の行（ライフ・手札の枚数など）に重ならない（2027-01-02 ユーザー指摘）
  {
    id: "noticePill", name: "21f 通知履歴の札：相手の手札の枚数に重ならない", turn: "opp",
    board: () => ({
      me: base({ field: { spirits: spirits(2), nexuses: [] } }),
      opp: base({ reserve: 12, hand: ["BS04-111", "BS04-111", GRIP], deck: [GRIP, GRIP, GRIP, GRIP, GRIP, GRIP], field: { spirits: spirits(2), nexuses: [] } }),
    }),
    run: async (c) => {
      const overlap = (sel) => {
        const a = c.A.querySelector(sel)?.getBoundingClientRect()
        if (!a || a.width === 0) throw new Error(`${sel} が出ていない`)
        return [...c.A.querySelectorAll("#opp-info > span")].filter((s) => {
          const b = s.getBoundingClientRect()
          return b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        }).map((s) => s.textContent.trim())
      }
      await clickSel(c.B, '#hand .card[data-card-id="BS04-111"]', 150)
      await press(c.B, "メイン効果を使う", 150)
      await pressOpt(c.B, "この支払いで確定", 150)
      await waitSel(c.A, "#effect-notice-stack .notice-card")
      const card = overlap("#effect-notice-stack .notice-card")
      await press(c.B, "アタックステップへ", 500)
      await waitSel(c.A, "#notice-history-btn")
      const pill = overlap("#notice-history-btn")
      c.notes.push(`重なり：通知=${card.join("・") || "なし"} / 札=${pill.join("・") || "なし"}`)
      if (c.A.defaultView.innerWidth <= 768 && card.length + pill.length > 0) throw new Error(`通知・履歴の札が相手の情報に重なっている: ${[...card, ...pill].join("・")}`)
    },
  },
  // 通知のステップ同期検証（相手がメインでマジック3連発→即アタック。アタック後にメイン通知0件・履歴に3件残る）
  {
    id: "motionNoticeSync", name: "21e 揺れ計測：通知同期（相手マジック3連発→即アタック・履歴3件）", turn: "opp", motion: true,
    board: () => ({
      me: base({ field: { spirits: spirits(2), nexuses: [] } }),
      opp: base({
        reserve: 12,
        hand: ["BS04-111", "BS04-111", "BS04-111", GRIP],
        deck: [GRIP, GRIP, GRIP, GRIP, GRIP, GRIP, GRIP, GRIP],
        field: { spirits: spirits(2), nexuses: [] },
      }),
    }),
    run: async (c) => {
      const rec = startLayoutRecorder(c.A)
      // 相手がメインステップでマジックを3連発する
      for (let i = 0; i < 3; i++) {
        await clickSel(c.B, '#hand .card[data-card-id="BS04-111"]', 150)
        await press(c.B, "メイン効果を使う", 150)
        await pressOpt(c.B, "この支払いで確定", 150)
      }
      // メインステップ中は通知スタックにメインの通知が出ていることを確認
      await waitSel(c.A, '#effect-notice-stack .notice-card[data-notice-phase="main"]')
      const duringMain = c.A.querySelectorAll('#effect-notice-stack .notice-card[data-notice-phase="main"]').length
      // すぐアタックステップへ進む
      await press(c.B, "アタックステップへ", 500)
      // アタックステップ移行後、画面上にメインステップの通知は 0 件であること
      const mainAfterAttack = c.A.querySelectorAll('#effect-notice-stack .notice-card[data-notice-phase="main"]').length
      if (mainAfterAttack !== 0) {
        throw new Error(`アタックステップ移行後もメインの通知が画面に残っている: ${mainAfterAttack}件`)
      }
      // 履歴ボタンから履歴パネルを開き、メインのマジック3件すべてが履歴に残っていることを確認
      await clickSel(c.A, "#notice-history-btn", 300)
      await waitSel(c.A, "#notice-history-panel .notice-history-head")
      const historyItems = [...c.A.querySelectorAll('#notice-history-panel .notice-history-item[data-notice-phase="main"]')]
      if (historyItems.length !== 3) {
        throw new Error(`履歴に残ったメイン通知の件数が3件ではない: ${historyItems.length}件`)
      }
      const titles = historyItems.map((el) => el.querySelector(".notice-card-title")?.textContent?.trim() ?? "")
      const bodies = historyItems.map((el) => el.querySelector(".notice-card-body")?.textContent?.trim() ?? "")
      if (titles.some((t) => t.includes("（メイン）"))) {
        throw new Error(`見出しに「（メイン）」が残っている: ${titles.join(" / ")}`)
      }
      if (bodies.some((b) => b === "" || b.includes("デッキから2枚ドローする"))) {
        throw new Error(`履歴本文がログの行になっていない: ${bodies.join(" / ")}`)
      }
      c.notes.push(rec.stop("相手マジック3連発→即アタック→履歴開閉"))
      c.notes.push(`メイン中表示=${duringMain}件 / アタック移行後メイン表示=0件 / 履歴残存=${historyItems.length}件`)
      c.notes.push(`履歴見出し: ${titles[0]} / 履歴本文例: ${bodies[0].replace(/\n/g, " | ")}`)
    },
  },
  // アルティメット召喚の Lv 増減検証（既存のリザーブ − ＋ 行で Lv3→Lv4→Lv5 に上げて召喚）
  {
    id: "ultimateSummonLevel", name: "21f 揺れ計測：アルティメット召喚の Lv 選択（Lv3→Lv4→Lv5）", motion: true,
    board: () => ({
      me: base({
        reserve: 10,
        hand: ["BS24-059", GRIP],
        field: { spirits: [{ cardId: "SD06-001", cores: 2 }, { cardId: "SD06-001", cores: 2 }], nexuses: [] },
      }),
      opp: base({ field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const rec = startLayoutRecorder(c.A)
      await play(c, "BS24-059", "召喚")
      await waitSel(c.A, '#choice-options .pay-sheet [data-ps="res+"]')
      const cardsBefore = [...c.A.querySelectorAll("#my-spirits .card, #my-nexuses .card")]
      const meter = () => c.A.querySelector("#choice-options .pay-sheet .pay-meter.active .pay-stage-title")?.textContent ?? ""
      const lv3Text = meter()
      if (!lv3Text.includes("置くコア 1（Lv3）")) throw new Error(`初期見出しが 置くコア 1（Lv3） ではない: ${lv3Text}`)
      // ＋ を 2 回押して 1→3 コア（Lv4）
      for (let i = 0; i < 2; i++) {
        c.A.querySelector('#choice-options .pay-sheet [data-ps="res+"]')?.click()
        await sleep(80)
      }
      const lv4Text = meter()
      if (!lv4Text.includes("置くコア 3（Lv4）")) throw new Error(`＋2回で 置くコア 3（Lv4） に上がっていない: ${lv4Text}`)
      // さらに ＋ を 2 回押して 3→5 コア（Lv5）
      for (let i = 0; i < 2; i++) {
        c.A.querySelector('#choice-options .pay-sheet [data-ps="res+"]')?.click()
        await sleep(80)
      }
      const lv5Text = meter()
      if (!lv5Text.includes("置くコア 5（Lv5）")) throw new Error(`＋4回で 置くコア 5（Lv5） に上がっていない: ${lv5Text}`)
      // − で 1 回戻して 4（Lv4）、＋ で戻して 5（Lv5）
      c.A.querySelector('#choice-options .pay-sheet [data-ps="res-"]')?.click()
      await sleep(80)
      const backText = meter()
      if (!backText.includes("置くコア 4（Lv4）")) throw new Error(`− で 置くコア 4（Lv4） に戻っていない: ${backText}`)
      c.A.querySelector('#choice-options .pay-sheet [data-ps="res+"]')?.click()
      await sleep(80)
      // ＋／− で場のカード DOM が再生成されていないこと
      const cardsAfter = [...c.A.querySelectorAll("#my-spirits .card, #my-nexuses .card")]
      if (cardsAfter.length !== cardsBefore.length || !cardsBefore.every((el, i) => el === cardsAfter[i])) {
        throw new Error("リザーブ ＋／− で場のカード DOM が作り直された")
      }
      // 召喚を確定し、Lv5 で場に出たことを確認
      c.A.querySelector('#choice-options .pay-sheet [data-ps="submit"]')?.click()
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS24-059"]')
      const summoned = c.A.querySelector('#my-spirits .card[data-card-id="BS24-059"]')
      const summonedText = summoned?.textContent ?? ""
      if (!summonedText.includes("Lv5")) throw new Error(`召喚したアルティメットが Lv5 で出ていない: ${summonedText}`)
      c.notes.push(rec.stop("アルティメット召喚 Lv3→Lv4→Lv5"))
      c.notes.push(`推移: ${lv3Text} → ${lv4Text} → ${lv5Text}（戻し: ${backText}）→ 場にLv5で召喚確認`)
    },
  },
  // ブレイヴの単独召喚（置くコア数をリザーブ＋で増やせる）と直接合体（選ぶ欄が出ない）の検証
  {
    id: "braveSummonCores", name: "21g ブレイヴ単独召喚の置くコア選択＆直接合体", motion: true,
    board: () => ({
      me: base({
        reserve: 8,
        hand: [BRAVE1, BRAVE1, GRIP],
        field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      // 1) 単独召喚：支払いシートで置くコアを 1 → 3 に増やして召喚
      await play(c, BRAVE1, "召喚")
      await press(c.A, "スピリット状態で召喚", 300)
      await waitSel(c.A, '#choice-options .pay-sheet [data-ps="res+"]')
      const meter = () => c.A.querySelector("#choice-options .pay-sheet .pay-meter.active .pay-stage-title")?.textContent ?? ""
      const beforeText = meter()
      if (!beforeText.includes("置くコア 1")) throw new Error(`単独ブレイヴ初期表示が 置くコア 1 ではない: ${beforeText}`)
      for (let i = 0; i < 2; i++) {
        c.A.querySelector('#choice-options .pay-sheet [data-ps="res+"]')?.click()
        await sleep(80)
      }
      const afterText = meter()
      if (!afterText.includes("置くコア 3")) throw new Error(`＋2回で 置くコア 3 になっていない: ${afterText}`)
      c.A.querySelector('#choice-options .pay-sheet [data-ps="submit"]')?.click()
      await waitSel(c.A, `#my-spirits .card[data-card-id="${BRAVE1}"]`)
      const summoned = c.A.querySelector(`#my-spirits .card[data-card-id="${BRAVE1}"]`)
      const coreText = summoned?.querySelector(".stat-cores, .core-count")?.textContent ?? summoned?.textContent ?? ""
      if (!coreText.includes("3")) throw new Error(`単独召喚ブレイヴのコア数が 3 ではない: ${coreText}`)

      // 2) 直接合体：合体先を選んだら置くコア選択シートを出さずにそのまま合体する
      await play(c, BRAVE1, "召喚")
      ;(await find(c.A, "オードラン", "#choice-options button")).click()
      await sleep(500)
      if (c.A.querySelector("#choice-options .pay-sheet")) {
        throw new Error("ブレイヴの直接合体で支払いシートが出てしまった")
      }
      await waitSel(c.A, '#my-spirits .card[data-card-id="SD06-001"].has-brave')
      c.notes.push(`単独召喚: ${beforeText} → ${afterText}（コア3で召喚） / 直接合体: シートなし合体OK`)
    },
  },
  // 相手カードの疲労・回復の回転角検証（180deg ↔ 270deg の 90度回転であり 270度回らないこと）
  {
    id: "oppCardRotate", name: "21h 相手カードの疲労・回復の回転角（90度）", turn: "opp", phase: "attack", motion: true,
    board: () => ({
      me: base({ field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
      opp: base({ field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const angleOf = (el) => {
        const tf = c.A.defaultView.getComputedStyle(el).transform
        if (!tf || tf === "none") return 0
        const m = tf.match(/matrix\(([^)]+)\)/)
        if (!m) return 0
        const [a, b] = m[1].split(",").map(Number)
        return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
      }
      const measureRotate = async (action) => {
        const angles = []
        let active = true
        const tick = () => {
          const el = c.A.querySelector("#opp-spirits .card")
          if (el) angles.push(angleOf(el))
          if (active) c.A.defaultView.requestAnimationFrame(tick)
        }
        c.A.defaultView.requestAnimationFrame(tick)
        await action()
        await sleep(350)
        active = false
        let total = 0
        for (let i = 1; i < angles.length; i++) {
          let d = angles[i] - angles[i - 1]
          if (d > 180) d -= 360
          if (d < -180) d += 360
          total += d
        }
        return { start: Math.round(angles[0] ?? 0), end: Math.round(angles.at(-1) ?? 0), total: Math.round(total) }
      }
      // 1) 相手がアタックして疲労（180deg → 270deg、回転量 +90度）
      const rest = await measureRotate(async () => {
        await clickSel(c.B, "#my-spirits .card.clickable", 400)
      })
      if (Math.abs(rest.total) > 120) throw new Error(`疲労時の回転角が大きすぎる（270度回転疑い）: ${rest.total}度`)
      // バトルを終わらせて次の相手ターン（リフレッシュ）まで進める
      await press(c.A, "パス", 200)
      await press(c.B, "パス", 200)
      await press(c.A, "ライフで受ける", 350)
      await press(c.B, "ターン終了", 350)
      // 2) 自分ターン終了 → 相手のリフレッシュで回復（270deg → 180deg、回転量 -90度）
      const recover = await measureRotate(async () => {
        await press(c.A, "ターン終了", 400)
      })
      if (Math.abs(recover.total) > 120) throw new Error(`回復時の回転角が大きすぎる（270度回転疑い）: ${recover.total}度`)
      c.notes.push(`疲労: ${rest.start}°→${rest.end}°（累計 ${rest.total}°） / 回復: ${recover.start}°→${recover.end}°（累計 ${recover.total}°）`)
    },
  },
  // 起動ボタン出現時の揺れ（0px）と疲労スピリットのコア増減ボタン正位置検証
  {
    id: "activateAndCoreBtn", name: "21i 起動ボタン揺れなし＋疲労コアボタン正位置", motion: true,
    board: () => ({
      me: base({ reserve: 6, field: { spirits: [{ cardId: "SD06-005", cores: 3 }, { cardId: "SD06-001", cores: 2 }, { cardId: "SD06-001", cores: 2, isRested: true }], nexuses: [] } }),
      opp: base({ field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      // メインステップで疲労したスピリットの .core-buttons が画面に対して正位置（カード回転 + ボタン回転 ≡ 0°）か確認
      // スマホ（<=768px）はカード上に .core-buttons を出さず #card-dock でコア移動するため、PC幅でのみ検証する
      if (c.A.defaultView.innerWidth > 768) {
        const rested = c.A.querySelector("#my-spirits .card.rested")
        const btns = rested?.querySelector(".core-buttons")
        if (!rested || !btns) throw new Error(`疲労カード=${!!rested}, .core-buttons=${!!btns}`)
        const ang = (el) => {
          const tf = c.A.defaultView.getComputedStyle(el).transform
          const m = tf && tf.match(/matrix\(([^)]+)\)/)
          if (!m) return 0
          const [a, b] = m[1].split(",").map(Number)
          return Math.round(((Math.atan2(b, a) * 180) / Math.PI + 360) % 360)
        }
        const cardDeg = ang(rested)
        const btnDeg = ang(btns)
        const netDeg = (cardDeg + btnDeg) % 360
        c.notes.push(`疲労カード角度=${cardDeg}° / コアボタン相対=${btnDeg}° / 画面上=${netDeg}°`)
        if (netDeg !== 0) throw new Error(`疲労スピリットのコアボタンが傾いている: ${netDeg}°`)
      }

      const rec = startLayoutRecorder(c.A)
      // アタックステップへ進み、未疲労スピリットでアタック → フラッシュで SD06-005 に起動ボタンが出る
      await press(c.A, "アタックステップ", 300)
      await clickSel(c.A, '#my-spirits .card:not(.rested)[data-card-id="SD06-001"]', 350)
      await sleep(300)
      c.notes.push(rec.stop("起動ボタン出現"))
    },
  },
  // 対象なしマジック「使う」→エラー後に確認欄が残らないことの確認
  {
    id: "noTargetMagicCancel", name: "21j 対象なしマジック使用エラー後の復帰",
    board: () => ({
      me: base({ reserve: 6, hand: ["BS01-118"], field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
      opp: base({ field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS01-118"]', 250)
      const mainBtn = [...c.A.querySelectorAll("#choice-options button, #card-dock button")].find((b) => vis(b) && b.textContent.includes("メイン効果を使う"))
      if (!mainBtn) throw new Error("メイン効果を使うボタンが出ない")
      mainBtn.click()
      await sleep(500)
      const optsVisible = vis(c.A.querySelector("#choice-options"))
      const cancelVisible = vis(c.A.querySelector("#btn-cancel-target"))
      c.notes.push(`エラー後: choice-options表示=${optsVisible}, cancel-target表示=${cancelVisible}`)
      if (optsVisible) throw new Error("対象なしマジックのエラー後に確認欄が残っている")
    },
  },
  // 手札戻し（BS22-033 ジャコウ・キャット）vs 破壊（BS14-010）の演出タイミング実測
  {
    id: "bounceVsDestroyTiming", name: "21k 手札戻し vs 破壊の演出タイミング実測", motion: true,
    board: () => ({
      me: base({ reserve: 12, hand: ["BS22-033", "BS14-010"], field: { spirits: [], nexuses: [] } }),
      opp: base({ field: { spirits: [{ cardId: "SD06-001", cores: 2 }, { cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const measureSummonRemoval = async (cardId, vfxSel, label) => {
        const t0 = performance.now()
        let tLog = null, tVfx = null, tGone = null
        const initCount = c.A.querySelectorAll("#opp-spirits .card:not(.leave-hold)").length
        const initLogLen = c.A.querySelectorAll("#log-list > *").length
        let watching = true
        const poll = () => {
          const now = Math.round(performance.now() - t0)
          if (tLog === null && c.A.querySelectorAll("#log-list > *").length > initLogLen + 1) tLog = now
          if (tVfx === null && c.A.querySelector(vfxSel)) tVfx = now
          const curCards = c.A.querySelectorAll("#opp-spirits .card").length
          if (tGone === null && curCards < initCount) tGone = now
          if (watching) c.A.defaultView.requestAnimationFrame(poll)
        }
        c.A.defaultView.requestAnimationFrame(poll)
        await play(c, cardId, "召喚")
        await waitSel(c.A, '#choice-options .pay-sheet button[data-btn-role="primary"]', 2000).catch(() => {})
        const sub = [...c.A.querySelectorAll('#choice-options .pay-sheet button[data-btn-role="primary"]')].find((b) => vis(b) && !b.disabled)
        if (sub) { sub.click(); await sleep(100) }
        // 対象選択待ちが出たら最初の相手スピリットを選ぶ
        await sleep(300)
        const target = c.A.querySelector("#opp-spirits .card.targetable")
        const tPick = target ? Math.round(performance.now() - t0) : null
        if (target) target.click()
        for (let i = 0; i < 60 && (tVfx === null || tGone === null); i++) await sleep(100)
        await sleep(500)
        watching = false
        c.notes.push(`[${label}] pick=${tPick ?? "-"}ms log=${tLog ?? "-"}ms vfx=${tVfx ?? "-"}ms gone=${tGone ?? "-"}ms (vfx-pick=${tVfx != null && tPick != null ? tVfx - tPick : "-"}ms, gone-vfx=${tGone != null && tVfx != null ? tGone - tVfx : "-"}ms)`)
      }
      await measureSummonRemoval("BS22-033", ".pc-vfx-bounce-ripple", "手札戻し(BS22-033)")
      await sleep(1200)
      await measureSummonRemoval("BS14-010", ".pc-vfx-destroy-slash", "破壊(BS14-010)")
    },
  },
  // Uトリガー結果演出 → ライフ減少の順に見えることの検証（#1114）
  {
    id: "uTriggerLifeOrder", name: "21l Uトリガー結果→ライフ減少の表示順", phase: "attack", motion: true,
    board: () => ({
      me: base({ field: { spirits: [{ cardId: "BS25-X03", cores: 3 }, { cardId: "SD06-001", cores: 1 }], nexuses: [] } }),
      opp: base({ deck: ["SD06-001", "SD06-001", "SD06-001"], field: { spirits: [], nexuses: [] } }),
    }),
    run: async (c) => {
      const t0 = performance.now()
      let tUt = null, lifeAtUt = null, tLifeDrop = null, tLifeVfx = null
      const readLife = () => c.A.querySelector("#opp-info .life")?.textContent?.trim() ?? ""
      let watching = true
      const poll = () => {
        const now = Math.round(performance.now() - t0)
        if (tUt === null && c.A.querySelector(".pc-vfx-ut-stage")) {
          tUt = now
          lifeAtUt = readLife()
        }
        if (tLifeDrop === null && readLife().includes("4")) tLifeDrop = now
        if (tLifeVfx === null && c.A.querySelector(".pc-vfx-life-burst, .pc-vfx-life-num")) tLifeVfx = now
        if (watching) c.A.defaultView.requestAnimationFrame(poll)
      }
      c.A.defaultView.requestAnimationFrame(poll)
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS25-X03"]', 200)
      for (let i = 0; i < 70 && tLifeDrop === null; i++) await sleep(100)
      await sleep(600)
      watching = false
      c.notes.push(`Uトリガー開始=${tUt ?? "-"}ms(相手ライフ=${lifeAtUt ?? "-"}) / ライフ減少表示=${tLifeDrop ?? "-"}ms / ライフVFX=${tLifeVfx ?? "-"}ms`)
      if (tUt !== null && tLifeDrop !== null && tLifeDrop <= tUt + 500) {
        throw new Error(`Uトリガー結果より先にライフが減った: ut=${tUt}ms, lifeDrop=${tLifeDrop}ms`)
      }
    },
  },
  // 相手・疲労・重疲労のカードで、ソウルコアの印がコアの数や BP に重なった（2026-12-13）。ソウルコアは1人1個なので、印だけを全部のカードに足して見る
  {
    id: "soulBadgeSpot", expectNoStateVfx: true, name: "21t ソウルコアの印が BP・コアの数・コストに重ならない（自分・相手 × 通常・疲労・重疲労）",
    board: () => {
      const field = () => ({ spirits: [{ cardId: FILL[0], cores: 3 }, { cardId: FILL[0], cores: 3, isRested: true }, { cardId: FILL[0], cores: 3 }, { cardId: FILL[2], cores: 3, braves: [BRAVE1], isRested: true }], nexuses: [] })
      return { me: base({ field: field() }), opp: base({ field: field() }) }
    },
    run: async (c) => {
      const rectsOf = (el) => { const r = c.A.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter((x) => x.width > 0) }
      const bad = []
      for (const zone of ["#my-spirits", "#opp-spirits"]) {
        const cards = [...c.A.querySelectorAll(`${zone} .card[data-card-id]`)]
        cards[2].classList.add("rested", "heavy-rested")
        for (const el of cards) el.appendChild(Object.assign(c.A.createElement("div"), { className: "soul-core-badge" }))
        await sleep(700)
        cards.forEach((el, i) => {
          const b = el.querySelector(".soul-core-badge").getBoundingClientRect()
          for (const part of el.querySelectorAll(".cores, .stat-bp, .cost-badge")) {
            for (const r of part.className.includes("cost-badge") ? [part.getBoundingClientRect()] : rectsOf(part)) {
              const w = Math.min(b.right, r.right) - Math.max(b.left, r.left), h = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top)
              if (w > 4 && h > 4) bad.push(`${zone}[${i}] ${part.className} に ${Math.round(w)}×${Math.round(h)}px`)
            }
          }
        })
      }
      if (bad.length) throw new Error(`印が重なった：${bad.join("、")}`)
      c.notes.push("印は BP・コアの数・コストに重なっていない OK")
    },
  },
  // 複数シンボル（2〜3個）のスピリット・ネクサスで、シンボル列がコア数・Lv・BP に被った（#1283。PC のスピリット／スマホのネクサスで報告）
  {
    id: "multiSymbolCores", name: "21u 複数シンボル（2〜3個）のコア数がシンボルと被らない（自分・相手 × スピリット・ネクサス × 通常・疲労・重疲労）",
    board: () => {
      const field = () => ({
        spirits: [
          { cardId: "BS05-X19", cores: 3 }, // 聖皇ジークフリーデン（赤白2シンボル）
          { cardId: "BS55-XX01", cores: 3 }, // 絶対なる幻龍神アマテラス・ドラゴン（赤3シンボル）
          { cardId: "BS05-X19", cores: 3, isRested: true },
          { cardId: "BS05-X19", cores: 3 },
        ],
        nexuses: [
          { cardId: "BS14-075", cores: 2 }, // 焔竜の城塞都市（赤2シンボル）
          { cardId: "BS13-072", cores: 2, isRested: true }, // 未完成の古代戦艦：羅針盤（青2シンボル）
        ],
      })
      return { me: base({ field: field() }), opp: base({ field: field() }) }
    },
    run: async (c) => {
      const rectsOf = (el) => { const r = c.A.createRange(); r.selectNodeContents(el); return [...r.getClientRects()].filter((x) => x.width > 0) }
      const bad = []
      for (const zone of ["#my-spirits", "#opp-spirits", "#my-nexuses", "#opp-nexuses"]) {
        const cards = [...c.A.querySelectorAll(`${zone} .card[data-card-id]`)]
        if (zone.endsWith("spirits")) cards[3].classList.add("rested", "heavy-rested")
        await sleep(700)
        cards.forEach((el, i) => {
          const s = el.querySelector(".symbols")?.getBoundingClientRect()
          if (!s) return
          for (const part of el.querySelectorAll(".cores, .stat-lv, .stat-bp")) {
            for (const r of rectsOf(part)) {
              const w = Math.min(s.right, r.right) - Math.max(s.left, r.left), h = Math.min(s.bottom, r.bottom) - Math.max(s.top, r.top)
              if (w > 2 && h > 2) bad.push(`${zone}[${i}] ${part.className} に ${Math.round(w)}×${Math.round(h)}px`)
            }
          }
        })
      }
      if (bad.length) throw new Error(`シンボルが重なった：${bad.join("、")}`)
      c.notes.push("シンボルはコア数・Lv・BP に重なっていない OK")
    },
  },
  // §8.4 ソウルコアUI（各所の画像印・自動支払い不使用の注意・手動支払い別札）
  {
    id: "soulCoreUi", name: "21m ソウルコアUI（画像印・自動不使用注意・手動別札）",
    board: () => ({
      // リザーブ4（通常3＋ソウル1）＋場1（通常1）＝通常4・合計5。手札 SD06-005 はコスト5・赤1軽減→実効コスト4＋維持1＝計5でソウルコア必須
      me: base({ reserve: 4, soulCore: "reserve", hand: ["SD06-005"], field: { spirits: [{ cardId: "SD06-001", cores: 1 }], nexuses: [] } }),
      opp: base({ trashCores: 2, soulCore: "trash", field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      // 1) メインステップ：自分リザーブ・相手トラッシュにソウルコア画像印があること、PC幅ならスピリットにソウルコア移動ボタンがあること
      const oppTrashImg = c.A.querySelector("#mat-trash-opp .soul-core-inline, #opp-info .soul-core-inline")
      const myResImg = c.A.querySelector("#mat-reserve-self .soul-core-inline, #my-info .soul-core-inline")
      // PC のリザーブはコアの並びの最後の1個がソウルコアで、数の横には出さない
      if (!isMobile(c)) {
        const row = [...c.A.querySelectorAll("#mat-reserve-self .mat-cores img")].map((i) => i.alt)
        const head = c.A.querySelector("#mat-reserve-self .mat-head-soul")
        if (row.length !== 4 || row.filter((a) => a === "[ソウルコア]").length !== 1 || row[3] !== "[ソウルコア]") throw new Error(`リザーブの並びが違う: ${JSON.stringify(row)}`)
        if (head && vis(head)) throw new Error("リザーブの数の横にもソウルコアの印が出ている")
      } else if (!vis(c.A.querySelector("#mat-reserve-self .mat-head-soul"))) throw new Error("スマホのリザーブにソウルコアの印が見えない")
      if (!myResImg || !oppTrashImg) throw new Error(`ソウルコア画像印が足りない: myRes=${!!myResImg}, oppTrash=${!!oppTrashImg}`)
      if (c.A.defaultView.innerWidth > 768) {
        const moveSoulImg = c.A.querySelector('#my-spirits .core-buttons button[data-core="add-soul"] img.soul-core-inline')
        if (!moveSoulImg) throw new Error("メインステップのソウルコア移動ボタンに画像がない")
      }
      // 2) 手札 SD06-005 をクリック → スマホは #card-dock の召喚ボタンを押す → 通常コア不足＋ソウルコア可の注意表示とリザーブソウルコア別札が出る
      await clickSel(c.A, '#hand .card[data-card-id="SD06-005"]', 300)
      const dockSummon = [...c.A.querySelectorAll("#card-dock button")].find((b) => vis(b) && b.textContent.includes("召喚"))
      if (dockSummon) {
        dockSummon.click()
        await sleep(300)
      }
      const warn = c.A.querySelector("#choice-options .pay-soul-slot.warn")
      const chip = c.A.querySelector('#choice-options .pay-soul-chip[data-ps="soul-res"]')
      if (!warn || warn.hidden) throw new Error("通常コア不足時のソウルコア注意表示が出ていない")
      if (!chip) throw new Error("支払いシートにリザーブのソウルコア別札が出ていない")
      // 3) 別札クリックで選択状態に切り替わること
      chip.click()
      await sleep(200)
      const selectedChip = c.A.querySelector('#choice-options .pay-soul-chip.selected[data-ps="soul-res"]')
      if (!selectedChip) throw new Error("リザーブのソウルコア別札が選択状態にならない")
      c.notes.push("ソウルコア画像印・自動不使用注意・手動別札トグル OK")
    },
  },
  // トップ画面の「オンライン N」を /api/lobby?ref=... の返事から表示する確認
  {
    id: "lobbyOnline", name: "21n トップ画面のオンライン数（/api/lobby?ref= から表示）",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      // 対戦からの自動再接続を切ってトップ画面（#lobby）へ遷移し、読み込み完了を待つ
      c.A.defaultView.sessionStorage.clear()
      c.A.defaultView.localStorage.clear()
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("トップ画面の読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/"
      })
      const win = frame.contentWindow
      const doc = frame.contentDocument
      // 実際の /api/lobby リクエストを観測し、ref= が付いているか＆サーバーが online を返すか確認
      const origFetch = win.fetch.bind(win)
      let seenUrl = ""
      let serverOnline = undefined
      let fetchCount = 0
      win.fetch = async (input, init) => {
        const url = typeof input === "string" ? input : input?.url ?? ""
        const res = await origFetch(input, init)
        if (url.startsWith("/api/lobby")) {
          fetchCount++
          const data = await res.clone().json()
          serverOnline = data.online
          seenUrl = url
        }
        return res
      }
      // 1回目の /api/lobby ポーリングを待つ
      for (let i = 0; i < 40 && fetchCount < 1; i++) await sleep(150)
      if (!seenUrl || !seenUrl.includes("?ref=")) throw new Error(`/api/lobby に ?ref= が付いていない: ${seenUrl}`)
      const el = doc.getElementById("online-count")
      if (!el) throw new Error("#online-count が見つからない")
      if (typeof serverOnline === "number") {
        await sleep(200)
        if (el.classList.contains("hidden") || !el.textContent?.includes(`オンライン ${serverOnline}`)) {
          throw new Error(`サーバーの online=${serverOnline} が表示されていない: ${el.textContent}`)
        }
        c.notes.push(`実サーバー /api/lobby?ref=... で online=${serverOnline} を表示確認 OK`)
      } else {
        throw new Error(`サーバーが online を返していない: ${seenUrl}`)
      }
    },
  },
  // #1277・#1281：AI対戦の開始ボタン2つ（デッキ選んで／ランダム）とデッキ名表示・編見出し
  {
    id: "aiDeckRandomEra", name: "21s AI対戦の開始ボタン2つとデッキ名表示",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      c.A.defaultView.sessionStorage.clear()
      c.A.defaultView.localStorage.clear()
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("トップ画面の読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/"
      })
      const doc = frame.contentDocument
      for (let i = 0; i < 40 && doc.querySelectorAll("#ai-deck-random-range option").length < 13; i++) await sleep(150)
      const range = doc.getElementById("ai-deck-random-range")
      if (!range || range.options.length !== 13) throw new Error(`範囲セレクトの選択肢が13でない: ${range?.options.length}`)
      // 開始ボタンは2つ：選んだデッキで開始／範囲から抽選して開始
      const startBtn = doc.getElementById("start-ai-btn")
      const randomBtn = doc.getElementById("ai-random-start-btn")
      if (!startBtn?.textContent.includes("デッキ選んで対戦する")) throw new Error(`選んで対戦ボタンが無い: ${startBtn?.textContent}`)
      if (!randomBtn?.textContent.includes("ランダム対戦する")) throw new Error(`ランダム対戦ボタンが無い: ${randomBtn?.textContent}`)
      if (doc.getElementById("ai-deck-random-btn")) throw new Error("旧トグルボタンが残っている")
      // AIデッキ欄は名前が先頭で、編バッジが無く、名前が省略表示になっていない
      const trigger = doc.getElementById("ai-deck-visual-btn")
      if (trigger && vis(trigger)) {
        const nameEl = trigger.querySelector(".ai-deck-name")
        if (!nameEl?.textContent) throw new Error("AIデッキ名が表示されていない")
        if (trigger.querySelector(".ai-deck-era, .deck-case-era")) throw new Error("AIデッキ欄に編バッジが残っている")
        const firstText = [...trigger.children].find((el) => el.textContent.trim())?.textContent.trim()
        if (firstText !== nameEl.textContent.trim()) throw new Error(`デッキ名が先頭でない: ${trigger.textContent}`)
        const nameStyle = doc.defaultView.getComputedStyle(nameEl)
        if (nameStyle.whiteSpace === "nowrap" || nameStyle.textOverflow === "ellipsis") throw new Error("デッキ名が省略表示になっている")
        if (nameEl.scrollWidth > nameEl.clientWidth + 1) throw new Error(`デッキ名が欄からはみ出している: ${nameEl.scrollWidth}/${nameEl.clientWidth}`)
        c.notes.push(`AIデッキ名「${nameEl.textContent}」が先頭・折り返し表示 OK`)
        // デッキ選択モーダル：編見出しでの区分けは残し、ケースの編バッジは無い
        trigger.click()
        await sleep(400)
        const headings = [...doc.querySelectorAll(".dp-era-heading")].filter(vis)
        const badges = [...doc.querySelectorAll(".deck-case-era")].filter(vis)
        if (headings.length === 0) throw new Error("デッキ選択モーダルに環境区分の見出しが無い")
        if (badges.length !== 0) throw new Error(`デッキケースに編バッジが残っている: ${badges.length}件`)
        c.notes.push(`環境区分の見出し${headings.length}件・ケースの編バッジなし OK`)
        doc.querySelector(".dp-close")?.click()
        await sleep(300)
      }
      // スマホではAI対戦欄までスクロールして撮る
      if (doc.defaultView.innerWidth < 900) doc.querySelector(".mode-ai")?.scrollIntoView()
      await sleep(200)
      c.notes.push("AI対戦の開始ボタン2つ（範囲13択）OK")
    },
  },
  // #1285：ランダム対戦の範囲指定（選択したデッキだけを相手にする／候補件数／保存）
  {
    id: "aiDeckRandomScope", name: "21v ランダム対戦の範囲指定（選択したデッキだけを相手にする・候補件数）",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      const win = c.A.defaultView
      win.sessionStorage.clear()
      win.localStorage.clear()
      // マイデッキ1つ（40枚）と、保存済みの範囲指定（選択デッキだけ ON、候補は自作＋SD02）を仕込む
      win.localStorage.setItem("bsweb:decks", JSON.stringify([
        { name: "範囲テスト", cards: { "BS01-001": 40 }, updatedAt: "2026-12-15T00:00:00.000Z" },
      ]))
      win.localStorage.setItem("bsweb:aiRandomScope", JSON.stringify({
        selectedOnly: true, selectedValues: ["custom:範囲テスト", "sd02"], rangeValue: "all",
      }))
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("トップ画面の読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/"
      })
      const doc = frame.contentDocument
      for (let i = 0; i < 40 && !doc.getElementById("ai-deck-random-count")?.textContent; i++) await sleep(150)
      const selectedOnly = doc.getElementById("ai-random-selected-only")
      const range = doc.getElementById("ai-deck-random-range")
      const count = doc.getElementById("ai-deck-random-count")
      const pickBtn = doc.getElementById("ai-random-pick-btn")
      if (!selectedOnly?.checked) throw new Error("保存した「選択したデッキだけ」が復元されていない")
      if (count.textContent !== "候補 2件") throw new Error(`選択デッキだけの候補件数が2でない: ${count.textContent}`)
      if (!range.disabled) throw new Error("選択デッキだけのときに編範囲セレクトが無効化されていない")
      if (doc.getElementById("ai-random-exclude-starters") || doc.getElementById("ai-random-exclude-sd")) {
        throw new Error("構築済み・SDの除外チェックが残っている")
      }
      if (!pickBtn.textContent.includes("2件選択中")) throw new Error(`選択件数表示が無い: ${pickBtn.textContent}`)
      c.notes.push("保存復元・候補2件・編範囲の無効化 OK")
      // 候補選択モーダル：選択中の2件に印が付き、クリックで切り替わる
      pickBtn.click()
      await sleep(400)
      const marked = [...doc.querySelectorAll(".deck-case .deck-case-check")].filter(vis)
      if (marked.length !== 2) throw new Error(`候補の印が2件でない: ${marked.length}`)
      // ヘッダーの3ボタンが潰れて縦長になっていないこと（#1290。スマホで文字が縦に並んでいた）
      const headBtns = [...doc.querySelectorAll(".dp-head-actions button")].filter(vis)
      if (headBtns.length !== 3) throw new Error(`ヘッダーボタンが3つでない: ${headBtns.length}`)
      for (const b of headBtns) {
        const r = b.getBoundingClientRect()
        if (r.height > 48 || r.width < r.height * 1.5) {
          throw new Error(`ヘッダーボタンが縦長: ${b.textContent} ${Math.round(r.width)}×${Math.round(r.height)}`)
        }
      }
      c.notes.push("候補モーダルのヘッダーボタンが横書きで収まる OK")
      const sjCase = doc.querySelector('.deck-case[data-deck-value="sj13_robo"] .deck-case-select')
      if (!sjCase) throw new Error("構築済み（SJ13）のケースが候補選択に出ていない")
      sjCase.click()
      await sleep(300)
      if (!doc.querySelector(".dp-title")?.textContent.includes("3件選択中")) {
        throw new Error(`クリックで候補が増えていない: ${doc.querySelector(".dp-title")?.textContent}`)
      }
      doc.querySelector(".dp-close")?.click()
      await sleep(300)
      if (count.textContent !== "候補 3件") throw new Error(`候補追加後の件数が3でない: ${count.textContent}`)
      const saved = JSON.parse(win.localStorage.getItem("bsweb:aiRandomScope"))
      if (!saved.selectedValues.includes("sj13_robo")) throw new Error("選択デッキが保存されていない")
      c.notes.push("候補モーダルの印・追加・保存 OK")
      // トグルを切ると編範囲（全区分）の候補に戻る
      selectedOnly.click()
      await sleep(200)
      if (range.disabled) throw new Error("トグルOFFで編範囲セレクトが有効になっていない")
      if (count.textContent === "候補 3件") throw new Error(`トグルOFFでも候補が選択集合のまま: ${count.textContent}`)
      // トグルを有効にするとデッキ棚のウィンドウが出て、そこでチェックを付けられる
      selectedOnly.click()
      await sleep(400)
      const backdrop = doc.getElementById("pc-deck-picker-backdrop")
      if (!backdrop || backdrop.classList.contains("hidden")) {
        throw new Error("トグルを有効にしてもデッキ棚のウィンドウが出ていない")
      }
      if (!doc.querySelector(".dp-title")?.textContent.includes("3件選択中")) {
        throw new Error(`棚の選択件数が3でない: ${doc.querySelector(".dp-title")?.textContent}`)
      }
      doc.querySelector(".dp-close")?.click()
      await sleep(300)
      if (count.textContent !== "候補 3件") throw new Error(`再度有効化後の候補件数が3でない: ${count.textContent}`)
      c.notes.push("トグルOFFで編範囲に戻る・有効化で棚が開く OK")
      // 撮影用に候補選択モーダルを開いた状態で終わる（ヘッダーボタンの見た目確認。#1290）
      pickBtn.click()
      await sleep(400)
    },
  },
  // #1277：魂交換ボタン（ソウルコア画像＋交換）と Lv 表示の色
  {
    id: "soulSwapLvColor", expectNoStateVfx: true, name: "21t 魂交換ボタンとLv表示の色",
    board: () => ({
      me: base({
        reserve: 5, soulCore: "reserve", hand: [],
        field: { spirits: [{ cardId: "BS10-X01", cores: 10 }, { cardId: "BS16-003", cores: 5 }, { cardId: "SD06-001", cores: 1 }], nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      // Lv4（BS10-X01 コア10）と Lv3（BS16-003 コア5）の色クラス
      const lv4 = c.A.querySelector('#my-spirits .card[data-card-id="BS10-X01"] .stat-lv')
      const lv3 = c.A.querySelector('#my-spirits .card[data-card-id="BS16-003"] .stat-lv')
      if (!lv4?.classList.contains("lv-color-4")) throw new Error(`Lv4表示に lv-color-4 が無い: ${lv4?.className}`)
      if (!lv3?.classList.contains("lv-color-3")) throw new Error(`Lv3表示に lv-color-3 が無い: ${lv3?.className}`)
      // ソウルコアを載せて魂交換ボタンを出す
      await clickSel(c.A, '#my-spirits .card[data-card-id="SD06-001"]', 350)
      await clickSel(c.A, '#card-dock button[title="リザーブの[ソウルコア]をこの個体に置く"], #my-spirits button[data-core="add-soul"]', 450)
      // スマホはドックに出る（ドックでも画像が落ちないこと）。置いた直後のドックが閉じていたら押し直す
      if (isMobile(c) && ![...c.A.querySelectorAll("#card-dock button")].some((b) => vis(b) && b.textContent.includes("交換"))) {
        await clickSel(c.A, '#my-spirits .card[data-card-id="SD06-001"]', 350)
      }
      const swap = [...c.A.querySelectorAll(".soul-swap-badge, #card-dock button")].find((b) => vis(b) && b.textContent.includes("交換"))
      if (!swap) throw new Error("魂交換ボタンが出ていない")
      if (!swap.querySelector("img.soul-core-inline")) throw new Error("魂交換ボタンにソウルコア画像が無い")
      c.notes.push("魂交換ボタン（画像＋交換）・Lv色クラス OK")
    },
  },
  // F8（BS31-088-2）：トラッシュからソウルコアで召喚できるカードがある場面（枚数印＋一覧の召喚ボタン）
  {
    id: "trashSummonable", name: "21o トラッシュ召喚可能（枚数印＋一覧の召喚ボタン）",
    board: () => ({
      me: base({
        reserve: 5,
        soulCore: "reserve",
        trashCards: ["BS31-023", "BS01-002"],
        field: { spirits: spirits(2, 0, 2), nexuses: [{ cardId: "BS31-088", cores: 1 }] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      const matTrash = c.A.querySelector("#mat-trash-self.usable")
      if (!matTrash) throw new Error("#mat-trash-self に .usable 印が付いていない")
      await clickSel(c.A, "#mat-trash-self", 350)
      await waitSel(c.A, "#trash-content .trash-summon-btn")
      const btns = [...c.A.querySelectorAll("#trash-content .trash-summon-btn")].filter(vis)
      if (btns.length !== 1) throw new Error(`召喚ボタンの数が1ではない: ${btns.length}`)
      const cardId = btns[0].closest(".trash-card-item")?.querySelector(".card")?.dataset.cardId
      if (cardId !== "BS31-023") throw new Error(`召喚ボタンの対象が違う: ${cardId}`)
      if (isMobile(c)) {
        const h = btns[0].getBoundingClientRect().height
        if (h < 44) throw new Error(`スマホの召喚ボタンが44px未満: ${Math.round(h)}px`)
      }
      c.notes.push("トラッシュ枚数印・召喚対象のみ召喚ボタン表示 OK")
    },
  },
  // CB04 u03（FC4-2）：オープンした中から【チェンジ】を選び、コストを支払わずに使って入れ替える
  {
    id: "cb04OpenChange", name: "54a CB04-050 海賊レッシャー（オープンした【チェンジ】を使って入れ替える）", phase: "attack",
    board: () => ({
      me: base({
        reserve: 0, deck: ["SD42-CP09", "BS01-002", "CB04-003", GRIP, GRIP], hand: [],
        field: { spirits: [{ cardId: "CB04-050", cores: 3 }, { cardId: "SD42-006", cores: 1, isRested: true }], nexuses: [] },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 1 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB04-050"]', 1200)
      await press(c.A, "発動する", 1200)
      await waitSel(c.A, "#choice-options .card-pick-card")
      if (c.A.querySelectorAll("#choice-options .card-pick-card:not(.is-off)").length !== 2) throw new Error("【チェンジ】の無いカードが選べてしまう")
      const src = c.A.querySelector(".card-pick-effect")?.textContent || ""
      if (!src.includes("アタック時")) throw new Error(`何の効果かが『アタック時』の文でない: ${src}`)
      await clickSel(c.A, '#choice-options .card-pick-card[data-pick-key="0"]', 300)
      await clickSel(c.A, "#choice-options [data-pick-confirm]", 1500)
      const swap = '#my-spirits .card.targetable[data-card-id="SD42-006"]'
      await waitSel(c.A, swap)
      await clickSel(c.A, swap, 1500)
      await waitSel(c.A, '#my-spirits .card[data-card-id="SD42-CP09"]')
      await waitSel(c.A, '#hand .card[data-card-id="SD42-006"]')
      c.notes.push("オープン→【チェンジ】→入れ替え OK")
    },
  },
  // 『アタック時』の選択なのに【チェンジ】の文が出ていた（CARD_PICK.md §3 の1）
  {
    id: "lessherPick", name: "54a2 海賊レッシャーの『アタック時』で選んでいるところ（選べないカードつき・アタック中）", phase: "attack",
    board: () => ({
      me: base({
        deck: ["SD42-CP09", "BS01-002", "CB04-003", GRIP, GRIP],
        field: { spirits: [{ cardId: "CB04-050", cores: 3 }, { cardId: "SD42-006", cores: 1, isRested: true }], nexuses: [] },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 1 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB04-050"]', 1200)
      await press(c.A, "発動する", 1200)
      await waitSel(c.A, "#choice-options .card-pick-card")
    },
  },
  // CB04 u03（FC4-2）：アタック中のフラッシュで手札の【チェンジ】を使い、入れ替えずに召喚する
  {
    id: "cb04ChangeSummon", name: "54b CB04-X03 激情態（【チェンジ】の後、入れ替えずに召喚する）", phase: "attack",
    board: () => ({
      me: base({
        reserve: 3, hand: ["CB04-003", GRIP],
        field: { spirits: [{ cardId: "CB04-X03", cores: 5 }, { cardId: "SD42-006", cores: 1, isRested: true }], nexuses: [] },
      }),
      opp: base({ field: { spirits: [], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB04-X03"]', 1200)
      await press(c.B, "パス")
      if (isMobile(c)) {
        await clickSel(c.A, '#my-spirits .card[data-card-id="CB04-X03"]', 600)
        ;(await find(c.A, "起動", "#card-dock-buttons button")).click()
      } else await clickSel(c.A, '#my-spirits .card[data-card-id="CB04-X03"] .activate-badge', 300)
      await waitSel(c.A, '#hand .card.targetable[data-card-id="CB04-003"]')
      if (c.A.querySelectorAll("#hand .card.targetable").length !== 1) throw new Error("【チェンジ】の無い手札が選べてしまう")
      await clickSel(c.A, '#hand .card.targetable[data-card-id="CB04-003"]', 1000)
      // 本文の「アタックしている自分のスピリットを BP+2000」。候補が1体でも選ぶ画面が出たら押す
      if ([...c.A.querySelectorAll("#my-spirits .card.targetable")].some(vis)) await clickSel(c.A, "#my-spirits .card.targetable", 900)
      await find(c.A, "トラッシュに置く", "#choice-options button", 4000)
      await press(c.A, "召喚する", 900)
      for (let i = 0; i < 3 && ![...c.A.querySelectorAll('#my-spirits .card[data-card-id="CB04-003"]')].some(vis); i++) {
        if (!(await pressOpt(c.A, "決定", 700))) await pressOpt(c.A, "召喚", 700)
      }
      await waitSel(c.A, '#my-spirits .card[data-card-id="CB04-003"]')
      await waitSel(c.A, '#my-spirits .card[data-card-id="SD42-006"]')
      c.notes.push("【チェンジ】→召喚 OK（元のスピリットは残る）")
    },
  },
  // CB04 u03（FC4-2）：破壊時に「【チェンジ】を使う」か「召喚する」かを選ぶ
  {
    id: "cb04TowerChoice", name: "54c CB04-069 風都タワー（破壊時の2択）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 3, hand: ["SD42-CP10", "CB04-003"],
        field: { spirits: [{ cardId: "SD42-006", cores: 1, isRested: true }], nexuses: [{ cardId: "CB04-069", cores: 2 }] },
      }),
      opp: base({ field: { spirits: [{ cardId: "BSC19-011", cores: 1 }], nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#my-spirits .card[data-card-id="BSC19-011"]', 1500)
      await find(c.A, "コストを支払わずに召喚する", "#choice-options button", 4000)
      ;(await find(c.A, "支払わずに使用する", "#choice-options button")).click()
      await sleep(900)
      await waitSel(c.A, '#hand .card.targetable[data-card-id="SD42-CP10"]')
      await clickSel(c.A, '#hand .card.targetable[data-card-id="SD42-CP10"]', 1500)
      const swap = '#my-spirits .card.targetable[data-card-id="SD42-006"]'
      await waitSel(c.A, swap)
      await clickSel(c.A, swap, 1500)
      await waitSel(c.A, '#my-spirits .card[data-card-id="SD42-CP10"]')
      c.notes.push("2択→【チェンジ】→入れ替え OK")
    },
  },
  // CB04 u03（FC4-1）：スピリット状態のブレイヴを入れ替え先に選ぶ
  {
    id: "cb04BraveSwap", name: "54d CB04-060 リュウタロス（スピリット状態のブレイヴと入れ替える）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 6, hand: ["CB04-041"],
        field: { spirits: [{ cardId: "CB04-060", cores: 1 }, { cardId: "CB04-064", cores: 1 }], nexuses: [] },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[0], cores: 1 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await clickSel(c.A, '#hand .card[data-card-id="CB04-041"]', 500)
      if (isMobile(c)) (await find(c.A, "チェンジ", "#card-dock-buttons button")).click()
      await pressOpt(c.A, "決定", 1000)
      const swap = '#my-spirits .card.targetable[data-card-id="CB04-060"]'
      await waitSel(c.A, swap)
      if (c.A.querySelectorAll("#my-spirits .card.targetable").length !== 1) throw new Error("別のカード名を指定したブレイヴが選べてしまう")
      await clickSel(c.A, swap, 1500)
      await waitSel(c.A, '#my-spirits .card[data-card-id="CB04-041"]')
      await waitSel(c.A, '#hand .card[data-card-id="CB04-060"]')
      c.notes.push("ブレイヴとの入れ替え OK")
    },
  },
  // CB04 u03（FC4-3）：ライフを減らしたスピリットに手札から《煌臨》するかの確認
  {
    id: "cb04LifeKourin", name: "54e CB04-009 ラビットラビット（ライフを減らした後の《煌臨》）", phase: "attack",
    board: () => ({
      me: base({
        reserve: 3, soulCore: "reserve", hand: ["CB04-009"],
        field: { spirits: [{ cardId: "CB04-X01", cores: 1 }], nexuses: [] },
      }),
      opp: base({ field: { spirits: [], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB04-X01"]', 1200)
      await press(c.B, "パス")
      await press(c.A, "パス")
      await press(c.B, "ライフで受ける", 1200)
      await find(c.A, "煌臨しない", "#choice-options button", 4000)
      await press(c.A, "煌臨する", 1500)
      await waitSel(c.A, '#my-spirits .card[data-card-id="CB04-009"]')
      c.notes.push("ライフ減少後の《煌臨》 OK")
    },
  },
  // CB04-034：トラッシュから、リザーブのコアだけで払う召喚（場のコアは選べない・[ソウルコア]は要らない）
  {
    id: "trashReserveOnly", name: "53a トラッシュから召喚（リザーブだけで支払う）CB04-034 仮面ライダースカル", turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 7,
        trashCards: ["CB04-034", "BS01-002"],
        field: { spirits: [{ cardId: "BS01-005", cores: 4 }], nexuses: [] },
      }),
      opp: base({ field: { spirits: spirits(1, 0, 1), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable")
      await waitSel(c.A, "#mat-trash-self.usable")
      await clickSel(c.A, "#mat-trash-self", 350)
      await waitSel(c.A, "#trash-content .trash-summon-btn")
      await clickSel(c.A, "#trash-content .trash-summon-btn", 500)
      if (c.A.querySelectorAll("#my-spirits .card.payable, #my-spirits .card.targetable").length > 0) throw new Error("場のスピリットのコアが支払いに選べてしまう")
      c.notes.push("トラッシュから：支払いの欄が開き、場のコアは選べない OK")
    },
  },
  // CB15-029：トラッシュの7枚をゲームから除外して、コストを払わずに召喚する（除外する札を選ぶ → 置くコアだけを払う）
  ...[false, true].map((done) => ({
    id: done ? "trashExcludeSummonPay" : "trashExcludeSummon", name: `53b CB15-029：トラッシュの7枚を除外して召喚（${done ? "選んだ後の支払い" : "除外する札を選ぶ"}）`,
    board: () => ({
      me: base({ reserve: 3, trashCards: ["CB15-029", "BS18-010", "BS18-010", "BS18-010", "BS18-010", "BS18-010", "BS18-012", "BS18-012", "BS18-012", "BS18-012"], field: { spirits: spirits(1, 0, 1), nexuses: [] } }),
      opp: base({ field: { spirits: spirits(2), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, "#mat-trash-self", 350)
      await waitSel(c.A, "#trash-content .trash-summon-btn")
      await clickSel(c.A, "#trash-content .trash-summon-btn", 600)
      if (!done) return
      for (let i = 0; i < 7; i++) await clickSel(c.A, `#choice-options button[data-ex-group="${i < 3 ? 1 : 0}"]`, 120)
      await clickSel(c.A, "#choice-options button[data-ex-confirm]", 700)
      await waitSel(c.A, "#choice-options .pay-sheet")
    },
  })),
  // F8（BS31-088-2）：ソウルコア必須の支払いでソウルコアを外した状態（支払う／次へボタンが押せない）
  {
    id: "soulCorePayRequired", name: "21p ソウルコア必須の支払い（ソウルコアを外すと確定不可）",
    board: () => ({
      me: base({
        reserve: 5,
        soulCore: "reserve",
        trashCards: ["BS31-023", "BS01-002"],
        field: { spirits: spirits(2, 0, 2), nexuses: [{ cardId: "BS31-088", cores: 1 }] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.A, "#mat-trash-self", 350)
      await waitSel(c.A, "#trash-content .trash-summon-btn")
      await clickSel(c.A, "#trash-content .trash-summon-btn", 400)
      await waitSel(c.A, "#choice-options .pay-sheet")
      // 初期状態ではリザーブのソウルコアが選択済みで次へが押せる
      const chipOn = c.A.querySelector('#choice-options .pay-soul-chip.selected[data-ps="soul-res"]')
      if (!chipOn) throw new Error("初期状態でソウルコア札が選択されていない")
      const nextBefore = c.A.querySelector('#choice-options [data-ps="next"]')
      if (!nextBefore || nextBefore.disabled) throw new Error("ソウルコア選択中に次へボタンが押せない")
      // ソウルコアを外し、通常コアでコスト満額を埋めてもソウルコア必須で押せないことを確認
      chipOn.click()
      await sleep(250)
      const resPlus = c.A.querySelector('#choice-options [data-ps="res+"]')
      if (resPlus && !resPlus.disabled) {
        resPlus.click()
        await sleep(250)
      }
      const nextAfter = c.A.querySelector('#choice-options [data-ps="next"]')
      if (!nextAfter || !nextAfter.disabled) throw new Error("ソウルコアを外したのに次へボタンが押せてしまう")
      const warn = c.A.querySelector("#choice-options .pay-soul-slot.warn")
      if (!warn || !warn.textContent?.includes("ソウルコア")) throw new Error("ソウルコア必須の警告が出ていない")
      c.notes.push("ソウルコア必須：外すと次へボタン無効＋警告表示 OK")
    },
  },
  // ＋でコアを足すとボタンの中身だけを差し替えるので、ソウルコアの画像が落ちてただの「＋」になっていた（2026-12-13 今関さん報告）
  {
    id: "soulCoreButtonImage", expectNoStateVfx: true, name: "21r コアの＋を押してもソウルコアのボタンの画像が残る",
    board: () => ({
      me: base({ reserve: 5, soulCore: "reserve", hand: [], field: { spirits: [{ cardId: "SD06-001", cores: 1 }], nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      // スマホは場のカードにボタンを付けず、押したときの欄に出す
      if (isMobile(c)) { c.notes.push("スマホは場のカードにコアのボタンが無いので対象外"); return }
      for (const zone of ["#my-spirits", "#my-nexuses"]) {
        const btn = (core) => c.A.querySelector(`${zone} [data-core="${core}"]`)
        const check = (core, when) => { if (!btn(core)?.querySelector("img.soul-core-inline")) throw new Error(`${zone} ${when}：ソウルコアの画像が無い`) }
        check("add-soul", "＋の前")
        btn("add").click()
        await sleep(500)
        check("add-soul", "＋の後")
        btn("add-soul").click()
        await sleep(500)
        check("remove-soul", "ソウルコアを置いた後")
        btn("remove").click()
        await sleep(500)
        check("remove-soul", "−の後")
        btn("remove-soul").click()
        await sleep(500)
        check("add-soul", "ソウルコアを戻した後")
      }
      c.notes.push("＋／−の後もソウルコアの画像が残る OK")
    },
  },
  // 必要数まで取るとソウルコアの札が消え、置くコアの段では札を押すと「2／1」にはみ出して召喚できなかった（2026-12-13）
  {
    id: "soulChipSwap", expectNoStateVfx: true, name: "21s 支払いの満額でもソウルコアの札が残り、押すと普通のコアと入れ替わる",
    board: () => ({
      me: base({ reserve: 9, soulCore: "reserve", hand: ["SD06-005"], field: { spirits: [{ cardId: "SD06-001", cores: 1 }], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      const q = (s) => c.A.querySelector(`#choice-options ${s}`)
      const tap = async (s) => { const b = q(s); if (!b || b.disabled) throw new Error(`押せない: ${s}`); b.click(); await sleep(200) }
      const expect = (text, when) => { const now = q(".pay-sheet").textContent.replace(/\s+/g, ""); if (!now.includes(text)) throw new Error(`${when}：「${text}」のはずが ${now.slice(0, 80)}`) }
      const payMode = c.A.querySelector("#btn-pay-mode")
      if (payMode.textContent.includes("自動")) { payMode.click(); await sleep(200) }
      // 場のカードに載ったソウルコア（PC だけ。スマホは場のカードのコアのボタンが無い）
      const onField = !isMobile(c)
      if (onField) { c.A.querySelector('#my-spirits [data-core="add-soul"]').click(); await sleep(500) }
      await play(c, "SD06-005", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      const soul = () => (onField ? c.A.querySelector("#my-spirits [data-soulpay]") : q(".pay-soul-chip"))
      const tapSoul = async (when) => { if (!soul()) throw new Error(`${when}：ソウルコアの札が無い`); soul().click(); await sleep(200) }
      await tap('[data-ps="reset"]') // 開いた時点で入っているリザーブ分を空にして、1個ずつ取る
      for (let i = 0; i < 4; i++) await tap('[data-ps="res+"]')
      expect("支払い4／4", "コストを満額まで取った")
      await tapSoul("コストの満額")
      expect("支払い4／4", "札を押した後")
      expect("リザーブ3／", "札を押した後")
      await tapSoul("選択中")
      await tap('[data-ps="res+"]')
      await tap('[data-ps="next"]')
      await tap('[data-ps="res+"]')
      await tap('[data-ps="res+"]')
      await tapSoul("置くコアを2個取った後")
      // 場のソウルコアは置く数に足される。リザーブのソウルコアを置くときは数が決まるので、入れ替わる
      expect(onField ? "置くコア3" : "リザーブ1／", "置くコアの札を押した後")
      await tap('[data-ps="confirm"], [data-ps="submit"], [data-ps="ok"], .primary, [data-btn-role="primary"]')
      await sleep(1200)
      const placed = c.A.querySelector('#my-spirits .card[data-card-id="SD06-005"]')
      if (!placed) throw new Error("召喚できていない")
      if (!placed.querySelector(".soul-core-badge")) throw new Error("召喚したスピリットにソウルコアが置かれていない")
      c.notes.push(`満額で札が残る・入れ替わる・置くコアに使って召喚 OK（${onField ? "場のカードのソウルコア" : "リザーブのソウルコア"}）：${placed.querySelector(".cores")?.textContent ?? ""}`)
    },
  },
  {
    id: "soulPayCostStageAuto", expectNoStateVfx: true, name: "21u 自動払いでも、ソウルコアで払うと効果が出るカードは①から開く（#1489 月下の起導士ミオ）",
    board: () => ({
      me: base({ reserve: 9, soulCore: "reserve", hand: ["BS34-CP05"], burst: "BS32-080" }),
      opp: base({ field: { spirits: [{ cardId: "BS31-003", cores: 1 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const q = (s) => c.A.querySelector(`#choice-options ${s}`)
      const payMode = c.A.querySelector("#btn-pay-mode")
      if (!payMode.textContent.includes("自動")) { payMode.click(); await sleep(200) }
      await play(c, "BS34-CP05", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      if (!q('[data-ps="next"]')) throw new Error(`①（コスト段）から開いていない：${q(".pay-sheet").textContent.replace(/\s+/g, "").slice(0, 80)}`)
      const chip = q(".pay-soul-chip")
      if (!chip) throw new Error("①にソウルコアの札が無い")
      c.notes.push(`自動払いで①から開き、ソウルコアの札を選べる：${q(".pay-sheet").textContent.replace(/\s+/g, "").slice(0, 60)}`)
    },
  },
  // 【連刃】2体目のブロッカー選択（PendingChoice.renjinSecondBlocker）
  {
    id: "renjinSecondBlocker", name: "21q 【連刃】2体目のブロッカー選択", turn: "opp", phase: "main",
    board: () => ({
      me: base({
        reserve: 4, hand: [],
        field: { spirits: [{ cardId: "BS01-002", cores: 1 }, { cardId: "BS02-040", cores: 1 }], nexuses: [] },
      }),
      opp: base({
        reserve: 4, soulCore: "reserve", hand: [],
        field: { spirits: [{ cardId: "BS31-X01", cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      // B（相手役）が BS31-X01 にソウルコアを載せてアタックし、【連刃】を発揮する
      await clickSel(c.B, '#my-spirits .card[data-card-id="BS31-X01"]', 350)
      // スマホのドックではラベルを文字だけで写すとソウルコア画像が落ちてただの「＋」になる（再発防止）
      const dockSoul = c.B.querySelector('#card-dock button[title="リザーブの[ソウルコア]をこの個体に置く"]')
      if (dockSoul && vis(dockSoul) && !dockSoul.querySelector("img.soul-core-inline")) throw new Error("ドックのソウルコア置きボタンに画像が無い")
      await clickSel(c.B, '#card-dock button[title="リザーブの[ソウルコア]をこの個体に置く"], #my-spirits button[data-core="add-soul"]', 350)
      const dockClose = c.B.querySelector("#card-dock-close")
      if (dockClose && vis(dockClose)) { dockClose.click(); await sleep(250) }
      await press(c.B, "アタックステップへ", 400)
      await clickSel(c.B, '#my-spirits .card[data-card-id="BS31-X01"]', 350)
      await pressOpt(c.B, "アタック", 500)
      // 【連刃】の誘発順・発揮確認をすべて承諾する
      await waitSel(c.B, "#choice-options button")
      for (let i = 0; i < 4; i++) {
        const b = [...c.B.querySelectorAll("#choice-options button:not([data-skip-choice])")]
          .find((el) => vis(el) && !/しない|やめる|見送/.test(el.textContent || ""))
        if (!b) break
        b.click()
        await sleep(500)
      }
      await pressOpt(c.A, "パス", 400)
      await pressOpt(c.B, "パス", 400)
      // A（防御側）が1体目（BS01-002）でブロック宣言 → 2体目（BS02-040）を選ぶ待ちが開く
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS01-002"].usable')
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS01-002"].usable', 400)
      await waitSel(c.A, "#choice-options .target-choice-note")
      const skipBtn = c.A.querySelector('#choice-options button[data-skip-choice]')
      if (!skipBtn || !vis(skipBtn) || !skipBtn.textContent?.includes("1体でブロックする")) {
        throw new Error("「1体でブロックする」ボタンが出ていない")
      }
      if (isMobile(c) && skipBtn.getBoundingClientRect().height < 44) {
        throw new Error(`スマホの「1体でブロックする」ボタンが44px未満: ${Math.round(skipBtn.getBoundingClientRect().height)}px`)
      }
      const cand = c.A.querySelector('#my-spirits .card[data-card-id="BS02-040"].targetable')
      if (!cand) throw new Error("2体目の候補（BS02-040）が targetable になっていない")
      c.notes.push("【連刃】2体目選択・1体でブロックするボタン OK")
    },
  },
  // BS31-004-1 ブロッカーの指定（アタック側：PendingChoice.blockerDesignate）
  {
    id: "grandwalkerHeavy", name: "21q 創界神ネクサスの重疲労（通常・疲労・重疲労）", turn: "me", phase: "main",
    board: () => {
      const field = () => ({
        spirits: [{ cardId: FILL[0], cores: 3, heavyRested: true }, { cardId: FILL[1], cores: 3 }], nexuses: [],
        grandwalkers: [{ cardId: "BS49-X08", cores: 2 }, { cardId: "BS49-X08", cores: 2, isRested: true }, { cardId: "BS49-X08", cores: 2, heavyRested: true }],
      })
      return { me: base({ reserve: 4, field: field() }), opp: base({ reserve: 4, field: field() }) }
    },
    run: async (c) => {
      // 絵が180度のとき、重ねた数字は逆に180度（合わせて正位置）。相手側は絵が360度なので数字は回さない
      const deg = (el) => { const m = new c.A.defaultView.DOMMatrix(c.A.defaultView.getComputedStyle(el).transform); return Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI) }
      const cards = [...c.A.querySelectorAll(".nexus-zone .card.heavy-rested")]
      if (cards.length !== 2) throw new Error(`重疲労の創界神ネクサスが2枚でない: ${cards.length}`)
      await sleep(600)
      for (const card of cards) {
        const overlay = card.querySelector(":scope > .card-overlay")
        if (!overlay) throw new Error("重ねた数字の枠が無い")
        if (Math.abs((deg(card) + deg(overlay)) % 360) > 1) throw new Error(`重ねた数字が傾いている: 絵${deg(card)}度・枠${deg(overlay)}度`)
      }
      c.notes.push("創界神ネクサスの重疲労：重ねた数字が正位置 OK")
    },
  },
  {
    id: "blockerDesignate", name: "21r ブロッカーの指定（アタック側）", turn: "me", phase: "attack",
    board: () => ({
      me: base({
        reserve: 4, hand: [],
        field: { spirits: [{ cardId: "BS31-004", cores: 1 }, { cardId: "BS31-005", cores: 1 }], nexuses: [] },
      }),
      opp: base({
        reserve: 4, hand: [],
        field: {
          spirits: [{ cardId: "BS01-002", cores: 1 }, { cardId: "BS02-040", cores: 1 }],
          ultimates: [{ cardId: "BS24-058", cores: 3, isRested: true }],
          nexuses: [],
        },
      }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS31-005"]', 350)
      await pressOpt(c.A, "アタック", 500)
      await pressOpt(c.B, "パス", 400)
      await pressOpt(c.A, "パス", 400)
      await waitSel(c.A, "#choice-options .target-choice-note")
      const skipBtn = c.A.querySelector('#choice-options button[data-skip-choice]')
      if (!skipBtn || !vis(skipBtn) || !skipBtn.textContent?.includes("指定しない")) {
        throw new Error("「指定しない」ボタンが出ていない")
      }
      if (isMobile(c) && skipBtn.getBoundingClientRect().height < 44) {
        throw new Error(`スマホの「指定しない」ボタンが44px未満: ${Math.round(skipBtn.getBoundingClientRect().height)}px`)
      }
      if (!c.A.querySelector('#opp-spirits .card[data-card-id="BS24-058"].targetable')) {
        throw new Error("疲労状態の相手アルティメットが指定候補になっていない")
      }
      if (c.A.querySelector('#opp-spirits .card[data-card-id="BS02-040"].targetable')) {
        throw new Error("装甲：赤持ちが指定候補に入ってしまっている")
      }
      c.notes.push("ブロッカー指定（アタック側）：候補強調＋指定しないボタン OK")
    },
  },
  // BS49-X08 創界神アレス【神域】：2体同時アタック（攻め側のもう1枚選び・守り側のブロック先選び）
  ...["coAttackPick", "coAttackBlock"].map((id) => ({
    id, name: id === "coAttackPick" ? "21t 同時アタック：もう1枚を選ぶ" : "21u 同時アタック：どちらをブロックするか選ぶ", turn: "opp", phase: "attack",
    board: () => {
      const attackers = [{ cardId: "BS49-026", cores: 3 }, { cardId: "BS49-034", cores: 1 }, { cardId: "BS49-031", cores: 1 }, { cardId: "BS01-002", cores: 1 }]
      const atkSide = base({ reserve: 4, field: { spirits: attackers, nexuses: [], grandwalkers: [{ cardId: "BS49-X08", cores: 2 }] } })
      const defSide = base({ reserve: 4, field: { spirits: [{ cardId: "BS48-035", cores: 3 }, { cardId: "BS01-002", cores: 1 }], nexuses: [] } })
      return id === "coAttackPick" ? { me: atkSide, opp: defSide } : { me: defSide, opp: atkSide }
    },
    ...(id === "coAttackPick" ? { turn: "me" } : {}),
    run: async (c) => {
      const atk = id === "coAttackPick" ? c.A : c.B
      const def = id === "coAttackPick" ? c.B : c.A
      await clickSel(atk, '#my-spirits .card[data-card-id="BS49-034"]', 350)
      // カードを押すだけで選ぶ段に入る大きさでは、「アタック」が「1枚でアタック」に当たるので押さない
      if (!atk.querySelector('#my-spirits .card[data-card-id="BS49-026"].targetable')) await pressOpt(atk, "アタック", 500)
      await waitSel(atk, '#my-spirits .card[data-card-id="BS49-026"].targetable')
      if (atk.querySelector('#my-spirits .card[data-card-id="BS01-002"].targetable')) throw new Error("殻人でないカードが選べる")
      if (id === "coAttackPick") return
      await clickSel(atk, '#my-spirits .card[data-card-id="BS49-026"].targetable', 600)
      await pressOpt(def, "パス", 400)
      await pressOpt(atk, "パス", 400)
      if (def.querySelectorAll("#opp-spirits .attacker-mark").length !== 2) throw new Error("アタック中の印が2枚に付いていない")
      await clickSel(def, '#my-spirits .card[data-card-id="BS48-035"]', 350)
      if (!def.querySelector("#opp-spirits .targetable")) await pressOpt(def, "ブロック", 500)
      await waitSel(def, '#opp-spirits .card[data-card-id="BS49-026"].targetable')
      await waitSel(def, '#opp-spirits .card[data-card-id="BS49-034"].targetable')
    },
  })),
  // BS31-004-1 ブロッカー指定済み（防御側：battle.designatedBlockerIds）
  {
    id: "blockerDesignatedDefend", name: "21s ブロッカー指定済み（防御側の画面）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 4, hand: [],
        field: {
          spirits: [{ cardId: "BS01-002", cores: 1 }],
          ultimates: [{ cardId: "BS24-058", cores: 3, isRested: true }],
          nexuses: [],
        },
      }),
      opp: base({
        reserve: 4, hand: [],
        field: { spirits: [{ cardId: "BS31-004", cores: 1 }, { cardId: "BS31-005", cores: 1 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#my-spirits .card[data-card-id="BS31-005"]', 350)
      await pressOpt(c.B, "アタック", 500)
      await pressOpt(c.A, "パス", 400)
      await pressOpt(c.B, "パス", 400)
      await waitSel(c.B, '#opp-spirits .card[data-card-id="BS24-058"].targetable')
      await clickSel(c.B, '#opp-spirits .card[data-card-id="BS24-058"].targetable', 500)
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS24-058"].designated-blocker')
      const desig = c.A.querySelector('#my-spirits .card[data-card-id="BS24-058"]')
      const other = c.A.querySelector('#my-spirits .card[data-card-id="BS01-002"]')
      if (!desig?.classList.contains("usable")) throw new Error("指定されたアルティメットがブロック可能（usable）になっていない")
      if (!other?.classList.contains("block-locked") || other.classList.contains("usable")) {
        throw new Error("指定外のスピリットがブロック不可表示になっていない")
      }
      if (vis(c.A.querySelector("#btn-take-life"))) throw new Error("ブロッカー指定中なのに「ライフで受ける」が出ている")
      c.notes.push("ブロッカー指定済み（防御側）：指定印・指定外ロック・ライフ受け非表示 OK")
    },
  },
  // BS32 u09（N3 magicAs）：手札の雪ガール（BS32-040）をメインステップで押したとき、召喚とマジック使用の両方が選べる
  {
    id: "magicAsHand",
    name: "BS32-040 雪ガール（召喚＋マジック使用の両ボタン）",
    board: () => ({
      me: base({ reserve: 6, hand: ["BS32-040", "BS32-042", GRIP], field: { spirits: spirits(3, 0, 2), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      const handBefore = c.A.querySelector("#hand")?.getBoundingClientRect().top ?? 0
      const fieldBefore = c.A.querySelector("#my-spirits")?.getBoundingClientRect().top ?? 0
      await clickSel(c.A, '#hand .card[data-card-id="BS32-040"]', 500)
      if (isMobile(c)) {
        await waitSel(c.A, "#card-dock-buttons button")
        const btns = [...c.A.querySelectorAll("#card-dock-buttons button")].filter(vis)
        const labels = btns.map((b) => (b.textContent || "").trim())
        if (!labels.some((l) => l.includes("召喚"))) throw new Error(`スマホドックに「召喚」が無い: ${labels.join(", ")}`)
        if (!labels.some((l) => l.includes("マジック"))) throw new Error(`スマホドックに「マジックとして使う」が無い: ${labels.join(", ")}`)
        for (const b of btns) {
          const h = b.getBoundingClientRect().height
          if (h < 44) throw new Error(`スマホドックボタンの高さが44px未満: ${b.textContent}=${h}px`)
        }
        const handAfter = c.A.querySelector("#hand")?.getBoundingClientRect().top ?? 0
        const fieldAfter = c.A.querySelector("#my-spirits")?.getBoundingClientRect().top ?? 0
        if (Math.abs(handAfter - handBefore) > 1 || Math.abs(fieldAfter - fieldBefore) > 1) {
          throw new Error(`手札・場の位置がずれた: hand=${handBefore}->${handAfter}, field=${fieldBefore}->${fieldAfter}`)
        }
        c.notes.push(`スマホドック2ボタン OK（${labels.join(" / ")}、高さ>=44px、手札・場ずれ無し）`)
      } else {
        await find(c.A, "召喚する")
        await find(c.A, "マジックとして使う")
        c.notes.push("PC確認欄：召喚する / マジックとして使う OK")
      }
    },
  },
  // ---- #1062 PC・スマホ 場のカードの zoom と top 測定（a: 手札1→0枚, b: 相手召喚, c: ステップ移行, d: ターン移行） ----
  {
    id: "m1062a", name: "#1062 (a) 手札1枚→0枚（マジック使用で体数不変）",
    board: () => ({
      me: base({ reserve: 6, hand: ["BS04-111"], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      const b = snap1062(c.A)
      const rec = startLayoutRecorder(c.A)
      await clickSel(c.A, '#hand .card[data-card-id="BS04-111"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
      for (let t = 0; t < 4000 && c.A.querySelectorAll("#hand .card").length > 0; t += 100) await sleep(100)
      await sleep(1500)
      const a = snap1062(c.A)
      c.notes.push(fmt1062("a:手札1→0", b, a))
      c.notes.push(rec.stop("a:手札1→0"))
    },
  },
  {
    id: "m1062b", name: "#1062 (b) 相手が1体召喚（5→6→7体）", turn: "opp",
    board: () => ({
      me: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ reserve: 10, hand: [FILL[0], FILL[1]], field: { spirits: spirits(5), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      for (let step = 0; step < 2; step++) {
        const beforeCount = c.A.querySelectorAll("#opp-spirits > .card[data-instance-id]").length
        await clickSel(c.B, `#hand .card[data-card-id="${FILL[step]}"]`, 200)
        await press(c.B, "召喚", 200)
        await waitSel(c.B, '#choice-options .pay-sheet button[data-btn-role="primary"]', 3000).catch(() => {})
        const b = snap1062(c.A)
        const rec = startLayoutRecorder(c.A)
        const sub = [...c.B.querySelectorAll('#choice-options .pay-sheet button[data-btn-role="primary"]')].find((el) => vis(el) && !el.disabled)
        if (sub) { sub.click(); await sleep(200) }
        for (let t = 0; t < 4000 && c.A.querySelectorAll("#opp-spirits > .card[data-instance-id]").length <= beforeCount; t += 100) await sleep(100)
        await sleep(900)
        const a = snap1062(c.A)
        c.notes.push(fmt1062(`b:相手召喚${beforeCount}→${beforeCount + 1}`, b, a))
        c.notes.push(rec.stop(`b:相手召喚${beforeCount}→${beforeCount + 1}`))
      }
    },
  },
  {
    id: "m1062c", name: "#1062 (c) ステップが移る（メイン→アタック）",
    board: () => ({
      me: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      const b = snap1062(c.A)
      const rec = startLayoutRecorder(c.A)
      await press(c.A, "アタックステップへ", 200)
      await sleep(800)
      const a = snap1062(c.A)
      c.notes.push(fmt1062("c:メイン→アタック", b, a))
      c.notes.push(rec.stop("c:メイン→アタック"))
    },
  },
  {
    id: "m1062d", name: "#1062 (d) ターンが移る（自分→相手→自分）", phase: "attack",
    board: () => ({
      me: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      const b1 = snap1062(c.A)
      const rec1 = startLayoutRecorder(c.A)
      await press(c.A, "ターン終了", 200)
      for (let t = 0; t < 8000; t += 100) {
        const isOppTurn = (c.A.querySelector("#turn-info")?.textContent || "").includes("相手")
        const activeMain = c.A.querySelector('#phase-bar .phase-step.active[data-phase="main"]')
        if (isOppTurn && activeMain) break
        await sleep(100)
      }
      await sleep(800)
      const a1 = snap1062(c.A)
      c.notes.push(fmt1062("d1:自分→相手ターン", b1, a1))
      c.notes.push(rec1.stop("d1:自分→相手ターン"))

      const b2 = snap1062(c.A)
      const rec2 = startLayoutRecorder(c.A)
      await press(c.B, "アタックステップへ", 200)
      await press(c.B, "ターン終了", 200)
      for (let t = 0; t < 8000; t += 100) {
        const isMyTurn = (c.A.querySelector("#turn-info")?.textContent || "").includes("あなた")
        const activeMain = c.A.querySelector('#phase-bar .phase-step.active[data-phase="main"]')
        if (isMyTurn && activeMain) break
        await sleep(100)
      }
      await sleep(800)
      const a2 = snap1062(c.A)
      c.notes.push(fmt1062("d2:相手→自分ターン", b2, a2))
      c.notes.push(rec2.stop("d2:相手→自分ターン"))
    },
  },
  {
    id: "m1062e", name: "#1062 (e) 合体ブレイヴ有無（合体→分離）",
    board: () => ({
      me: base({ reserve: 8, hand: [BRAVE1, GRIP], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      await run1062Brave(c, "")
    },
  },
  {
    id: "m1062LegACD", name: "#1062 legacy (a)(c)(d)",
    board: () => ({
      me: base({ reserve: 6, hand: ["BS04-111"], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      c.A.documentElement.dataset.pcTheme = "legacy"
      await sleep(300)
      const ba = snap1062(c.A)
      const recA = startLayoutRecorder(c.A)
      await clickSel(c.A, '#hand .card[data-card-id="BS04-111"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
      for (let t = 0; t < 4000 && c.A.querySelectorAll("#hand .card").length > 0; t += 100) await sleep(100)
      await sleep(1500)
      c.notes.push(fmt1062("L-a:手札1→0", ba, snap1062(c.A)))
      c.notes.push(recA.stop("L-a:手札1→0"))

      const bc = snap1062(c.A)
      const recC = startLayoutRecorder(c.A)
      await press(c.A, "アタックステップへ", 200)
      await sleep(800)
      c.notes.push(fmt1062("L-c:メイン→アタック", bc, snap1062(c.A)))
      c.notes.push(recC.stop("L-c:メイン→アタック"))

      const bd1 = snap1062(c.A)
      const recD1 = startLayoutRecorder(c.A)
      await press(c.A, "ターン終了", 200)
      for (let t = 0; t < 8000; t += 100) {
        const isOppTurn = (c.A.querySelector("#turn-info")?.textContent || "").includes("相手")
        const activeMain = c.A.querySelector('#phase-bar .phase-step.active[data-phase="main"]')
        if (isOppTurn && activeMain) break
        await sleep(100)
      }
      await sleep(800)
      c.notes.push(fmt1062("L-d1:自分→相手ターン", bd1, snap1062(c.A)))
      c.notes.push(recD1.stop("L-d1:自分→相手ターン"))

      const bd2 = snap1062(c.A)
      const recD2 = startLayoutRecorder(c.A)
      await press(c.B, "アタックステップへ", 200)
      await press(c.B, "ターン終了", 200)
      for (let t = 0; t < 8000; t += 100) {
        const isMyTurn = (c.A.querySelector("#turn-info")?.textContent || "").includes("あなた")
        const activeMain = c.A.querySelector('#phase-bar .phase-step.active[data-phase="main"]')
        if (isMyTurn && activeMain) break
        await sleep(100)
      }
      await sleep(800)
      c.notes.push(fmt1062("L-d2:相手→自分ターン", bd2, snap1062(c.A)))
      c.notes.push(recD2.stop("L-d2:相手→自分ターン"))
    },
  },
  {
    id: "m1062LegBE", name: "#1062 legacy (b)(e)", turn: "opp",
    board: () => ({
      me: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ reserve: 10, hand: [FILL[0], FILL[1]], field: { spirits: spirits(5), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      c.A.documentElement.dataset.pcTheme = "legacy"
      await sleep(300)
      for (let step = 0; step < 2; step++) {
        const beforeCount = c.A.querySelectorAll("#opp-spirits > .card[data-instance-id]").length
        await clickSel(c.B, `#hand .card[data-card-id="${FILL[step]}"]`, 200)
        await press(c.B, "召喚", 200)
        await waitSel(c.B, '#choice-options .pay-sheet button[data-btn-role="primary"]', 3000).catch(() => {})
        const b = snap1062(c.A)
        const rec = startLayoutRecorder(c.A)
        const sub = [...c.B.querySelectorAll('#choice-options .pay-sheet button[data-btn-role="primary"]')].find((el) => vis(el) && !el.disabled)
        if (sub) { sub.click(); await sleep(200) }
        for (let t = 0; t < 4000 && c.A.querySelectorAll("#opp-spirits > .card[data-instance-id]").length <= beforeCount; t += 100) await sleep(100)
        await sleep(900)
        c.notes.push(fmt1062(`L-b:相手召喚${beforeCount}→${beforeCount + 1}`, b, snap1062(c.A)))
        c.notes.push(rec.stop(`L-b:相手召喚${beforeCount}→${beforeCount + 1}`))
      }
      await c.setup({
        me: base({ reserve: 8, hand: [BRAVE1, GRIP], field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
        opp: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      }, { turnPlayer: "me", phase: "main" })
      await sleep(1000)
      await run1062Brave(c, "L-")
    },
  },
  {
    id: "m1062OppBrave", name: "#1062 相手側ブレイヴ下端切れ計測（art＋stack）",
    board: () => ({
      me: base({ field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
      opp: base({ field: { spirits: [
        { cardId: FILL[0], cores: 3, braves: [BRAVE1] },
        { cardId: FILL[1], cores: 3, braves: [BRAVE1, BRAVE2, BRAVE1] },
        { cardId: FILL[2], cores: 2 },
      ], nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      const check = (tag) => {
        const z = c.A.querySelector("#opp-spirits")
        const zr = z.getBoundingClientRect()
        const cs = c.A.defaultView.getComputedStyle(z)
        const art = c.A.querySelector("#opp-spirits .brave-combined.has-brave-art")
        const stk = c.A.querySelector("#opp-spirits .brave-stack-badge")
        const fmt = (el) => {
          if (!el) return "なし"
          const r = el.getBoundingClientRect()
          return `bot=${Math.round(r.bottom)}(過${Math.round(r.bottom - zr.bottom)})`
        }
        c.notes.push(`${tag}: zoneBot=${Math.round(zr.bottom)} pad=${cs.paddingTop}/${cs.paddingBottom} art[${fmt(art)}] stack[${fmt(stk)}]`)
      }
      check(c.w >= 1100 ? "既定1280" : "1024")
      if (c.w >= 1100) {
        c.A.documentElement.dataset.pcTheme = "legacy"
        await sleep(300)
        check("legacy1280")
      }
    },
  },
  {
    id: "deckKeywordFilter", name: "24 デッキビルダー：キーワード絞り込み（持つ／効果で扱う）",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      const isMobile = doc.defaultView.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".msearch")?.click()
        await sleep(200)
      }
      doc.querySelector(".detailbtn")?.click()
      await sleep(250)
      const kwSec = [...doc.querySelectorAll(".winbody .sec")].find((s) => s.querySelector("h3")?.textContent?.trim().startsWith("キーワード"))
      if (!kwSec) throw new Error("キーワード欄が見つからない")
      const kwToggle = kwSec.querySelector(".sec-toggle")
      if (kwToggle?.getAttribute("aria-expanded") !== "true") {
        kwToggle?.click()
        await sleep(150)
      }
      const findChip = (label) => [...kwSec.querySelectorAll("button.chip")].find((b) => b.textContent.trim() === label)
      const hasBtn = findChip("キーワードを持つ")
      const menBtn = findChip("効果で扱う")
      const clashBtn = findChip("激突")
      if (!hasBtn || !menBtn || !clashBtn) throw new Error("キーワード切替チップまたは激突チップが無い")
      if (!hasBtn.classList.contains("active") || !menBtn.classList.contains("active")) {
        throw new Error("初期状態で「キーワードを持つ」「効果で扱う」の両方がオンでない")
      }
      if (isMobile) {
        for (const b of [hasBtn, menBtn]) {
          const h = b.getBoundingClientRect().height
          if (h < 44) throw new Error(`スマホのチップ高さが44px未満: ${b.textContent}=${h}px`)
        }
      }
      // 「効果で扱う」のみ＋「激突」で星創られし場所が出ることを確かめる
      hasBtn.click()
      clashBtn.click()
      await sleep(100)
      doc.querySelector(".winfoot .apply")?.click()
      await sleep(300)
      const names = [...doc.querySelectorAll(".pool .tile .name")].map((el) => el.textContent.trim())
      if (!names.includes("星創られし場所")) throw new Error(`効果で扱う＋激突で星創られし場所が出ない（${names.length}件）`)
      c.notes.push(`効果で扱う＋激突で星創られし場所ヒット（${names.length}件）OK`)
      // 見た目確認のため再度モーダルを開いてキーワード欄が選択ありで自動展開されることを写す
      doc.querySelector(".detailbtn")?.click()
      await sleep(250)
      const kwSec2 = [...doc.querySelectorAll(".winbody .sec")].find((s) => s.querySelector("h3")?.textContent?.trim().startsWith("キーワード"))
      if (kwSec2?.querySelector(".sec-toggle")?.getAttribute("aria-expanded") !== "true") {
        throw new Error("選択済みキーワード欄が自動で開いていない")
      }
      kwSec2?.scrollIntoView({ block: "start" })
      await sleep(200)
      c.notes.push("キーワード欄「キーワードを持つ／効果で扱う」自動展開表示 OK")
    },
  },
  {
    id: "deckPoolGroup", name: "25 デッキビルダー：色→タイプ→コスト順の見出しと段階表示",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      // 既定（ID順）では見出しが出ないこと
      if (doc.querySelectorAll(".pool .group-head").length !== 0) throw new Error("既定のID順で見出しが出ている")
      const isMobile = doc.defaultView.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".msearch")?.click()
        await sleep(200)
      }
      const sel = doc.querySelector('select[aria-label="並び順"]')
      if (!sel) throw new Error("並び順セレクトが見つからない")
      sel.value = "group"
      sel.dispatchEvent(new Event("change", { bubbles: true }))
      await sleep(300)
      if (isMobile) {
        doc.querySelector(".sheet-foot .apply")?.click()
        await sleep(200)
      }
      const heads1 = [...doc.querySelectorAll(".pool .group-head")].map((h) => h.textContent.trim())
      if (heads1.length === 0) throw new Error("色→タイプ→コスト順で見出しが出ない")
      if (new Set(heads1).size !== heads1.length) throw new Error(`200件表示で重複見出しがある: ${heads1.join(", ")}`)
      const more = doc.querySelector(".pool .more")
      if (!more) throw new Error("もっと見るボタンが無い")
      if (isMobile) {
        const h = more.getBoundingClientRect().height
        if (h < 44) throw new Error(`スマホのもっと見る高さが44px未満: ${h}px`)
      }
      more.click()
      await sleep(300)
      const heads2 = [...doc.querySelectorAll(".pool .group-head")].map((h) => h.textContent.trim())
      if (new Set(heads2).size !== heads2.length) throw new Error(`もっと見る後に重複見出しがある: ${heads2.join(", ")}`)
      c.notes.push(`既定見出しなし・group切替後(${heads1[0]}等)・もっと見る後(${heads2.length}見出し重複なし) OK`)
    },
  },
  {
    id: "deckSearchLead", name: "26 デッキビルダー：検索主導線とスマホ下バーシート",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      const listBody = doc.querySelector(".pool .body")
      if (!listBody || !doc.querySelector(".pool .tile")) throw new Error("初期表示でカード一覧が出ていない")
      const topBefore = listBody.getBoundingClientRect().top
      const isMobile = doc.defaultView.innerWidth < 900
      if (isMobile) {
        const barBtn = doc.querySelector(".msearch")
        if (!barBtn) throw new Error("MobileBar に検索・絞込ボタンが無い")
        const br = barBtn.getBoundingClientRect()
        if (br.height < 44) throw new Error(`MobileBar 検索ボタンの高さが44px未満: ${br.height}px`)
        if (br.top < doc.defaultView.innerHeight - 100) throw new Error(`検索ボタンが下側に無い: top=${br.top}`)
        barBtn.click()
        await sleep(250)
        const sheet = doc.querySelector(".filters.unfolded")
        const input = doc.querySelector(".search-input")
        const applyBtn = doc.querySelector(".sheet-foot .apply")
        const extraBtns = doc.querySelectorAll(".sheet-foot button")
        if (!sheet || !input || !applyBtn) throw new Error("検索シートまたは決定ボタンが無い")
        if (extraBtns.length !== 1) throw new Error(`シート下部のボタンが1つでない: ${extraBtns.length}`)
        if (doc.activeElement !== input) throw new Error("シートを開いたのに検索欄へ焦点が入っていない")
        const ar = applyBtn.getBoundingClientRect()
        if (ar.height < 44) throw new Error(`決定ボタンの高さが44px未満: ${ar.height}px`)
        if (ar.bottom > doc.defaultView.innerHeight + 1) throw new Error(`決定ボタンが画面下に隠れている: bottom=${ar.bottom}/${doc.defaultView.innerHeight}`)
        // シートは一覧の上に重ねるため一覧の位置が動かないこと
        const topDuring = listBody.getBoundingClientRect().top
        if (Math.abs(topDuring - topBefore) > 1) throw new Error(`シート展開で一覧位置がずれた: ${topBefore}->${topDuring}`)
        c.notes.push(`スマホ下バー(${Math.round(br.height)}px)・シート展開フォーカス・決定のみ(${Math.round(ar.height)}px)・一覧ずれ無し OK`)
      } else {
        const input = doc.querySelector(".search-input")
        if (!input || !input.classList.contains("lead")) throw new Error("PC初期表示で検索欄が強調(.lead)されていない")
        if (doc.querySelector(".filters .guide")) throw new Error("未絞り込み時に不要な説明文(.guide)が出ている")
        input.value = "破壊"
        input.dispatchEvent(new Event("input", { bubbles: true }))
        await sleep(200)
        const guide = doc.querySelector(".filters .guide")
        if (!guide || !guide.textContent.includes("絞り込み中：")) throw new Error("絞り込み中に件数表示(.guide)が出ていない")
        // 初期の強調状態を写すため空に戻す
        input.value = ""
        input.dispatchEvent(new Event("input", { bubbles: true }))
        await sleep(200)
        if (doc.querySelector(".filters .guide")) throw new Error("絞り込み解除後に.guideが消えていない")
        c.notes.push("PC検索欄強調(.lead)・未絞り込み説明文削除・絞り込み中件数表示 OK")
      }
    },
  },
  { id: "kourinPickMixed", name: "36a 効果で煌臨するカードを手札・トラッシュから選ぶ", turn: "me", phase: "attack", board: () => ({ me: base({reserve:4,soulCore:"reserve",hand:["BS41-RV002", "BS41-RV004"],trashCards:["BS41-RV004", "BS41-RV006", "BS41-RV008"],field:{spirits:[{cardId:"BS41-021",cores:4},{cardId:FILL[0],cores:2}],nexuses:[]}}), opp: base({}) }), run: async (c) => { const own=async(id)=>{ if (isMobile(c)) { await clickSel(c.A, `#my-spirits .card[data-card-id="${id}"]`); await sleep(600) } else { await clickSel(c.A, `#my-spirits .card[data-card-id="${id}"]`,1200) } }; await own("BS41-021"); await pressOpt(c.A,"発動する",1300) } },
  { id: "declareFamily", name: "36b 系統を1つ指定する（煌転装）", turn: "opp", phase: "attack", board: () => ({ me: base({reserve:6,soulCore:"reserve",hand:["SD39-X01"],deck:[GRIP,"SD39-010",GRIP,GRIP],field:{spirits:[{cardId:"SD39-009",cores:3},{cardId:FILL[0],cores:2}],nexuses:[]}}), opp: base({}) }), run: async (c) => { await clickSel(c.B,"#my-spirits .card.clickable",1200); await clickSel(c.A,`#hand .card[data-card-id="SD39-X01"]`); if(isMobile(c)) await press(c.A,"煌臨"); await clickSel(c.A,`#my-spirits .card[data-card-id="SD39-009"].targetable`,1500) } },
  { id: "declareFamilyMore", name: "36d 系統の指定で「ほかの候補から選ぶ」を開く", turn: "opp", phase: "attack", board: () => ({ me: base({reserve:6,soulCore:"reserve",hand:["SD39-X01"],deck:[GRIP,"SD39-010",GRIP,GRIP],field:{spirits:[{cardId:"SD39-009",cores:3},{cardId:FILL[0],cores:2}],nexuses:[]}}), opp: base({}) }), run: async (c) => { await clickSel(c.B,"#my-spirits .card.clickable",1200); await clickSel(c.A,`#hand .card[data-card-id="SD39-X01"]`); if(isMobile(c)) await press(c.A,"煌臨"); await clickSel(c.A,`#my-spirits .card[data-card-id="SD39-009"].targetable`,1500); await press(c.A,"ほかの候補から選ぶ",700); const q=c.A.querySelector("#choice-options .choice-filter-input"); q.value="龍"; q.dispatchEvent(new (c.A.defaultView.Event)("input",{bubbles:true})); await sleep(500) } },
  { id: "originPickTrash", name: "36c トラッシュから煌臨元カードを選ぶ", turn: "opp", phase: "attack", board: () => ({ me: base({reserve:6,soulCore:"reserve",hand:["BS41-023"],trashCards:["BS41-023","BS40-024","BS40-019","BS40-023",GRIP],field:{spirits:[{cardId:"BS41-018",cores:3},{cardId:"BS41-022",cores:3},{cardId:FILL[0],cores:2}],nexuses:[]}}), opp: base({}) }), run: async (c) => { await clickSel(c.B,"#my-spirits .card.clickable",1200); await clickSel(c.A,`#hand .card[data-card-id="BS41-023"]`); if(isMobile(c)) await press(c.A,"煌臨"); await clickSel(c.A,`#my-spirits .card.targetable`,1500); await pressOpt(c.A,"発動する",1300) } },
  {
    id: "deckShelfRow", name: "27 デッキビルダー：保存・読み込みボタンの1行配置と折り返し",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      const isMobile = doc.defaultView.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".mdeck")?.click()
        await sleep(250)
      }
      const row = doc.querySelector(".shelf-row")
      if (!row) throw new Error("shelf-row が見つからない")
      row.scrollIntoView({ block: "center" })
      await sleep(150)
      const checkRow = (tag) => {
        const rr = row.getBoundingClientRect()
        const btns = [...row.querySelectorAll("button")]
        if (btns.length !== 3) throw new Error(`${tag}: ボタン数が3でない(${btns.length})`)
        const rects = btns.map((b) => ({ b, r: b.getBoundingClientRect(), s: doc.defaultView.getComputedStyle(b) }))
        for (const { b, r, s } of rects) {
          if (s.whiteSpace !== "nowrap") throw new Error(`${tag}: nowrap でない(${b.textContent})`)
          if (b.scrollWidth > b.clientWidth + 1) throw new Error(`${tag}: 文字はみ出し(${b.textContent})`)
          if (r.right > rr.right + 1 || r.left < rr.left - 1) throw new Error(`${tag}: 行幅からはみ出し(${b.textContent})`)
          if (isMobile && r.height < 44) throw new Error(`${tag}: スマホ高さ44px未満(${b.textContent}=${r.height}px)`)
        }
        // 重なりチェックと高さ揃えチェック
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i].r, b = rects[j].r
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left)
            const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
            if (ox > 0.5 && oy > 0.5) throw new Error(`${tag}: ボタン重なり`)
          }
        }
        const heights = rects.map(({ r }) => Math.round(r.height))
        if (Math.max(...heights) - Math.min(...heights) > 2) throw new Error(`${tag}: 高さ不揃い(${heights.join(",")})`)
        const rows = new Set(rects.map(({ r }) => Math.round(r.top))).size
        if (!isMobile && rows !== 1) throw new Error(`${tag}: PC で1行に収まっていない(${rows}行)`)
        return `${tag}:${rows}行/h=${heights[0]}px`
      }
      const n1 = checkRow("実数")
      // 3桁（999）でも折れない・はみ出さない・PCで1行を検証（検証後すぐ戻す）
      const btns = [...row.querySelectorAll("button")]
      const orig = btns.map((b) => b.textContent)
      btns[0].textContent = "マイデッキ棚（999）"
      btns[1].textContent = "構築済みデッキ棚（999）"
      await sleep(80)
      const n2 = checkRow("3桁")
      btns.forEach((b, i) => { b.textContent = orig[i] })
      await sleep(80)
      c.notes.push(`${n1} / ${n2}（折れ・はみ出し・重なり無し）OK`)
    },
  },
  // #1292：ロビーの「禁止・制限」選択・一覧モーダル（烈火伝編：禁止16・制限16）・カード拡大・事前判定
  {
    id: "banlistEra", name: "22 禁止・制限の選択と一覧モーダル（烈火伝編）",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      c.A.defaultView.sessionStorage.clear()
      c.A.defaultView.localStorage.clear()
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("トップ画面の読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 40 && doc.querySelectorAll("#regulation-to option").length < 7; i++) await sleep(150)
      const fromSel = doc.getElementById("regulation-from")
      const toSel = doc.getElementById("regulation-to")
      const banSel = doc.getElementById("regulation-banlist")
      const listBtn = doc.getElementById("regulation-list-btn")
      if (!fromSel || !toSel || !banSel || toSel.options.length !== 7) throw new Error(`対戦の条件の選択肢が7でない: ${toSel?.options.length}`)
      if (fromSel.value !== "" || toSel.value !== "" || banSel.value !== "0" || !banSel.disabled) {
        throw new Error(`既定が指定なし/禁止・制限なし(disabled)でない: from=${fromSel.value} to=${toSel.value} ban=${banSel.value} dis=${banSel.disabled}`)
      }
      if (!listBtn || !vis(listBtn)) throw new Error("一覧ボタンが見つからない")
      if (isMobile(c)) {
        for (const el of [fromSel, toSel, banSel, listBtn]) {
          const r = el.getBoundingClientRect()
          if (r.height < 43) throw new Error(`スマホの条件UIの高さが44px未満: ${el.id}=${Math.round(r.height)}`)
        }
      }

      // 1. 制限なしの一覧確認
      listBtn.click()
      await waitSel(doc, "#banlist-modal")
      const noneText = doc.getElementById("banlist-modal")?.textContent || ""
      if (!noneText.includes("禁止：冥犬ケルル・ベロスのみ、制限なし")) throw new Error(`制限なし文言が違う: ${noneText}`)
      const closeBtn0 = isMobile(c) ? doc.querySelector(".bl-close-bottom") : doc.querySelector(".bl-close-top")
      if (!closeBtn0 || !vis(closeBtn0)) throw new Error("閉じるボタンが見えない")
      closeBtn0.click()
      await sleep(150)

      // 2. 時代選択の保存＋デッキが通らないときの事前判定（第一弾〜超星までに後の時代のスタートデッキを当てる）
      toSel.value = "0"
      toSel.dispatchEvent(new win.Event("change", { bubbles: true }))
      banSel.value = "1"
      banSel.dispatchEvent(new win.Event("change", { bubbles: true }))
      if (win.localStorage.getItem("bsweb:regulation") !== JSON.stringify({ from: null, to: 0, banlist: true })) {
        throw new Error(`localStorage に新しい形で保存されていない: ${win.localStorage.getItem("bsweb:regulation")}`)
      }
      const deckSel = doc.getElementById("deck-select")
      const laterOpt = [...deckSel.options].find((o) => !o.disabled && /^sd(0[3-9]|[1-9]\d)/.test(o.value))
      if (laterOpt) {
        deckSel.value = laterOpt.value
        deckSel.dispatchEvent(new win.Event("change", { bubbles: true }))
        doc.getElementById("start-ai-btn").click()
        await sleep(200)
        const toast = doc.getElementById("toast")
        const toastText = toast?.textContent || ""
        if (!toast || toast.classList.contains("hidden") || !/(より後のカードです|禁止カードです|制限カード＜1＞です)/.test(toastText)) {
          throw new Error(`事前判定の案内が出ていない: ${toastText}`)
        }
        if (doc.getElementById("lobby").classList.contains("hidden")) throw new Error("通らないデッキで対戦が始まってしまった")
        c.notes.push(`事前判定 OK（${toastText}）`)
      }

      // 3. いちばん長い烈火伝編（禁止16・制限16）の一覧を開く
      toSel.value = "5"
      toSel.dispatchEvent(new win.Event("change", { bubbles: true }))
      listBtn.click()
      await waitSel(doc, "#banlist-modal")
      await sleep(200)
      const modal = doc.getElementById("banlist-modal")
      const modalText = modal.textContent || ""
      if (!modalText.includes("烈火伝編") || !modalText.includes("2015/10/17〜2016/03/31・第14回改定")) {
        throw new Error(`烈火伝編の見出し・適用期間が違う: ${modalText.slice(0, 100)}`)
      }
      const cardBtns = [...modal.querySelectorAll(".bl-card-btn")]
      if (cardBtns.length !== 32) throw new Error(`烈火伝編の件数が32でない: ${cardBtns.length}`)
      const mr = modal.getBoundingClientRect()
      if (mr.right > win.innerWidth + 1 || mr.bottom > win.innerHeight + 1 || mr.left < -1 || mr.top < -1) {
        throw new Error(`モーダルが画面外にはみ出している: ${Math.round(mr.left)},${Math.round(mr.top)},${Math.round(mr.right)}x${Math.round(mr.bottom)} / ${win.innerWidth}x${win.innerHeight}`)
      }
      const bodyEl = modal.querySelector(".bl-body")
      if (bodyEl.scrollWidth > bodyEl.clientWidth + 1) {
        throw new Error(`一覧が横にはみ出している: ${bodyEl.scrollWidth}/${bodyEl.clientWidth}`)
      }
      if (isMobile(c)) {
        const closeBot = modal.querySelector(".bl-close-bottom")
        const closeTop = modal.querySelector(".bl-close-top")
        if (!closeBot || !vis(closeBot)) throw new Error("スマホで下側の閉じるボタンが見えない")
        if (closeTop && vis(closeTop)) throw new Error("スマホで右上の×が見えている")
        const cr = closeBot.getBoundingClientRect()
        if (cr.height < 43) throw new Error(`スマホの閉じるボタン高さ不足: ${Math.round(cr.height)}px`)
      } else {
        const closeTop = modal.querySelector(".bl-close-top")
        const closeBot = modal.querySelector(".bl-close-bottom")
        if (!closeTop || !vis(closeTop)) throw new Error("PCで×ボタンが見えない")
        if (closeBot && vis(closeBot)) throw new Error("PCで下側の閉じるボタンが見えている")
      }

      // 4. カード名を押すと既存の拡大表示（#effect-tooltip）が出ることを確認して閉じる
      cardBtns[0].click()
      await sleep(250)
      const tip = doc.getElementById("effect-tooltip")
      if (!tip || tip.classList.contains("hidden")) throw new Error("カード名を押しても拡大表示が出ない")
      cardBtns[0].click()
      await sleep(150)
      if (!tip.classList.contains("hidden")) throw new Error("2回目のクリックで拡大表示が閉じない")

      c.notes.push(`烈火伝編一覧 ${cardBtns.length}件・はみ出し無し・拡大表示 OK`)
    },
  },
  // #1483：対戦の条件（から・まで・禁止制限）と公開ルーム一覧の条件表示・入れない部屋の薄表示＋理由
  {
    id: "lobbyMatchConditions", name: "22b 対戦の条件の選択と公開ルーム一覧（条件つき・入れない部屋）",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      c.A.defaultView.sessionStorage.clear()
      c.A.defaultView.localStorage.clear()
      // 古い保存形式 "era:3"（剣刃編）を読み替えられることも確認
      c.A.defaultView.localStorage.setItem("bsweb:regulation", "era:3")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("トップ画面の読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/"
      })
      const win = frame.contentWindow
      const doc = frame.contentDocument

      // /api/lobby に条件つきの部屋（入れる部屋）と入れない部屋を混ぜて返す
      const origFetch = win.fetch.bind(win)
      let mockedLobbyCount = 0
      win.fetch = async (input, init) => {
        const url = typeof input === "string" ? input : input?.url ?? ""
        if (url.startsWith("/api/lobby")) {
          mockedLobbyCount++
          const now = Date.now()
          const body = {
            tables: [],
            random: 1,
            playing: 2,
            online: 5,
            rooms: [
              {
                pool: "pub:demo1",
                name: "アキラ",
                since: now - 120_000,
                regulation: { from: null, to: null, banlist: false },
                regulationLabel: "制限なし",
              },
              {
                pool: "pub:demo2",
                name: "ユウキ",
                since: now - 60_000,
                regulation: { from: 0, to: 5, banlist: false },
                regulationLabel: "第一弾〜超星から烈火伝編まで（禁止・制限なし）",
              },
              {
                pool: "pub:demo3",
                name: "ミナ",
                since: now - 180_000,
                regulation: { from: null, to: 0, banlist: true },
                regulationLabel: "第一弾〜超星まで（禁止・制限あり）",
              },
            ],
          }
          return new win.Response(JSON.stringify(body), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        }
        return origFetch(input, init)
      }

      for (let i = 0; i < 40 && doc.querySelectorAll("#regulation-to option").length < 7; i++) await sleep(150)
      const fromSel = doc.getElementById("regulation-from")
      const toSel = doc.getElementById("regulation-to")
      const banSel = doc.getElementById("regulation-banlist")
      const banNote = doc.getElementById("regulation-banlist-note")
      const listBtn = doc.getElementById("regulation-list-btn")

      // 1. 古い "era:3" が {from:null, to:3, banlist:true} に読み替えられていること
      if (fromSel.value !== "" || toSel.value !== "3" || banSel.value !== "1" || banSel.disabled) {
        throw new Error(`古い保存の読み替えが合わない: from=${fromSel.value} to=${toSel.value} ban=${banSel.value} dis=${banSel.disabled}`)
      }
      if (banNote.classList.contains("hidden") || !banNote.textContent.includes("剣刃編の終わり")) {
        throw new Error(`禁止・制限ありで使う改定が出ていない: ${banNote.textContent}`)
      }

      // 2. 「まで」を指定なしに戻すと「禁止・制限」がなし固定・disabled・理由文表示になること
      toSel.value = ""
      toSel.dispatchEvent(new win.Event("change", { bubbles: true }))
      if (!banSel.disabled || banSel.value !== "0" || banNote.classList.contains("hidden") || !banNote.textContent?.trim()) {
        throw new Error(`まで指定なし時の禁止・制限固定が効いていない: dis=${banSel.disabled} val=${banSel.value} note=${banNote.textContent}`)
      }

      // 3. 「から」を覇王編(2)、「まで」を剣刃編(3)、「禁止・制限」をあり(1)に設定し、from > to が選べないことと JSON 保存を確認
      fromSel.value = "2"
      fromSel.dispatchEvent(new win.Event("change", { bubbles: true }))
      if (![...toSel.options].find((o) => o.value === "0")?.disabled || ![...toSel.options].find((o) => o.value === "1")?.disabled) {
        throw new Error("from より前の時代が「まで」で無効になっていない")
      }
      toSel.value = "3"
      toSel.dispatchEvent(new win.Event("change", { bubbles: true }))
      if (![...fromSel.options].find((o) => o.value === "4")?.disabled || ![...fromSel.options].find((o) => o.value === "5")?.disabled) {
        throw new Error("to より後の時代が「から」で無効になっていない")
      }
      banSel.value = "1"
      banSel.dispatchEvent(new win.Event("change", { bubbles: true }))
      const saved = win.localStorage.getItem("bsweb:regulation")
      if (saved !== JSON.stringify({ from: 2, to: 3, banlist: true })) {
        throw new Error(`JSON 保存が想定と違う: ${saved}`)
      }

      // 4. 烈火伝編までのスタートデッキ（sd03 以降・烈火伝編以前）を選んで、公開ルーム一覧の表示を確認
      const deckSel = doc.getElementById("deck-select")
      const midOpt = [...deckSel.options].find((o) => !o.disabled && /^sd(0[3-9]|[1-2]\d|3[0-2])$/.test(o.value))
      if (!midOpt) throw new Error("判定確認用のスタートデッキが見つからない")
      deckSel.value = midOpt.value
      deckSel.dispatchEvent(new win.Event("change", { bubbles: true }))

      for (let i = 0; i < 40 && (mockedLobbyCount < 1 || doc.querySelectorAll("#lobby-rooms li").length < 3); i++) await sleep(150)
      const items = [...doc.querySelectorAll("#lobby-rooms li")]
      if (items.length !== 3) throw new Error(`公開ルーム一覧が3件でない: ${items.length}`)
      if (items[0].classList.contains("lobby-room-blocked") || items[1].classList.contains("lobby-room-blocked")) {
        throw new Error("入れるはずの部屋が薄表示になっている")
      }
      if (!items[1].textContent?.includes("第一弾〜超星から烈火伝編まで（禁止・制限なし）")) {
        throw new Error(`条件つき部屋のラベルが出ていない: ${items[1].textContent}`)
      }
      if (!items[2].classList.contains("lobby-room-blocked")) {
        throw new Error("入れない部屋が薄表示（lobby-room-blocked）になっていない")
      }
      const reasonEl = items[2].querySelector(".lobby-room-reason")
      if (!reasonEl || !reasonEl.textContent?.trim()) {
        throw new Error("入れない部屋に1件目の理由が表示されていない")
      }

      // 5. 横はみ出し・スマホのタップ領域（44px以上）を確認
      if (doc.documentElement.scrollWidth > win.innerWidth + 1) {
        throw new Error(`画面が横にはみ出している: ${doc.documentElement.scrollWidth}/${win.innerWidth}`)
      }
      if (isMobile(c)) {
        for (const el of [fromSel, toSel, banSel, listBtn, ...doc.querySelectorAll("#lobby-rooms button")]) {
          const r = el.getBoundingClientRect()
          if (r.height < 43) throw new Error(`スマホのタップ領域が44px未満: ${el.id || el.textContent}=${Math.round(r.height)}`)
        }
      }
      c.notes.push(`条件3項目・旧保存読替・from>to無効・公開ルーム条件/薄表示(${reasonEl.textContent}) OK`)
    },
  },
  // ビルダーの時代チェック：烈火伝編の禁止（イビルオーラ）＋制限＜1＞2枚（ストームアタック）入りの40枚デッキで × と問題の文を確認
  {
    id: "deckRegulationCheck", name: "28 デッキビルダー：時代ごとの禁止・制限チェック（烈火伝編）",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      const deckName = "時代チェック確認"
      const cards = {
        "BS01-124": 1, // イビルオーラ（烈火伝編で禁止）
        "BS14-100": 2, // ストームアタック（烈火伝編で制限＜1＞）
        "BS01-001": 3, "BS01-002": 3, "BS01-003": 3, "BS01-004": 3,
        "BS01-005": 3, "BS01-006": 3, "BS01-007": 3, "BS01-008": 3,
        "BS01-009": 3, "BS01-010": 3, "BS01-011": 3, "BS01-012": 3,
        "BS01-013": 1,
      }
      c.A.defaultView.localStorage.setItem("bsweb:decks", JSON.stringify([
        { name: deckName, cards, updatedAt: "2026-12-18T00:00:00.000Z" },
      ]))
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = `/deck.html?deck=${encodeURIComponent(deckName)}`
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      const isMobile = win.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".mdeck")?.click()
        await sleep(250)
      }
      for (let i = 0; i < 40 && !doc.querySelector(".reg-section"); i++) await sleep(150)
      const sec = doc.querySelector(".reg-section")
      if (!sec) throw new Error("時代ごとの禁止・制限の欄が出ていない")
      if (sec.querySelector(".reg-item")) throw new Error("時代ごとの禁止・制限が開いたまま出ている（既定は畳む）")
      sec.querySelector(".reg-toggle")?.click()
      for (let i = 0; i < 20 && !sec.querySelector(".reg-item"); i++) await sleep(100)
      if (isMobile) {
        for (const btn of sec.querySelectorAll(".reg-row-btn")) {
          const h = btn.getBoundingClientRect().height
          if (h < 44) throw new Error(`スマホの行ボタン高さが44px未満: ${btn.textContent?.trim()}=${Math.round(h)}px`)
        }
      }
      const rekkaBtn = [...sec.querySelectorAll(".reg-row-btn")].find((b) => (b.textContent || "").includes("烈火伝編"))
      if (!rekkaBtn) throw new Error("烈火伝編の × 行が見つからない")
      if (!(rekkaBtn.textContent || "").includes("× 2件")) throw new Error(`烈火伝編の件数が2件でない: ${rekkaBtn.textContent}`)
      rekkaBtn.click()
      await sleep(200)
      const probs = [...sec.querySelectorAll(".reg-problems li")].map((li) => li.textContent?.trim() || "")
      if (probs.length !== 2) throw new Error(`問題の文が2件でない: ${probs.length}`)
      if (!probs.some((p) => p.includes("イビルオーラは烈火伝編の禁止カードです"))) throw new Error(`禁止の文が無い: ${probs.join(" / ")}`)
      if (!probs.some((p) => p.includes("ストームアタックは烈火伝編の制限カード＜1＞です"))) throw new Error(`制限の文が無い: ${probs.join(" / ")}`)
      sec.scrollIntoView({ block: "center" })
      await sleep(200)
      if (sec.scrollWidth > sec.clientWidth + 1) throw new Error(`横にはみ出している: ${sec.scrollWidth}/${sec.clientWidth}`)
      c.notes.push(`烈火伝編 × 2件展開（${probs.join(" / ")}）・はみ出し無し OK`)
    },
  },
  {
    id: "deckColorChipActive", name: "28b デッキビルダー：色チップ押下（赤・混色）とタイプ丸なし",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      if (win.innerWidth < 900) {
        doc.querySelector(".msearch")?.click()
        await sleep(250)
      }
      const red = doc.querySelector(".filters .chip-red")
      const multi = doc.querySelector(".filters .chip-multi")
      const spirit = doc.querySelector(".filters .type-spirit")
      if (!red || !multi || !spirit) throw new Error("色・混色・タイプチップが見つからない")
      red.click()
      multi.click()
      await sleep(200)
      if (!red.classList.contains("active") || !multi.classList.contains("active")) {
        throw new Error("赤または混色が押下状態(.active)になっていない")
      }
      const redDot = win.getComputedStyle(red, "::before")
      const multiDot = win.getComputedStyle(multi, "::before")
      const spiritDot = win.getComputedStyle(spirit, "::before")
      if (redDot.content === "none" || parseFloat(redDot.borderTopWidth) <= 0) {
        throw new Error(`赤チップの丸または縁が無い: content=${redDot.content}, border=${redDot.borderTopWidth}`)
      }
      if (multiDot.content === "none" || parseFloat(multiDot.borderTopWidth) <= 0) {
        throw new Error(`混色チップの丸または縁が無い: content=${multiDot.content}, border=${multiDot.borderTopWidth}`)
      }
      if (spiritDot.content !== "none") {
        throw new Error(`タイプチップに丸が残っている: content=${spiritDot.content}`)
      }
      c.notes.push(`赤・混色押下(丸+縁 ${redDot.borderTopWidth} ${redDot.borderTopColor})・タイプ丸なし OK`)
    },
  },
  {
    id: "deckDetailFold", name: "28c デッキビルダー：詳しい絞り込み（全高・折りたたみ・バースト）",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      // 特徴の行が消えていること
      const labels = [...doc.querySelectorAll(".filters .label")].map((el) => el.textContent.trim())
      if (labels.includes("特徴")) throw new Error("特徴の行が残っている")
      if (win.innerWidth < 900) {
        doc.querySelector(".msearch")?.click()
        await sleep(200)
      }
      doc.querySelector(".detailbtn")?.click()
      await sleep(250)
      const modal = doc.querySelector(".win:not(.manage)")
      if (!modal) throw new Error("詳しい絞り込みモーダルが開かない")
      const mr = modal.getBoundingClientRect()
      if (mr.height < win.innerHeight - 40) throw new Error(`モーダル高さが画面いっぱいになっていない: ${Math.round(mr.height)}/${win.innerHeight}`)
      const secs = [...doc.querySelectorAll(".winbody .sec")]
      const heads = secs.map((s) => s.querySelector("h3")?.textContent?.trim())
      if (heads.join(",") !== "キーワード,系統,テーマ,弾,注意") {
        throw new Error(`区画の並びが違う: ${heads.join(",")}`)
      }
      // 既定は全部閉じていること
      for (const s of secs) {
        if (s.querySelector(".sec-toggle")?.getAttribute("aria-expanded") !== "false") {
          throw new Error(`未選択の区画が既定で閉じていない: ${s.querySelector("h3")?.textContent}`)
        }
      }
      // キーワードを開いてバーストがあり、押すと見出しに（1）が出ること
      secs[0].querySelector(".sec-toggle")?.click()
      await sleep(150)
      const burstBtn = [...secs[0].querySelectorAll("button.chip")].find((b) => b.textContent.trim() === "バースト")
      if (!burstBtn) throw new Error("キーワードに「バースト」が無い")
      burstBtn.click()
      await sleep(100)
      if (!secs[0].querySelector("h3")?.textContent?.includes("（1）")) {
        throw new Error(`選択数が見出しに出ていない: ${secs[0].querySelector("h3")?.textContent}`)
      }
      // 弾を開いて年代が折りたたまれていること
      secs[3].querySelector(".sec-toggle")?.click()
      await sleep(150)
      const eraToggles = [...secs[3].querySelectorAll(".sub-toggle")]
      if (eraToggles.length === 0) throw new Error("弾の年代折りたたみが見つからない")
      if (eraToggles.some((t) => t.getAttribute("aria-expanded") !== "false")) {
        throw new Error("未選択の年代が既定で閉じていない")
      }
      eraToggles[0].click()
      await sleep(150)
      c.notes.push(`全高(${Math.round(mr.height)}/${win.innerHeight}px)・順(${heads.join("→")})・バースト選択・年代折りたたみ OK`)
    },
  },
  {
    id: "deckThemeFilter", name: "28c2 デッキビルダー：テーマ絞り込み選択",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      const total = doc.querySelectorAll(".pool .tile").length
      if (!total) throw new Error("カード一覧が読み込まれない")
      const isMobile = win.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".msearch")?.click()
        await sleep(200)
      }
      doc.querySelector(".detailbtn")?.click()
      await sleep(250)
      const themeSec = [...doc.querySelectorAll(".winbody .sec")].find((s) => s.querySelector("h3")?.textContent?.trim().startsWith("テーマ"))
      if (!themeSec) throw new Error("詳しい絞り込みに「テーマ」区画が無い")
      themeSec.querySelector(".sec-toggle")?.click()
      await sleep(150)
      const chips = [...themeSec.querySelectorAll("button.chip")].map((b) => b.textContent.trim())
      if (chips.join(",") !== "ディーバ,ゴジラ,デジモン,仮面ライダー,ガンダム") {
        throw new Error(`テーマの並びが違う: ${chips.join(",")}`)
      }
      const divaBtn = [...themeSec.querySelectorAll("button.chip")].find((b) => b.textContent.trim() === "ディーバ")
      divaBtn.click()
      await sleep(100)
      if (!themeSec.querySelector("h3")?.textContent?.includes("（1）")) {
        throw new Error("テーマ選択数が見出しに出ていない")
      }
      doc.querySelector(".winfoot .apply")?.click()
      await sleep(200)
      if (isMobile) {
        doc.querySelector(".sheet-foot .apply")?.click()
        await sleep(200)
      }
      // 一覧は200枚ずつしか並べないので、並んだ枚数ではなく「絞り込み中：N / 全体」の数で見る
      const hit = doc.body.textContent.match(/絞り込み中[：:]\s*([\d,]+)\s*\/\s*([\d,]+)/)
      if (!hit) throw new Error("絞り込み中の件数が出ていない")
      const [filtered, all] = [hit[1], hit[2]].map((x) => Number(x.replace(/,/g, "")))
      if (filtered === 0 || filtered >= all) throw new Error(`テーマ絞り込みが効いていない: ${filtered}/${all}`)
      c.notes.push(`テーマ5種表示・ディーバ絞り込み(${filtered}/${all}枚) OK`)
    },
  },
  {
    id: "deckThemeOpen", name: "28c2b デッキビルダー：詳しい絞り込みの「テーマ」を開いたところ",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      const total = doc.querySelectorAll(".pool .tile").length
      if (!total) throw new Error("カード一覧が読み込まれない")
      const isMobile = win.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".msearch")?.click()
        await sleep(200)
      }
      doc.querySelector(".detailbtn")?.click()
      await sleep(250)
      const themeSec = [...doc.querySelectorAll(".winbody .sec")].find((s) => s.querySelector("h3")?.textContent?.trim().startsWith("テーマ"))
      if (!themeSec) throw new Error("詳しい絞り込みに「テーマ」区画が無い")
      themeSec.querySelector(".sec-toggle")?.click()
      await sleep(150)
      const chips = [...themeSec.querySelectorAll("button.chip")].map((b) => b.textContent.trim())
      if (chips.join(",") !== "ディーバ,ゴジラ,デジモン,仮面ライダー,ガンダム") {
        throw new Error(`テーマの並びが違う: ${chips.join(",")}`)
      }
      const divaBtn = [...themeSec.querySelectorAll("button.chip")].find((b) => b.textContent.trim() === "ディーバ")
      divaBtn.click()
      await sleep(100)
      if (!themeSec.querySelector("h3")?.textContent?.includes("（1）")) {
        throw new Error("テーマ選択数が見出しに出ていない")
      }
      c.notes.push("「テーマ」を開いてディーバを選んだところ")
    },
  },
  {
    id: "deckGrandwalkerType", name: "28c3 デッキビルダー：創界神ネクサス絞り込み選択",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      const total = doc.querySelectorAll(".pool .tile").length
      if (!total) throw new Error("カード一覧が読み込まれない")
      const isMobile = win.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".msearch")?.click()
        await sleep(200)
      }
      const typeChips = [...doc.querySelectorAll(".filters button[class*=\"type-\"]")].map((b) => b.textContent.trim())
      const nexusIdx = typeChips.indexOf("ネクサス")
      if (nexusIdx < 0 || typeChips[nexusIdx + 1] !== "創界神ネクサス") {
        throw new Error(`「創界神ネクサス」が「ネクサス」の次に無い: ${typeChips.join(",")}`)
      }
      const gwBtn = doc.querySelector(".filters button.type-grandwalker")
      if (!gwBtn) throw new Error("創界神ネクサスのボタンが見つからない")
      gwBtn.click()
      await sleep(200)
      if (!gwBtn.classList.contains("active")) throw new Error("創界神ネクサスが選択状態にならない")
      if (isMobile) {
        doc.querySelector(".sheet-foot .apply")?.click()
        await sleep(200)
      }
      // 一覧は200枚ずつしか並べないので、並んだ枚数ではなく「絞り込み中：N / 全体」の数で見る
      const hit = doc.body.textContent.match(/絞り込み中[：:]\s*([\d,]+)\s*\/\s*([\d,]+)/)
      if (!hit) throw new Error("絞り込み中の件数が出ていない")
      const [filtered, all] = [hit[1], hit[2]].map((x) => Number(x.replace(/,/g, "")))
      if (filtered === 0 || filtered >= all) throw new Error(`創界神ネクサス絞り込みが効いていない: ${filtered}/${all}`)
      c.notes.push(`ネクサスの次に配置・創界神ネクサス絞り込み(${filtered}/${all}枚) OK`)
    },
  },
  {
    id: "deckRightPaneClean", name: "28d デッキビルダー：右の欄整理と空にする元に戻すトースト",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      // 1枚デッキに追加してから右の欄を確認
      doc.querySelector(".pool .tile")?.click()
      await sleep(150)
      const addBtn = doc.querySelector('button[aria-label="1枚増やす"]')
      if (!addBtn) throw new Error("1枚増やすボタンが見つからない")
      addBtn.click()
      await sleep(150)
      if (win.innerWidth < 900) {
        doc.querySelector(".mdeck")?.click()
        await sleep(250)
      }
      // 重複の保存済み一覧と構築済みセレクトが消えていること
      if (doc.querySelector(".saved-decks .list") || doc.querySelector(".saved-decks .starters")) {
        throw new Error("重複の保存済み一覧または構築済みセレクトが残っている")
      }
      const clearBtn = doc.querySelector(".action-row .clear-btn")
      const saveBtn = doc.querySelector(".action-row button:not(.clear-btn)")
      if (!clearBtn || !saveBtn) throw new Error("保存・空にするボタンが見つからない")
      const sr = saveBtn.getBoundingClientRect()
      const cr = clearBtn.getBoundingClientRect()
      if (cr.left - sr.right < 12) throw new Error(`「デッキを空にする」が保存から離れていない: gap=${Math.round(cr.left - sr.right)}px`)
      // デッキを空にしてトースト表示を確認
      clearBtn.click()
      await sleep(200)
      const toast = doc.querySelector(".toast")
      const undo = doc.querySelector(".toast .undo")
      if (!toast || !undo) throw new Error("空にした後の元に戻すトーストが出ていない")
      c.notes.push(`一覧/セレクト削除・空にする分離(gap ${Math.round(cr.left - sr.right)}px)・元に戻すトースト OK`)
    },
  },
  {
    id: "deckListViewToggle", name: "28e デッキビルダー：▦/☰切替・★リスト管理・リスト表示",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      const isMobile = win.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".msearch")?.click()
        await sleep(200)
      }
      const manageBtn = [...doc.querySelectorAll(".tools button")].find((b) => b.textContent.trim() === "★リスト管理")
      if (!manageBtn) throw new Error("「★リスト管理」ボタンが見つからない")
      const gridBtn = doc.querySelector('button[aria-label="グリッド表示"]')
      const listBtn = doc.querySelector('button[aria-label="リスト表示"]')
      if (!gridBtn || !listBtn) throw new Error("▦/☰ 表示切替ボタンが見つからない")
      if (!gridBtn.classList.contains("active") || listBtn.classList.contains("active")) {
        throw new Error("初期状態でグリッド表示がアクティブでない")
      }
      listBtn.click()
      await sleep(200)
      if (!listBtn.classList.contains("active") || gridBtn.classList.contains("active")) {
        throw new Error("リスト表示切替後に☰がアクティブでない")
      }
      if (isMobile) {
        doc.querySelector(".sheet-foot .apply")?.click()
        await sleep(200)
      }
      if (!doc.querySelector(".pool .listrow, .pool .row")) {
        throw new Error("リスト表示の行が描画されていない")
      }
      c.notes.push("▦/☰切替・★リスト管理・リスト表示 OK")
    },
  },
  {
    id: "deckSelectWidth", name: "28f デッキビルダー：選択欄の中身幅とお気に入り3桁の1行配置",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      const cards123 = Array.from({ length: 123 }, (_, i) => `BS01-${String(i + 1).padStart(3, "0")}`)
      frame.contentWindow.localStorage.setItem("bsweb:favoriteLists", JSON.stringify([{ id: "fav1", name: "白 汎用", cards: cards123 }]))
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      const isMobile = win.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".msearch")?.click()
        await sleep(250)
      }
      const topRow = doc.querySelector(".toolrow-top")
      const sortSel = doc.querySelector(".sortsel")
      const favOnly = doc.querySelector(".favonly")
      const viewToggle = doc.querySelector(".view-toggle")
      const favSel = doc.querySelector(".favselect")
      const manageBtn = [...doc.querySelectorAll(".tools button")].find((b) => b.textContent.trim() === "★リスト管理")
      if (!topRow || !sortSel || !favOnly || !viewToggle || !favSel || !manageBtn) {
        throw new Error("絞り込みツール行の要素が見つからない")
      }
      if (!favOnly.textContent.includes("123枚")) throw new Error(`お気に入り3桁が反映されていない: ${favOnly.textContent}`)
      const tr = topRow.getBoundingClientRect()
      const sr = sortSel.getBoundingClientRect()
      const fr = favOnly.getBoundingClientRect()
      const vr = viewToggle.getBoundingClientRect()
      const fsr = favSel.getBoundingClientRect()
      const mr = manageBtn.getBoundingClientRect()
      if (sr.width >= tr.width * 0.6) throw new Error(`並び順セレクトが広すぎる: ${Math.round(sr.width)}/${Math.round(tr.width)}px`)
      if (fsr.width >= tr.width * 0.65) throw new Error(`追加先セレクトが広すぎる: ${Math.round(fsr.width)}/${Math.round(tr.width)}px`)
      if (Math.abs(mr.top - fsr.top) > 2 || mr.left - fsr.right > 16) {
        throw new Error(`2行目が左寄せ1行でない: favSel=${Math.round(fsr.right)}, manage=${Math.round(mr.left)}`)
      }
      if (isMobile) {
        if (Math.abs(sr.top - vr.top) > 2) throw new Error(`スマホ1行目で並び順と切替が折れている: sort=${sr.top}, view=${vr.top}`)
        if (favOnly.scrollWidth > favOnly.clientWidth + 1) throw new Error("スマホのお気に入りボタン文字がはみ出している")
        c.notes.push(`スマホ: 並び順(${Math.round(sr.width)}px)＋切替1行・お気に入り123枚全幅・追加先(${Math.round(fsr.width)}px)左寄せ OK`)
      } else {
        if (Math.abs(sr.top - fr.top) > 2 || Math.abs(sr.top - vr.top) > 2) {
          throw new Error(`PC1行目が折れている: sort=${sr.top}, fav=${fr.top}, view=${vr.top}`)
        }
        if (favOnly.scrollWidth > favOnly.clientWidth + 1) {
          throw new Error(`PCお気に入りボタン文字が切れている: ${favOnly.scrollWidth}/${favOnly.clientWidth}px`)
        }
        c.notes.push(`PC: 1行目折れ無し(並び順${Math.round(sr.width)}px＋お気に入り${Math.round(fr.width)}px＋切替${Math.round(vr.width)}px)・追加先(${Math.round(fsr.width)}px)左寄せ OK`)
      }
    },
  },
  {
    id: "deckCleanStates", name: "28g デッキビルダー：0枚・39枚・40枚・同名超過の表示整理",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      const mkCards = (n) => {
        const out = {}
        let rem = n
        for (let i = 1; rem > 0; i++) {
          const take = Math.min(3, rem)
          out[`BS01-${String(i).padStart(3, "0")}`] = take
          rem -= take
        }
        return out
      }
      const now = new Date().toISOString()
      frame.contentWindow.localStorage.setItem("bsweb:decks", JSON.stringify([
        { name: "テスト39枚", cards: mkCards(39), updatedAt: now },
        { name: "テスト40枚", cards: mkCards(40), updatedAt: now },
        { name: "テスト同名4枚", cards: { "BS01-001": 4 }, updatedAt: now },
      ]))
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      const isMobile = win.innerWidth < 900
      if (isMobile) {
        doc.querySelector(".mdeck")?.click()
        await sleep(250)
      }
      const loadSaved = async (name) => {
        const btn = [...doc.querySelectorAll(".shelf-btn")].find((b) => b.textContent.includes("マイデッキ棚"))
        if (!btn) throw new Error("マイデッキ棚ボタンが無い")
        btn.click()
        await sleep(200)
        const card = [...doc.querySelectorAll(".deck-case-select")].find((el) => el.textContent.includes(name))
        if (!card) throw new Error(`棚に「${name}」が見つからない`)
        card.click()
        await sleep(250)
      }
      // 1. 0枚
      if (doc.querySelector(".deckpane .progress")) throw new Error("0枚時に進捗バー(.progress)が出ている")
      if (doc.querySelector(".deckpane .errors") || doc.querySelector(".deckpane .valid")) throw new Error("0枚時に不要なエラー/有効文が出ている")
      const tot0 = doc.querySelector(".deckpane .total")
      if (!tot0 || tot0.classList.contains("ok")) throw new Error("0枚時に枚数表示が不足状態(赤)でない")
      // 2. 39枚
      await loadSaved("テスト39枚")
      if (!doc.querySelector(".deckpane .progress")) throw new Error("39枚時に進捗バー(.progress)が出ていない")
      if (doc.querySelector(".deckpane .errors") || doc.querySelector(".deckpane .valid")) throw new Error("39枚時に不足エラーまたは有効文が出ている")
      if (doc.querySelector(".deckpane .total")?.classList.contains("ok")) throw new Error("39枚時に枚数表示が不足状態(赤)でない")
      // 3. 40枚
      await loadSaved("テスト40枚")
      if (!doc.querySelector(".deckpane .progress")) throw new Error("40枚時に進捗バー(.progress)が出ていない")
      if (!doc.querySelector(".deckpane .valid")) throw new Error("40枚時に有効文が出ていない")
      if (!doc.querySelector(".deckpane .total")?.classList.contains("ok")) throw new Error("40枚時に枚数表示が通常色(.ok)でない")
      // 4. 同名4枚（規約違反は残し、不足文だけ消す）
      await loadSaved("テスト同名4枚")
      const errs = [...doc.querySelectorAll(".deckpane .errors li")].map((li) => li.textContent.trim())
      if (!errs.some((t) => t.includes("同名カード"))) throw new Error(`同名超過エラーが出ていない: ${errs.join("/")}`)
      if (errs.some((t) => t.includes("40枚以上必要"))) throw new Error(`不足エラーが残っている: ${errs.join("/")}`)
      if (doc.querySelector(".deckpane .valid")) throw new Error("同名超過時に有効文が出ている")
      c.notes.push("0枚(進捗バー/不足文なし)・39枚(赤/不足文なし)・40枚(通常色/有効)・同名超過(規約違反のみ表示) OK")
    },
  },
  // 【封印】ライフ・リザーブの通常コアとソウルコアの区別（PC は総数＋絵並び、スマホは通常コア数＋ソウルコア印、高さ不変・はみ出し無し）
  {
    id: "soulCoreLife", name: "29 ライフ＆リザーブのソウルコア区別（自分＆相手）",
    board: () => ({
      me: base({ life: 5, reserve: 4, soulCore: "life", field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
      opp: base({ life: 5, reserve: 4, soulCore: "reserve", field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const mobile = isMobile(c)
      const se = mobile && c.h <= 666
      const checkCompactSplit = (box, label, expectedNormal) => {
        const totalEl = box.querySelector(".mat-n-total")
        const normalEl = box.querySelector(".mat-n-normal")
        const headSoul = box.querySelector(".mat-head-soul")
        const nEl = box.querySelector(".mat-n")
        if (!normalEl || !vis(normalEl) || normalEl.textContent?.trim() !== String(expectedNormal)) {
          throw new Error(`${label}の通常コア数が違う: ${normalEl?.textContent}`)
        }
        if (totalEl && vis(totalEl)) throw new Error(`${label}に総数も出ている`)
        if (!headSoul || !vis(headSoul)) throw new Error(`${label}にソウルコア印が見えない`)
        const nRect = nEl.getBoundingClientRect()
        const soulRect = headSoul.getBoundingClientRect()
        if (Math.abs(nRect.top - soulRect.top) > 6) {
          throw new Error(`${label}の数とソウルコア印が同じ行に並んでいない: n=${nRect.top}, soul=${soulRect.top}`)
        }
        if (box.scrollWidth > box.clientWidth + 1) {
          throw new Error(`${label}が横にはみ出している: ${box.scrollWidth}/${box.clientWidth}`)
        }
        const hWith = box.getBoundingClientRect().height
        headSoul.style.display = "none"
        const hWithout = box.getBoundingClientRect().height
        headSoul.style.display = ""
        if (Math.abs(hWith - hWithout) > 0.5) {
          throw new Error(`${label}の高さが変わった: with=${hWith}, without=${hWithout}`)
        }
      }
      const myLife = c.A.querySelector("#mat-life-self")
      const myRes = c.A.querySelector("#mat-reserve-self")
      const oppLife = c.A.querySelector("#mat-life-opp")
      const oppRes = c.A.querySelector("#mat-reserve-opp")
      if (!myLife || !myRes || !oppLife || !oppRes) throw new Error("ライフ・リザーブ欄が揃っていない")
      if (!mobile) {
        // PC：総数＋コア並び（通常コア数表示と .mat-head-soul は隠す）
        for (const [label, box, total] of [["自分ライフ", myLife, 5], ["相手リザーブ", oppRes, 4]]) {
          const row = [...box.querySelectorAll(".mat-cores img")].map((i) => i.alt)
          if (row.length !== total || row.filter((a) => a === "[ソウルコア]").length !== 1 || row[total - 1] !== "[ソウルコア]") {
            throw new Error(`PC ${label}のコア並びが違う: ${JSON.stringify(row)}`)
          }
          const totalEl = box.querySelector(".mat-n-total")
          const normalEl = box.querySelector(".mat-n-normal")
          const headSoul = box.querySelector(".mat-head-soul")
          if (!totalEl || !vis(totalEl) || totalEl.textContent?.trim() !== String(total)) {
            throw new Error(`PC ${label}の総数表示が違う: ${totalEl?.textContent}`)
          }
          if (normalEl && vis(normalEl)) throw new Error(`PC ${label}にスマホ用通常コア数が出ている`)
          if (headSoul && vis(headSoul)) throw new Error(`PC ${label}にスマホ用ソウルコア印が出ている`)
        }
      } else {
        // スマホ：相手リザーブは通常3＋ソウルコア印、自分リザーブはソウル無しで4
        checkCompactSplit(oppRes, "相手リザーブ", 3)
        if (myRes.querySelector(".mat-head-soul")) throw new Error("ソウルコア無しの自分リザーブに印がある")
        if (myRes.querySelector(".mat-n")?.textContent?.trim() !== "4") throw new Error("ソウルコア無しの自分リザーブ数が違う")
        if (!se) {
          const row = [...myLife.querySelectorAll(".mat-cores img")].map((i) => i.alt)
          if (row.length !== 5 || row.filter((a) => a === "[ソウルコア]").length !== 1 || row[4] !== "[ソウルコア]") {
            throw new Error(`通常スマホの自分ライフ並びが違う: ${JSON.stringify(row)}`)
          }
          const headSoul = myLife.querySelector(".mat-head-soul")
          if (headSoul && vis(headSoul)) throw new Error("通常スマホの自分ライフに印が二重に出ている")
        } else {
          checkCompactSplit(myLife, "SE 自分ライフ", 4)
          if (oppLife.querySelector(".mat-head-soul")) throw new Error("ソウルコア無しの相手ライフに印がある")
          if (oppLife.querySelector(".mat-n")?.textContent?.trim() !== "5") throw new Error("ソウルコア無しの相手ライフ数が違う")
        }
      }
      c.notes.push("ライフ・リザーブの通常コアとソウルコア区別（高さ不変・はみ出し無し） OK")
    },
  },
  // 自分・相手の両方のリザーブにソウルコアがある盤面（スマホの通常数＋ソウルコア印・高さ不変・はみ出し無し）
  {
    id: "soulCoreReserve", name: "29b リザーブにソウルコア（自分＆相手）",
    board: () => ({
      me: base({ life: 5, reserve: 4, soulCore: "reserve", field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
      opp: base({ life: 5, reserve: 4, soulCore: "reserve", field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const mobile = isMobile(c)
      for (const [label, sel] of [["自分リザーブ", "#mat-reserve-self"], ["相手リザーブ", "#mat-reserve-opp"]]) {
        const box = c.A.querySelector(sel)
        if (!box) throw new Error(`${label}が無い`)
        if (!mobile) {
          const row = [...box.querySelectorAll(".mat-cores img")].map((i) => i.alt)
          if (row.length !== 4 || row.filter((a) => a === "[ソウルコア]").length !== 1 || row[3] !== "[ソウルコア]") {
            throw new Error(`PC ${label}のコア並びが違う: ${JSON.stringify(row)}`)
          }
          if (box.querySelector(".mat-n-total")?.textContent?.trim() !== "4") throw new Error(`PC ${label}の総数が違う`)
        } else {
          const normalEl = box.querySelector(".mat-n-normal")
          const totalEl = box.querySelector(".mat-n-total")
          const headSoul = box.querySelector(".mat-head-soul")
          const nEl = box.querySelector(".mat-n")
          if (!normalEl || !vis(normalEl) || normalEl.textContent?.trim() !== "3") throw new Error(`${label}の通常コア数が違う: ${normalEl?.textContent}`)
          if (totalEl && vis(totalEl)) throw new Error(`${label}に総数も出ている`)
          if (!headSoul || !vis(headSoul)) throw new Error(`${label}にソウルコア印が見えない`)
          if (Math.abs(nEl.getBoundingClientRect().top - headSoul.getBoundingClientRect().top) > 6) throw new Error(`${label}が2行に折れた`)
          if (box.scrollWidth > box.clientWidth + 1) throw new Error(`${label}が横にはみ出している: ${box.scrollWidth}/${box.clientWidth}`)
          const hWith = box.getBoundingClientRect().height
          headSoul.style.display = "none"
          const hWithout = box.getBoundingClientRect().height
          headSoul.style.display = ""
          if (Math.abs(hWith - hWithout) > 0.5) throw new Error(`${label}の高さが変わった: with=${hWith}, without=${hWithout}`)
        }
      }
      c.notes.push("自分・相手のリザーブに通常コア数＋ソウルコア印（高さ不変・はみ出し無し） OK")
    },
  },
  {
    id: "imajinSwap", name: "30 異魔神ブレイヴの左右入れ替え（片方合体・交換でもう一度押す）",
    board: () => ({
      debugCards: [{
        // 画像ありの表示で点検するため、絵のある実在のブレイヴの cardId を借りて異魔神の欄だけ差し替える（12-18 ユーザー指示：点検は画像ありが基本）
        cardId: "BS30-058",
        name: "テスト異魔神",
        type: "brave",
        colors: ["red"],
        cost: 4,
        reduction: ["red"],
        symbol: ["red"],
        family: ["異魔神"],
        levels: [{ level: 1, cores: 0, bp: 4000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
        braveSlots: { left: { minCost: 3 }, right: { minCost: 3 } },
        effects: [],
      }],
      me: base({
        field: {
          spirits: [
            { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "left" }] },
            ...spirits(2),
          ],
          nexuses: [],
        },
      }),
      opp: base(),
    }),
    run: async (c) => {
      const mobile = isMobile(c)
      const hostSel = `#my-spirits .card[data-card-id="${GRIP}"].has-brave`
      await waitSel(c.A, hostSel)
      if (c.A.querySelector("[data-swap-imajin]")) throw new Error("廃止した data-swap-imajin ボタンが残っている")
      const beforeSlot = c.A.querySelector(`${hostSel} .brave-combined`)?.dataset.braveSlot
      if (beforeSlot !== "left") throw new Error(`初期スロットが left でない: ${beforeSlot}`)
      const beforeRowH = c.A.querySelector("#my-spirits")?.getBoundingClientRect().height ?? 0
      if (mobile) {
        await clickSel(c.A, hostSel)
        const btn = await find(c.A, "交換", "#card-dock-buttons button")
        const rect = btn.getBoundingClientRect()
        if (rect.height < 44) throw new Error(`スマホ交換ボタンの高さが44px未満: ${rect.height}`)
        btn.click()
        await sleep(350)
      } else {
        const btn = c.A.querySelector(`${hostSel} [data-exchange]`)
        if (!btn || btn.textContent !== "交換") throw new Error(`PC交換ボタンが見つからない: ${btn?.textContent}`)
        btn.click()
        await sleep(350)
      }
      const info = c.A.querySelector("#targeting-info")?.textContent || ""
      if (!info.includes("交換先のスピリットを選んでください（") || !info.includes("をもう一度押すと、左右が入れ替わります）")) {
        throw new Error(`案内文が違う: ${info}`)
      }
      const hostEl = c.A.querySelector(hostSel)
      if (!hostEl?.classList.contains("targetable")) {
        throw new Error(`合体中のスピリット自身が光る候補になっていない: ${hostEl?.className}`)
      }
      if (hostEl.classList.contains("brave-dest")) {
        throw new Error(`廃止した brave-dest が付いている: ${hostEl.className}`)
      }
      hostEl.click()
      await sleep(650)
      const afterSlot = c.A.querySelector(`${hostSel} .brave-combined`)?.dataset.braveSlot
      if (afterSlot !== "right") throw new Error(`入替後のスロットが right でない: ${afterSlot}`)
      const afterRowH = c.A.querySelector("#my-spirits")?.getBoundingClientRect().height ?? 0
      if (Math.abs(afterRowH - beforeRowH) > 1) throw new Error(`入替で場の行高さが変わった: ${beforeRowH} -> ${afterRowH}`)
      c.notes.push(`片方合体の交換→自身クリック (${mobile ? "スマホ" : "PC"}): left → right・案内文 OK・行高さ不変(${Math.round(afterRowH)}px)`)
    },
  },
  ...(() => {
    const imajinCard = {
      cardId: "BS30-058",
      name: "テスト異魔神",
      type: "brave",
      colors: ["red"],
      cost: 4,
      reduction: ["red"],
      symbol: ["red"],
      family: ["異魔神"],
      levels: [{ level: 1, cores: 0, bp: 4000 }],
      braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
      braveSlots: { left: { minCost: 3 }, right: { minCost: 3 } },
      effects: [],
    }
    const inspectImajin = async (c, label, opts = {}) => {
      const netAngle = (el) => {
        let sum = 0
        for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) {
          const tf = c.A.defaultView.getComputedStyle(cur).transform
          const m = tf && tf.match(/matrix\(([^)]+)\)/)
          if (!m) continue
          const [a, b] = m[1].split(",").map(Number)
          sum += Math.round(((Math.atan2(b, a) * 180) / Math.PI + 360) % 360)
        }
        return ((sum % 360) + 360) % 360
      }
      const overlapPx = (a, b) => {
        const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
        const h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
        return Math.round(w * h)
      }
      const checkCover = (host, br, braveEl) => {
        const cost = host.querySelector(".cost-badge")
        const lv = host.querySelector(".stat-lv")
        const bp = host.querySelector(".stat-bp")
        const cOv = cost ? overlapPx(cost.getBoundingClientRect(), br) : 0
        const lOv = lv ? overlapPx(lv.getBoundingClientRect(), br) : 0
        const bOv = bp ? overlapPx(bp.getBoundingClientRect(), br) : 0
        let costState = ""
        if (cost && cOv > 0) {
          const cr = cost.getBoundingClientRect()
          const hit = c.A.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2)
          const inFront = !!(hit && (hit === cost || cost.contains(hit)))
          if (!inFront) throw new Error(`コストの丸が異魔神の絵に隠れている (hit=${hit?.className})`)
          costState = "(前面)"
        }
        if (lOv > 0 || bOv > 0) {
          const overlay = host.querySelector(".card-overlay")
          const oz = Number(overlay ? c.A.defaultView.getComputedStyle(overlay).zIndex : 0) || 0
          const box = braveEl?.closest(".brave-combined-box")
          const bz = Number(box ? c.A.defaultView.getComputedStyle(box).zIndex : 0) || 0
          if (oz <= bz) throw new Error(`Lv/BPが異魔神の絵に隠れている (overlay z=${oz} <= brave z=${bz})`)
        }
        return `cost重=${cOv}${costState} lv重=${lOv} bp重=${bOv}`
      }
      if (opts.dual) {
        const zone = opts.zone || "#my-spirits"
        await waitSel(c.A, `${zone} .imajin-group .imajin-bridge > .brave-combined`)
        for (let t = 0; t < 3000; t += 150) {
          const row = c.A.querySelector(`${zone} .imajin-group .imajin-bridge > .brave-combined`)
          if (row?.classList.contains("has-brave-art")) break
          await sleep(150)
        }
        const groups = [...c.A.querySelectorAll(`${zone} .imajin-group`)]
        if (groups.length !== 1) throw new Error(`まとまりが1つではない: ${groups.length}`)
        const g = groups[0]
        const left = g.querySelector(":scope > .card.imajin-host-left")
        const right = g.querySelector(":scope > .card.imajin-host-right")
        const bridge = g.querySelector(".imajin-bridge > .brave-combined")
        if (!left || !right || !bridge) throw new Error("まとまり内の [左][右]＋境目ブレイヴ が揃っていない")
        const lr = left.getBoundingClientRect()
        const rr = right.getBoundingClientRect()
        const br = bridge.getBoundingClientRect()
        const gr = g.getBoundingClientRect()
        const zr = c.A.querySelector(zone).getBoundingClientRect()
        // 疲労すると中心で90度回って top は下がるため、中心の高さで揃いを比べる
        const leftMidY = (lr.top + lr.bottom) / 2
        const rightMidY = (rr.top + rr.bottom) / 2
        if (Math.abs(leftMidY - rightMidY) > 2) throw new Error(`左右2体の高さが揃っていない: ${Math.round(leftMidY)} vs ${Math.round(rightMidY)}`)
        if (lr.right > rr.left + 1) throw new Error("左右2体が重なっている")
        const seamX = (lr.right + rr.left) / 2
        const bridgeX = br.left + br.width / 2
        if (Math.abs(bridgeX - seamX) > 3) throw new Error(`ブレイヴが2体の境目にない: ${Math.round(bridgeX)} vs ${Math.round(seamX)}`)
        if (gr.width > zr.width + 1) throw new Error(`まとまりが欄の幅を超えている: ${Math.round(gr.width)} > ${Math.round(zr.width)}`)
        const bridgeDeg = netAngle(bridge)
        const wantDeg = opts.zone ? 180 : 0 // 相手側はカードごと180度回るので橋も逆向きが正しい
        if (bridgeDeg !== wantDeg) throw new Error(`境目異魔神が傾いている: ${bridgeDeg}°`)
        const hostArtCount = [...left.querySelectorAll(".brave-art"), ...right.querySelectorAll(".brave-art")].filter((el) => !el.closest(".imajin-bridge")).length
        const bridgeBtnCount = g.querySelectorAll(".imajin-bridge button").length
        if (hostArtCount > 0) throw new Error(`両合体なのにホスト側に .brave-art が出ている: ${hostArtCount}`)
        if (bridgeBtnCount > 0) throw new Error(`橋の帯にボタンが出ている: ${bridgeBtnCount}`)
        if (!opts.zone && !isMobile(c)) {
          for (const [sideName, host] of [["左", left], ["右", right]]) {
            if (!host.querySelector("[data-detach][data-detach-host]")) throw new Error(`PC${sideName}ホストに分離ボタンが無い`)
            if (!host.querySelector("[data-exchange-side][data-exchange-from-host]")) throw new Error(`PC${sideName}ホストに交換ボタンが無い`)
          }
        }
        for (const [hostName, hr] of [["左", lr], ["右", rr]]) {
          const ox = Math.max(br.left, hr.left) + Math.min(br.right, hr.right) - Math.max(br.left, hr.left)
          const px = (Math.max(br.left, hr.left) + Math.min(br.right, hr.right)) / 2
          const py = (Math.max(br.top, hr.top) + Math.min(br.bottom, hr.bottom)) / 2
          if (ox > 4) {
            const hit = c.A.elementFromPoint(px, py)
            const inFront = !!(hit && (hit === bridge || bridge.contains(hit) || hit.closest(".imajin-bridge")))
            if (!inFront) throw new Error(`橋が${hostName}ホストの絵に隠れている (hit=${hit?.className})`)
          }
        }
        const hasArt = bridge.classList.contains("has-brave-art")
        if (!hasArt) throw new Error("画像ありなのに境目ブレイヴに絵が乗っていない")
        // 境目の異魔神を押して説明（#effect-tooltip）が出ることを確認して閉じる
        bridge.click()
        await sleep(250)
        const tip = c.A.querySelector("#effect-tooltip")
        const tipShown = !!(tip && !tip.classList.contains("hidden") && tip.textContent.includes(imajinCard.name))
        if (!tipShown) throw new Error("境目異魔神を押しても説明が出ない")
        tip.click()
        await sleep(150)
        const plainCard = c.A.querySelector(`${zone} > .card`)
        const hDiff = plainCard ? Math.abs(gr.height - plainCard.getBoundingClientRect().height) : 0
        const upPx = Math.round(Math.min(lr.top, rr.top) - br.top)
        const standingCard = c.A.querySelector(`${zone} .card:not(.rested)`)
        const cardTop = standingCard ? standingCard.getBoundingClientRect().top.toFixed(1) : "-"
        c.notes.push(`${label}: cardTop=${cardTop}px まとまり幅=${Math.round(gr.width)}px(欄${Math.round(zr.width)}px) 境目絵=${Math.round(br.width)}x${Math.round(br.height)}px 上出し=${upPx}px 角=${bridgeDeg}° 左(${checkCover(left, br, bridge)}) 右(${checkCover(right, br, bridge)}) 行高=${Math.round(zr.height)}px 高さ差=${Math.round(hDiff)}px`)
        return
      }
      await waitSel(c.A, "#my-spirits .card.has-brave .brave-combined")
      // 絵の読み込み完了を待つ（最大3秒）
      for (let t = 0; t < 3000; t += 150) {
        const rows = [...c.A.querySelectorAll("#my-spirits .card.has-brave .brave-combined")]
        if (rows.length > 0 && rows.every((r) => r.classList.contains("has-brave-art"))) break
        await sleep(150)
      }
      const cards = [...c.A.querySelectorAll("#my-spirits .card.has-brave")]
      const rows = cards.map((card) => card.querySelector(".brave-combined")).filter(Boolean)
      const slots = rows.map((r) => r.dataset.braveSlot)
      const degs = rows.map((r) => netAngle(r))
      if (degs.some((d) => d !== 0)) throw new Error(`片方異魔神が傾いている: ${JSON.stringify(degs)}`)
      const sides = cards.map((card, i) => {
        const cr = card.getBoundingClientRect()
        const br = rows[i].getBoundingClientRect()
        return br.left + br.width / 2 < cr.left + cr.width / 2 ? "左出し" : "右出し"
      })
      // 左右の札は出さないので、絵が出る側だけで左右が分かること（2026-12-22 利用者決定）
      if (slots.some((slot, i) => sides[i] !== (slot === "left" ? "右出し" : "左出し"))) throw new Error(`絵の側が枠と合わない: ${JSON.stringify(slots)} ${JSON.stringify(sides)}`)
      const detachCount = rows.reduce((n, r) => n + r.querySelectorAll("[data-detach]").length, 0)
      const covers = cards.map((card, i) => checkCover(card, rows[i].getBoundingClientRect(), rows[i]))
      const upPxs = cards.map((card, i) => Math.round(card.getBoundingClientRect().top - rows[i].getBoundingClientRect().top))
      const zr = c.A.querySelector("#my-spirits").getBoundingClientRect()
      const standingCard = c.A.querySelector("#my-spirits .card:not(.rested)")
      const cardTop = standingCard ? standingCard.getBoundingClientRect().top.toFixed(1) : "-"
      c.notes.push(`${label}: cardTop=${cardTop}px slots=${JSON.stringify(slots)} 位置=${JSON.stringify(sides)} 上出し=${JSON.stringify(upPxs)}px 角=${JSON.stringify(degs)} ${covers.join(" ")} 行高=${Math.round(zr.height)}px 分離btn=${detachCount}`)
    }
    const rightBoard = () => ({
      debugCards: [imajinCard],
      me: base({ field: { spirits: [{ cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "right" }] }, ...spirits(2)], nexuses: [] } }),
      opp: base(),
    })
    const leftBoard = () => ({
      debugCards: [imajinCard],
      me: base({ field: { spirits: [{ cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "left" }] }, ...spirits(2)], nexuses: [] } }),
      opp: base(),
    })
    const leftRestedBoard = () => ({
      debugCards: [imajinCard],
      me: base({ field: { spirits: [{ cardId: GRIP, cores: 3, isRested: true, braves: [{ cardId: "BS30-058", slot: "left" }] }, ...spirits(2)], nexuses: [] } }),
      opp: base(),
    })
    const bothBoard = () => ({
      debugCards: [imajinCard],
      me: base({
        field: {
          spirits: [
            { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "left", sharedKey: "imajin1" }] },
            { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "right", sharedKey: "imajin1" }] },
            ...spirits(2),
          ],
          nexuses: [],
        },
      }),
      opp: base(),
    })
    const bothRestedBoard = () => ({
      debugCards: [imajinCard],
      me: base({
        field: {
          spirits: [
            { cardId: GRIP, cores: 3, isRested: true, braves: [{ cardId: "BS30-058", slot: "left", sharedKey: "imajin1" }] },
            { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "right", sharedKey: "imajin1" }] },
            ...spirits(2),
          ],
          nexuses: [],
        },
      }),
      opp: base(),
    })
    const bothRested2Board = () => ({
      debugCards: [imajinCard],
      me: base({
        field: {
          spirits: [
            { cardId: GRIP, cores: 3, isRested: true, braves: [{ cardId: "BS30-058", slot: "left", sharedKey: "imajin1" }] },
            { cardId: GRIP, cores: 3, isRested: true, braves: [{ cardId: "BS30-058", slot: "right", sharedKey: "imajin1" }] },
            ...spirits(2),
          ],
          nexuses: [],
        },
      }),
      opp: base(),
    })
    const bothOppBoard = () => ({
      debugCards: [imajinCard],
      me: base(),
      opp: base({
        field: {
          spirits: [
            { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "left", sharedKey: "imajin1" }] },
            { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "right", sharedKey: "imajin1" }] },
            ...spirits(2),
          ],
          nexuses: [],
        },
      }),
    })
    return [
      { id: "imajinRight", name: "30b 異魔神ブレイヴ（右に1体・画像あり）", board: rightBoard, run: async (c) => { await inspectImajin(c, "右1体(絵)"); await checkCardSeats(c) } },
      { id: "imajinLeft", name: "30c 異魔神ブレイヴ（左に1体・画像あり）", board: leftBoard, run: async (c) => { await inspectImajin(c, "左1体(絵)"); await checkCardSeats(c) } },
      { id: "imajinBoth", name: "30d 異魔神ブレイヴ（左右に2体・まとまり表示・画像あり）", board: bothBoard, run: async (c) => { await inspectImajin(c, "左右2体(絵)", { dual: true }); await checkCardSeats(c) } },
      { id: "imajinLeftRested", name: "30h 異魔神ブレイヴ（左に1体・疲労・画像あり）", board: leftRestedBoard, run: async (c) => { await inspectImajin(c, "左1体疲労(絵)"); await checkCardSeats(c) } },
      { id: "imajinBothRested", name: "30i 異魔神ブレイヴ（左右に2体・左だけ疲労・画像あり）", board: bothRestedBoard, run: (c) => inspectImajin(c, "左右2体片疲労(絵)", { dual: true }) },
      { id: "imajinBothRested2", name: "30j 異魔神ブレイヴ（左右に2体・両方疲労・画像あり）", board: bothRested2Board, run: (c) => inspectImajin(c, "左右2体両疲労(絵)", { dual: true }) },
      { id: "imajinBothOpp", name: "30k 異魔神ブレイヴ（相手側・左右に2体・画像あり）", board: bothOppBoard, run: (c) => inspectImajin(c, "相手左右2体(絵)", { dual: true, zone: "#opp-spirits" }) },
      {
        id: "imajinExchangeHighlight", name: "30l 異魔神ブレイヴ（交換先候補に水色の枠・画像あり）",
        board: () => ({
          debugCards: [imajinCard],
          me: base({
            field: {
              spirits: [
                { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "left", sharedKey: "imajin1" }] },
                { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "right", sharedKey: "imajin1" }] },
                { cardId: GRIP, cores: 3 },
                ...spirits(1),
              ],
              nexuses: [],
            },
          }),
          opp: base(),
        }),
        run: async (c) => {
          await waitSel(c.A, "#my-spirits .imajin-group")
          if (isMobile(c)) {
            await clickSel(c.A, "#my-spirits .imajin-host-left")
            await press(c.A, "交換")
          } else {
            const leftBtn = c.A.querySelector("#my-spirits .imajin-host-left [data-exchange-side]")
            if (!leftBtn) throw new Error("PCの左ホストに交換ボタンが見つからない")
            leftBtn.click()
            await sleep(400)
          }
          const candidates = [...c.A.querySelectorAll("#my-spirits .card.targetable")]
          if (candidates.length === 0) throw new Error("交換先候補（targetable）がいない")
          if (c.A.querySelector("#my-spirits .card.brave-dest")) throw new Error("廃止した brave-dest が付いている")
          for (const el of candidates) {
            const outline = c.A.defaultView.getComputedStyle(el).outlineColor
            const m = outline.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/)
            if (!m || Number(m[1]) > 100 || Number(m[2]) < 180 || Number(m[3]) < 200) throw new Error(`交換先候補の枠が水色でない: ${outline}`)
          }
          c.notes.push(`交換先候補の水色枠 (${isMobile(c) ? "スマホ" : "PC"}): 候補${candidates.length}体に targetable OK`)
        },
      },
      {
        id: "imajinDualOps", name: "30m 異魔神ブレイヴ（左右合体：交換で入れ替え→右の交換→左の分離）",
        board: () => ({
          debugCards: [imajinCard],
          me: base({
            field: {
              spirits: [
                { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "left", sharedKey: "imajin1" }] },
                { cardId: GRIP, cores: 3, braves: [{ cardId: "BS30-058", slot: "right", sharedKey: "imajin1" }] },
                { cardId: GRIP, cores: 3 },
                ...spirits(1),
              ],
              nexuses: [],
            },
          }),
          opp: base(),
        }),
        run: async (c) => {
          const mobile = isMobile(c)
          await waitSel(c.A, "#my-spirits .imajin-group")
          const leftId0 = c.A.querySelector("#my-spirits .imajin-host-left")?.dataset.instanceId
          const rightId0 = c.A.querySelector("#my-spirits .imajin-host-right")?.dataset.instanceId
          const thirdId = c.A.querySelector(`#my-spirits > .card[data-card-id="${GRIP}"]`)?.dataset.instanceId
          if (!leftId0 || !rightId0 || !thirdId) throw new Error("初期盤面のスピリットが揃っていない")
          const clickAction = async (hostSel, label, pcBtnSel) => {
            if (mobile) {
              await clickSel(c.A, hostSel)
              await press(c.A, label)
            } else {
              const btn = c.A.querySelector(`${hostSel} ${pcBtnSel}`)
              if (!btn) throw new Error(`PCボタンが見つからない: ${hostSel} ${pcBtnSel}`)
              btn.click()
              await sleep(350)
            }
          }
          // 1. 交換で入れ替え（左の交換→右を押す）
          await clickAction("#my-spirits .imajin-host-left", "交換", "[data-exchange-side]")
          await clickSel(c.A, "#my-spirits .imajin-host-right", 600)
          const leftId1 = c.A.querySelector("#my-spirits .imajin-host-left")?.dataset.instanceId
          const rightId1 = c.A.querySelector("#my-spirits .imajin-host-right")?.dataset.instanceId
          if (leftId1 !== rightId0 || rightId1 !== leftId0) {
            throw new Error(`交換で左右が入れ替わっていない: ${leftId1}/${rightId1}`)
          }
          // 2. 右の交換（右の交換→3体目を押す）
          await clickAction("#my-spirits .imajin-host-right", "交換", "[data-exchange-side]")
          await clickSel(c.A, `#my-spirits .card[data-instance-id="${thirdId}"]`, 600)
          const rightId2 = c.A.querySelector("#my-spirits .imajin-host-right")?.dataset.instanceId
          if (rightId2 !== thirdId) throw new Error(`右の交換が反映されていない: ${rightId2} !== ${thirdId}`)
          // 3. 左の分離（左だけ外れて右の3体目と片方合体になる）
          await clickAction("#my-spirits .imajin-host-left", "分離", "[data-detach][data-detach-host]")
          await sleep(400)
          if (c.A.querySelector("#my-spirits .imajin-group")) throw new Error("左の分離後も左右合体のまま")
          const remainSlot = c.A.querySelector(`#my-spirits .card[data-instance-id="${thirdId}"] .brave-combined`)?.dataset.braveSlot
          if (remainSlot !== "right") throw new Error(`左分離後に右合体が残っていない: ${remainSlot}`)
          c.notes.push(`左右合体操作 (${mobile ? "スマホ" : "PC"}): 交換で入替→右の交換→左の分離 OK`)
        },
      },
    ]
  })(),
  // 【アクセル】だけ払えて召喚は払えないとき、必要コアがアクセルのもので、召喚できない理由も出る（2026-12-27 ユーザー指摘）
  {
    id: "accelOnlyPayable",
    name: "31b 【アクセル】SD47-004 ヤツギョリュウ（コア3つ：アクセルだけ払える）",
    board: () => ({ me: base({ reserve: 3, hand: ["SD47-004", GRIP], field: { spirits: [], nexuses: [] } }), opp: base() }),
    run: async (c) => {
      const card = c.A.querySelector('#hand .card[data-card-id="SD47-004"]')
      const info = card?.dataset.payInfo ?? ""
      if (!info.includes("アクセル") || !info.includes("必要 3")) throw new Error(`必要コアがアクセルのものでない: ${info}`)
      await clickSel(c.A, '#hand .card[data-card-id="SD47-004"]', 600)
      if (isMobile(c)) {
        await waitSel(c.A, "#card-dock-buttons button")
        const btns = [...c.A.querySelectorAll("#card-dock-buttons button")].filter(vis)
        if (!btns.some((b) => !b.disabled && b.textContent.includes("アクセルを使う"))) throw new Error("「アクセルを使う」が押せない")
        if (!btns.some((b) => b.disabled && b.textContent.includes("コアがあと2個"))) throw new Error("召喚できない理由が出ていない")
      } else if (!c.A.body.textContent.includes("アクセル：ヤツギョリュウ")) throw new Error("支払いの見出しがアクセルでない")
      c.notes.push(info)
    },
  },
  // 【アクセル】メインステップで召喚とアクセルの両方ができるとき、カードを押すと両方選べる（PC 確認欄／スマホ下ドック >= 44px）
  {
    id: "accelHand",
    name: "31 【アクセル】BS37-004 スピノスレッガー（メインステップで召喚／アクセル両選択）",
    board: () => ({
      me: base({ reserve: 6, hand: ["BS37-004", GRIP], field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      const card = c.A.querySelector('#hand .card[data-card-id="BS37-004"]')
      if (!card) throw new Error("手札に BS37-004 が無い")
      if (!card.classList.contains("usable")) throw new Error(`BS37-004 が usable になっていない: ${card.className}`)
      await clickSel(c.A, '#hand .card[data-card-id="BS37-004"]', 500)
      if (isMobile(c)) {
        await waitSel(c.A, "#card-dock-buttons button")
        const btns = [...c.A.querySelectorAll("#card-dock-buttons button")].filter(vis)
        const labels = btns.map((b) => (b.textContent || "").trim())
        if (!labels.some((l) => l.includes("召喚"))) throw new Error(`スマホドックに「召喚」が無い: ${labels.join(", ")}`)
        if (!labels.some((l) => l.includes("アクセルを使う"))) throw new Error(`スマホドックに「アクセルを使う」が無い: ${labels.join(", ")}`)
        for (const b of btns) {
          const h = b.getBoundingClientRect().height
          if (h < 44) throw new Error(`スマホドックボタンの高さが44px未満: ${b.textContent}=${h}px`)
        }
        c.notes.push(`スマホドック OK（${labels.join(" / ")}、高さ>=44px）`)
      } else {
        await find(c.A, "召喚する", "#choice-options button")
        await find(c.A, "アクセルを使う", "#choice-options button")
        c.notes.push("PC確認欄：召喚する / アクセルを使う OK")
      }
    },
  },
  // 手元のカードの使い方（tegamotoUsageOptions）。手元のマジックをメインで使う／手元の BS37-026 を相手のアタックステップのフラッシュで召喚する
  {
    id: "tegamotoMagic",
    name: "31b 手元のマジック BS01-123 をメインステップで使う",
    board: () => ({ me: base({ reserve: 6, tegamoto: ["BS01-123"], field: { spirits: spirits(2, 0, 2), nexuses: [] } }), opp: base() }),
    run: async (c) => { await clickSel(c.A, "#mat-tegamoto-self", 600) },
  },
  {
    id: "tegamotoFlashSummon",
    name: "31c 手元の BS37-026 を相手のアタックステップのフラッシュで召喚（リザーブだけで払う）",
    turn: "opp", phase: "attack",
    board: () => ({ me: base({ reserve: 6, tegamoto: ["BS37-026"], field: { spirits: spirits(2, 0, 2), nexuses: [] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await clickSel(c.A, "#mat-tegamoto-self", 600)
    },
  },
  {
    id: "flashSummonLabel",
    name: "31c2 フラッシュ召喚のラベルは「フラッシュで召喚する」（BS49-X02、#2530）",
    turn: "opp", phase: "attack",
    board: () => ({ me: base({ reserve: 10, hand: ["BS49-X02", GRIP], field: { spirits: spirits(2, 0, 2), nexuses: [] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await find(c.A, "パス")
      await clickSel(c.A, '#hand .card[data-card-id="BS49-X02"]', 900)
      // スマホは欄にラベルが出る。PC は選択肢が1つなので支払いの画面へ進む
      if (isMobile(c)) await find(c.A, "フラッシュで召喚する")
      else await waitSel(c.A, "#choice-options .pay-sheet")
      c.notes.push("BS49-X02：神速と名乗らないラベル OK")
    },
  },
  {
    id: "flashTrashExclude", name: "31c3 BS54-X06：トラッシュから0〜4枚を除外してコストを下げる（支払いの前に選ぶ）",
    turn: "opp", phase: "attack",
    board: () => ({ me: base({ reserve: 10, hand: ["BS54-X06", GRIP], trashCards: ["BS55-050", "BS55-050", "BS55-RV005", GRIP], field: { spirits: spirits(2, 0, 2), nexuses: [] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await find(c.A, "パス")
      await clickSel(c.A, '#hand .card[data-card-id="BS54-X06"]', 900)
      if (isMobile(c)) await press(c.A, "フラッシュで召喚する", 600)
      await waitSel(c.A, "#choice-options [data-ex-group]")
      if (c.A.querySelector("#choice-options .pay-sheet")) throw new Error("選ぶ前に支払いの欄が出ている")
      await clickSel(c.A, '#choice-options [data-ex-group="0"]', 300)
    },
  },
  // CB13-X05 アルケーガンダム：3コストまでを支払う（何コスト払うか → どのコアで払うか）。リザーブだけで足りると自動で払うので2個にする
  ...[false, true].map((pay) => ({
    id: pay ? "payTiersPay" : "payTiers", name: `31c4 CB13-X05：3コストまでを支払う（${pay ? "払うコアを選ぶ" : "何コスト払うか"}）`,
    turn: "me", phase: "attack",
    board: () => ({ me: base({ reserve: 2, field: { spirits: [{ cardId: "CB13-X05", cores: 2 }, ...spirits(1, 0, 2)], nexuses: [] } }), opp: base({ field: { spirits: spirits(2), nexuses: [] } }) }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB13-X05"]', 900)
      await find(c.B, "パス")
      await press(c.B, "パス", 900)
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB13-X05"]', 700)
      if (!c.A.querySelector("#choice-options button")) await press(c.A, "起動", 700)
      await find(c.A, "3コスト支払う", "#choice-options button")
      if (!pay) return
      await press(c.A, "3コスト支払う", 700)
      await waitSel(c.A, "#choice-options .pay-sheet")
    },
  })),
  {
    id: "tegamotoBraveSummon",
    name: "31d 手元のブレイヴ SD44-RV003 を召喚するとき、合体先を選ぶ場面（#2180）",
    board: () => ({ me: base({ reserve: 10, tegamoto: ["SD44-RV003"], field: { spirits: [{ cardId: "BS13-X01", cores: 1 }], nexuses: [] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.A, isMobile(c) ? "#mat-tegamoto-self" : "#btn-my-tegamoto", 600)
      await clickSel(c.A, '#tegamoto-panel .card[data-card-id="SD44-RV003"], #tegamoto-panel [data-card-id="SD44-RV003"]', 600)
      await pressOpt(c.A, "召喚する", 600)
      await find(c.A, "スピリット状態で召喚", "#choice-options button")
      await find(c.A, "に合体", "#choice-options button")
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS13-X01"].targetable')
      // 枠の付いた合体先を押しても選べる
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS13-X01"].targetable', 900)
      if (c.A.querySelector("[data-brave-summon]")) throw new Error("合体先を押しても召喚方法の選択が残っている")
      c.notes.push("手元ブレイヴ：単体／合体先の選択肢と、合体先を押して選ぶ OK")
    },
  },
  // 裏向きの手元（S3）：自分3枚・相手5枚（相手は裏面と枚数だけで押しても何も出ない、自分は押すと中身と操作が出る）
  {
    id: "tegamotoFaceDown",
    name: "31e 裏向きの手元（自分3枚・相手5枚）",
    board: () => ({
      me: base({
        reserve: 8,
        tegamotoFaceDown: ["BS48-022", "BS01-118", "BS48-025"],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base({
        tegamotoFaceDown: ["BS48-022", "BS48-025", "BS48-026", "BS48-027", "BS01-002"],
      }),
    }),
    run: async (c) => {
      // 相手の手元を開き、5枚が裏面のみで data-card-id 無し・押しても何も出ないことを確かめる
      await clickSel(c.A, isMobile(c) ? "#mat-tegamoto-opp" : "#btn-opp-tegamoto", 500)
      const oppCards = [...c.A.querySelectorAll("#tegamoto-content .card.tegamoto-face-down")]
      if (oppCards.length !== 5) throw new Error(`相手の裏向き手元が5枚ではない: ${oppCards.length}`)
      if (oppCards.some((el) => el.dataset.cardId)) throw new Error("相手の裏向き手元に data-card-id が漏れている")
      oppCards[0].click()
      await sleep(300)
      if (!c.A.querySelector("#choice-options").classList.contains("hidden")) throw new Error("相手の裏向きを押して選択欄が出た")
      // 自分の手元タブへ切り替え、3枚が裏面で並ぶことを確かめる
      await clickSel(c.A, "#tab-my-tegamoto", 500)
      const myCards = [...c.A.querySelectorAll("#tegamoto-content .card.tegamoto-face-down")]
      if (myCards.length !== 3) throw new Error(`自分の裏向き手元が3枚ではない: ${myCards.length}`)
      // 1枚目（BS48-022 ナヴァラサドラゴン）を押すと中身と「召喚する」が同じ欄に出る
      myCards[0].click()
      await sleep(500)
      const nameText = c.A.querySelector("#choice-options .magic-confirm-name")?.textContent ?? ""
      if (!nameText.includes("ナヴァラサドラゴン")) throw new Error(`自分の裏向きを押しても中身が出ない: ${nameText}`)
      await find(c.A, "召喚する", "#choice-options button")
      await press(c.A, "やめる", 400)
      // 撮影用に自分の裏向き手元パネルを開いた状態へ戻す
      await clickSel(c.A, isMobile(c) ? "#mat-tegamoto-self" : "#btn-my-tegamoto", 500)
      c.notes.push("裏向き手元：相手5枚（非公開・押下無効）・自分3枚（押下で中身＋召喚ボタン） OK")
    },
  },
  // 裏向きの手元（S3 境界確認）：表向き2枚＋裏向き8枚の混在
  {
    id: "tegamotoFaceDownMixed",
    name: "31f 裏向きの手元（表向き2枚＋裏向き8枚の混在）",
    board: () => ({
      me: base({
        reserve: 6,
        tegamoto: ["BS01-123", "BS48-022"],
        tegamotoFaceDown: ["BS48-022", "BS48-025", "BS48-026", "BS48-027", "BS01-002", "BS01-118", "BS48-022", "BS48-025"],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base({
        tegamoto: ["BS01-002"],
        tegamotoFaceDown: ["BS48-022", "BS48-025", "BS48-026", "BS48-027", "BS01-002", "BS01-118", "BS48-022", "BS48-025"],
      }),
    }),
    run: async (c) => {
      await clickSel(c.A, isMobile(c) ? "#mat-tegamoto-self" : "#btn-my-tegamoto", 600)
      const allCards = [...c.A.querySelectorAll("#tegamoto-content .card")]
      const fdCards = [...c.A.querySelectorAll("#tegamoto-content .card.tegamoto-face-down")]
      if (allCards.length !== 10 || fdCards.length !== 8) throw new Error(`混在の枚数が合わない: 全${allCards.length}・裏${fdCards.length}`)
      c.notes.push("表向き2枚＋裏向き8枚の混在 OK")
    },
  },
  // 裏向き手元の創界神ネクサスを配置する（#2544。手札の同じ番号に別カードを置き、出どころが落ちないことを見る）
  {
    id: "tegamotoNexus",
    name: "31g 裏向き手元のネクサス BS01-098 を配置し終える（#2544）",
    board: () => ({
      me: base({
        reserve: 10,
        hand: ["BS01-030"],
        tegamoto: ["BS48-X09"],
        tegamotoFaceDown: ["BS01-098"],
        deck: ["BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.A, isMobile(c) ? "#mat-tegamoto-self" : "#btn-my-tegamoto", 600)
      const fd = c.A.querySelector("#tegamoto-content .card.tegamoto-face-down")
      if (!fd) throw new Error("裏向き手元のカードが無い")
      fd.click()
      await sleep(500)
      await find(c.A, "配置する", "#choice-options button")
      await press(c.A, "配置する", 700)
      await waitSel(c.A, ".pay-sheet", 4000)
      const sheetText = c.A.querySelector(".pay-sheet")?.textContent ?? ""
      if (!sheetText.includes("配置")) throw new Error(`支払い画面に配置ボタンが出ていない: ${sheetText}`)
      for (let i = 0; i < 4 && !c.A.querySelector('#my-nexuses .card[data-card-id="BS01-098"]'); i++) {
        if (!(await pressOpt(c.A, "配置", 700))) await pressOpt(c.A, "決定", 700)
      }
      await waitSel(c.A, '#my-nexuses .card[data-card-id="BS01-098"]', 4000)
      if (!c.A.querySelector('#hand .card[data-card-id="BS01-030"]')) throw new Error("手札の別カードが使われてしまった")
      c.notes.push("裏向き手元ネクサス：配置完了・手札の別カードは残る OK")
    },
  },
  // ホバー／長押しの詳細でも【封印時】だけの行が見出しとして強調される（#1761）
  {
    id: "fuuinTooltip",
    name: "32 【封印時】の見出し強調（BS37-X01 ホバー／長押し詳細）",
    board: () => ({
      me: base({ reserve: 6, soulCore: "life", field: { spirits: [{ cardId: "BS37-X01", cores: 3 }, ...spirits(2, 0, 2)], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      const card = c.A.querySelector('#my-spirits .card[data-card-id="BS37-X01"]')
      const W = c.A.defaultView
      if (isMobile(c)) {
        card.dispatchEvent(new W.PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }))
        await sleep(800)
        card.dispatchEvent(new W.PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }))
      } else {
        // ヘッドレスは (hover: none) になることがあるので、ホバーできる環境として扱う
        const origMatchMedia = W.matchMedia.bind(W)
        W.matchMedia = (q) => q.includes("hover") ? { matches: false, media: q, addEventListener() {}, removeEventListener() {} } : origMatchMedia(q)
        card.dispatchEvent(new W.MouseEvent("mouseover", { bubbles: true }))
      }
      await sleep(900)
      const lines = [...c.A.querySelectorAll("#effect-tooltip .tooltip-effect-line")]
      const fuuin = lines.filter((l) => l.textContent.trim() === "封印時" && l.querySelector(".kwb.kwb-seal") !== null)
      if (fuuin.length === 0) throw new Error("詳細に【封印時】だけの行（.kwb-seal）が無い")
      if (!fuuin.every((l) => l.classList.contains("tooltip-effect-highlight"))) throw new Error("【封印時】の行が見出し強調されていない")
      c.notes.push(`【封印時】${fuuin.length}行が見出し強調・.kwb-seal 札表示 OK`)
      // スマホは詳細の先頭がカード画像で【封印時】の行がスクロール先にあるため、写しに見える位置まで送る
      if (isMobile(c)) { fuuin[0].scrollIntoView({ block: "center" }); await sleep(400) }
    },
  },
  // デッキビルダーで BS35-X03 の詳細・ホバーに【…】の札が崩れず出ることを確かめる
  {
    id: "deckKeywordBadge",
    name: "33 デッキビルダー：効果文の札表示（BS35-X03 ホバー詳細）",
    board: standby,
    run: async (c) => {
      const frame = c.A.defaultView.frameElement
      if (!frame) throw new Error("iframe が見つからない")
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
        frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
        frame.contentWindow.location.href = "/deck.html"
      })
      const doc = frame.contentDocument
      const win = frame.contentWindow
      for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
      if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
      const isMob = win.innerWidth < 900
      if (isMob) {
        doc.querySelector(".msearch")?.click()
        await sleep(200)
      }
      const searchInput = doc.querySelector('input[type="search"], input[placeholder*="検索"], input[placeholder*="カード"]')
      if (!searchInput) throw new Error("検索欄が見つからない")
      searchInput.value = "ゲイル・フェニックス"
      searchInput.dispatchEvent(new win.Event("input", { bubbles: true }))
      await sleep(300)
      const tile = [...doc.querySelectorAll(".pool .tile")].find((el) => el.textContent.includes("ゲイル・フェニックス"))
      if (!tile) throw new Error("BS35-X03 のタイルが見つからない")
      if (isMob) {
        tile.click()
        await sleep(350)
      } else {
        tile.dispatchEvent(new win.PointerEvent("pointerenter", { bubbles: true, pointerType: "mouse" }))
        tile.dispatchEvent(new win.MouseEvent("mouseenter", { bubbles: true }))
        tile.dispatchEvent(new win.MouseEvent("mouseover", { bubbles: true }))
        await sleep(350)
      }
      const kwbs = [...doc.querySelectorAll(".tip .kwb, .detail .kwb, .kwb")]
      const pairs = kwbs.map((el) => ({ text: el.textContent.trim(), cls: [...el.classList] }))
      for (const [label, cls] of [["封印", "kwb-seal"], ["封印時", "kwb-seal"], ["飛翔", "kwb-keyword"]]) {
        if (!pairs.some((p) => p.text === label && p.cls.includes(cls))) {
          throw new Error(`デッキビルダーの詳細に「${label}」(.${cls}) の札が無い（検出: ${pairs.map((p) => `${p.text}[${p.cls.join(".")}]`).join(", ")}）`)
        }
      }
      c.notes.push(`BS35-X03 の札表示 OK（${pairs.map((p) => p.text).join("・")}）`)
    },
  },
  // 効果文の【…】の札 8種類すべて（実在カード5枚）を一覧表示して見た目とスマホ幅での折り返しを確かめる
  {
    id: "effectBadgeKinds",
    name: "34 効果文の札 8種類一覧（神速・封印時・合体時・左合体時・バースト・Sバースト・Uトリガー・召喚条件・アクセル）",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["BS44-X08", "BS44-X01", "SD42-004", "SD42-010", "BS41-CP04", "BS24-065", "BS37-059", "BS37-X06", "BS17-056", "BS36-057"],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      const ids = ["BS44-X08", "BS44-X01", "SD42-004", "SD42-010", "BS41-CP04", "BS24-065", "BS37-059", "BS37-X06", "BS17-056", "BS36-057"]
      const W = c.A.defaultView
      // ヘッドレスでもホバーで本番の #effect-tooltip を組み立てさせる
      const origMatchMedia = W.matchMedia.bind(W)
      W.matchMedia = (q) => q.includes("hover") ? { matches: false, media: q, addEventListener() {}, removeEventListener() {} } : origMatchMedia(q)
      const panel = c.A.createElement("div")
      panel.id = "badge-kinds-showcase"
      panel.style.cssText = [
        "position:fixed;inset:8px;z-index:99999;overflow:auto;background:#141720;color:#e5e7eb;",
        "border:1px solid #334155;border-radius:10px;padding:10px;display:grid;gap:8px;",
        isMobile(c) ? "grid-template-columns:1fr;font-size:12px;" : "grid-template-columns:repeat(2,minmax(0,1fr));font-size:13px;",
      ].join("")
      for (const id of ids) {
        const card = c.A.querySelector(`#hand .card[data-card-id="${id}"]`)
        if (!card) throw new Error(`手札に ${id} が無い`)
        card.dispatchEvent(new W.MouseEvent("mouseover", { bubbles: true }))
        await sleep(60)
        const tip = c.A.querySelector("#effect-tooltip")
        if (!tip) throw new Error("#effect-tooltip が見つからない")
        const box = c.A.createElement("div")
        box.style.cssText = "background:#1e2230;border:1px solid #334155;border-radius:8px;padding:8px 10px;min-width:0;line-height:1.6;"
        const head = c.A.createElement("div")
        head.style.cssText = "font-weight:700;margin-bottom:4px;color:#f8fafc;font-size:12px;"
        head.textContent = `${id} ${tip.querySelector("strong")?.textContent ?? ""}`
        box.appendChild(head)
        for (const line of tip.querySelectorAll(".tooltip-effect-line")) {
          box.appendChild(line.cloneNode(true))
        }
        panel.appendChild(box)
      }
      c.A.querySelector("#effect-tooltip")?.classList.add("hidden")
      c.A.body.appendChild(panel)
      await sleep(200)
      const kinds = ["keyword", "seal", "brave", "burst", "sburst", "utrigger", "condition", "accel", "change", "change-cost", "kourin", "oracle", "oracle-cond"]
      for (const k of kinds) {
        if (!panel.querySelector(`.kwb.kwb-${k}`)) throw new Error(`一覧に .kwb-${k} が出ていない`)
      }
      // すべての札が親の欄の横幅からはみ出していないか検査する
      for (const el of panel.querySelectorAll(".kwb")) {
        const box = el.closest("div[style]")
        if (!box) continue
        const br = box.getBoundingClientRect()
        const er = el.getBoundingClientRect()
        if (er.right > br.right + 1.5 || er.left < br.left - 1.5) {
          throw new Error(`札「${el.textContent.trim()}」が欄からはみ出している（札:${Math.round(er.left)}..${Math.round(er.right)} / 欄:${Math.round(br.left)}..${Math.round(br.right)}）`)
        }
      }
      c.notes.push(`${kinds.length}種類すべての札（${kinds.join("・")}）表示・折り返し収まり OK`)
    },
  },
  // メインステップで神速封印の召喚を選べる（#1756）。方式の一覧から項目が出る
  {
    id: "mainSokuFuuin",
    name: "33 【神速封印】SD35-X01 をメインステップで召喚（通常／神速封印の両選択）",
    board: () => ({
      me: base({ reserve: 8, hand: ["SD35-X01", GRIP], field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      const card = c.A.querySelector('#hand .card[data-card-id="SD35-X01"]')
      if (!card) throw new Error("手札に SD35-X01 が無い")
      await clickSel(c.A, '#hand .card[data-card-id="SD35-X01"]', 500)
      if (isMobile(c)) {
        await waitSel(c.A, "#card-dock-buttons button")
        const labels = [...c.A.querySelectorAll("#card-dock-buttons button")].filter(vis).map((b) => (b.textContent || "").trim())
        if (!labels.some((l) => l === "召喚する")) throw new Error(`スマホドックに「召喚する」が無い: ${labels.join(", ")}`)
        if (!labels.some((l) => l.includes("神速封印で召喚する"))) throw new Error(`スマホドックに「神速封印で召喚する」が無い: ${labels.join(", ")}`)
        c.notes.push(`スマホドック OK（${labels.join(" / ")}）`)
      } else {
        await find(c.A, "召喚する", "#choice-options button")
        await find(c.A, "神速封印で召喚する（リザーブから払う）", "#choice-options button")
        c.notes.push("PC確認欄：召喚する / 神速封印で召喚する（リザーブから払う） OK")
      }
    },
  },
  // ---- CARD_UI.md §4 の組み合わせ検査（PC 1280×800 / 1512×860） ----
  {
    id: "cardSeatsMix",
    name: "34a 場のカードの席：合体0/1/2/6・立ち/疲労/重疲労・スピリット/アルティメット/ネクサス・起動・状態3つ以上",
    board: () => {
      // 画像ありで点検するため、実在のスピリット／ネクサスの cardId を借りて効果欄だけ差し替える
      const multiSpirit = {
        cardId: GRIP,
        name: "テスト多機能スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: ["red"],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }, { level: 2, cores: 3, bp: 5000 }],
        symbol: ["red"],
        effects: [
          { id: "dbg-step", kind: "step", step: "each", levels: [1, 2], text: "テスト発動中", actions: [] },
          { id: "dbg-rokuten", kind: "continuous", keyword: "rokutenRensha", levels: [1, 2], condition: { ownSymbolColorsAtLeast: 1 }, text: "テスト六天", actions: [] },
          { id: "dbg-cant-atk", kind: "constraint", levels: [1, 2], constraint: { type: "cantAttack" }, text: "このスピリットはアタックできない" },
          { id: "dbg-act-1", kind: "activated", timing: "main", levels: [1, 2], text: "テスト起動1", action: { type: "refresh", count: 1, filter: { nameContains: "テスト多機能" }, thenCantAttackThisTurn: true } },
          { id: "dbg-awk", kind: "keyword", keyword: "awaken", levels: [1, 2], text: "【覚醒】" },
        ],
      }
      const actNexus = {
        cardId: "BS01-097",
        name: "テスト起動ネクサス",
        type: "nexus",
        colors: ["red"],
        cost: 3,
        reduction: ["red"],
        levels: [{ level: 1, cores: 0 }, { level: 2, cores: 2 }],
        symbol: ["red"],
        effects: [
          { id: "dbg-nx-act", kind: "activated", timing: "main", levels: [1, 2], text: "テストネクサス起動", action: { type: "draw", count: 1 } },
        ],
      }
      const B6 = ["CP14-X15", "CP14-X16", "CP14-X17", "CP14-X18", "CP14-X19", "CP14-X20"]
      return {
        debugCards: [multiSpirit, actNexus],
        me: base({
          reserve: 5,
          soulCore: "reserve",
          field: {
            spirits: [
              { cardId: GRIP, cores: 3, isRested: true },
              { cardId: "BS37-X01", cores: 3, braves: [BRAVE2] },
              { cardId: "BS13-X01", cores: 3, braves: [BRAVE2, "BS26-052"] },
              { cardId: FILL[2], cores: 2, isRested: true },
            ],
            ultimates: [
              { cardId: "BS30-X06", cores: 6, braves: B6 },
            ],
            nexuses: [{ cardId: "BS01-097", cores: 2 }, { cardId: NEXUS, cores: 1 }],
          },
        }),
        opp: base({
          field: {
            spirits: [
              { cardId: GRIP, cores: 3 },
              { cardId: FILL[0], cores: 2, isRested: true },
            ],
            nexuses: [{ cardId: "BS09-063", cores: 2 }],
          },
        }),
      }
    },
    run: async (c) => {
      await sleep(300)
      if (isMobile(c)) return
      // 重疲労の表示も同時に検査する
      const myHeavy = c.A.querySelector(`#my-spirits .card[data-card-id="${FILL[2]}"]`)
      if (myHeavy) myHeavy.classList.add("rested", "heavy-rested")
      const oppHeavy = c.A.querySelector(`#opp-spirits .card[data-card-id="${FILL[0]}"]`)
      if (oppHeavy) oppHeavy.classList.add("rested", "heavy-rested")
      await sleep(100)
      // 起動ボタンが .card-actions に並んでいること（スピリット・ネクサス）
      const spActs = c.A.querySelectorAll(`#my-spirits .card[data-card-id="${GRIP}"] > .card-actions .activate-badge`)
      if (spActs.length < 1) throw new Error(`スピリット起動ボタンが .card-actions に出ていない: ${spActs.length}`)
      const nxActs = c.A.querySelectorAll('#my-nexuses .card[data-card-id="BS01-097"] > .card-actions .activate-badge')
      if (nxActs.length < 1) throw new Error(`ネクサス起動ボタンが .card-actions に出ていない: ${nxActs.length}`)
      // ソウルコアをスピリットへ移して、.core-buttons の一番下にソウルコア交換ボタンが出ることを確かめる
      const addSoul = c.A.querySelector(`#my-spirits .card[data-card-id="${GRIP}"] .core-buttons button[data-core="add-soul"]`)
      if (!addSoul) throw new Error("ソウルコア＋ボタンが見つからない")
      addSoul.click()
      await waitSel(c.A, `#my-spirits .card[data-card-id="${GRIP}"] .core-buttons button.soul-swap-badge`, 2500).catch(() => {
        const card = c.A.querySelector(`#my-spirits .card[data-card-id="${GRIP}"]`)
        const btns = [...c.A.querySelectorAll(`#my-spirits .card[data-card-id="${GRIP}"] .core-buttons button`)].map((b) => b.className || b.dataset.core)
        const info = c.A.querySelector("#targeting-info")?.textContent || ""
        const choice = c.A.querySelector("#choice-panel")?.style.display || ""
        throw new Error(`ソウルコア交換ボタンが .core-buttons の中に無い (card=${!!card} btns=${btns.join(",")} info=${info} choice=${choice})`)
      })
      // 重疲労の表示も同時に検査する（コア操作の再描画後に付与）
      const myHeavy2 = c.A.querySelector(`#my-spirits .card[data-card-id="${FILL[2]}"]`)
      if (myHeavy2) myHeavy2.classList.add("rested", "heavy-rested")
      const oppHeavy2 = c.A.querySelector(`#opp-spirits .card[data-card-id="${FILL[0]}"]`)
      if (oppHeavy2) oppHeavy2.classList.add("rested", "heavy-rested")
      await sleep(100)
      await checkCardSeats(c, ["#my-spirits", "#my-nexuses", "#opp-spirits"])
      // 同じ色のブレイヴ2枚（BS13-X01 + BRAVE2/BS26-052）の操作ボタンへ mouseover を送り、
      // 説明の欄の切り替えと場のブレイヴ絵の橙の枠（.brave-op-hover）・外したら戻ることを確かめる
      const sameColorCard = c.A.querySelector('#my-spirits .card[data-card-id="BS13-X01"]')
      if (!sameColorCard) throw new Error("同色ブレイヴ2枚のカード(BS13-X01)が見つからない")
      sameColorCard.classList.add("gallery-hover")
      const braveRows = [...sameColorCard.querySelectorAll(":scope > .brave-ops.brave-ops-multi > .brave-op-row")]
      if (braveRows.length !== 2) throw new Error(`同色ブレイヴ2枚の操作行が2行ではない: ${braveRows.length}`)
      for (const [idx, expectedName] of [[0, "ゴルニック・イーグル"], [1, "砲星鎧バルド・リザード"]]) {
        const btn = braveRows[idx].querySelector("button[data-brave-card-id]")
        if (!btn) throw new Error(`同色ブレイヴ${idx + 1}枚目の操作ボタンが無い`)
        btn.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
        await sleep(80)
        const tipName = c.A.querySelector("#effect-tooltip:not(.hidden) .tooltip-name")?.textContent?.trim()
        if (tipName !== expectedName) {
          throw new Error(`ブレイヴ操作 hover の説明が切り替わらない (${idx + 1}枚目: 期待=${expectedName}, 実際=${tipName})`)
        }
        const hovered = [...c.A.querySelectorAll(".brave-combined.brave-op-hover")]
        if (hovered.length !== 1 || hovered[0].dataset.instanceId !== btn.dataset.braveInstanceId) {
          throw new Error(`ブレイヴ操作 hover の橙の枠が対象だけについていない (${idx + 1}枚目: count=${hovered.length})`)
        }
      }
      sameColorCard.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }))
      await sleep(80)
      const hostTip = c.A.querySelector("#effect-tooltip:not(.hidden) .tooltip-name")?.textContent?.trim()
      if (hostTip !== "光龍騎神サジット・アポロドラゴン") {
        throw new Error(`ボタンから外した後にスピリットの説明へ戻らない: ${hostTip}`)
      }
      if (c.A.querySelectorAll(".brave-combined.brave-op-hover").length !== 0) {
        throw new Error("ボタンから外した後に橙の枠が残っている")
      }
      sameColorCard.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: c.A.body }))
      await sleep(80)
      sameColorCard.classList.remove("gallery-hover")
      // スピリット起動で「アタック不可」を付けて「発動中」「六天」「アタック不可」の3状態（札2つ＋「+1」）を検証
      const spActBtn = c.A.querySelector(`#my-spirits .card[data-card-id="${GRIP}"] > .card-actions .activate-badge`)
      if (!spActBtn) throw new Error("スピリット起動ボタンが見つからない")
      spActBtn.click()
      await sleep(300)
      await pressOpt(c.A, "テスト起動1", 500)
      const more = c.A.querySelector(`#my-spirits .card[data-card-id="${GRIP}"] .state-badges .state-more`)
      if (!more || more.textContent?.trim() !== "+1") {
        const badges = [...c.A.querySelectorAll(`#my-spirits .card[data-card-id="${GRIP}"] .state-badge`)].map((e) => e.textContent?.trim())
        throw new Error(`3状態以上の「+1」が出ていない: badges=[${badges.join(",")}]`)
      }
      await checkCardSeats(c, ["#my-spirits", "#my-nexuses", "#opp-spirits"])
      c.notes.push("起動(スピリット・ネクサス)・ソウルコア交換・3状態(+1) OK")
    },
  },
  {
    id: "cardSeatsImajin",
    name: "34b 場のカードの席：異魔神（左だけ・右だけ・両方／立ち・疲労・重疲労）",
    board: () => {
      const imajinCard = {
        cardId: "BS30-058",
        name: "テスト異魔神",
        type: "brave",
        colors: ["red"],
        cost: 4,
        reduction: ["red"],
        family: ["異魔神"],
        levels: [{ level: 1, cores: 0, bp: 4000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
        symbol: ["red"],
        braveSlots: { left: { minCost: 0 }, right: { minCost: 0 } },
        effects: [],
      }
      return {
        debugCards: [imajinCard],
        me: base({
          reserve: 4,
          field: {
            spirits: [
              { cardId: FILL[0], cores: 3, braves: [{ cardId: "BS30-058", slot: "left", sharedKey: "imL" }] },
              { cardId: FILL[1], cores: 3, isRested: true, braves: [{ cardId: "BS30-058", slot: "right", sharedKey: "imR" }] },
              { cardId: FILL[2], cores: 3, braves: [{ cardId: "BS30-058", slot: "left", sharedKey: "imB" }] },
              { cardId: FILL[3], cores: 3, isRested: true, braves: [{ cardId: "BS30-058", slot: "right", sharedKey: "imB" }] },
            ],
            nexuses: [],
          },
        }),
        opp: base({
          field: {
            spirits: [
              { cardId: FILL[0], cores: 3, braves: [{ cardId: "BS30-058", slot: "left", sharedKey: "oppB" }] },
              { cardId: FILL[1], cores: 3, isRested: true, braves: [{ cardId: "BS30-058", slot: "right", sharedKey: "oppB" }] },
            ],
            nexuses: [],
          },
        }),
      }
    },
    run: async (c) => {
      await sleep(300)
      if (isMobile(c)) return
      const heavyRight = c.A.querySelector(`#my-spirits .card[data-card-id="${FILL[3]}"]`)
      if (heavyRight) heavyRight.classList.add("rested", "heavy-rested")
      await sleep(100)
      await checkCardSeats(c, ["#my-spirits", "#opp-spirits"])
    },
  },
  {
    id: "cardSeatsScroll",
    name: "34c 場のカードの席：横スクロール欄の両端が切れない",
    board: () => ({
      me: base({
        reserve: 5,
        soulCore: "reserve",
        field: {
          spirits: [
            { cardId: "BS13-X01", cores: 3, braves: [BRAVE2, "BS26-052"] },
            { cardId: FILL[0], cores: 3, braves: [BRAVE1] },
            ...spirits(8, 2),
            { cardId: "BS37-X01", cores: 3, braves: [BRAVE2] },
          ],
          nexuses: [],
        },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await sleep(300)
      if (isMobile(c)) return
      const zone = c.A.querySelector("#my-spirits")
      if (!zone || zone.dataset.pcScroll !== "x") {
        throw new Error(`横スクロール状態になっていない (data-pc-scroll=${zone?.dataset.pcScroll})`)
      }
      await checkCardSeats(c, "#my-spirits")
      c.notes.push(`横スクロール欄 scrollWidth=${zone.scrollWidth}px clientWidth=${zone.clientWidth}px 両端OK`)
    },
  },
  // ---- #1719 払う人が選ぶ場面（1: ブレイヴ分離のソウルコア / 3: 覚醒のソウルコア選択 / 5: ブロック追加コストの手札破棄選択） ----
  {
    id: "braveDetachSoul",
    name: "35a ブレイヴ分離：[ソウルコア]込みでしか払えない盤面の支払いシート",
    board: () => ({
      me: base({
        reserve: 1,
        soulCore: "reserve",
        hand: [GRIP],
        field: { spirits: [{ cardId: FILL[0], cores: 1, braves: [BRAVE1] }, ...spirits(2, 0, 1)], nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      if (isMobile(c)) {
        await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[0]}"]`)
        await press(c.A, "分離")
      } else {
        await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[0]}"] [data-detach]`)
      }
      await waitSel(c.A, "#choice-options .pay-sheet")
      await waitSel(c.A, "#choice-options .pay-soul-chip")
    },
  },
  {
    id: "awakenSoulPick",
    name: "35b 【覚醒】：移動元に[ソウルコア]と通常コアの両方があるときの選択",
    board: () => ({
      me: base({
        reserve: 3,
        soulCore: "reserve",
        hand: [GRIP],
        field: { spirits: [{ cardId: "BS01-013", cores: 1 }, { cardId: FILL[0], cores: 1 }, ...spirits(2, 0, 1)], nexuses: [] },
      }),
      opp: base({ field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
    }),
    run: async (c) => {
      // メインステップで FILL[0] に[ソウルコア]を乗せて通常コア1＋[ソウルコア]1にする
      if (isMobile(c)) {
        await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[0]}"]`)
        await clickSel(c.A, "#card-dock-buttons button:has(img.soul-core-inline)")
        await clickSel(c.A, "#card-dock-close")
      } else {
        await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[0]}"] [data-core="add-soul"]`)
      }
      await press(c.A, "アタックステップへ")
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS01-013"].clickable')
      await press(c.B, "パス")
      if (isMobile(c)) {
        await clickSel(c.A, '#my-spirits .card[data-card-id="BS01-013"]')
        await press(c.A, "覚醒")
      } else {
        await clickSel(c.A, '#my-spirits .card[data-card-id="BS01-013"] [data-awaken]')
      }
      await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[0]}"]`)
      await waitSel(c.A, '#choice-options [data-awaken-soul="soul"]')
    },
  },
  {
    id: "blockDiscardPick",
    name: "35c ブロック追加コスト：破棄するマジックを手札から選ぶ",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 3,
        hand: [LAMP, BURST, GRIP],
        field: { spirits: spirits(3, 0, 2), nexuses: [] },
      }),
      opp: base({
        reserve: 3,
        field: { spirits: [{ cardId: "BS26-015", cores: 3, braves: [BRAVE2] }, ...spirits(2, 0, 2)], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#my-spirits .card[data-card-id="BS26-015"].clickable')
      await press(c.A, "パス")
      await press(c.B, "パス")
      // ブロック追加コストの確認（confirmExtraCost の window.confirm）を承認して破棄する手札の選択へ進む
      c.A.defaultView.confirm = () => true
      await clickSel(c.A, "#my-spirits .card.clickable")
      await waitSel(c.A, "#hand .card.targetable")
    },
  },
  {
    id: "summonExtraDiscardPick",
    name: "35d 召喚の追加コスト：破棄する手札を選ぶ（X13-12）",
    board: () => ({
      me: base({
        reserve: 7,
        hand: ["X13-12", GRIP, FILL[0], LAMP],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, "X13-12", "召喚")
      await pressOpt(c.A, "スピリット状態で召喚")
      await waitSel(c.A, `#hand .card[data-card-id="${FILL[0]}"].targetable`)
      if (c.A.querySelector("#choice-options .pay-sheet")) throw new Error("手札を選ぶ前に支払いの欄が開いている")
      if (c.A.querySelector(`#hand .card[data-card-id="${LAMP}"].targetable`)) throw new Error("破棄できないマジックが光っている")
    },
  },
  {
    id: "summonExtraDiscard",
    name: "35e 召喚の追加コスト：選んだあとの支払い（X13-12）",
    board: () => ({
      me: base({
        reserve: 7,
        hand: ["X13-12", GRIP, FILL[0], LAMP],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, "X13-12", "召喚")
      await pressOpt(c.A, "スピリット状態で召喚")
      await waitSel(c.A, `#hand .card[data-card-id="${FILL[0]}"].targetable`)
      if (c.A.querySelector("#choice-options .pay-sheet")) throw new Error("手札を選ぶ前に支払いの欄が開いている")
      if (c.A.querySelector(`#hand .card[data-card-id="${LAMP}"].targetable`)) throw new Error("破棄できないマジックが光っている")
      await clickSel(c.A, `#hand .card[data-card-id="${FILL[0]}"].targetable`)
      await waitSel(c.A, "#choice-options .pay-sheet")
      const line = [...c.A.querySelectorAll("#choice-options .pay-sheet .pay-reason")].find((x) => vis(x) && x.textContent.includes("を破棄"))
      if (!line) throw new Error("何を破棄するかが支払いの欄に出ていない")
    },
  },
  // 支払いの帯（スマホ）：場2段＋ネクサス3枚すべてが帯に隠れず elementFromPoint で押せることと、帯の高さ64px以内・ボタン44px以上・コア増減表示（2→1・ネクサス・リザーブ6→0）を検査
  {
    id: "payBarFieldClear", name: "22e 支払いの帯（場2段＋ネクサス3枚が1枚も隠れない）",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["BS01-X02"],
        field: {
          spirits: Array.from({ length: 8 }, () => ({ cardId: "SD06-001", cores: 2 })),
          nexuses: [{ cardId: NEXUS, cores: 2 }, { cardId: NEXUS, cores: 2 }, { cardId: NEXUS, cores: 2 }],
        },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, "BS01-X02", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      if (isMobile(c)) {
        const box = c.A.querySelector("#choice-options")
        if (!box?.querySelector(".pay-sheet.pay-folded")) throw new Error("場コア不足なのに帯で開いていない")
        const h = Math.round(box.getBoundingClientRect().height)
        if (h > 64) throw new Error(`帯の高さが64px超（${h}px）`)
        for (const b of box.querySelectorAll(".pay-bar-actions > button")) {
          const bh = Math.round(b.getBoundingClientRect().height)
          if (bh < 44) throw new Error(`帯のボタン高さ不足（${bh}px）`)
        }
        const cards = [...c.A.querySelectorAll("#my-spirits .card, #my-nexuses .card")]
        if (cards.length < 11) throw new Error(`場のカード枚数不足（${cards.length}）`)
        const blocked = []
        for (const card of cards) {
          const r = card.getBoundingClientRect()
          const hit = c.A.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          if (!hit || !card.contains(hit)) blocked.push(`${card.parentElement?.id}:${card.dataset.cardId}(hit=${hit?.id || hit?.className || "none"})`)
        }
        if (blocked.length > 0) throw new Error(`帯に隠れて押せないカードあり: ${blocked.join(", ")}`)
      }
      // スピリット1体（2→1）・ネクサス1枚（2→1）からコアを取り、リザーブ（6→0）と合わせて増減表示を見せる
      await clickSel(c.A, "#my-spirits .card.clickable", 300)
      await clickSel(c.A, "#my-nexuses .card.clickable", 300)
      if (!isMobile(c)) return
      const spCard = c.A.querySelector("#my-spirits .card")
      const nxCard = c.A.querySelector("#my-nexuses .card")
      const resBox = c.A.querySelector("#mat-reserve-self")
      assertCoreDeltaVisible(c.A, spCard, spCard?.querySelector(".cores .spread-core-delta"), "→1", "支払いスピリット")
      assertCoreDeltaVisible(c.A, nxCard, nxCard?.querySelector(".cores .spread-core-delta"), "→1", "支払いネクサス")
      assertCoreDeltaVisible(c.A, resBox, resBox?.querySelector(".mat-n .spread-core-delta"), "→0", "支払いリザーブ")
    },
  },
  // BS08-071（handDiscard）：支払いの欄を開く前に手札7枚から破棄を選び、全候補の中央が elementFromPoint で押せることと支払い欄1行表示を検査
  {
    id: "handDiscardPickClear", name: "22f 手札破棄払い（BS08-071・手札7枚が1枚も隠れない）",
    board: () => ({
      me: base({
        reserve: 7,
        hand: ["BS08-071", GRIP, "SD06-001", "BS17-010", "BS17-019", "BS17-046", LAMP, NEXUS],
        field: { spirits: [], nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS08-071"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定")
      await sleep(500)
      await play(c, GRIP, "召喚")
      await waitSel(c.A, "#choice-options .hand-pick-bar")
      if (c.A.querySelector("#choice-options .pay-sheet")) throw new Error("手札を選ぶ前に支払いの欄が開いている")
      const cards = [...c.A.querySelectorAll("#hand .card.targetable")]
      if (cards.length < 6) throw new Error(`候補手札が足りない（${cards.length}枚）`)
      if (isMobile(c)) {
        const box = c.A.querySelector("#action-buttons-container")
        const h = Math.round(box.getBoundingClientRect().height)
        if (h > 64) throw new Error(`手札破棄の帯が64px超（${h}px）`)
        for (const b of box.querySelectorAll(".pay-bar-actions > button")) {
          const bh = Math.round(b.getBoundingClientRect().height)
          if (bh < 44) throw new Error(`帯のボタン高さ不足（${bh}px）`)
        }
      }
      const blocked = []
      for (const card of cards) {
        card.scrollIntoView({ inline: "center", block: "nearest" })
        const r = card.getBoundingClientRect()
        const hit = c.A.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        if (!hit || !card.contains(hit)) blocked.push(`${card.dataset.cardId}(hit=${hit?.id || hit?.className || "none"})`)
      }
      if (blocked.length > 0) throw new Error(`手札が隠れて押せない: ${blocked.join(", ")}`)
      cards[0].click(); await sleep(300)
      await press(c.A, "この枚数で支払いへ")
      await waitSel(c.A, "#choice-options .pay-sheet")
      const line = [...c.A.querySelectorAll("#choice-options .pay-sheet .pay-reason")].find((x) => vis(x) && x.textContent.includes("手札破棄で支払い："))
      if (!line) throw new Error("選んだ破棄手札が支払い欄に1行で出ていない")
    },
  },
  // BS10-046（#choice-counter）：同時破壊で場のスピリット2体を選んだあとの手札7枚複数選択で、帯が64px以内・全7枚の中央が elementFromPoint で押せることを検査
  {
    id: "handMultiCounterClear", name: "22g 手札の複数選択（BS10-046・手札7枚が1枚も隠れない）",
    board: () => ({
      me: base({
        reserve: 8,
        hand: ["BS01-122", "BS01-121", "BS01-118", "BS01-119", "BS01-120", "BS01-123", "BS01-126", "BS01-127"],
        field: { spirits: [{ cardId: "BS10-046", cores: 3 }, { cardId: "SD06-001", cores: 1 }, { cardId: "SD06-001", cores: 1 }], nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS01-122"]')
      await pressOpt(c.A, "使う")
      await pressOpt(c.A, "フラッシュ効果を使う")
      await pressOpt(c.A, "決定")
      await waitSel(c.A, "#choice-counter:not(.hidden)")
      // phase: "bodies"（戻すスピリットを選ぶ）→ 2体選んで「これで戻す」を押し、phase: "cards"（手札複数選択）へ進む
      const bodyCards = [...c.A.querySelectorAll("#my-spirits .card.targetable")]
      if (bodyCards.length < 2) throw new Error(`破壊対象のスピリット候補が足りない（${bodyCards.length}体）`)
      bodyCards[0].click(); await sleep(200)
      bodyCards[1].click(); await sleep(200)
      await clickSel(c.A, "#btn-skip-choice:not(.hidden)", 400)
      await waitSel(c.A, "#hand .card.targetable")
      await waitSel(c.A, "#choice-counter:not(.hidden)")
      const cards = [...c.A.querySelectorAll("#hand .card.targetable")]
      if (cards.length < 7) throw new Error(`候補手札が足りない（${cards.length}枚）`)
      if (isMobile(c)) {
        const box = c.A.querySelector("#action-buttons-container")
        const h = Math.round(box.getBoundingClientRect().height)
        if (h > 64) throw new Error(`複数選択の帯が64px超（${h}px）`)
        const skip = c.A.querySelector("#btn-skip-choice:not(.hidden)")
        if (skip && Math.round(skip.getBoundingClientRect().height) < 44) throw new Error("帯の決定ボタン高さ不足")
      }
      const blocked = []
      for (const card of cards) {
        card.scrollIntoView({ inline: "center", block: "nearest" })
        const r = card.getBoundingClientRect()
        const hit = c.A.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        if (!hit || !card.contains(hit)) blocked.push(`${card.dataset.cardId}(hit=${hit?.id || hit?.className || "none"})`)
      }
      if (blocked.length > 0) throw new Error(`手札が隠れて押せない: ${blocked.join(", ")}`)
    },
  },
  // 【神速】肩代わり（BS16-021）：スマホで広げた支払い欄の中にボタンが出て押せ、#targeting-info に二重出力されないことを検査
  {
    id: "shinsokuAssistSheet", name: "22h 【神速】肩代わり（BS16-021・スマホは支払い欄内）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({ reserve: 4, hand: ["BS01-053", GRIP], field: { spirits: [{ cardId: "BS16-021", cores: 1 }], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await play(c, "BS01-053", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      if (isMobile(c)) {
        const toggle = c.A.querySelector("#choice-options .pay-sheet.pay-folded .pay-sheet-toggle")
        if (toggle) { toggle.click(); await sleep(300) }
        if (c.A.querySelector("#targeting-info button[data-shinsokuassist]")) throw new Error("スマホで #targeting-info に肩代わりが二重に出ている")
        const btn = c.A.querySelector("#choice-options .pay-sheet button[data-shinsokuassist]")
        if (!btn || !vis(btn)) throw new Error("広げた支払い欄に肩代わりボタンが出ていない")
        btn.click(); await sleep(300)
        const after = c.A.querySelector("#choice-options .pay-sheet button[data-shinsokuassist]")
        if (!after?.textContent.includes("☑")) throw new Error("肩代わりボタンが押せていない")
      }
    },
  },
  // 破壊払い／疲労肩代わり（SD27-003）：スマホで広げた支払い欄の中に data-payoff が出て押せ、#targeting-info に二重出力されないことを検査
  {
    id: "payOffSheet", name: "22i 破壊払い（SD27-003・スマホは支払い欄内）",
    board: () => ({
      me: base({ reserve: 8, hand: ["BS10-X02", GRIP], field: { spirits: [{ cardId: "SD27-003", cores: 3 }], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, "BS10-X02", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      if (isMobile(c)) {
        const toggle = c.A.querySelector("#choice-options .pay-sheet.pay-folded .pay-sheet-toggle")
        if (toggle) { toggle.click(); await sleep(300) }
        if (c.A.querySelector("#targeting-info button[data-payoff]")) throw new Error("スマホで #targeting-info に破壊払いが二重に出ている")
        const btn = c.A.querySelector("#choice-options .pay-sheet button[data-payoff]")
        if (!btn || !vis(btn)) throw new Error("広げた支払い欄に破壊払いボタンが出ていない")
        btn.click(); await sleep(300)
        const after = c.A.querySelector("#choice-options .pay-sheet button[data-payoff]")
        if (!after?.textContent.includes("☑")) throw new Error("破壊払いボタンが押せていない")
      }
    },
  },
  // 手札選択の右端1枚（X13-12・手札7枚）：横に送れば右端のカードが右下ボタンに隠れず押せることを検査
  {
    id: "handRightEdgeClear", name: "22j 手札選択の右端（7枚・横に送って押せる）",
    board: () => ({
      me: base({
        reserve: 8,
        hand: ["X13-12", "SD06-001", "BS17-010", "BS17-019", "BS17-046", GRIP, "BS01-002"],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, "X13-12", "召喚")
      await pressOpt(c.A, "スピリット状態で召喚")
      await waitSel(c.A, "#hand .card.targetable")
      const hand = c.A.querySelector("#hand")
      hand.scrollLeft = hand.scrollWidth
      await sleep(200)
      const cards = [...c.A.querySelectorAll("#hand .card.targetable")]
      const last = cards[cards.length - 1]
      const r = last.getBoundingClientRect()
      const hit = c.A.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (!hit || !last.contains(hit)) throw new Error(`右端の手札が押せない(hit=${hit?.id || hit?.className || "none"})`)
      last.click()
      await waitSel(c.A, "#choice-options .pay-sheet")
    },
  },
  // 2桁のコア増減表示（10→12・10→9）：スマホで「今→あと」がカード内に収まり、+2・−1 バッジが出ないことを検査
  {
    id: "coreDeltaTwoDigit", name: "22k 2桁コアの増減表示（10→12・はみ出しなし）", turn: "opp", phase: "attack",
    board: () => ({
      me: base({ hand: ["BS16-X03", GRIP], trashCores: 7, field: { spirits: spirits(6, 0, 10), nexuses: [{ cardId: NEXUS, cores: 10 }] } }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await play(c, "BS16-X03", "召喚")
      await waitSel(c.A, "#choice-options .core-alloc")
      for (let i = 0; i < 2; i++) await clickSel(c.A, "#my-spirits .card.targetable", 300)
      if (!isMobile(c)) return
      const card = c.A.querySelector("#my-spirits .card")
      if (card.querySelector(".pay-badge, .alloc-badge")) throw new Error("スマホで +2 バッジが残っている")
      assertCoreDeltaVisible(c.A, card, card.querySelector(".cores .spread-core-delta"), "→12", "2桁増減")
    },
  },
  // ソウルコア払いの増減表示（スマホで「→0」の後ろにソウルコア絵が出て枠内に収まることを検査）
  {
    id: "payFoldSoulOnly",
    name: "22m 場が空で、ソウルコアを使えば足りる召喚（広げて開く）",
    board: () => ({
      me: base({ reserve: 5, soulCore: "reserve", hand: ["BS01-012", GRIP], field: { spirits: [], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, "BS01-012", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      if (!isMobile(c)) return
      const folded = c.A.querySelector("#choice-options .pay-sheet.pay-folded") !== null
      if (folded !== false) throw new Error("場から取れないのに、支払いの欄がたたまれて開いた")
    },
  },
  {
    id: "payFoldField",
    name: "22n 場のコアで足りる召喚（たたんで開く）",
    board: () => ({
      me: base({ reserve: 5, soulCore: "reserve", hand: ["BS01-012", GRIP], field: { spirits: [{ cardId: FILL[2], cores: 3 }], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, "BS01-012", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      if (!isMobile(c)) return
      const folded = c.A.querySelector("#choice-options .pay-sheet.pay-folded") !== null
      if (folded !== true) throw new Error("場から取れるのに、支払いの欄が場を隠して開いた")
    },
  },
  {
    id: "soulCorePayDelta", name: "22l ソウルコア払いの増減表示（→0＋ソウルコア絵）",
    board: () => ({
      me: base({ reserve: 4, soulCore: "reserve", hand: ["SD06-005"], field: { spirits: [{ cardId: "SD06-001", cores: 1 }], nexuses: [] } }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, "SD06-005", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      const expandBtn = c.A.querySelector('#choice-options .pay-sheet.pay-folded button[data-ps="toggle"]')
      if (expandBtn) { expandBtn.click(); await sleep(200) }
      const soulBtn = c.A.querySelector('#choice-options .pay-soul-chip[data-ps="soul-res"]')
      if (!soulBtn) throw new Error("リザーブのソウルコア札が見つからない")
      if (!soulBtn.classList.contains("selected")) { soulBtn.click(); await sleep(300) }
      if (expandBtn) {
        const foldBtn = c.A.querySelector('#choice-options .pay-sheet button[data-ps="toggle"]')
        if (foldBtn) { foldBtn.click(); await sleep(200) }
      }
      if (!isMobile(c)) return
      const resBox = c.A.querySelector("#mat-reserve-self")
      const delta = resBox?.querySelector(".mat-n .spread-core-delta")
      assertCoreDeltaVisible(c.A, resBox, delta, "→0", "ソウルコア支払いリザーブ")
      const img = delta?.querySelector("img.soul-core-inline")
      if (!img) throw new Error("ソウルコア払いの絵（.soul-core-inline）が出ていない")
      const hr = resBox.getBoundingClientRect()
      const ir = img.getBoundingClientRect()
      if (ir.width <= 0 || ir.height <= 0) throw new Error(`ソウルコア絵の大きさが0（${Math.round(ir.width)}x${Math.round(ir.height)}）`)
      if (ir.left < hr.left - 1 || ir.right > hr.right + 1 || ir.top < hr.top - 1 || ir.bottom > hr.bottom + 1) {
        throw new Error(`ソウルコア絵が枠からはみ出した（host:${Math.round(hr.left)}..${Math.round(hr.right)}, img:${Math.round(ir.left)}..${Math.round(ir.right)}）`)
      }
    },
  },
  // 相手の創界神ネクサス2柱から3個取る召喚：先に使うかを決め、決まったコストで支払いの欄を開く。−／＋ は名前の下に並べ、枠の中で押せる大きさにする（2027-01-02 ユーザー指摘）
  ...["pick", "use", "skip"].map((mode) => ({
    id: { pick: "summonPreludeGw", use: "summonPreludeGwUse", skip: "summonPreludeGwSkip" }[mode],
    name: `34a 召喚前効果：相手の創界神ネクサスのコア3個（BS51-059・相手2柱）：${{ pick: "使うかを決める", use: "使って支払いへ", skip: "使わないで支払いへ" }[mode]}`,
    board: () => ({
      me: base({ reserve: 9, hand: ["BS51-059", GRIP], field: { spirits: spirits(1), nexuses: [] } }),
      opp: base({ field: { spirits: spirits(1), nexuses: [], grandwalkers: [{ cardId: "BS49-X09", cores: 3 }, { cardId: "BS50-X12", cores: 2 }] } }),
    }),
    run: async (c) => {
      await play(c, "BS51-059", "召喚")
      await waitSel(c.A, "#choice-options .pay-reduce .pay-prelude-gw")
      const q = (sel) => c.A.querySelector(`#choice-options ${sel}`)
      const cost = () => Number(q(".pay-reduce-cost").textContent.match(/\d+/)[0])
      if (q('[data-ps="res+"]')) throw new Error("使うかを決める前に、支払いの −／＋ が出ている")
      const full = cost()
      if (mode === "skip") {
        q('[data-ps="reduce-skip"]').click(); await sleep(200)
      } else {
        const sr = q(".pay-sheet").getBoundingClientRect()
        const btns = [...c.A.querySelectorAll('#choice-options [data-ps^="prelude-core"]')]
        if (btns.length !== 4) throw new Error(`−／＋ が4つでない: ${btns.length}`)
        for (const b of btns) {
          const r = b.getBoundingClientRect()
          if (r.width < 30 || r.left < sr.left || r.right > sr.right) throw new Error(`−／＋ が細い・はみ出している（幅${Math.round(r.width)}）`)
        }
        for (const i of [0, 1, 1]) { c.A.querySelectorAll('#choice-options [data-ps="prelude-core+"]')[i].click(); await sleep(150) }
        if (cost() !== full - 3) throw new Error(`3個選ぶとコスト8→5で支払いが3減るはず: ${full}→${cost()}`)
        if (mode === "pick") { c.notes.push(`支払い ${full}→${cost()} OK`); return }
        q('[data-ps="reduce-use"]').click(); await sleep(200)
      }
      const shown = Number(q(".pay-stage-title").textContent.split("／")[1])
      const want = mode === "skip" ? full : full - 3
      if (shown !== want) throw new Error(`支払いの欄の数が違う: ${shown}（${want} のはず）`)
      if (q(".pay-prelude")) throw new Error("支払いの欄に、使うかの選択が残っている")
      const back = q('[data-ps="back"]')
      if (!back) throw new Error("選び直す「戻る」が無い")
      back.click(); await sleep(200)
      if (!q(".pay-reduce")) throw new Error("「戻る」で選び直せない")
      q(`[data-ps="${mode === "skip" ? "reduce-skip" : "reduce-use"}"]`).click(); await sleep(200)
      c.notes.push(`支払いの欄 ${shown} OK・戻る OK`)
    },
  })),
  // デッキ破棄でコストを減らす召喚も、先に枚数を決めてから支払う
  {
    id: "reduceMill", name: "34b デッキ破棄でコスト軽減（BS33-019 紫煙獅子）：先に枚数を決める",
    board: () => ({ me: base({ reserve: 9, hand: ["BS33-019", GRIP], field: { spirits: [], nexuses: [] } }), opp: base() }),
    run: async (c) => {
      await play(c, "BS33-019", "召喚")
      await waitSel(c.A, "#choice-options .pay-reduce .pay-mill-deck")
      const q = (sel) => c.A.querySelector(`#choice-options ${sel}`)
      const cost = () => Number(q(".pay-reduce-cost").textContent.match(/\d+/)[0])
      const full = cost()
      q('[data-mill="2"]').click(); await sleep(150)
      if (cost() !== full - 2) throw new Error(`2枚で支払いが2減るはず: ${full}→${cost()}`)
      q('[data-ps="reduce-use"]').click(); await sleep(200)
      const shown = Number(q(".pay-stage-title").textContent.split("／")[1])
      if (shown !== full - 2) throw new Error(`支払いの欄の数が違う: ${shown}`)
      c.notes.push(`デッキ破棄2枚 ${full}→${shown} OK`)
    },
  },
  {
    id: "summonPrelude040",
    name: "34 召喚前効果の支払い（BS39-040 火龍果ピタージャ・場の漂精3体）",
    board: () => ({
      me: base({
        reserve: 2,
        hand: ["BS39-040", GRIP],
        field: {
          spirits: [
            { cardId: "BS39-035", cores: 1 },
            { cardId: "BS39-035", cores: 1 },
            { cardId: "BS39-035", cores: 1 },
          ],
          nexuses: [],
        },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await play(c, "BS39-040", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet")
      const sheet = c.A.querySelector("#choice-options .pay-sheet")
      if (!sheet) throw new Error("支払いシートが開かない")
      if (!(sheet.textContent || "").includes("火龍果ピタージャ：破壊する自分のスピリットを選んでください（5体まで）")) {
        throw new Error(`案内文が想定と違う: ${(sheet.textContent || "").slice(0, 120)}`)
      }
      const targetables = c.A.querySelectorAll("#my-spirits .card.targetable").length
      if (targetables < 3) throw new Error(`場の漂精3体が .targetable になっていない（${targetables}体）`)
      const preludeBtns = [...sheet.querySelectorAll('[data-ps="prelude"]')]
      if (preludeBtns.length !== 3) throw new Error(`破壊候補ボタンが3つ無い（${preludeBtns.length}）`)
      preludeBtns[0].click()
      await sleep(200)
      const selected = c.A.querySelectorAll("#my-spirits .card.choice-selected").length
      if (selected !== 1) throw new Error(`選んだ漂精に .choice-selected が付いていない（${selected}体）`)
      c.notes.push(`火龍果ピタージャ支払いシート OK（候補${preludeBtns.length}体・選択${selected}体）`)
    },
  },
  {
    id: "kourinSelect",
    name: "35a 煌臨の相手を選ぶ場面",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        soulCore: "reserve",
        hand: ["BS39-XX01", GRIP],
        field: {
          spirits: [
            { cardId: "BS39-RV003", cores: 3 },
            { cardId: FILL[0], cores: 2 },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card")
      await waitSel(c.A, '#hand .card[data-card-id="BS39-XX01"].usable')
      if (isMobile(c)) {
        await clickSel(c.A, '#hand .card[data-card-id="BS39-XX01"]')
        await press(c.A, "煌臨")
      } else {
        await clickSel(c.A, '#hand .card[data-card-id="BS39-XX01"]')
      }
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS39-RV003"].targetable')
      await find(c.A, "煌臨をやめる")
    },
  },
  // 手元からの《煌臨》（BS42-013）。手元を開いて「煌臨」を選び、場の相手を選ぶ
  {
    id: "kourinFromTegamoto",
    name: "35d 手元の BS42-013 を煌臨するとき、相手を選ぶ場面",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 6,
        soulCore: "reserve",
        tegamoto: ["BS42-013", "BS37-026"],
        field: { spirits: [{ cardId: "BS40-008", cores: 3 }, { cardId: FILL[0], cores: 2 }], nexuses: [] },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card", 1500)
      await clickSel(c.A, isMobile(c) ? "#mat-tegamoto-self" : "#btn-my-tegamoto", 600)
      await clickSel(c.A, '#tegamoto-panel .card[data-card-id="BS42-013"], #tegamoto-panel [data-card-id="BS42-013"]', 600)
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS40-008"].targetable')
    },
  },
  {
    id: "kourinAfter",
    name: "35b 煌臨したあとの場面",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        soulCore: "reserve",
        hand: ["BS39-XX01", GRIP],
        field: {
          spirits: [
            { cardId: "BS39-RV003", cores: 3 },
            { cardId: FILL[0], cores: 2 },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card")
      await waitSel(c.A, '#hand .card[data-card-id="BS39-XX01"].usable')
      if (isMobile(c)) {
        await clickSel(c.A, '#hand .card[data-card-id="BS39-XX01"]')
        await press(c.A, "煌臨")
      } else {
        await clickSel(c.A, '#hand .card[data-card-id="BS39-XX01"]')
      }
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS39-RV003"].targetable')
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS39-RV003"].targetable')
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS39-XX01"] [data-kourin-origins]')
    },
  },
  // 《神煌臨》（BS46-X01）：重ねる先 → 支払い方 → 創界神 → コアを置くスピリット（PC・スマホ両方で最後まで進む）
  {
    id: "godKourinFlow",
    name: "35e 《神煌臨》創界神のコアで重ねる流れ（BS46-X01）",
    turn: "me",
    phase: "main",
    board: () => ({
      me: base({
        reserve: 4,
        soulCore: "reserve",
        hand: ["BS46-X01", GRIP],
        field: {
          spirits: [
            { cardId: "BS46-009", cores: 2 },
            { cardId: FILL[0], cores: 2 },
          ],
          nexuses: [],
          grandwalkers: [
            { cardId: "BS44-X07", cores: 3 },
            { cardId: "BS44-X08", cores: 2 },
          ],
        },
      }),
      opp: base({
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#hand .card[data-card-id="BS46-X01"].usable')
      await clickSel(c.A, '#hand .card[data-card-id="BS46-X01"]')
      await press(c.A, "煌臨")
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS46-009"].targetable')
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS46-009"].targetable')
      await press(c.A, "創界神ネクサスのコア1個をスピリットに置く")
      await waitSel(c.A, '#my-nexuses .card[data-card-id="BS44-X08"].targetable')
      await clickSel(c.A, '#my-nexuses .card[data-card-id="BS44-X08"].targetable')
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS46-009"].targetable')
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS46-009"].targetable')
      await acceptChoice(c.A)
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS46-X01"] [data-kourin-origins]')
      c.notes.push("《神煌臨》4段選択（重ねる先→支払い方→創界神→スピリット）完了 OK")
    },
  },
  {
    id: "kourinUnder",
    name: "35c 煌臨元カード（端が見える）と毒刃（札だけ）の見分け",
    board: () => {
      const U = ["BS39-RV003", FILL[1], FILL[2]]
      const row = [
        { cardId: "BS39-XX01", cores: 3, kourinOrigins: U.slice(0, 1) },
        { cardId: "BS39-XX01", cores: 3, kourinOrigins: U },
        { cardId: FILL[0], cores: 2, underCards: [FILL[1], FILL[2]] },
        { cardId: "BS39-XX01", cores: 3, kourinOrigins: U.slice(0, 2), underCards: [FILL[1]] },
        { cardId: "BS39-XX01", cores: 3, isRested: true, kourinOrigins: U.slice(0, 2) },
        { cardId: "BS39-XX01", cores: 3, braves: [BRAVE1], kourinOrigins: U.slice(0, 2) },
      ]
      return { me: base({ field: { spirits: row, nexuses: [] } }), opp: base({ field: { spirits: row, nexuses: [] } }) }
    },
    run: async (c) => {
      await waitSel(c.A, '#my-spirits .kourin-under-2')
      // 文字の行の上下2pxは余白。札が、ほかのカード・自分のコアの数・コスト・シンボルに掛からない（2026-12-23 ユーザー指摘）
      const hit = (p, q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1
      const bad = []
      const cards = [...c.A.querySelectorAll("#my-spirits .card[data-instance-id], #opp-spirits .card[data-instance-id]")]
      cards.forEach((card, i) => {
        for (const b of card.querySelectorAll(":scope > .state-badges > .state-badge")) {
          const r = b.getBoundingClientRect()
          if (r.width === 0) continue
          const name = `${card.closest("#my-spirits") ? "自分" : "相手"}${(i % 6) + 1}枚目の${b.textContent}`
          for (const o of cards) if (o !== card && hit(r, o.getBoundingClientRect())) bad.push(`${name}×隣のカード`)
          for (const [q, n] of [[".cores", "コア"], [".cost-badge", "コスト"], [".symbols", "シンボル"], [".stats", "Lv・BP"]]) {
            for (const e of card.querySelectorAll(q)) {
              const t = c.A.createRange()
              t.selectNodeContents(e)
              if ([...t.getClientRects()].some((p) => hit(r, { left: p.left, right: p.right, top: p.top + 2, bottom: p.bottom - 2 }))) bad.push(`${name}×${n}`)
            }
          }
        }
      })
      if (bad.length > 0) throw new Error(`札が重なっている：${bad.join("、")}`)
    },
  },
  {
    id: "restedBlocker",
    name: "35d 疲労したままブロックできるスピリット（明るい）とできないスピリット（暗い）",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        field: {
          spirits: [
            { cardId: FILL[0], cores: 2 },
            { cardId: "BS08-029", cores: 4, isRested: true },
            { cardId: FILL[1], cores: 2, isRested: true },
          ],
          nexuses: [],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable")
      for (let i = 0; i < 8 && !c.A.querySelector("#my-spirits .card.usable"); i++) {
        for (const d of [c.A, c.B]) {
          const pass = [...d.querySelectorAll("#action-buttons button")].find((b) => b.offsetParent && (b.textContent || "").includes("パス"))
          if (pass) pass.click()
        }
        await sleep(450)
      }
      const alpha = (id) => getComputedStyle(c.A.querySelector(`#my-spirits .card.rested[data-card-id="${id}"]`)).opacity
      if (alpha("BS08-029") !== "1") throw new Error("疲労したままブロックできるスピリットが暗い")
      if (getComputedStyle(c.A.querySelector("#my-spirits .card.usable")).boxShadow === "none") throw new Error("ブロックできるスピリットが光っていない")
      if (alpha(FILL[1]) === "1") throw new Error("ブロックできない疲労スピリットまで明るい")
    },
  },
  {
    id: "noTargetMagicHand",
    name: "35f 対象がいないマジックが手札にある場面",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["BS01-114", "SD06-001"],
        field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] },
      }),
      opp: base({
        field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#hand .card[data-card-id="BS01-114"]')
      const magicEl = c.A.querySelector('#hand .card[data-card-id="BS01-114"]')
      if (magicEl?.classList.contains("usable")) {
        throw new Error("対象がいないマジックに usable が付いている")
      }
      await clickSel(c.A, '#hand .card[data-card-id="BS01-114"]', 700)
      if (![...c.A.querySelectorAll("body *")].some((el) => vis(el) && el.children.length === 0 && el.textContent.includes("効果の対象がいないため"))) throw new Error("使えない理由が画面に出ていない")
      c.notes.push("対象なしマジックは光らず、押すと使えない理由が出る")
    },
  },
  {
    id: "swappedAttack",
    name: "38a 【煌革命】入れ替わったターンのアタックステップ",
    phase: "attack",
    swapped: "me",
    board: standby,
    run: async (c) => {
      const steps = [...c.A.querySelectorAll("#phase-bar .phase-step")].map((el) => el.dataset.phase)
      const expected = ["start", "core", "draw", "attack", "main", "refresh", "end"]
      if (steps.join(",") !== expected.join(",")) throw new Error(`ステップ表示の並びが想定外: ${steps.join(",")}`)
      const endBtn = c.A.querySelector("#btn-end-turn")
      if (!vis(endBtn) || endBtn.textContent.trim() !== "メインへ") {
        throw new Error(`アタック終了ボタンの名前が想定外: ${endBtn?.textContent}`)
      }
      c.notes.push("ステップ表示は アタック→メイン→リフレッシュ、終了ボタンは「メインへ」")
    },
  },
  {
    id: "swappedMain",
    name: "38b 【煌革命】入れ替わったターンのメインステップ",
    phase: "main",
    swapped: "me",
    board: standby,
    run: async (c) => {
      const steps = [...c.A.querySelectorAll("#phase-bar .phase-step")].map((el) => el.dataset.phase)
      const expected = ["start", "core", "draw", "attack", "main", "refresh", "end"]
      if (steps.join(",") !== expected.join(",")) throw new Error(`ステップ表示の並びが想定外: ${steps.join(",")}`)
      const atkBtn = c.A.querySelector("#btn-attack-phase")
      if (vis(atkBtn)) throw new Error("入れ替わりターンのメインステップで「アタックへ」ボタンが出ている")
      const endBtn = c.A.querySelector("#btn-end-turn")
      if (!vis(endBtn) || endBtn.textContent.trim() !== "ターン終了") {
        throw new Error(`メイン終了ボタンの名前が想定外: ${endBtn?.textContent}`)
      }
      c.notes.push("「アタックへ」ボタンは非表示、終了ボタンは「ターン終了」")
    },
  },
  {
    id: "accelPickHandOrField",
    name: "38c BS42-X05 手札/フィールドの【アクセル】を選ぶ",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["BS42-013", GRIP],
        field: { spirits: [{ cardId: "BS42-X05", cores: 2 }, { cardId: "BS42-046", cores: 2 }, { cardId: "BS42-055", cores: 2 }], nexuses: [] },
      }),
      opp: base({ field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
    }),
    phase: "attack",
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS42-X05"]', 900)
      await press(c.A, "発動する")
      await find(c.A, "フィールド", "#choice-options button")
    },
  },
  {
    id: "trashAccel",
    name: "39a BS42-XX01 トラッシュの【アクセル】を使う",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({ reserve: 6, hand: [GRIP, FILL[0]], trashCards: ["BS42-XX01", "BS01-002"], field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
      opp: base({ reserve: 3, field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable")
      await waitSel(c.A, "#mat-trash-self.usable")
      await clickSel(c.A, "#mat-trash-self", 350)
      await waitSel(c.A, "#trash-content [data-trash-accel]")
    },
  },
  {
    id: "oppHandPick",
    name: "39b BS42-071 相手の手札すべてを見て1枚を破棄する",
    phase: "attack",
    board: () => ({
      me: base({ reserve: 6, field: { spirits: [{ cardId: "BS42-071", cores: 4, braves: ["BS42-077"] }], nexuses: [] } }),
      opp: base({ hand: ["BS01-002", "BS01-116", "BS37-013", "BS01-030"], field: { spirits: spirits(2, 0, 2), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS42-071"]', 1200)
    },
  },
  // BS42 u13 点検場面
  {
    id: "sd41_002_trash",
    name: "37a SD41-002 相手アタックのフラッシュでトラッシュから選び手札2枚破棄",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 5,
        hand: [GRIP, FILL[0], FILL[1]],
        trashCards: ["SD41-002", "BS01-002"],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base({
        reserve: 3,
        field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable")
      await waitSel(c.A, "#mat-trash-self.usable")
      await clickSel(c.A, "#mat-trash-self", 350)
      await waitSel(c.A, "#trash-content .trash-summon-btn")
      await clickSel(c.A, "#trash-content .trash-summon-btn", 500)
      await waitSel(c.A, "#hand .card.targetable")
    },
  },
  {
    id: "sd41_002_hand",
    name: "37b SD41-002 手札から使うとき破棄する手札2枚を選ぶ",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 5,
        hand: ["SD41-002", GRIP, FILL[0], FILL[1]],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base({
        reserve: 3,
        field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable")
      await waitSel(c.A, '#hand .card[data-card-id="SD41-002"]')
      await play(c, "SD41-002", "召喚")
      await waitSel(c.A, "#hand .card.targetable")
    },
  },
  {
    id: "bs42_095_nexus",
    name: "37c BS42-095 メイン効果後にネクサス配置の払い方を選ぶ",
    board: () => ({
      me: base({
        reserve: 5,
        hand: ["BS42-095", NEXUS],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS42-095"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定")
      await waitSel(c.A, `#hand .card[data-card-id="${NEXUS}"]`)
      await play(c, NEXUS, "配置")
      await waitSel(c.A, "#choice-options .pay-sheet")
    },
  },
  {
    id: "sd40_004_open",
    name: "37d SD40-004 オープンされたカードを手札に加えるか確認（絵が見える）",
    board: () => ({
      me: base({
        reserve: 5,
        hand: [LAMP],
        deck: ["SD40-004", GRIP, GRIP, GRIP],
        field: { spirits: spirits(2, 0, 2), nexuses: [] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      await lampToOpen(c)
      await find(c.A, "手札に加える", "#choice-options button")
    },
  },
  // 【チェンジ】効果発揮後、入れ替える自分のスピリットを選ぶ場面（.targetable＋「破棄する」ボタン）
  {
    id: "changeSwapTarget",
    name: "37e 【チェンジ】SD42-004 ディケイドクウガ（効果発揮後の入れ替え対象選択）",
    turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["SD42-004"],
        field: {
          spirits: [
            { cardId: "SD42-005", cores: 2, isRested: true },
            { cardId: "SD42-007", cores: 2 },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        reserve: 4,
        field: { spirits: [{ cardId: "SD42-X01", cores: 1 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await clickSel(c.A, '#hand .card[data-card-id="SD42-004"]', 500)
      if (isMobile(c)) {
        const dockBtn = [...c.A.querySelectorAll("#card-dock-buttons button")].find((b) => vis(b) && (b.textContent || "").includes("チェンジ"))
        if (dockBtn) {
          dockBtn.click()
          await sleep(400)
        }
      }
      await press(c.A, "決定")
      await waitSel(c.A, "#btn-skip-choice")
      const skip = c.A.querySelector("#btn-skip-choice")
      if (!skip || !vis(skip) || (skip.textContent || "").trim() !== "破棄する") {
        throw new Error(`「破棄する」ボタンが見えない: ${skip?.textContent ?? "なし"}`)
      }
      const targets = [...c.A.querySelectorAll("#my-spirits .card.targetable")]
      if (targets.length !== 2) throw new Error(`入れ替え候補が2体ではない: ${targets.length}`)
      c.notes.push("入れ替え候補2体 .targetable ＋「破棄する」ボタン OK")
    },
  },
  // BS43 u12（025）：【アクセル】系統指定（自分の場のスピリットの系統「殻人」が先頭に出る）
  {
    id: "bs43U12DeclareFamily",
    name: "40a BS43-025 百刀衆ウマノオウ（系統指定の選択）",
    turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 8,
        hand: ["BS43-025"],
        field: {
          spirits: [
            { cardId: "BS43-025", cores: 1, isRested: true },
            { cardId: "BS43-025", cores: 1, isRested: true },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        reserve: 4,
        field: { spirits: [{ cardId: "SD06-001", cores: 1 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await clickSel(c.A, '#hand .card[data-card-id="BS43-025"]', 500)
      const dockBtn = [...c.A.querySelectorAll("#card-dock-buttons button")].find((b) => vis(b) && (b.textContent || "").includes("アクセル"))
      if (dockBtn) { dockBtn.click(); await sleep(400) }
      await pressOpt(c.A, "決定")
      await find(c.A, "殻人", "#choice-options button")
      c.notes.push("系統指定「殻人」が先頭候補に表示 OK")
    },
  },
  // BS43 u12（049）：【アクセル】誕晶神がいるとき「召喚する／手元に置く」を選ぶ場面
  {
    id: "bs43U12SummonInstead",
    name: "40b BS43-049 不思議王国キングユニコーン（手元に置かず召喚する選択）",
    turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 8,
        hand: ["BS43-049"],
        field: {
          spirits: [{ cardId: "BS40-CP01", cores: 2 }],
          nexuses: [],
        },
      }),
      opp: base({
        reserve: 4,
        field: { spirits: [{ cardId: "SD06-001", cores: 1 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await clickSel(c.A, '#hand .card[data-card-id="BS43-049"]', 500)
      const dockBtn = [...c.A.querySelectorAll("#card-dock-buttons button")].find((b) => vis(b) && (b.textContent || "").includes("アクセル"))
      if (dockBtn) { dockBtn.click(); await sleep(400) }
      await pressOpt(c.A, "決定")
      await find(c.A, "召喚する", "#choice-options button")
      await find(c.A, "手元に置く", "#choice-options button")
      c.notes.push("「召喚する／手元に置く」選択表示 OK")
    },
  },
  // BS43 u12（074）：【アクセル】「手札を破棄して召喚する／手元に置く」を選ぶ場面
  {
    id: "bs43U12DiscardSummon",
    name: "40c BS43-074 死骸銃ドラグヘッド（手札破棄で召喚する選択）",
    turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 8,
        hand: ["BS43-074", "SD06-001", "BS17-010"],
        field: { spirits: [{ cardId: "SD06-001", cores: 1 }], nexuses: [] },
      }),
      opp: base({
        reserve: 4,
        field: { spirits: [{ cardId: "SD06-001", cores: 3 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable", 1500)
      await clickSel(c.A, '#hand .card[data-card-id="BS43-074"]', 500)
      const dockBtn = [...c.A.querySelectorAll("#card-dock-buttons button")].find((b) => vis(b) && (b.textContent || "").includes("アクセル"))
      if (dockBtn) { dockBtn.click(); await sleep(400) }
      await pressOpt(c.A, "決定")
      await find(c.A, "手札を破棄して召喚する", "#choice-options button")
      await find(c.A, "手元に置く", "#choice-options button")
      c.notes.push("「手札を破棄して召喚する／手元に置く」選択表示 OK")
    },
  },
  // BS43 u14c（X03）：【煌空蝉】相手の効果の対象になるとき、煌臨元カードを選んで召喚する場面
  {
    id: "bs43U14cKouutsusemi",
    name: "40d BS43-X03 忍煌龍ジークフリード・児雷也（【煌空蝉】煌臨元の召喚選択）",
    turn: "opp",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["SD06-001"],
        field: {
          spirits: [
            { cardId: "BS43-X03", cores: 3, kourinOrigins: ["BS01-023", "BS01-038"] },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        reserve: 8,
        hand: ["BS01-146"],
        field: { spirits: [{ cardId: "SD06-001", cores: 1 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS01-146"]')
      await press(c.B, "使う")
      await pressOpt(c.B, "決定")
      await pressOpt(c.B, "この支払いで確定")
      await sleep(500)
      const oppTarget = c.B.querySelector("#opp-spirits .card.targetable")
      if (oppTarget) { oppTarget.click(); await sleep(600) }
      await find(c.A, "原始鳥フェニキオス", "#choice-options button")
      await find(c.A, "スケル・バイパー", "#choice-options button")
      if (!c.A.querySelector(".card-pick-src")?.textContent.includes("児雷也")) throw new Error("何の効果か（忍煌龍ジークフリード・児雷也）が出ていない")
      c.notes.push("【煌空蝉】煌臨元2枚を効果つきで選ぶ表示 OK")
    },
  },
  // BS43 u14b（X02）：ブロック追加コスト（自分のスピリットのコア2個をボイドに置く対象選択）
  {
    id: "bs43X02BlockCostPick",
    name: "40e BS43-X02 虚神帝アンゴル・モーゼス（ブロック追加コスト：ボイドに置くコア2個の選択）",
    turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        field: {
          spirits: [
            { cardId: "SD06-001", cores: 2 },
            { cardId: "BS01-002", cores: 2 },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        reserve: 4,
        field: {
          spirits: [{ cardId: "BS43-X02", cores: 2 }],
          nexuses: [],
        },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#my-spirits .card[data-card-id="BS43-X02"].clickable', 1500)
      await press(c.A, "パス")
      await press(c.B, "パス")
      await clickSel(c.A, '#my-spirits .card[data-card-id="SD06-001"].clickable', 1500)
      await waitSel(c.A, "#my-spirits .card.targetable", 2000)
      const prompt = (c.A.querySelector("#targeting-info")?.textContent || "").trim()
      if (!prompt.includes("ボイド")) throw new Error(`ボイド支払いの案内が出ていない: ${prompt}`)
      c.notes.push(`ブロック追加コスト選択表示 OK: ${prompt}`)
    },
  },
  // BS43 u14d（X04）：Sバーストで残す4枚を選ぶ場面（盤面のカード＋相手の手札（裏向き）・手元）
  {
    id: "bs43X04KeepPick",
    name: "40f BS43-X04 闇輝石六将 機械獣神フェンリグ（残す4枚を選ぶ選択）",
    turn: "opp", phase: "main",
    board: () => ({
      me: base({
        reserve: 6,
        burst: "BS43-X04",
        field: { spirits: [], nexuses: [] },
      }),
      opp: base({
        reserve: 6,
        hand: ["BS01-117", "BS01-002", "BS01-002"],
        tegamoto: ["BS37-001"],
        deck: ["BS01-002", "BS01-002", "BS01-002", "BS01-002", "BS01-002"],
        field: {
          spirits: [
            { cardId: "SD06-001", cores: 2 },
            { cardId: "BS01-002", cores: 1 },
          ],
          nexuses: [],
        },
      }),
    }),
    run: async (c) => {
      // 相手がダブルドロー（2枚ドロー）を使う
      await clickSel(c.B, '#hand .card[data-card-id="BS01-117"]', 1500)
      await press(c.B, "メイン効果を使う")
      await pressOpt(c.B, "決定")
      // 自分の Sバースト（フェンリグ）を発動し、召喚のコア置きを終える
      await press(c.A, "発動する")
      await pressOpt(c.A, "召喚")
      await pressOpt(c.A, "この配分で置く")
      await pressOpt(c.A, "決定")
      // 残す4枚の選択待ち（盤面の対象＋手札の裏向き札・手元）が出る
      await waitSel(c.A, '#choice-options [data-pick-key^="hand:"]', 3000)
      await waitSel(c.A, "#opp-spirits .card.targetable", 3000)
      const prompt = (c.A.querySelector(".card-pick-ask")?.textContent || "").trim()
      if (!prompt.includes("残すカードを選んでください")) throw new Error(`残す4枚選択の案内が想定外: ${prompt}`)
      // 手札2枚 → 手元1枚 → 盤面1体 の順に印を付け、決定まで進める
      for (const zone of ["oppHandHidden", "oppHandHidden", "tegamoto", "field"]) await clickSel(c.A, `#choice-options .card-pick-card[data-pick-zone="${zone}"]:not(.is-picked)`, 400)
      await clickSel(c.A, "#choice-options [data-pick-confirm]", 2500)
      if ((c.A.querySelector(".card-pick-ask")?.textContent || "").includes("残すカードを選んで")) throw new Error("4枚選んでも選択が終わらない")
      c.notes.push(`残す4枚選択表示 OK: ${prompt}`)
    },
  },
  // BSC30 u04（012）：相手はバーストを表向きにし続ける。既存の「オープンされたバースト」の見た目で出る
  {
    id: "bsc30U04BurstFaceUp",
    name: "43a BSC30-012 サトリモンキ（相手バースト表向き）",
    board: () => ({
      me: base({
        burst: "BS01-134",
        field: { spirits: [{ cardId: "BSC30-012", cores: 1 }, { cardId: "SD06-001", cores: 2 }], nexuses: [] },
      }),
      opp: base({
        burst: "SD06-016",
        field: { spirits: [{ cardId: "BS01-002", cores: 1 }], nexuses: [{ cardId: NEXUS, cores: 0 }] },
      }),
    }),
    run: async (c) => {
      // 自分側：相手バーストが表向き（中身が見える）、自分のバーストは裏向きのまま
      await waitSel(c.A, '#opp-burst .burst-revealed[data-card-id="SD06-016"]', 3000)
      if (c.A.querySelector("#my-burst .burst-revealed")) throw new Error("自分のバーストまで表向きになっている")
      // 相手側：自分のバーストが表向きで、相手（012の持ち主）のバーストは裏向き
      await waitSel(c.B, '#my-burst .burst-revealed[data-card-id="SD06-016"]', 3000)
      if (c.B.querySelector("#opp-burst .burst-revealed")) throw new Error("012持ち主のバーストが相手に見えている")
      c.notes.push("相手バースト表向き表示 OK")
    },
  },
  // P17 u03（EXG01〜06）：【EXドライブ】発動時の除外枚数確認画面
  {
    id: "exDriveConfirm",
    name: "44a P17-EXG01 極限龍神エクストリームドラゴン（【EXドライブ】除外枚数確認）",
    turn: "opp", phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        deck: Array.from({ length: 12 }, () => "BS01-002"),
        trashCards: ["BS01-117", "BS01-101"],
        field: {
          spirits: [{ cardId: "P17-EXG01", cores: 3 }],
          nexuses: [],
        },
      }),
      opp: base({
        reserve: 4,
        field: {
          spirits: [
            { cardId: "SD06-001", cores: 2 },
            { cardId: "BS01-002", cores: 1 },
          ],
          nexuses: [],
        },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#my-spirits .card[data-card-id="SD06-001"].clickable', 1500)
      await sleep(400)
      const directBtn = c.A.querySelector('#my-spirits .card[data-card-id="P17-EXG01"] .activate-badge')
      if (directBtn) {
        directBtn.click()
      } else {
        await clickSel(c.A, '#my-spirits .card[data-card-id="P17-EXG01"]', 2000)
        await press(c.A, "起動")
      }
      await waitSel(c.A, "#choice-options button", 3000)
      const prompt = (c.A.querySelector("#targeting-info")?.textContent || "").trim()
      if (!prompt.includes("デッキ4枚・トラッシュ2枚をゲームから除外します")) throw new Error(`EXドライブ確認文が想定外: ${prompt}`)
      c.notes.push(`EXドライブ確認表示 OK: ${prompt}`)
    },
  },
  // P17 u04（P17-06）：メインステップ《煌臨》の対象選択＋6色シンボル表示
  {
    id: "p17MainKourin",
    name: "45a P17-06 創造神ロロ（メインステップ《煌臨》）",
    turn: "me",
    phase: "main",
    board: () => ({
      me: base({
        reserve: 4,
        soulCore: "reserve",
        hand: ["P17-06", GRIP],
        field: {
          spirits: [
            { cardId: "BS40-004", cores: 2 },
            { cardId: "P17-06", cores: 1 },
            { cardId: FILL[0], cores: 2 },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#hand .card[data-card-id="P17-06"].usable')
      await clickSel(c.A, '#hand .card[data-card-id="P17-06"]')
      await press(c.A, "煌臨")
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS40-004"].targetable')
      await find(c.A, "煌臨をやめる")
      const targetables = c.A.querySelectorAll("#my-spirits .card.targetable").length
      if (targetables !== 1) throw new Error(`探索者1体だけが対象になるはず（実際: ${targetables}体）`)
      c.notes.push(`メインステップ《煌臨》対象選択 OK（候補${targetables}体）`)
    },
  },
  // P17 u03（P17-17）：相手の召喚時効果に、手札からの召喚で割り込むかの確認
  {
    id: "p17SummonTakeover",
    name: "47a P17-17 南海の守護神リンクウ（効果を発動しますか）",
    turn: "opp",
    phase: "main",
    board: () => ({
      me: base({ reserve: 10, hand: ["P17-17", GRIP], field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [] } }),
      opp: base({ reserve: 10, hand: ["BS19-014"], field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS19-014"]')
      await press(c.B, "召喚")
      await pressOpt(c.B, "召喚")
      await find(c.A, "発動する", "#choice-options button", 4000)
      await find(c.A, "発動しない", "#choice-options button")
      // 召喚した側の画面に、リンクウの名前もカードも出ない
      if (c.B.body.textContent.includes("リンクウ") || c.B.querySelector('[data-card-id="P17-17"]')) throw new Error("相手の画面に手札のリンクウが見えている")
      c.notes.push("効果を発動しますか（発動する／発動しない）OK")
    },
  },
  // カードから選ぶ欄（CARD_PICK.md §5）：候補7枚以上・同じカード3枚・長い効果文・断れない・見ているだけの人
  {
    id: "rensaConfirm", name: "48z 任意の確認に、いま聞いている効果の文が出る（【連鎖】つき）", turn: "me", phase: "main",
    board: () => ({
      me: base({ reserve: 14, hand: ["SD44-X02"], trashCores: 3, field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [], grandwalkers: [{ cardId: "BS44-X09", cores: 1 }] } }),
      opp: base({ burst: "BS14-092", field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="SD44-X02"]')
      for (let i = 0; i < 14; i++) {
        if (c.A.querySelector(".choice-ctx-prompt")?.textContent.includes("創界神ネクサスにコアを置きますか")) {
          await sleep(4500) // 召喚の演出が終わるまで
          const text = c.A.querySelector(".choice-ctx-excerpt")?.textContent ?? ""
          if (!text.includes("自分の白の創界神ネクサス1つに置ける")) throw new Error(`聞いている効果の文が出ていない：${text}`)
          c.notes.push("効果の文 OK")
          return
        }
        if (!(await pressOpt(c.A, "召喚", 500)) && !(await pressOpt(c.A, "次へ", 500)) && !(await pressOpt(c.A, "決定", 500)) && !(await pressOpt(c.A, "確定", 500))) await sleep(500)
      }
      throw new Error("コアを置くかの確認が出ない")
    },
  },
  {
    // スマホは、アタックできるスピリットを押すとすぐアタックになる。起動できる能力もあるときは、欄で「アタックする」と並べて選ばせる
    id: "activateWhileAttack", name: "48y アタックできるスピリットの起動（【オンステージ】）", turn: "me", phase: "attack",
    board: () => ({
      me: base({ reserve: 5, hand: ["BSC16-002"], field: { spirits: [{ cardId: "BSC16-001", cores: 1 }], nexuses: [] } }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      const card = '#my-spirits .card[data-card-id="BSC16-001"]'
      if (!isMobile(c)) { await waitSel(c.A, `${card} .activate-badge`); return }
      await clickSel(c.A, card, 600)
      if (c.A.querySelector("#battle-info .battle-hint, .battle-attacker")) throw new Error("押しただけでアタックになった")
      await find(c.A, "アタックする", "#card-dock-buttons button")
      await find(c.A, "起動", "#card-dock-buttons button")
      c.notes.push("アタックする／起動 が並ぶ")
    },
  },
  {
    // 起動効果が2つあるカード（SD54-009 クシャトリヤ）：選択肢に見出しと効果文が出て区別できること
    id: "kshatriyaAbilityChoice", name: "48z 起動効果2つの選択（クシャトリヤ）",
    board: () => ({
      me: base({ reserve: 6, field: { spirits: [{ cardId: "SD54-009", cores: 4 }, { cardId: "SD06-001", cores: 2 }], nexuses: [] } }),
      opp: base({ field: { spirits: [{ cardId: "SD06-001", cores: 2 }], nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
    }),
    run: async (c) => {
      await press(c.A, "アタックステップ", 500)
      await clickSel(c.A, '#my-spirits .card[data-card-id="SD06-001"]', 600)
      await pressOpt(c.A, "アタックする", 800)
      await press(c.B, "パス", 800)
      if (isMobile(c)) {
        await clickSel(c.A, '#my-spirits .card[data-card-id="SD54-009"]', 600)
        ;(await find(c.A, "起動", "#card-dock-buttons button")).click()
        await sleep(500)
      } else {
        await waitSel(c.A, '#my-spirits .card[data-card-id="SD54-009"] .activate-badge')
        c.A.querySelector('#my-spirits .card[data-card-id="SD54-009"] .activate-badge').click()
        await sleep(500)
      }
      const btns = [...c.A.querySelectorAll("#choice-options button.ability-choice")].filter(vis)
      const texts = btns.map((b) => b.textContent.replace(/\s+/g, " ").trim())
      if (btns.length !== 2) throw new Error(`起動効果の選択肢が2つではない: ${btns.length} ${texts.join(" / ")}`)
      if (texts[0] === texts[1]) throw new Error(`選択肢の文言が同じ: ${texts[0]}`)
      if (!texts.some((t) => t.includes("お互いのアタックステップ") && t.includes("BP4000"))) throw new Error(`コア1個側の文言が出ていない: ${texts.join(" / ")}`)
      if (!texts.some((t) => t.includes("自分のアタックステップ") && t.includes("BP12000"))) throw new Error(`コア3個側の文言が出ていない: ${texts.join(" / ")}`)
      c.notes.push(`選択肢2つを文言で区別 OK: ${texts.join(" / ")}`)
      // やめるで閉じられることを確かめてから、撮影用に開き直す
      await press(c.A, "やめる", 400)
      if (isMobile(c)) {
        await clickSel(c.A, '#my-spirits .card[data-card-id="SD54-009"]', 600)
        ;(await find(c.A, "起動", "#card-dock-buttons button")).click()
        await sleep(500)
      } else {
        c.A.querySelector('#my-spirits .card[data-card-id="SD54-009"] .activate-badge').click()
        await sleep(500)
      }
    },
  },
  { id: "pickMany7", name: "49a カードから選ぶ欄：候補9枚（横送り）", turn: "opp", phase: "attack", board: () => trashPickBoard(["BS43-011", "SD41-004", "BS03-021", "SD41-002", "BS03-019", "BS09-X36", "BS02-X06", "BS41-018", "SD41-006", GRIP]), run: trashPickRun },
  { id: "pickSame3", name: "49b カードから選ぶ欄：同じカード3枚", turn: "opp", phase: "attack", board: () => trashPickBoard(["SD41-004", "SD41-004", "SD41-004", "BS03-021"]), run: trashPickRun },
  {
    id: "pickLongPicked", name: "49c2 カードから選ぶ欄：効果文が長いカードを押したとき", turn: "opp", phase: "attack",
    board: () => sceneOf("pickLongText").board(),
    run: async (c) => {
      await sceneOf("pickLongText").run(c)
      const box = () => c.A.querySelector("#choice-options .card-pick-effect")
      const own = box().textContent
      await clickSel(c.A, '#choice-options .card-pick-card[data-pick-key="0"]', 300)
      if (box().textContent === own) throw new Error("押したカードの効果文に替わらない")
      await clickSel(c.A, "#choice-options .card-pick-src", 300)
      if (box().textContent !== own) throw new Error("上の行を押しても、今の効果の全文に戻らない")
      await clickSel(c.A, '#choice-options .card-pick-card[data-pick-key="1"]', 300)
    },
  },
  { id: "pickLongText", name: "49c カードから選ぶ欄：効果文が長いカード", turn: "opp", phase: "attack", board: () => trashPickBoard(["SD41-X01", "BS41-023", "BS43-RVX03"]), run: trashPickRun },
  {
    id: "pickNoDecline", name: "49d カードから選ぶ欄：断れない（順番。同じカード2枚）",
    board: () => ({ me: base({ reserve: 6, hand: ["BS06-107", GRIP], deck: [GRIP, GRIP, "BS17-010", "BS17-019", GRIP, GRIP], field: { spirits: spirits(3), nexuses: [] } }), opp: base() }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS06-107"]')
      await press(c.A, "メイン効果を使う")
      await pressOpt(c.A, "決定")
      await waitSel(c.A, "#choice-options .card-pick-card")
      if (c.A.querySelector("#choice-options [data-skip-choice]")) throw new Error("断れない選択に断るボタンが出ている")
    },
  },
  // オープンしたカードから手札に加えた直後の、オープンの欄・通知・演出の重なり（2027-01-02 ユーザー指摘）
  ...[["Self", "me"], ["Opp", "opp"]].map(([who, turn]) => ({
    id: `openTake${who}`, name: `49g オープンした札を手札に加える間に一番重なった瞬間（${who === "Self" ? "自分" : "相手"}が使ったとき）`, turn, motion: true,
    board: () => {
      const user = base({ reserve: 8, hand: ["CB10-005"], deck: ["CB10-034", "SD37-012", GRIP, GRIP, GRIP], field: { spirits: spirits(2, 0, 1), nexuses: [] } })
      return turn === "me" ? { me: user, opp: base({ field: { spirits: spirits(2), nexuses: [] } }) } : { me: base({ field: { spirits: spirits(2), nexuses: [] } }), opp: user }
    },
    run: async (c) => {
      const best = watchOverlap(c.A, ["#reveal-panel", ".pc-vfx-effect-plate", ".pc-vfx-reveal-stage", ".pc-vfx-draw-pop", "#effect-notice-stack .notice-card", ".event-banner", "#toast", ".card-pick", "#card-pick-watch"])
      const U = turn === "me" ? c.A : c.B
      await clickSel(U, '#hand .card[data-card-id="CB10-005"]', 500)
      await pressOpt(U, "召喚する", 900)
      for (let i = 0; i < 7 && ![...U.querySelectorAll("#choice-options .card-pick-card")].some(vis); i++) { const b = [...U.querySelectorAll("#choice-options button, #action-buttons button")].find((e) => vis(e) && /発動する|次へ|確定|^はい|^召喚$/.test((e.textContent || "").trim())); if (b) b.click(); await sleep(700) }
      for (let i = 0; i < 4; i++) { if (![...U.querySelectorAll("#choice-options .card-pick-card")].some(vis)) break; const last = i > 0; const k = [...U.querySelectorAll("#choice-options .card-pick-card:not(.is-off)")].find(vis); if (!k) break; k.click(); await sleep(150); U.querySelector("#choice-options [data-pick-confirm]:not(:disabled)")?.click(); if (!last) await sleep(900) }
      await sleep(3500)
      best.stop()
    },
  })),
  {
    id: "pickWatchOpen", name: "49e 相手がオープンしたカードを選んでいるところ（見ているだけの人）", turn: "opp",
    board: () => ({ me: base(), opp: base({ reserve: 3, hand: [LAMP], deck: [NEXUS, GRIP, GRIP, GRIP], field: { spirits: spirits(2, 0, 3), nexuses: [] } }) }),
    run: async (c) => {
      await clickSel(c.B, `#hand .card[data-card-id="${LAMP}"]`)
      await press(c.B, "メイン効果を使う"); await pressOpt(c.B, "決定")
      await waitSel(c.A, "#card-pick-watch .card-pick-card")
    },
  },
  {
    id: "pickWatchKouutsusemi", name: "49f 相手が【煌空蝉】を選んでいるところ（見ているだけの人）",
    board: () => ({
      me: base({ reserve: 8, hand: ["BS01-146"], field: { spirits: [{ cardId: "SD06-001", cores: 1 }], nexuses: [] } }),
      opp: base({ reserve: 6, hand: ["SD06-001"], field: { spirits: [{ cardId: "BS43-X03", cores: 3, kourinOrigins: ["BS01-023", "BS01-038"] }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#hand .card[data-card-id="BS01-146"]')
      await press(c.A, "使う")
      await pressOpt(c.A, "決定"); await pressOpt(c.A, "この支払いで確定"); await sleep(500)
      c.A.querySelector("#opp-spirits .card.targetable")?.click()
      await waitSel(c.A, "#card-pick-watch .card-pick-card")
    },
  },
  // CB01 u03（FC1-1）：『煌臨時』手札の複数グループから各最大1枚を選んで見せる画面
  {
    id: "cb01RevealHandGroups",
    name: "46a CB01-040 ウルトラマンオーブ エメリウムスラッガー（手札グループ公開選択）",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        soulCore: "reserve",
        hand: ["CB01-040", "BS40-009", "BS40-009", "CB01-045", "CB01-004"],
        field: {
          spirits: [
            { cardId: "CB01-033", cores: 2 },
            { cardId: "CB01-004", cores: 1 },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        reserve: 4,
        field: { spirits: [{ cardId: "CB01-007", cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card", 2000)
      await waitSel(c.A, '#hand .card[data-card-id="CB01-040"].usable', 2500)
      if (isMobile(c)) {
        await clickSel(c.A, '#hand .card[data-card-id="CB01-040"]')
        await press(c.A, "煌臨")
      } else {
        await clickSel(c.A, '#hand .card[data-card-id="CB01-040"]')
      }
      await waitSel(c.A, '#my-spirits .card[data-card-id="CB01-033"].targetable', 2500)
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB01-033"].targetable', 2500)
      await waitSel(c.A, '#hand .card[data-card-id="BS40-009"].targetable', 2500)
      await clickSel(c.A, '#hand .card[data-card-id="BS40-009"].targetable', 2000)
      await sleep(300)
      const selected = c.A.querySelectorAll("#hand .card.choice-selected").length
      const targetables = c.A.querySelectorAll("#hand .card.targetable").length
      if (selected !== 1) throw new Error(`セブン1枚が選択中のはず（実際: ${selected}）`)
      if (targetables !== 2) throw new Error(`選択中セブン1枚＋未選択ゼロ1枚の計2枚が押せるはず（実際: ${targetables}）`)
      c.notes.push(`FC1-1 手札グループ公開選択 OK（選択中:${selected} / 押せる候補:${targetables}）`)
    },
  },
  // CB01-X04：個体ごとのデッキ横のコアの数（札は毒刃・煌臨元と同じ置き場所）
  {
    id: "selfDeckSideCores",
    name: "48a CB01-X04 初代ウルトラマン（デッキの横のコアの残り）",
    turn: "me",
    phase: "main",
    board: () => {
      const row = [
        { cardId: "CB01-X04", cores: 1, deckSideCores: 3 },
        { cardId: "CB01-X04", cores: 3, deckSideCores: 1, isRested: true },
        { cardId: FILL[0], cores: 2 },
      ]
      return { me: base({ field: { spirits: row, nexuses: [] } }), opp: base({ field: { spirits: row, nexuses: [] } }) }
    },
    run: async (c) => {
      for (const side of ["my", "opp"]) {
        await waitSel(c.A, `#${side}-spirits .card[data-card-id="CB01-X04"] .state-badge`)
        const texts = [...c.A.querySelectorAll(`#${side}-spirits .card[data-card-id="CB01-X04"] .state-badge`)].map((b) => b.textContent)
        if (texts.join() !== "デッキ横3,デッキ横1") throw new Error(`${side}：デッキ横のコアの札が想定外: ${texts.join()}`)
      }
      c.notes.push("デッキ横のコアの札 OK（自分・相手とも3個と1個）")
    },
  },
  // CB02 u01（FC2-1a）：【進化】確認→手札の成熟期を選ぶ画面（【超進化】と同じ既存手札選択 UI）
  {
    id: "cb02Shinka",
    name: "50a 【進化】CB02-001 アグモン（手札の成熟期を選ぶ画面）",
    turn: "me",
    phase: "main",
    board: () => ({
      me: base({
        reserve: 4,
        hand: ["CB02-003", "CB02-004", GRIP],
        field: { spirits: [{ cardId: "CB02-001", cores: 3 }], nexuses: [] },
      }),
      opp: base({
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await press(c.A, "アタックステップへ")
      await find(c.A, "発動する", "#choice-options button", 3000)
      ;(await find(c.A, "発動する", "#choice-options button")).click()
      await waitSel(c.A, '#hand .card[data-card-id="CB02-003"].targetable', 3000)
      const targetables = c.A.querySelectorAll("#hand .card.targetable").length
      if (targetables !== 2) throw new Error(`赤の成熟期2枚が対象になるはず（実際: ${targetables}枚）`)
      c.notes.push(`【進化】手札選択 OK（候補${targetables}枚）`)
    },
  },
  // #2358：【超進化】で召喚するスピリットに置くコアを選ぶ画面（戻るスピリットのコアも出どころにできる）
  {
    id: "cb02ChoshinkaCore",
    name: "50b 【超進化】CB02-003 バードラモン（召喚するスピリットに置くコアを選ぶ画面）",
    turn: "me",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        hand: ["CB02-007", GRIP],
        field: { spirits: [{ cardId: "CB02-003", cores: 1 }], nexuses: [] },
      }),
      opp: base({
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB02-003"]')
      ;(await find(c.A, "発動する", "#choice-options button", 3000)).click()
      await waitSel(c.A, ".pay-sheet", 3000)
      const sheet = () => c.A.querySelector(".pay-sheet")?.innerText ?? ""
      if (!sheet().includes("置くコア")) throw new Error(`置くコアの画面が出ていない: ${sheet()}`)
      const before = sheet()
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB02-003"]')
      if (sheet() === before) throw new Error(`場のバードラモンを押しても出どころが変わらない: ${before}`)
      await clickSel(c.A, '.pay-sheet button[data-ps="submit"]')
      await waitSel(c.A, '#my-spirits .card[data-card-id="CB02-007"]', 3000)
      c.notes.push("【超進化】置くコア画面 OK（出どころを変えて召喚まで進む）")
    },
  },
  // 戻すグラウモンのコアを、場を押さずに欄の中の＋で置ける（スマホでは広げた欄が自分の場を隠す）
  {
    id: "cb07ChoshinkaCore",
    name: "50c 【超進化】CB07-004 グラウモン（戻すスピリットのコアを欄の中の＋で全部置く）",
    turn: "me",
    phase: "attack",
    board: () => ({
      me: base({ reserve: 1, hand: ["CB07-007", GRIP], field: { spirits: [{ cardId: "CB07-004", cores: 4 }], nexuses: [] } }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB07-004"]')
      await sleep(500)
      for (let i = 0; i < 6 && !c.A.querySelector(".pay-sheet"); i++) {
        const btns = [...c.A.querySelectorAll("#choice-options button")]
        ;(btns.find((x) => x.textContent.includes("超進化")) ?? btns.find((x) => x.textContent.includes("発動する")) ?? btns[0])?.click()
        await sleep(700)
      }
      for (let i = 0; i < 4; i++) await clickSel(c.A, '.pay-sheet button[data-ps="fld+"]', 300)
      const text = c.A.querySelector(".pay-sheet")?.innerText ?? ""
      if (!text.includes("置くコア 5")) throw new Error(`リザーブ1個＋グラウモン4個を置けない: ${text}`)
      if (text.includes("消滅")) throw new Error(`手札に戻るのに消滅と出ている: ${text}`)
      c.notes.push("【超進化】グラウモンのコアを欄の中で5個まで置ける OK")
    },
  },
  // CB02 u04（FC2-5b）：CB02-X06 エンジェウーモン（ライフのコアを離れる天霊へ配分して残す選択画面）
  {
    id: "cb02AngeLifeDistribute",
    name: "51a 【天霊残し】CB02-X06 エンジェウーモン（ライフからコアを置く選択画面）",
    turn: "opp",
    phase: "main",
    board: () => ({
      me: base({
        life: 5,
        reserve: 4,
        field: {
          spirits: [
            { cardId: "CB02-X06", cores: 1 },
            { cardId: "CB02-041", cores: 1 },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        reserve: 8,
        hand: ["CB02-X06", GRIP],
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="CB02-X06"]')
      await press(c.B, "召喚")
      await pressOpt(c.B, "召喚")
      await waitSel(c.A, "#my-spirits .card.targetable", 4000)
      const targetables = c.A.querySelectorAll("#my-spirits .card.targetable").length
      if (targetables !== 2) throw new Error(`天霊2体が対象になるはず（実際: ${targetables}体）`)
      await find(c.A, "置かない", "button", 3000)
      c.notes.push(`【天霊残し】ライフ配分選択 OK（候補${targetables}体）`)
    },
  },
  // CB02・CB03 u04（FC2-1c）：CB03-CP01 ズバモン（合体スピリットの【超進化】に追従合体する確認画面）
  {
    id: "cb03ZubamonFollow",
    name: "51b 【超進化追従合体】CB03-CP01 ズバモン（合体確認画面）",
    turn: "me",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        hand: ["CB02-057", GRIP],
        field: {
          spirits: [{ cardId: "CB02-056", cores: 2, braves: ["CB03-CP01"] }],
          nexuses: [],
        },
      }),
      opp: base({
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.A, "#my-spirits .card.clickable", 2000)
      ;(await find(c.A, "発動する", "#choice-options button", 3000)).click()
      await press(c.A, "召喚")
      await find(c.A, "合体させる", "#choice-options button", 3000)
      await find(c.A, "合体させない", "#choice-options button", 3000)
      c.notes.push("【超進化追従合体】合体確認画面 OK（合体させる / 合体させない）")
    },
  },
  // BSC31 u06（F31-1）：場のスピリットから始める手札との入れ替え。相手アタックのフラッシュで起動し、手札候補2枚を選ぶ画面
  {
    id: "bsc31SwapWithHand",
    name: "52b BSC31-036 ローリア・シープス（場から手札と入れ替える手札選択）",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        hand: ["BSC28-040", "BSC28-041", GRIP],
        field: {
          spirits: [{ cardId: "BSC31-036", cores: 2 }],
          nexuses: [],
        },
      }),
      opp: base({
        field: {
          spirits: [{ cardId: FILL[1], cores: 2 }],
          nexuses: [],
        },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, `#my-spirits .card[data-card-id="${FILL[1]}"].clickable`, 1500)
      await sleep(400)
      if (isMobile(c)) {
        await clickSel(c.A, '#my-spirits .card[data-card-id="BSC31-036"]', 600)
        ;(await find(c.A, "起動", "#card-dock-buttons button")).click()
      } else {
        await clickSel(c.A, '#my-spirits .card[data-card-id="BSC31-036"] .activate-badge', 300)
      }
      await waitSel(c.A, "#hand .card.targetable", 3000)
      const targetables = c.A.querySelectorAll("#hand .card.targetable").length
      if (targetables !== 2) throw new Error(`衣装のローリア2枚が対象になるはず（実際: ${targetables}枚）`)
      c.notes.push(`場から手札と入れ替え OK（手札候補${targetables}枚）`)
    },
  },
  // BSC31 u05（F31-9）：コスト3以下アタックの手札破棄選択（attackDiscardPick）
  {
    id: "bsc31AttackDiscard",
    name: "52a BSC31-052 美しきダイビングスポット（アタック時手札破棄選択）",
    turn: "me",
    phase: "attack",
    board: () => ({
      me: base({
        hand: [GRIP, "SD06-001", "BS17-010"],
        field: { spirits: [{ cardId: "BS01-002", cores: 1 }], nexuses: [] },
      }),
      opp: base({
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [{ cardId: "BSC31-052", cores: 0 }] },
      }),
    }),
    run: async (c) => {
      c.A.defaultView.confirm = () => true
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS01-002"]', 1200)
      await waitSel(c.A, "#hand .card.targetable", 3000)
      const targetables = c.A.querySelectorAll("#hand .card.targetable").length
      if (targetables !== 3) throw new Error(`破棄候補3枚が押せるはず（実際: ${targetables}枚）`)
      c.notes.push(`アタック時手札破棄選択 OK（候補${targetables}枚）`)
    },
  },
  // CB04-055：伏せたバーストを、条件を無視してアタック宣言の直後に発動する確認
  {
    id: "burstImmediate", name: "55a アタックしたとき、伏せたバーストをただちに発動 CB04-055 仮面ライダークローズチャージ", phase: "attack",
    board: () => ({
      me: base({ reserve: 6, burst: "CB04-055", field: { spirits: [{ cardId: "CB04-011", cores: 1 }], nexuses: [] } }),
      opp: base({ field: { spirits: spirits(3, 0, 1), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="CB04-011"].clickable', 800)
      const go = await find(c.A, "発動する", "#choice-options button", 4000)
      if ((c.B.body.textContent || "").includes("クローズチャージ")) throw new Error("相手の画面に伏せたカードの名前が出ている")
      go.click()
      // 召喚のコアを置く欄（スマホ・PC ともに「召喚」で決める）
      ;(await find(c.A, "召喚", "button", 8000)).click()
      await waitSel(c.A, '#my-spirits .card[data-card-id="CB04-055"]', 8000)
      // 破壊の演出が終わるまで待つ
      for (let t = 0; t < 6000 && c.A.querySelector("#opp-spirits .card"); t += 200) await sleep(200)
      if (c.A.querySelector("#opp-spirits .card")) throw new Error("コスト6以下3体が破壊されていない")
      c.notes.push("アタック宣言の直後に確認が出て、3体破壊・召喚まで進む OK")
    },
  },
  // CB04-070：合体スピリットと一緒に離れるブレイヴを「残す／手元に置く／残さない」から選ぶ
  {
    id: "braveToTegamoto", name: "55b 離れるブレイヴを手元に置く CB04-070 デンライナー", phase: "attack",
    board: () => ({
      me: base({ reserve: 4, field: { spirits: [{ cardId: "BS05-024", cores: 1, braves: ["CB04-063"] }], nexuses: [{ cardId: "CB04-070", cores: 1 }] } }),
      opp: base({ field: { spirits: [{ cardId: "BS36-019", cores: 1 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, "#my-spirits .card.clickable", 1200)
      for (let i = 0; i < 12; i++) {
        if ([...c.A.querySelectorAll("#choice-options button")].some((b) => vis(b) && b.textContent.includes("手元に置く"))) break
        const blocker = c.B.querySelector("#my-spirits .card.clickable, #my-spirits .card.targetable")
        if (blocker) { blocker.click(); await sleep(600) }
        if (await pressOpt(c.B, "ブロック", 300)) continue
        if (await pressOpt(c.A, "パス", 300)) continue
        await pressOpt(c.B, "パス", 300)
      }
      const go = await find(c.A, "手元に置く", "#choice-options button", 4000)
      await find(c.A, "残す", "#choice-options button")
      await find(c.A, "残さない", "button")
      if (isMobile(c) && go.getBoundingClientRect().height < 44) throw new Error("「手元に置く」が44px未満")
      go.click()
      await sleep(1000)
      if (c.A.querySelector('#my-spirits .card[data-card-id="CB04-063"]')) throw new Error("ブレイヴがフィールドに残っている")
      if ([...c.A.querySelectorAll("#choice-options button")].some(vis)) throw new Error("「手元に置く」の後に別の欄が開いた")
      c.notes.push("残す・手元に置く・残さない の3つから選べて、手元に置くとそのまま進む OK")
    },
  },
  // CB04-071：ドローするかわりに2枚を見て1枚を手札に加える
  {
    id: "drawPeekTake", name: "55c ドローのかわりに2枚を見て1枚加える CB04-071 時の分岐点", turn: "opp", phase: "main",
    board: () => ({
      me: base({ hand: [GRIP], deck: ["BS05-024", "BS36-019", GRIP, GRIP], field: { spirits: spirits(1), nexuses: [{ cardId: "CB04-071", cores: 0 }] } }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      await press(c.B, "ターン終了", 600)
      ;(await find(c.A, "発動する", "#choice-options button", 8000)).click()
      await waitSel(c.A, "#choice-options .card-pick-card", 4000)
      if (c.B.querySelector('[data-card-id="BS05-024"], [data-card-id="BS36-019"]')) throw new Error("相手の画面に見ているカードが出ている")
      for (let i = 0; i < 2; i++) {
        await clickSel(c.A, "#choice-options .card-pick-card", 300)
        await clickSel(c.A, "#choice-options [data-pick-confirm]", 800)
      }
      for (let t = 0; t < 8000 && !c.A.querySelector('#hand .card[data-card-id="BS05-024"]'); t += 200) await sleep(200)
      if (!c.A.querySelector('#hand .card[data-card-id="BS05-024"]')) throw new Error("選んだカードが手札に加わっていない")
      c.notes.push("1枚を手札に、残り1枚をデッキの下へ置くところまで進む OK")
    },
  },
  // 創界神ネクサス（docs/design/GRANDWALKER.md §7）
  {
    id: "gwMixed", name: "60a 創界神ネクサス1枚＋ネクサス2枚（自分・相手とも）",
    board: () => {
      const side = () => ({ spirits: spirits(2), nexuses: [{ cardId: NEXUS, cores: 1 }, { cardId: "BS07-065", cores: 0 }], grandwalkers: [{ cardId: "BS44-X07", cores: 3 }] })
      return { me: base({ reserve: 4, field: side() }), opp: base({ field: side() }) }
    },
    run: async () => {},
  },
  {
    id: "gwThree", name: "60b 創界神ネクサス3枚（コア 0・4・10）",
    board: () => ({
      me: base({ reserve: 4, field: { spirits: spirits(3), nexuses: [], grandwalkers: [{ cardId: "BS44-X07", cores: 0 }, { cardId: "BS44-X08", cores: 4 }, { cardId: "BS44-XX02", cores: 10 }] } }),
      opp: base({ field: { spirits: spirits(2), nexuses: [], grandwalkers: [{ cardId: "BS44-X09", cores: 5 }] } }),
    }),
    run: async () => {},
  },
  {
    id: "gwSkillTwo", name: "60c 【神技】が2つある創界神ネクサス（オシリス・コア4個）", phase: "attack",
    board: () => ({
      me: base({ field: { spirits: spirits(1, 0, 1), nexuses: [], grandwalkers: [{ cardId: "BS44-X08", cores: 4 }] } }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 3 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, "#my-spirits .card.clickable", 1200)
      await press(c.B, "パス")
      const card = '#my-nexuses .card[data-card-id="BS44-X08"]'
      if (isMobile(c)) await clickSel(c.A, card, 600)
      const buttons = [...c.A.querySelectorAll(isMobile(c) ? "#card-dock-buttons button" : `${card} button`)].filter((b) => vis(b) && b.textContent.includes("神技"))
      if (buttons.length !== 2) throw new Error(`【神技】のボタンが2つでない: ${buttons.map((b) => b.textContent.trim()).join("｜")}`)
      c.notes.push(`ボタン：${buttons.map((b) => b.textContent.trim()).join("｜")}`)
    },
  },
  {
    id: "flipVanish", name: "60c1 「裏返す」効果で、コアが足りず消滅するネクサスを知らせる（放浪の創界神ロロ）",
    board: () => ({
      me: base({ reserve: 3, field: { spirits: spirits(1), nexuses: [{ cardId: "BS52-060", cores: 0 }, { cardId: "BS52-065", cores: 1 }], grandwalkers: [{ cardId: "SD55-X01", cores: 5 }] } }), opp: base(),
    }),
    run: async (c) => {
      await sleep(1200)
      const card = '#my-nexuses .card[data-card-id="SD55-X01"]'
      if (isMobile(c)) await clickSel(c.A, card, 600)
      const b = [...c.A.querySelectorAll(isMobile(c) ? "#card-dock-buttons button" : `${card} button`)].find((x) => vis(x) && x.textContent.includes("神技"))
      if (!b) throw new Error("【神技】のボタンが無い")
      b.click()
      await sleep(700)
      await pressOpt(c.A, "決定")
      await sleep(400)
      if (!c.A.body.textContent.includes("裏返すと消滅します")) throw new Error("消滅の注意が出ていない")
    },
  },
  {
    id: "gwSkillUse", name: "60c2 【神技：2】を使ってコアを取り除く（オシリス）", phase: "attack",
    board: () => sceneOf("gwSkillTwo").board(),
    run: async (c) => {
      await sceneOf("gwSkillTwo").run(c)
      const card = '#my-nexuses .card[data-card-id="BS44-X08"]'
      const two = [...c.A.querySelectorAll(isMobile(c) ? "#card-dock-buttons button" : `${card} button`)].find((b) => vis(b) && b.textContent.includes("神技：2"))
      two.click()
      await sleep(900)
      await pressOpt(c.A, "発動する", 700)
      const foe = "#opp-spirits .card.targetable"
      if (c.A.querySelector(foe)) await clickSel(c.A, foe, 900)
      await pressOpt(c.A, "決定", 900)
      await sleep(600)
      const text = c.A.querySelector(card)?.textContent || ""
      if (!/2/.test(text)) throw new Error(`コアが2個に減っていない: ${text}`)
      c.notes.push("神技：2 → 相手のコアを取り除くまで進む OK")
    },
  },
  {
    id: "gwDomainUse", name: "60c3 【神域】のボタンで相手のライフを減らす（松田 啓人・コア5個）", phase: "attack",
    board: () => ({
      me: base({ field: { spirits: [{ cardId: "CB07-X01", cores: 1 }], nexuses: [], grandwalkers: [{ cardId: "CB07-CP01", cores: 5 }] } }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 3 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, "#my-spirits .card.clickable", 1200)
      if (c.A.querySelector("#choice-options button")) await pressOpt(c.A, "発動しない", 700)
      await press(c.B, "パス")
      const card = '#my-nexuses .card[data-card-id="CB07-CP01"]'
      if (isMobile(c)) await clickSel(c.A, card, 600)
      const btn = [...c.A.querySelectorAll(isMobile(c) ? "#card-dock-buttons button" : `${card} button`)].find((b) => vis(b) && b.textContent.trim() === "神域")
      if (!btn) throw new Error("【神域】のボタンが出ていない")
      c.notes.push("【神域】のボタンが出る OK")
    },
  },
  {
    // #2408：コアの数を選ぶ【神技：3/5】（創界神ゼウス）にもボタンが出て、文字は「神技」
    id: "gwZeusSkill", name: "60c4 【神技：3/5】のボタン（創界神ゼウス・コア8個）", phase: "attack",
    board: () => ({
      me: base({ field: { spirits: spirits(1, 0, 1), nexuses: [], grandwalkers: [{ cardId: "BS46-X09", cores: 8 }] } }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 3 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, "#my-spirits .card.clickable", 1200)
      await press(c.B, "パス")
      const card = '#my-nexuses .card[data-card-id="BS46-X09"]'
      if (isMobile(c)) await clickSel(c.A, card, 600)
      const btn = [...c.A.querySelectorAll(isMobile(c) ? "#card-dock-buttons button" : `${card} button`)].find((b) => vis(b) && b.textContent.trim() === "神技")
      if (!btn) throw new Error("【神技】のボタンが出ていない（「神域」と出ていたら誤表示）")
      btn.click()
      await sleep(900)
      await pressOpt(c.A, "発動する", 700)
      c.notes.push("【神技：3/5】のボタンが出て押せる OK")
    },
  },
  {
    id: "gwSkillShort", name: "60d コアが足りない【神技】（アポローン・コア1個）", phase: "attack",
    board: () => ({
      me: base({ field: { spirits: spirits(1, 0, 1), nexuses: [], grandwalkers: [{ cardId: "BS44-X07", cores: 1 }] } }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, "#my-spirits .card.clickable", 1200)
      await press(c.B, "パス")
      const card = '#my-nexuses .card[data-card-id="BS44-X07"]'
      if (isMobile(c)) await clickSel(c.A, card, 600)
      const b = [...c.A.querySelectorAll(isMobile(c) ? "#card-dock-buttons button" : `${card} button`)].find((x) => vis(x) && x.textContent.includes("神技"))
      if (!b || !b.disabled || !b.textContent.includes("あと")) throw new Error(`足りない【神技】が、押せない形で出ていない: ${b?.textContent}`)
    },
  },
  {
    id: "gwOracle", name: "60e 《神託》でコアが増えた直後",
    board: () => ({
      me: base({ reserve: 8, hand: ["BS43-002", GRIP], field: { spirits: spirits(1), nexuses: [], grandwalkers: [{ cardId: "BS44-XX02", cores: 2 }] } }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      const hand = [...c.A.querySelectorAll("#hand .card")].find((x) => x.dataset.cardId === "BS43-002")
      if (!hand) throw new Error("召喚するカードが手札に無い")
      hand.click(); await sleep(500)
      if (isMobile(c)) await pressOpt(c.A, "召喚", 500)
      for (let i = 0; i < 4 && !c.A.querySelector('#my-spirits .card[data-card-id="BS43-002"]'); i++) if (!(await pressOpt(c.A, "召喚", 500))) await pressOpt(c.A, "決定", 500)
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS43-002"]', 4000)
      if (!/3/.test(c.A.querySelector('#my-nexuses .card[data-card-id="BS44-XX02"]')?.textContent || "")) throw new Error("《神託》でコアが増えていない")
    },
  },
  {
    id: "gwOracleAsk", name: "60f 《神託》を毎回聞く設定で召喚したとき",
    board: () => sceneOf("gwOracle").board(),
    run: async (c) => {
      const mode = c.A.querySelector("#btn-oracle-mode")
      if (!mode || mode.classList.contains("hidden")) throw new Error("「神託：自動」のボタンが出ていない")
      mode.click(); await sleep(400)
      if (!mode.textContent.includes("毎回聞く")) throw new Error(`切り替わっていない: ${mode.textContent}`)
      try {
        const hand = [...c.A.querySelectorAll("#hand .card")].find((x) => x.dataset.cardId === "BS43-002")
        hand.click(); await sleep(500)
        if (isMobile(c)) await pressOpt(c.A, "召喚", 500)
        for (let i = 0; i < 4 && !c.A.querySelector('#my-spirits .card[data-card-id="BS43-002"]'); i++) if (!(await pressOpt(c.A, "召喚", 500))) await pressOpt(c.A, "決定", 500)
        await find(c.A, "置く", "#choice-options button", 4000)
        await find(c.A, "置かない", "button")
      } finally {
        mode.click() // 次の場面に設定を残さない
      }
    },
  },
  {
    id: "gwDeploy", name: "60g 配置して、デッキの上から3枚を置くか聞かれているところ",
    board: () => ({
      me: base({ reserve: 6, hand: ["BS44-X07", GRIP], field: { spirits: spirits(1), nexuses: [] } }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      const hand = [...c.A.querySelectorAll("#hand .card")].find((x) => x.dataset.cardId === "BS44-X07")
      hand.click(); await sleep(500)
      for (let i = 0; i < 4 && !c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X07"]'); i++) if (!(await pressOpt(c.A, "配置", 600))) await pressOpt(c.A, "決定", 500)
      await find(c.A, "置く", "#choice-options button", 4000)
      await find(c.A, "置かない", "button")
    },
  },
  {
    id: "gwCoreLocked", name: "60h 創界神ネクサスを押したとき（コアは動かせない）",
    board: () => sceneOf("gwMixed").board(),
    run: async (c) => {
      await clickSel(c.A, '#my-nexuses .card[data-card-id="BS44-X07"]', 500)
      const said = (c.A.querySelector("#card-dock")?.textContent || "") + (c.A.querySelector("#toast")?.textContent || "")
      if (!said.includes("コア")) throw new Error("コアを動かせない理由が出ていない")
      // リザーブにコアがあっても、創界神だけは「コアを置く・戻す」が出ない。普通のネクサスには出る
      const coreButtons = (id) => {
        const card = c.A.querySelector(`#my-nexuses .card[data-card-id="${id}"]`)
        // スマホは、押したカードのボタンが下の欄に写される
        if (isMobile(c)) return [...c.A.querySelectorAll("#card-dock-buttons button")].map((b) => b.textContent.trim()).filter((t) => /コア|[＋+−-]/.test(t))
        return [...c.A.querySelectorAll(`[data-core][data-instance-id="${card.dataset.instanceId}"]`)].map((b) => b.dataset.core)
      }
      if (coreButtons("BS44-X07").length > 0) throw new Error(`創界神にコアを動かすボタンが出ている: ${coreButtons("BS44-X07").join("｜")}`)
      if (isMobile(c)) await clickSel(c.A, `#my-nexuses .card[data-card-id="${NEXUS}"]`, 500)
      if (coreButtons(NEXUS).length === 0) throw new Error("普通のネクサスに、コアを動かすボタンが出ていない（この確認が効いていない）")
      if (isMobile(c)) await clickSel(c.A, '#my-nexuses .card[data-card-id="BS44-X07"]', 500)
    },
  },
  {
    id: "gwCoreSpread", name: "61a 創界神2つから合わせてコアを使う（アポロヴルム【界放：2】）", phase: "attack",
    board: () => ({
      me: base({
        reserve: 2,
        field: {
          spirits: [{ cardId: "BS44-X01", cores: 3 }],
          nexuses: [],
          grandwalkers: [{ cardId: "BS44-X07", cores: 2 }, { cardId: "BS44-XX02", cores: 2 }],
        },
      }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS44-X01"].clickable', 1000)
      for (let i = 0; i < 8 && !c.A.querySelector("#choice-options .core-spread"); i++) {
        if (await pressOpt(c.A, "界放", 600)) continue
        if (await pressOpt(c.A, "創界神ネクサス", 600)) continue
        if (await pressOpt(c.A, "発動する", 600)) continue
        const firstOpt = [...c.A.querySelectorAll("#choice-options button")].find((b) => vis(b))
        if (firstOpt) { firstOpt.click(); await sleep(600); continue }
        await sleep(300)
      }
      await waitSel(c.A, "#choice-options .core-spread", 4000)
      const title = c.A.querySelector("#choice-options .core-spread .pay-stage-title")?.textContent ?? ""
      if (!title.includes("太陽神星龍アポロヴルムに置く")) throw new Error(`行き先表示が想定外: ${title}`)
      const targets = [...c.A.querySelectorAll("#my-nexuses .card.targetable")]
      if (targets.length < 2) throw new Error(`創界神2つが選択候補になっていない: ${targets.length}件`)
    },
  },
  {
    id: "gwPlacePick", name: "61b 置き先の創界神を選ぶ（大地の蛇サ・タ召喚時）",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["BS44-068", GRIP],
        field: {
          spirits: spirits(1),
          nexuses: [],
          grandwalkers: [{ cardId: "BS44-X08", cores: 1 }, { cardId: "BS44-X08", cores: 2 }],
        },
      }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      const hand = [...c.A.querySelectorAll("#hand .card")].find((x) => x.dataset.cardId === "BS44-068")
      if (!hand) throw new Error("召喚するカードが手札に無い")
      hand.click(); await sleep(500)
      if (isMobile(c)) await pressOpt(c.A, "召喚", 500)
      for (let i = 0; i < 5 && c.A.querySelectorAll("#my-nexuses .card.targetable").length < 2; i++) {
        if (!(await pressOpt(c.A, "スピリット状態で召喚", 500))) {
          if (!(await pressOpt(c.A, "召喚", 500))) await pressOpt(c.A, "決定", 500)
        }
      }
      await waitSel(c.A, "#my-nexuses .card.targetable", 4000)
      const targets = [...c.A.querySelectorAll("#my-nexuses .card.targetable")]
      if (targets.length < 2) throw new Error(`置き先の創界神2つが選択候補になっていない: ${targets.length}件`)
    },
  },
  {
    id: "gwOppTake", name: "61c 相手の創界神のコアをボイドに置く（ペンタン皇帝召喚時）",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["BS44-054", GRIP],
        field: { spirits: spirits(1), nexuses: [] },
      }),
      opp: base({
        field: {
          spirits: spirits(1),
          nexuses: [],
          grandwalkers: [{ cardId: "BS44-X07", cores: 2 }, { cardId: "BS44-X09", cores: 3 }],
        },
      }),
    }),
    run: async (c) => {
      const hand = [...c.A.querySelectorAll("#hand .card")].find((x) => x.dataset.cardId === "BS44-054")
      if (!hand) throw new Error("召喚するカードが手札に無い")
      hand.click(); await sleep(500)
      if (isMobile(c)) await pressOpt(c.A, "召喚", 500)
      for (let i = 0; i < 4 && !c.A.querySelector('#my-spirits .card[data-card-id="BS44-054"]'); i++) {
        if (!(await pressOpt(c.A, "召喚", 500))) await pressOpt(c.A, "決定", 500)
      }
      await find(c.A, "発動する", "#choice-options button", 4000)
      await pressOpt(c.A, "発動する", 600)
      await waitSel(c.A, "#opp-nexuses .card.targetable", 4000)
      const targets = [...c.A.querySelectorAll("#opp-nexuses .card.targetable")]
      if (targets.length < 2) throw new Error(`相手の創界神2つが選択候補になっていない: ${targets.length}件`)
    },
  },
  {
    id: "gwOracleTrashHand", name: "61d 《神託》で置かれたスネークビジョンを手札に加えるか選ぶ",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["BS44-X08", GRIP],
        deck: ["BS44-088", "BS44-068", "BS44-068", "BS01-001", "BS01-001"],
        field: { spirits: spirits(1), nexuses: [] },
      }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      const hand = [...c.A.querySelectorAll("#hand .card")].find((x) => x.dataset.cardId === "BS44-X08")
      if (!hand) throw new Error("配置する創界神が手札に無い")
      hand.click(); await sleep(500)
      if (isMobile(c)) await pressOpt(c.A, "配置", 500)
      for (let i = 0; i < 4 && !c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X08"]'); i++) {
        if (!(await pressOpt(c.A, "配置", 500))) await pressOpt(c.A, "決定", 500)
      }
      await find(c.A, "置く", "#choice-options button", 4000)
      await pressOpt(c.A, "置く", 600)
      await find(c.A, "手札に加える", "#choice-options button", 4000)
    },
  },
  {
    id: "effectPayFixed", name: "62a 1コスト支払って召喚する（コマンド・コリー召喚時）",
    board: () => ({
      me: base({
        reserve: 7,
        hand: ["BS44-038", GRIP],
        deck: ["BS44-038", GRIP, GRIP, GRIP, GRIP],
        field: { spirits: spirits(1), nexuses: [] },
      }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      const hand = [...c.A.querySelectorAll("#hand .card")].find((x) => x.dataset.cardId === "BS44-038")
      if (!hand) throw new Error("コマンド・コリーが手札に無い")
      hand.click(); await sleep(500)
      if (isMobile(c)) await pressOpt(c.A, "召喚", 500)
      for (let i = 0; i < 4 && !c.A.querySelector('#my-spirits .card[data-card-id="BS44-038"]'); i++) {
        if (!(await pressOpt(c.A, "召喚", 500))) await pressOpt(c.A, "決定", 500)
      }
      await find(c.A, "発動する", "#choice-options button", 4000)
      await pressOpt(c.A, "発動する", 600)
      // 1コスト支払って召喚する支払い画面が出たら、最後まで進める
      await waitSel(c.A, "#choice-options .pay-sheet", 4000)
      const sheetText = c.A.querySelector("#choice-options .pay-sheet")?.textContent ?? ""
      if (!sheetText.includes("1")) throw new Error(`1コスト支払いの表示が見えない: ${sheetText}`)
      const clickBtn = (re, sel = "#choice-options button") => {
        const b = [...c.A.querySelectorAll(sel)].find((e) => vis(e) && !e.disabled && re.test(e.textContent || ""))
        if (!b) return false
        b.click()
        return true
      }
      for (let i = 0; i < 12 && c.A.querySelectorAll('#my-spirits .card[data-card-id="BS44-038"]').length < 2; i++) {
        if (clickBtn(/^(次へ|召喚$|召喚する|この支払いで確定|決定)/, "#choice-options .pay-sheet button")) { await sleep(500); continue }
        if (clickBtn(/^(次へ|召喚$|召喚する|この支払いで確定|決定)/)) { await sleep(500); continue }
        await sleep(300)
      }
      // 2体目の召喚時は断り、残りのカードをデッキの下に戻すまで進める
      for (let i = 0; i < 10 && [...c.A.querySelectorAll("#choice-options button")].some(vis); i++) {
        if (clickBtn(/発動しない/)) { await sleep(500); continue }
        if (clickBtn(/デッキの下/)) { await sleep(500); continue }
        if (clickBtn(/決定/)) { await sleep(500); continue }
        if (await acceptChoice(c.A)) continue
        await sleep(300)
      }
      const summoned = c.A.querySelectorAll('#my-spirits .card[data-card-id="BS44-038"]').length
      if (summoned < 2) throw new Error(`1コスト支払って召喚したコマンド・コリーが場に揃っていない: ${summoned}体`)
    },
  },
  // 【ゼロカウンター】：相手の無償召喚に割り込んで提示し、破壊して1コストで手札に戻る（BS44-085）
  {
    id: "zeroCounterUseReturn", name: "63a 【ゼロカウンター】提示→破壊→1コストで手札に戻る BS44-085", turn: "opp",
    board: () => ({
      me: base({ reserve: 3, hand: ["BS44-085", "BS44-RV009"], field: { spirits: spirits(1), nexuses: [] } }),
      opp: base({ reserve: 4, trashCores: 4, hand: ["BS02-096", GRIP], field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS02-096"]')
      await press(c.B, "メイン効果を使う")
      for (let i = 0; i < 6 && ![...c.B.querySelectorAll("#choice-options .card-pick-card")].some((e) => vis(e) && (e.textContent || "").includes("グリプ・ハンズ")); i++) {
        if (!(await acceptChoice(c.B))) await sleep(400)
      }
      // 候補が1枚だけだと自動で召喚まで進み、ゼロカウンターの確認が先に出る
      if ([...c.B.querySelectorAll("#choice-options .card-pick-card")].some((e) => vis(e) && (e.textContent || "").includes("グリプ・ハンズ"))) await pickCard(c.B, "グリプ・ハンズ")
      for (let i = 0; i < 6 && ![...c.A.querySelectorAll("#choice-options button")].some((e) => vis(e) && (e.textContent || "").includes("シャーマニックドロー")); i++) {
        if (!(await acceptChoice(c.B))) await sleep(400)
      }
      await find(c.A, "シャーマニックドロー", "#choice-options button", 4000)
      if ((c.B.body.textContent || "").includes("シャーマニックドロー") || c.B.querySelector('[data-card-id="BS44-085"]')) throw new Error("提示前に相手画面へゼロカウンターが漏れている")
      await pickCard(c.A, "シャーマニックドロー")
      // もう1枚（ソーンプリズン）は一緒に提示しない
      await press(c.A, "これで確定する", 800)
      for (let i = 0; i < 14; i++) {
        const grip = c.A.querySelector(`#opp-spirits .card[data-card-id="${GRIP}"]`)
        const back = c.A.querySelector('#hand .card[data-card-id="BS44-085"]')
        const choices = [...c.A.querySelectorAll("#choice-options button")].some(vis)
        if (!grip && back && !choices) break
        if (grip && grip.classList.contains("targetable")) { grip.click(); await sleep(700); continue }
        if (await paySpreadFromReserve(c.A)) continue
        if (await acceptChoice(c.A)) continue
        await sleep(400)
      }
      if (c.A.querySelector(`#opp-spirits .card[data-card-id="${GRIP}"]`)) throw new Error("無償召喚されたグリプ・ハンズが破壊されていない")
      if (!c.A.querySelector('#hand .card[data-card-id="BS44-085"]')) throw new Error("シャーマニックドローが手札に戻っていない")
      if ([...c.A.querySelectorAll("#choice-options button")].some(vis)) throw new Error("選択待ちが残っている")
    },
  },
  // 【ゼロカウンター】ステップ終了型：メインステップを終えて2コストで手札に戻る（BS44-RV009）
  {
    id: "zeroCounterStepEnd", name: "63b 【ゼロカウンター】ステップ終了→2コストで手札に戻る BS44-RV009", turn: "opp",
    board: () => ({
      me: base({ reserve: 3, hand: ["BS44-RV009"], field: { spirits: spirits(1), nexuses: [] } }),
      opp: base({ reserve: 4, trashCores: 4, hand: ["BS02-096", GRIP], field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS02-096"]')
      await press(c.B, "メイン効果を使う")
      for (let i = 0; i < 6 && ![...c.B.querySelectorAll("#choice-options .card-pick-card")].some((e) => vis(e) && (e.textContent || "").includes("グリプ・ハンズ")); i++) {
        if (!(await acceptChoice(c.B))) await sleep(400)
      }
      // 候補が1枚だけだと自動で召喚まで進み、ゼロカウンターの確認が先に出る
      if ([...c.B.querySelectorAll("#choice-options .card-pick-card")].some((e) => vis(e) && (e.textContent || "").includes("グリプ・ハンズ"))) await pickCard(c.B, "グリプ・ハンズ")
      for (let i = 0; i < 6 && ![...c.A.querySelectorAll("#choice-options button")].some((e) => vis(e) && (e.textContent || "").includes("ソーンプリズン")); i++) {
        if (!(await acceptChoice(c.B))) await sleep(400)
      }
      await find(c.A, "ソーンプリズン", "#choice-options button", 4000)
      await pickCard(c.A, "ソーンプリズン")
      for (let i = 0; i < 14; i++) {
        const back = c.A.querySelector('#hand .card[data-card-id="BS44-RV009"]')
        const choices = [...c.A.querySelectorAll("#choice-options button")].some(vis)
        if (back && !choices) break
        if (await paySpreadFromReserve(c.A)) continue
        if (await acceptChoice(c.A)) continue
        await sleep(400)
      }
      if (!c.A.querySelector(`#opp-spirits .card[data-card-id="${GRIP}"]`)) throw new Error("召喚されたグリプ・ハンズが場に残っていない")
      if (!c.A.querySelector('#hand .card[data-card-id="BS44-RV009"]')) throw new Error("ソーンプリズンが手札に戻っていない")
      if ([...c.A.querySelectorAll("#choice-options button")].some(vis)) throw new Error("選択待ちが残っている")
    },
  },
  // BSC33-052-1（F47-43）：【オンステージ】で召喚するカードを選ぶ前に
  // 「コストを支払わずに」を「1コスト支払って」に変更するか聞かれ、変更して召喚まで進む
  {
    id: "keywordPayRewriteOnstage", name: "64a 支払い書き換え：オンステージの変更確認→1コストで召喚 BSC33-052", phase: "attack",
    board: () => ({
      me: base({
        reserve: 5,
        hand: ["BSC33-010"],
        field: { spirits: [{ cardId: "BSC33-010", cores: 1 }], nexuses: [{ cardId: "BSC33-052", cores: 0 }] },
      }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      if (isMobile(c)) {
        await clickSel(c.A, '#my-spirits .card[data-card-id="BSC33-010"]', 600)
        ;(await find(c.A, "起動", "#card-dock-buttons button")).click()
      } else await clickSel(c.A, '#my-spirits .card[data-card-id="BSC33-010"] .activate-badge', 800)
      // 召喚するカードの選択より先に、変更の確認が出る
      await find(c.A, "1コスト支払って召喚する", "#choice-options button", 4000)
      await find(c.A, "コストを支払わずに召喚する", "#choice-options button")
      if ([...c.A.querySelectorAll("#choice-options .card-pick-card")].some(vis)) throw new Error("変更の確認より先に召喚するカードの選択が出ている")
      await press(c.A, "1コスト支払って召喚する", 800)
      // 候補が1枚だけだと自動で選ばれて支払い画面に進む。候補選択が出たら手札を押す
      if ([...c.A.querySelectorAll('#hand .card.targetable[data-card-id="BSC33-010"]')].some(vis)) {
        await clickSel(c.A, '#hand .card.targetable[data-card-id="BSC33-010"]', 800)
      }
      for (let i = 0; i < 14; i++) {
        const summoned = c.A.querySelector('#my-spirits .card[data-card-id="BSC33-010"]')
        const choices = [...c.A.querySelectorAll("#choice-options button")].some(vis)
        if (summoned && !choices) break
        if (await pressOpt(c.A, "召喚", 800)) continue
        if (await paySpreadFromReserve(c.A)) continue
        if (await acceptChoice(c.A)) continue
        await sleep(400)
      }
      if (!c.A.querySelector('#my-spirits .card[data-card-id="BSC33-010"]')) throw new Error("変更して召喚したオージェリア・ディーンが場にいない")
      if ([...c.A.querySelectorAll("#choice-options button")].some(vis)) throw new Error("選択待ちが残っている")
      c.notes.push("選ぶ前に変更確認→変更して1コストで召喚まで完走 OK")
    },
  },
  // CB04-057：合体時アタック時に手札/トラッシュの「仮面ライダーネガ電王 ネガフォーム」を選んで入れ替える
  {
    id: "negatarosSwap", name: "56a 合体時アタック時に手札/トラッシュから入れ替えを選ぶ CB04-057 ネガタロス", phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        hand: ["CB04-024"],
        trashCards: ["CB04-024"],
        field: { spirits: [{ cardId: "SD42-006", cores: 2, braves: ["CB04-057"] }], nexuses: [] },
      }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, '#my-spirits .card[data-card-id="SD42-006"].clickable', 800)
      ;(await find(c.A, "発動する", "#choice-options button", 4000)).click()
      await find(c.A, "手札", "#choice-options .card-pick-card", 4000)
      await find(c.A, "入れ替えない", "button")
      await pickCard(c.A, "トラッシュ")
      await waitSel(c.A, '#my-spirits .card[data-card-id="CB04-024"]', 6000)
      if (c.A.querySelector('#my-spirits .card[data-card-id="SD42-006"]')) throw new Error("元のスピリットが場に残っている")
      c.notes.push("手札・トラッシュの両方から選べて、入れ替え完了まで進む OK")
    },
  },
  // 《神託》（召喚から）・【界放】・《煌臨》（手札から）・見えない段の創界神の演出を途中で止めて点検する（docs/design/VFX_GRANDWALKER_KOURIN.md §4）
  // URL に &freeze=<ミリ秒> を付けると途中静止の時刻を切り替えられる
  {
    id: "vfxOracle", name: "57a 《神託》（召喚から）演出の途中", phase: "main",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["BS44-006"],
        field: { spirits: spirits(2), nexuses: [], grandwalkers: [{ cardId: "BS44-X07", cores: 0 }] },
      }),
      opp: base(),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 200
      c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await play(c, "BS44-006", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet", 4000)
      await fillPay(c.A)
      await sleep(120)
      c.A.querySelector('#choice-options .pay-sheet [data-ps="submit"]')?.click()
      await sleep(400)
      const oracleBtn = [...c.A.querySelectorAll("#choice-options button")].find((b) => vis(b) && (b.textContent || "").includes("神託"))
      if (oracleBtn) oracleBtn.click()
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-coreflow-orb.is-core", 6000)
      const layer = c.A.getElementById("pc-vfx-layer")
      const br = layer.getBoundingClientRect()
      const spEl = c.A.querySelector('#my-spirits .card[data-card-id="BS44-006"]')
      const gwEl = c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X07"]')
      const sr = spEl.getBoundingClientRect()
      const gr = gwEl.getBoundingClientRect()
      const coreOrb = c.A.querySelector("#pc-vfx-layer .pc-vfx-coreflow-orb.is-core")
      const coreImg = coreOrb?.querySelector("img.pc-vfx-coreflow-core-img")
      const sparks = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-coreflow-orb.is-spark")
      const effectTags = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-effect-tag")
      const effectPlates = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-effect-plate")
      const expectedPx = isMobile(c) ? 20 : 26
      const coreW = Math.round(parseFloat(c.A.defaultView.getComputedStyle(coreOrb).width))
      if (!coreImg || !coreImg.getAttribute("src")?.includes("/imgs/ui/core.png")) throw new Error("主役の粒にコア画像がない")
      if (coreW !== expectedPx) throw new Error(`コア画像の大きさが想定外: ${coreW}px (期待 ${expectedPx}px)`)
      if (sparks.length > 2) throw new Error(`小さい粒が2つを超えている: ${sparks.length}`)
      if (effectTags.length > 0 || effectPlates.length > 0) throw new Error(`《神託》に効果札が出ている: tag=${effectTags.length} plate=${effectPlates.length}`)
      const dSx = Math.abs(Number(coreOrb.dataset.sx) - Math.round(sr.left - br.left + sr.width / 2))
      const dSy = Math.abs(Number(coreOrb.dataset.sy) - Math.round(sr.top - br.top + sr.height / 2))
      const dEx = Math.abs(Number(coreOrb.dataset.ex) - Math.round(gr.left - br.left + gr.width / 2))
      const dEy = Math.abs(Number(coreOrb.dataset.ey) - Math.round(gr.top - br.top + gr.height / 2))
      const deferred = c.A.getElementById("game").classList.contains("vfx-choice-defer")
      const tracker = c.A.getElementById("pc-vfx-chain-tracker")
      if (dSx > 2 || dSy > 2 || dEx > 2 || dEy > 2) throw new Error(`粒の座標ずれ: start=(${dSx},${dSy}) end=(${dEx},${dEy})`)
      if (deferred || tracker) throw new Error(`神託が操作・キューをブロックしている: defer=${deferred}`)
      c.notes.push(`コア=${coreW}px+小粒${sparks.length}個 / 中心ずれ=(${dSx},${dSy})→(${dEx},${dEy})px / 効果札なし / 非ブロック OK`)
    },
  },
  {
    id: "vfxKaihou", name: "57b 【界放】演出の途中", phase: "attack",
    board: () => ({
      me: base({
        reserve: 4,
        hand: [GRIP],
        field: { spirits: [{ cardId: "BS44-X01", cores: 3 }], nexuses: [], grandwalkers: [{ cardId: "BS44-X07", cores: 3 }] },
      }),
      opp: base({ field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 260
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS44-X01"].clickable', 1000)
      c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      for (let i = 0; i < 12; i++) {
        if (c.A.querySelector("#pc-vfx-layer .pc-vfx-coreflow-orb.is-core")) break
        const btns = [...c.A.querySelectorAll("#choice-options button")].filter(vis)
        if (btns.length === 0) {
          await sleep(300)
          continue
        }
        const kaihouBtn = btns.find((b) => (b.textContent || "").includes("創界神ネクサス"))
        if (kaihouBtn) {
          kaihouBtn.click()
          await sleep(500)
          break
        }
        const pickBtn = btns.find((b) => (b.textContent || "").includes("界放")) ?? btns[0]
        pickBtn.click()
        await sleep(500)
      }
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-coreflow-orb.is-core", 6000)
      const layer = c.A.getElementById("pc-vfx-layer")
      const br = layer.getBoundingClientRect()
      const gwEl = c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X07"]')
      const spEl = c.A.querySelector('#my-spirits .card[data-card-id="BS44-X01"]')
      const gr = gwEl.getBoundingClientRect()
      const sr = spEl.getBoundingClientRect()
      const coreOrbs = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-coreflow-orb.is-core")
      const coreOrb = coreOrbs[0]
      const sparks = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-coreflow-orb.is-spark")
      const expectedPx = isMobile(c) ? 20 : 26
      const coreW = Math.round(parseFloat(c.A.defaultView.getComputedStyle(coreOrb).width))
      if (coreW !== expectedPx) throw new Error(`コア画像の大きさが想定外: ${coreW}px (期待 ${expectedPx}px)`)
      if (sparks.length > 2) throw new Error(`小さい粒が2つを超えている: ${sparks.length}`)
      const dSx = Math.abs(Number(coreOrb.dataset.sx) - Math.round(gr.left - br.left + gr.width / 2))
      const dSy = Math.abs(Number(coreOrb.dataset.sy) - Math.round(gr.top - br.top + gr.height / 2))
      const dEx = Math.abs(Number(coreOrb.dataset.ex) - Math.round(sr.left - br.left + sr.width / 2))
      const dEy = Math.abs(Number(coreOrb.dataset.ey) - Math.round(sr.top - br.top + sr.height / 2))
      if (dSx > 2 || dSy > 2 || dEx > 2 || dEy > 2) throw new Error(`粒の座標ずれ: start=(${dSx},${dSy}) end=(${dEx},${dEy})`)
      c.notes.push(`コア=${coreOrbs.length}個(${coreW}px)+小粒${sparks.length}個 / 創界神→スピリット中心ずれ=(${dSx},${dSy})→(${dEx},${dEy})px OK`)
    },
  },
  {
    id: "vfxKourin", name: "57c 《煌臨》（手札から）演出の途中", turn: "opp", phase: "attack", expectNoStateVfx: true, // &freeze=50/560/650/1250 で各段階を静止撮影する
    board: () => ({
      me: base({
        reserve: 4,
        soulCore: "reserve",
        hand: ["BS39-XX01", GRIP],
        field: {
          spirits: [
            { cardId: "BS39-RV003", cores: 3 },
            { cardId: FILL[0], cores: 2 },
          ],
          nexuses: [],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 1250
      await clickSel(c.B, "#my-spirits .card")
      await waitSel(c.A, '#hand .card[data-card-id="BS39-XX01"].usable')
      if (isMobile(c)) {
        await clickSel(c.A, '#hand .card[data-card-id="BS39-XX01"]')
        await press(c.A, "煌臨")
      } else {
        await clickSel(c.A, '#hand .card[data-card-id="BS39-XX01"]')
      }
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS39-RV003"].targetable')
      c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS39-RV003"].targetable')
      if (freezeMs < 600) {
        await waitSel(c.A, "#pc-vfx-layer .pc-vfx-kourin-slide", 6000)
        const onto = c.A.querySelector("#pc-vfx-layer .pc-vfx-kourin-onto")
        if (!onto || onto.dataset.ontoCardId !== "BS39-RV003") throw new Error(`滑り込み中に重ねられる前の絵が出ていない: ${onto?.dataset.ontoCardId ?? "none"}`)
        c.notes.push(`freeze=${freezeMs}ms / 滑り込み中・前の絵(${onto.dataset.ontoCardId})表示 OK`)
        return
      }
      if (freezeMs < 1100) {
        await waitSel(c.A, "#pc-vfx-layer .pc-vfx-kourin-burst", 6000)
        const slides = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-kourin-slide").length
        const ontos = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-kourin-onto").length
        if (slides > 0 || ontos > 0) throw new Error(`600ms以降も滑り込み/前の絵が残っている: slide=${slides} onto=${ontos}`)
        c.notes.push(`freeze=${freezeMs}ms / 煌臨後の絵＋広がる光(slide=0, onto=0) OK`)
        return
      }
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-kourin-plate", 6000)
      const plate = c.A.querySelector("#pc-vfx-layer .pc-vfx-kourin-plate")
      const slides = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-kourin-slide")
      const ontos = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-kourin-onto")
      if (slides.length > 0 || ontos.length > 0) throw new Error(`重なったあとに滑り込み絵/前の絵が残っている: slide=${slides.length} onto=${ontos.length}`)
      const pr = plate.getBoundingClientRect()
      const hitSelectors = ["#choice-options", "#targeting-info", "#controls", "#action-bar"]
      const overlaps = []
      for (const sel of hitSelectors) {
        const el = c.A.querySelector(sel)
        if (!el || !vis(el)) continue
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) continue
        if (pr.left < r.right && pr.right > r.left && pr.top < r.bottom && pr.bottom > r.top) overlaps.push(sel)
      }
      if (overlaps.length > 0) throw new Error(`《煌臨》の札が操作UIに重なっている: ${overlaps.join(", ")}`)
      c.notes.push(`freeze=${freezeMs}ms / 札=${Math.round(pr.top)}..${Math.round(pr.bottom)}px / 二重絵なし(slide=0,onto=0) / 重なりなし OK`)
    },
  },
  {
    id: "vfxOracleHidden", name: "57d 《神託》創界神が見えない段にあるとき（粒を出さず縁だけ光らせる）", phase: "main",
    board: () => ({
      me: base({
        reserve: 6,
        hand: ["BS44-006"],
        field: {
          spirits: spirits(2),
          nexuses: Array.from({ length: 14 }, () => ({ cardId: NEXUS, cores: 0 })),
          grandwalkers: [{ cardId: "BS44-X07", cores: 0 }],
        },
      }),
      opp: base(),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 200
      c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await play(c, "BS44-006", "召喚")
      await waitSel(c.A, "#choice-options .pay-sheet", 4000)
      await fillPay(c.A)
      await sleep(120)
      c.A.querySelector('#choice-options .pay-sheet [data-ps="submit"]')?.click()
      await sleep(400)
      const oracleBtn = [...c.A.querySelectorAll("#choice-options button")].find((b) => vis(b) && (b.textContent || "").includes("神託"))
      if (oracleBtn) oracleBtn.click()
      await sleep(500)
      const gwEl = c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X07"]')
      const orbs = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-coreflow-orb")
      const hasRim = gwEl?.classList.contains("vfx-coreflow-rim") ?? false
      if (orbs.length > 0) throw new Error(`見えない段の創界神へ粒が出ている: ${orbs.length}個`)
      if (!hasRim) throw new Error("見えない段の創界神に縁の光(vfx-coreflow-rim)が付いていない")
      c.notes.push("見えない段：粒=0個 / 縁の光(vfx-coreflow-rim)=ON OK")
    },
  },
  {
    id: "vfxRebirthSpirit", name: "57e 《転醒》スピリット→スピリット演出の途中", phase: "attack", expectNoStateVfx: true, // &freeze=180/350/500/950
    board: () => ({
      me: base({
        count: 0, reserve: 4,
        field: {
          spirits: [
            { cardId: "BS01-X01", cores: 3 },
            { cardId: "BS53-004", cores: 2 },
          ],
          nexuses: [],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 500
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS01-X01"]')
      await reachRebirth(c.A)
      if (qFreeze !== "play") c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await confirmRebirth(c.A)
      if (qFreeze === "play") { await watchFlip(c, c.A); return }
      if (freezeMs < 700) {
        await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-card", 6000)
        const hidden = c.A.querySelector('#my-spirits .card[data-card-id="BS53-004_B"].vfx-rebirth-hidden')
        if (!hidden) throw new Error("回転中に本物のカードが隠れていない(vfx-rebirth-hidden)")
        c.notes.push(`freeze=${freezeMs}ms / スピリット→スピリット半回転中・本物隠し OK`)
        return
      }
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-plate", 6000)
      const plate = c.A.querySelector("#pc-vfx-layer .pc-vfx-rebirth-plate")
      const move = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-rebirth-move").length
      if (move > 0) throw new Error(`700ms以降も回転オーバーレイが残っている: ${move}`)
      c.notes.push(`freeze=${freezeMs}ms / 札「${(plate.textContent || "").trim()}」表示 OK`)
    },
  },
  {
    id: "vfxRebirthToNexus", name: "57f 《転醒》スピリット→創界神ネクサス（段を移る）演出の途中", phase: "attack", expectNoStateVfx: true, // &freeze=200/420/860/1300
    board: () => ({
      me: base({
        count: 0, reserve: 4,
        field: {
          spirits: [{ cardId: FILL[0], cores: 2 }, { cardId: "BS53-TCP01", cores: 3 }, { cardId: FILL[1], cores: 2 }],
          nexuses: [{ cardId: NEXUS, cores: 0 }, { cardId: "BS01-098", cores: 0 }], grandwalkers: [{ cardId: "BS46-CP01", cores: 1 }],
        },
      }),
      opp: base({ hand: [GRIP], field: { spirits: [], nexuses: [] } }),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 350
      // アタックしてライフを減らすと《転醒》できる
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS53-TCP01"]', 900)
      for (let i = 0; i < 12 && !c.A.querySelector("#choice-options .card-pick.is-rebirth"); i++) {
        if (await pressOpt(c.B, "ライフで受ける", 500)) continue
        await pressOpt(c.B, "パス", 300)
        await pressOpt(c.A, "パス", 300)
      }
      await reachRebirth(c.A)
      if (qFreeze !== "play") c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await confirmRebirth(c.A)
      if (qFreeze === "play") { await watchFlip(c, c.A); return }
      if (freezeMs < 1020) {
        await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-move", 6000)
        c.notes.push(`freeze=${freezeMs}ms / スピリット→ネクサス段移動＋半回転 OK`)
        return
      }
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-plate", 6000)
      c.notes.push(`freeze=${freezeMs}ms / 段移動後の札表示 OK`)
    },
  },
  {
    id: "vfxRebirthToSpirit", name: "57g 《転醒》ネクサス→スピリット段移動演出の途中", phase: "attack", expectNoStateVfx: true, // &freeze=200/420/860/1300
    board: () => ({
      me: base({
        count: 0, reserve: 3, soulCore: "reserve",
        field: {
          spirits: [{ cardId: "SD55-TX01", cores: 1 }],
          nexuses: [{ cardId: NEXUS, cores: 0 }, { cardId: "SD57-006", cores: 0 }, { cardId: "BS01-098", cores: 0 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 350
      await clickSel(c.A, '#my-spirits .card[data-card-id="SD55-TX01"]')
      await reachRebirth(c.A)
      if (qFreeze !== "play") c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await confirmRebirth(c.A)
      if (qFreeze === "play") { await watchFlip(c, c.A); return }
      if (freezeMs < 1020) {
        await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-move", 6000)
        c.notes.push(`freeze=${freezeMs}ms / ネクサス→スピリット段移動＋半回転 OK`)
        return
      }
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-plate", 6000)
      c.notes.push(`freeze=${freezeMs}ms / 段移動後の札表示 OK`)
    },
  },
  {
    id: "vfxRebirthRokuten", name: "57h 《六天転醒》6色の光演出の途中", phase: "attack", expectNoStateVfx: true, // &freeze=520/700/950
    board: () => ({
      me: base({
        count: 0, reserve: 4,
        field: {
          spirits: [{ cardId: "SD57-TX01", cores: 2 }],
          nexuses: [],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 700
      await clickSel(c.A, '#my-spirits .card[data-card-id="SD57-TX01"]')
      await reachRebirth(c.A)
      if (qFreeze !== "play") c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await confirmRebirth(c.A)
      if (qFreeze === "play") { await watchFlip(c, c.A); return }
      if (freezeMs >= 350 && freezeMs < 850) {
        await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-burst", 6000)
        const bursts = c.A.querySelectorAll("#pc-vfx-layer .pc-vfx-rebirth-burst").length
        c.notes.push(`freeze=${freezeMs}ms / 六天転醒 6色波(${bursts}枚表示中) OK`)
        return
      }
      if (freezeMs >= 700) {
        await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-plate", 6000)
        const badge = c.A.querySelector("#pc-vfx-layer .pc-vfx-rebirth-badge")?.textContent || ""
        if (!badge.includes("六天転醒")) throw new Error(`六天転醒の札になっていない: ${badge}`)
        c.notes.push(`freeze=${freezeMs}ms / 札「${badge}」OK`)
        return
      }
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-card", 6000)
      c.notes.push(`freeze=${freezeMs}ms / 六天転醒 半回転中 OK`)
    },
  },
  {
    id: "vfxRebirthVanish", name: "57i 《転醒》コア不足で消滅する演出の途中", turn: "opp", phase: "attack", expectNoStateVfx: true, // &freeze=200/460
    board: () => ({
      // [ソウルコア]がゲームから除外されているので、置けずに裏返ってコア0で消滅する
      me: base({ count: 0, reserve: 3, soulCore: "removed", field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [{ cardId: "BS53-TX03", cores: 0 }] } }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 460
      await clickSel(c.B, "#my-spirits .card.clickable", 900)
      await reachRebirth(c.A)
      if (qFreeze !== "play") c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await confirmRebirth(c.A)
      if (qFreeze === "play") { await watchFlip(c, c.A); return }
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-card.is-vanish", 6000)
      const plate = c.A.querySelector("#pc-vfx-layer .pc-vfx-rebirth-plate")
      if (plate) throw new Error("消滅時に札が出てしまっている")
      c.notes.push(`freeze=${freezeMs}ms / コア不足消滅（色褪せ・札なし）OK`)
    },
  },
  {
    id: "vfxRebirthRested", name: "57j 《転醒》疲労（横向き）カードの演出の途中", phase: "attack", expectNoStateVfx: true, // &freeze=180/350/500/950
    board: () => ({
      me: base({
        count: 0, reserve: 4,
        field: {
          spirits: [{ cardId: "BS52-007", cores: 2 }],
          nexuses: [],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 260
      await clickSel(c.A, '#my-spirits .card[data-card-id="BS52-007"]')
      await reachRebirth(c.A)
      if (qFreeze !== "play") c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await confirmRebirth(c.A)
      if (qFreeze === "play") { await watchFlip(c, c.A); return }
      if (freezeMs < 700) {
        await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-orient", 6000)
        const tf = c.A.querySelector("#pc-vfx-layer .pc-vfx-rebirth-orient")?.style.transform || ""
        if (!tf) throw new Error("疲労カードの横向き回転が引き継がれていない")
        c.notes.push(`freeze=${freezeMs}ms / 疲労カード横向きのまま半回転(${tf}) OK`)
        return
      }
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-plate", 6000)
      c.notes.push(`freeze=${freezeMs}ms / 疲労カード転醒後の札表示 OK`)
    },
  },
  {
    id: "vfxRebirthOpp", name: "57k 《転醒》相手側で裏返る演出の途中", turn: "opp", phase: "attack", expectNoStateVfx: true, // &freeze=200/500/950
    board: () => ({
      me: base({ field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [] } }),
      opp: base({
        count: 0, reserve: 4,
        field: { spirits: [{ cardId: "BS52-007", cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      const qFreeze = new URLSearchParams(location.search).get("freeze")
      const freezeMs = qFreeze !== null && /^\d+$/.test(qFreeze) ? Number(qFreeze) : 500
      await clickSel(c.B, '#my-spirits .card[data-card-id="BS52-007"]')
      await reachRebirth(c.B)
      if (qFreeze !== "play") c.A.documentElement.dataset.vfxFreezeMs = String(freezeMs)
      await confirmRebirth(c.B)
      if (qFreeze === "play") { await watchFlip(c, c.A); return }
      if (freezeMs < 700) {
        await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-card", 6000)
        c.notes.push(`freeze=${freezeMs}ms / 相手側カードの半回転 OK`)
        return
      }
      await waitSel(c.A, "#pc-vfx-layer .pc-vfx-rebirth-plate", 6000)
      c.notes.push(`freeze=${freezeMs}ms / 相手側転醒の札表示 OK`)
    },
  },
  // トラッシュからの《煌臨》（SD45-CP01 ホウオウモン）。トラッシュを開いて「煌臨」を押し、場のスピリットを選んで完了する
  {
    id: "trashKourin",
    name: "54a SD45-CP01 トラッシュから《煌臨》して重ねる",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({
        reserve: 6,
        soulCore: "reserve",
        hand: [GRIP, FILL[0]],
        trashCards: ["SD45-CP01", "BS01-002"],
        field: {
          spirits: [
            { cardId: "SD45-005", cores: 3 },
            { cardId: FILL[0], cores: 2 },
          ],
          nexuses: [],
        },
      }),
      opp: base({
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, "#my-spirits .card.clickable")
      await waitSel(c.A, "#mat-trash-self.usable")
      await clickSel(c.A, "#mat-trash-self", 350)
      await waitSel(c.A, "#trash-content [data-trash-kourin]")
      await clickSel(c.A, "#trash-content [data-trash-kourin]", 350)
      await waitSel(c.A, '#my-spirits .card[data-card-id="SD45-005"].targetable')
      await clickSel(c.A, '#my-spirits .card[data-card-id="SD45-005"].targetable')
      await waitSel(c.A, '#my-spirits .card[data-card-id="SD45-CP01"] [data-kourin-origins]')
    },
  },
]

// スマホのコア増減表示（→4 / →12 / →1 / →0）が、DOM にあるだけでなく
// 親行ごと潰れず（高さ>0）、対象要素の矩形内に収まり、elementFromPoint で見えていることを確かめる
function assertCoreDeltaVisible(doc, hostEl, deltaEl, expectedText, label) {
  if (!hostEl) throw new Error(`${label}: 対象の要素が見つからない`)
  if (!deltaEl || deltaEl.textContent !== expectedText) throw new Error(`${label}: 増減表示が想定外（${deltaEl?.textContent ?? "なし"} / 期待:${expectedText}）`)
  const win = doc.defaultView
  const cs = win.getComputedStyle(deltaEl)
  if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) {
    throw new Error(`${label}: 増減表示が非表示（display=${cs.display}, visibility=${cs.visibility}, opacity=${cs.opacity}）`)
  }
  const hr = hostEl.getBoundingClientRect()
  const dr = deltaEl.getBoundingClientRect()
  const pr = deltaEl.parentElement.getBoundingClientRect()
  if (dr.width <= 0 || dr.height <= 0) throw new Error(`${label}: 増減表示の大きさが0（${Math.round(dr.width)}x${Math.round(dr.height)}）`)
  if (pr.width <= 0 || pr.height < dr.height - 1) throw new Error(`${label}: コアの行が潰れている（parent:${Math.round(pr.width)}x${Math.round(pr.height)}, delta:${Math.round(dr.width)}x${Math.round(dr.height)}）`)
  if (dr.left < hr.left - 1 || dr.right > hr.right + 1 || dr.top < hr.top - 1 || dr.bottom > hr.bottom + 1) {
    throw new Error(`${label}: 増減表示が枠からはみ出した（host:${Math.round(hr.left)}..${Math.round(hr.right)}/${Math.round(hr.top)}..${Math.round(hr.bottom)}, delta:${Math.round(dr.left)}..${Math.round(dr.right)}/${Math.round(dr.top)}..${Math.round(dr.bottom)}）`)
  }
  const hit = doc.elementFromPoint(dr.left + dr.width / 2, dr.top + dr.height / 2)
  // 上に重なるだけの板はクリックを通すので、親の要素が当たるのは可。枠の中の別の部品が当たったら隠れている
  if (!hit || (!deltaEl.contains(hit) && !hit.contains(deltaEl))) {
    throw new Error(`${label}: 増減表示が他要素に隠れている（hit=${hit?.id || hit?.className || "none"}）`)
  }
}

// 支払いの欄を、リザーブの＋と「次へ」だけで決定できるところまで進める
async function fillPay(d) {
  const q = (ps) => d.querySelector(`#choice-options .pay-sheet [data-ps="${ps}"]`)
  for (let i = 0; i < 20; i++) {
    if (q("submit") && !q("submit").disabled) return
    const b = q("next") && !q("next").disabled ? q("next") : q("res+")
    if (!b || b.disabled) return
    b.click(); await sleep(60)
  }
}

async function run1062Brave(c, prefix) {
  const b1 = snap1062(c.A)
  const rec1 = startLayoutRecorder(c.A)
  await play(c, BRAVE1, "召喚")
  ;(await find(c.A, "オードラン", "#choice-options button")).click()
  await waitSel(c.A, '#my-spirits .card[data-card-id="SD06-001"].has-brave', 4000)
  await sleep(800)
  const brEl = c.A.querySelector('#my-spirits .card.has-brave .brave-combined.has-brave-art')
  const zEl = c.A.querySelector('#my-spirits')
  if (brEl && zEl) {
    const br = brEl.getBoundingClientRect(), zr = zEl.getBoundingClientRect()
    const ovY = c.A.defaultView.getComputedStyle(zEl).overflowY
    c.notes.push(`${prefix}braveClip: top=${Math.round(br.top)} zoneTop=${Math.round(zr.top)} ovY=${ovY}`)
  }
  c.notes.push(fmt1062(`${prefix}e1:合体(無→有)`, b1, snap1062(c.A)))
  c.notes.push(rec1.stop(`${prefix}e1:合体(無→有)`))

  const b2 = snap1062(c.A)
  const rec2 = startLayoutRecorder(c.A)
  const detachBtn = c.A.querySelector('#my-spirits .card.has-brave button[data-detach]')
  if (!detachBtn) throw new Error("分離ボタンが見つからない")
  detachBtn.click()
  await sleep(300)
  const sub = [...c.A.querySelectorAll('#choice-options .pay-sheet button[data-btn-role="primary"]')].find((el) => vis(el) && !el.disabled)
  if (sub) { sub.click(); await sleep(200) }
  for (let t = 0; t < 4000 && c.A.querySelector('#my-spirits .card.has-brave'); t += 100) await sleep(100)
  await sleep(800)
  c.notes.push(fmt1062(`${prefix}e2:分離(有→無)`, b2, snap1062(c.A)))
  c.notes.push(rec2.stop(`${prefix}e2:分離(有→無)`))
}

function snap1062(doc) {
  const win = doc.defaultView
  const rd = (v) => Math.round(v * 10) / 10
  const card = (sel) => {
    const el = doc.querySelector(sel)
    if (!el) return { zoom: "-", top: null, left: null }
    const r = el.getBoundingClientRect()
    return { zoom: win.getComputedStyle(el).zoom || "1", top: rd(r.top), left: rd(r.left) }
  }
  const zone = (sel) => {
    const el = doc.querySelector(sel)
    if (!el) return { w: 0, h: 0, padT: "-", scroll: "-" }
    return {
      w: el.clientWidth, h: el.clientHeight,
      padT: win.getComputedStyle(el).paddingTop,
      scroll: el.dataset.pcScroll || el.dataset.rows || "-",
    }
  }
  const rectH = (sel) => {
    const el = doc.querySelector(sel)
    return el ? rd(el.getBoundingClientRect().height) : 0
  }
  return {
    my: card("#my-spirits > .card"),
    opp: card("#opp-spirits > .card"),
    myZ: zone("#my-spirits"),
    oppZ: zone("#opp-spirits"),
    handAreaH: rectH(".my-hand-area"),
    handH: rectH("#hand"),
  }
}
function fmt1062(label, b, a) {
  const rd = (v) => Math.round(v * 10) / 10
  const d = (x, y) => (x == null || y == null ? "-" : rd(y - x))
  return [
    `#1062[${label}]`,
    `mySp zoom:${b.my.zoom}→${a.my.zoom} top:${b.my.top}→${a.my.top}(Δ${d(b.my.top, a.my.top)})`,
    `oppSp zoom:${b.opp.zoom}→${a.opp.zoom} top:${b.opp.top}→${a.opp.top}(Δ${d(b.opp.top, a.opp.top)})`,
    `myZone:${b.myZ.w}x${b.myZ.h}→${a.myZ.w}x${a.myZ.h} padT:${b.myZ.padT}→${a.myZ.padT} sc:${b.myZ.scroll}→${a.myZ.scroll}`,
    `oppZone:${b.oppZ.w}x${b.oppZ.h}→${a.oppZ.w}x${a.oppZ.h} padT:${b.oppZ.padT}→${a.oppZ.padT} sc:${b.oppZ.scroll}→${a.oppZ.scroll}`,
    `handAreaH:${b.handAreaH}→${a.handAreaH} handH:${b.handH}→${a.handH}`,
  ].join(" | ")
}

// ---- 位置の揺れ記録器（毎フレーム getBoundingClientRect と zoom・スクロールバーを記録） ----
const LAYOUT_REGIONS = [
  ["#my-spirits", "自分の場"],
  ["#opp-spirits", "相手の場"],
  ["#my-nexuses", "自分ネクサス"],
  ["#opp-nexuses", "相手ネクサス"],
  ["#my-burst", "自分バースト"],
  ["#opp-burst", "相手バースト"],
  ["#hand", "手札"],
  ["#phase-bar", "ステップ表示"],
  ["#action-buttons-container", "操作ボタン欄"],
  ["#action-buttons", "操作ボタン群"],
]
function startLayoutRecorder(doc) {
  const win = doc.defaultView
  const de = doc.documentElement
  const t0 = win.performance.now()
  const frames = []
  const labels = new Map()
  const cardIndex = { mine: new Map(), opp: new Map() }
  let rafId = 0
  let stopped = false

  const zoomOf = (sel) => {
    const el = doc.querySelector(sel)
    if (!el) return "-"
    const cz = win.getComputedStyle(el).zoom || "1"
    const iz = el.style.zoom
    return iz && iz !== cz ? `${cz}(style:${iz})` : cz
  }
  const padTopOf = (sel) => {
    const el = doc.querySelector(sel)
    return el ? (win.getComputedStyle(el).paddingTop || "0px") : "-"
  }
  const capture = () => {
    const t = Math.round(win.performance.now() - t0)
    const idx = frames.length
    const rects = new Map()
    for (const [sel, name] of LAYOUT_REGIONS) {
      const el = doc.querySelector(sel)
      if (!el) continue
      const r = el.getBoundingClientRect()
      labels.set(sel, name)
      rects.set(sel, { x: r.left, y: r.top, w: r.width, h: r.height })
    }
    const cardZones = [
      ["#my-spirits > .card[data-instance-id]", "mine", "自分SP"],
      ["#opp-spirits > .card[data-instance-id]", "opp", "相手SP"],
      ["#my-nexuses .card[data-instance-id]", "mine", "自分NX"],
      ["#opp-nexuses .card[data-instance-id]", "opp", "相手NX"],
    ]
    for (const [sel, side, prefix] of cardZones) {
      for (const el of doc.querySelectorAll(sel)) {
        const iid = el.dataset.instanceId
        const cid = el.dataset.cardId || "?"
        const map = cardIndex[side]
        if (!map.has(iid)) map.set(iid, map.size)
        const key = `card:${side}:${iid}`
        if (!labels.has(key)) labels.set(key, `${prefix}[${map.get(iid)}:${cid}]`)
        const r = el.getBoundingClientRect()
        rects.set(key, { x: r.left, y: r.top, w: r.width, h: r.height })
      }
    }
    const cw = de.clientWidth
    const ch = de.clientHeight
    const iw = win.innerWidth
    const ih = win.innerHeight
    const sh = de.scrollHeight
    const sbY = sh > ch + 1
    const sbW = iw - cw
    const meta = {
      cw, ch, iw, ih, sh, sbY, sbW,
      mySp: zoomOf("#my-spirits > .card"),
      oppSp: zoomOf("#opp-spirits > .card"),
      hand: zoomOf("#hand > .card"),
      myNx: zoomOf("#my-nexuses > .nexus-slot, #my-nexuses > .card"),
      oppNx: zoomOf("#opp-nexuses > .nexus-slot, #opp-nexuses > .card"),
      myPadT: padTopOf("#my-spirits"),
      oppPadT: padTopOf("#opp-spirits"),
    }
    frames.push({ idx, t, rects, meta })
  }
  const loop = () => {
    if (stopped) return
    capture()
    rafId = win.requestAnimationFrame(loop)
  }
  capture()
  rafId = win.requestAnimationFrame(loop)

  const rd = (v) => Math.round(v * 10) / 10
  const fmtSigned = (v) => (v > 0 ? `+${v}` : String(v))
  const fmtDiff = (d) => {
    const parts = []
    if (Math.abs(d.dx) > 1) parts.push(`dx=${fmtSigned(rd(d.dx))}`)
    if (Math.abs(d.dy) > 1) parts.push(`dy=${fmtSigned(rd(d.dy))}`)
    if (Math.abs(d.dw) > 1) parts.push(`dw=${fmtSigned(rd(d.dw))}`)
    if (Math.abs(d.dh) > 1) parts.push(`dh=${fmtSigned(rd(d.dh))}`)
    return parts.length ? parts.join(" ") : "0"
  }
  const maxAbs = (d) => Math.max(Math.abs(d.dx), Math.abs(d.dy), Math.abs(d.dw), Math.abs(d.dh))

  return {
    stop(title) {
      stopped = true
      win.cancelAnimationFrame(rafId)
      capture()
      const first = frames[0]
      const last = frames[frames.length - 1]
      const lines = []
      const m0 = first.meta, m1 = last.meta
      const sbStr = (m) => `${m.sbY ? "有" : "無"}(幅${m.sbW}px,sh=${m.sh}/${m.ih})`
      lines.push(
        `[${title}] frames=${frames.length}(${last.t}ms) cw:${m0.cw}→${m1.cw} sbY:${sbStr(m0)}→${sbStr(m1)} ` +
        `zoom(mySp:${m0.mySp}→${m1.mySp} oppSp:${m0.oppSp}→${m1.oppSp} hand:${m0.hand}→${m1.hand} nx:${m0.myNx}→${m1.myNx}) ` +
        `padT(my:${m0.myPadT}→${m1.myPadT} opp:${m0.oppPadT}→${m1.oppPadT})`
      )
      // 途中で cw・sbY・sbW・zoom が変わったフレームがあれば記録
      const metaChanges = []
      for (let i = 1; i < frames.length; i++) {
        const p = frames[i - 1].meta, cur = frames[i].meta
        const diffs = []
        if (p.cw !== cur.cw) diffs.push(`cw:${p.cw}→${cur.cw}`)
        if (p.sbY !== cur.sbY || p.sbW !== cur.sbW) diffs.push(`sbY:${cur.sbY ? "有" : "無"}(${cur.sbW}px)`)
        if (p.mySp !== cur.mySp) diffs.push(`mySpZ:${p.mySp}→${cur.mySp}`)
        if (p.oppSp !== cur.oppSp) diffs.push(`oppSpZ:${p.oppSp}→${cur.oppSp}`)
        if (p.hand !== cur.hand) diffs.push(`handZ:${p.hand}→${cur.hand}`)
        if (p.myPadT !== cur.myPadT) diffs.push(`myPadT:${p.myPadT}→${cur.myPadT}`)
        if (p.oppPadT !== cur.oppPadT) diffs.push(`oppPadT:${p.oppPadT}→${cur.oppPadT}`)
        if (diffs.length) metaChanges.push(`@f${frames[i].idx}(${frames[i].t}ms):${diffs.join(",")}`)
      }
      if (metaChanges.length) lines.push(`  meta変化: ${metaChanges.join(" / ")}`)

      // 各要素の前後差と途中の最大ずれ（1px以下は出さない）
      let movedCount = 0
      for (const [key, label] of labels) {
        let baseFrame = null
        let endFrame = null
        for (const f of frames) {
          if (f.rects.has(key)) {
            if (!baseFrame) baseFrame = f
            endFrame = f
          }
        }
        if (!baseFrame || !endFrame) continue
        const b = baseFrame.rects.get(key)
        const e = endFrame.rects.get(key)
        const endDiff = { dx: e.x - b.x, dy: e.y - b.y, dw: e.w - b.w, dh: e.h - b.h }
        let peakDiff = { dx: 0, dy: 0, dw: 0, dh: 0 }
        let peakVal = 0
        let peakFrame = baseFrame
        for (const f of frames) {
          const r = f.rects.get(key)
          if (!r) continue
          const d = { dx: r.x - b.x, dy: r.y - b.y, dw: r.w - b.w, dh: r.h - b.h }
          const v = maxAbs(d)
          if (v > peakVal) { peakVal = v; peakDiff = d; peakFrame = f }
        }
        if (maxAbs(endDiff) <= 1 && peakVal <= 1) continue
        movedCount++
        const tag = baseFrame.idx > 0 ? `(f${baseFrame.idx}出現)` : ""
        const endTxt = fmtDiff(endDiff)
        const peakTxt = peakVal > 1 ? `${fmtDiff(peakDiff)} @f${peakFrame.idx}(${peakFrame.t}ms)` : "0"
        lines.push(`  ${label}${tag}: 前後[${endTxt}] 最大[${peakTxt}]`)
      }
      if (movedCount === 0) lines.push("  （1pxを超える位置・サイズ変化なし）")
      return lines.join("\n")
    },
  }
}

// ---- カードから選ぶ欄の点検（CARD_PICK.md §5 の不合格の条件） ----
const PICK_ROWS = { 見出し: ".card-pick-src-name", 案内: ".card-pick-ask", 横並び: ".card-pick-row", 効果文: ".card-pick-effect", ボタン: ".card-pick-foot" }
const pickPanel = (d) => d.querySelector("#choice-options:not(.hidden) .card-pick") || d.querySelector("#card-pick-watch .card-pick")
function pickRects(d) {
  const panel = pickPanel(d), out = {}
  const put = (k, el) => { if (el) out[k] = el.getBoundingClientRect() }
  put("自分の場", d.querySelector("#my-spirits")); put("相手の場", d.querySelector("#opp-spirits")); put("手札", d.querySelector("#hand")); put("欄", panel)
  if (panel) for (const k of Object.keys(PICK_ROWS)) put(k, panel.querySelector(PICK_ROWS[k]))
  return out
}
function auditCardPick(f) {
  const d = f.contentDocument, panel = d && pickPanel(d), out = []
  if (!panel) return out
  const W = f.contentWindow.innerWidth, H = f.contentWindow.innerHeight, r = pickRects(d), watching = !!panel.closest("#card-pick-watch")
  if (r.欄.left < 0 || r.欄.top < 0 || r.欄.right > W || r.欄.bottom > H) out.push("選ぶ欄が画面からはみ出す")
  const rows = Object.keys(PICK_ROWS).filter((k) => r[k])
  for (let i = 1; i < rows.length; i++) if (r[rows[i]].top < r[rows[i - 1]].bottom - 0.5) out.push(`選ぶ欄の${rows[i - 1]}と${rows[i]}が重なる`)
  for (const b of panel.querySelectorAll("button")) {
    const q = b.getBoundingClientRect(), x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2, name = b.textContent.slice(0, 10)
    if (q.width < 44 || q.height < 44) out.push(`44px未満 ${Math.round(q.width)}×${Math.round(q.height)}: ${name}`)
    if (b.matches(".card-pick-card") && (x < r.横並び.left || x > r.横並び.right || y < r.横並び.top || y > r.横並び.bottom)) continue
    if (!b.contains(d.elementFromPoint(x, y))) out.push(`選ぶ欄のボタンが隠れている: ${name}`)
  }
  const ok = panel.querySelector("[data-pick-confirm]")
  if (watching ? ok || panel.querySelector("[data-skip-choice]") : !ok || (W <= 768 && ok.getBoundingClientRect().top < H * 0.6)) out.push("決定ボタンの場所か有無が違う")
  const tiles = [...panel.querySelectorAll(".card-pick-card")]
  if (tiles[1] && panel.querySelector(".card-pick-row").scrollLeft === 0 && tiles[1].getBoundingClientRect().right > r.横並び.right + 1) out.push("2枚目が見えない")
  // 場のカードは別の個体、押した分は1枚ずつ分ける作りなので数えない
  const faces = tiles.filter((t) => t.querySelector(".reveal-card") && !t.matches(".is-picked, [data-pick-zone=field]"))
    .map((t) => t.querySelector(".reveal-card").dataset.cardId + t.dataset.pickZone + t.matches(".is-off"))
  if (new Set(faces).size !== faces.length) out.push("同じカードが2回出る")
  if (d.querySelector("#reveal-panel")) out.push("オープンの欄と二重に出ている")
  for (const e of panel.querySelectorAll(".card-pick-src-name, .card-pick-ask, .card-pick-foot button")) {
    if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) out.push(`文字が切れる: ${e.textContent.slice(0, 24)}`)
  }
  for (const z of panel.querySelectorAll(".card-pick-zone")) {
    const zr = z.getBoundingClientRect()
    if (zr.width === 0) continue
    const lh = parseFloat(f.contentWindow.getComputedStyle(z).lineHeight) || 15
    if (z.scrollWidth > z.clientWidth + 1 || zr.height > lh * 1.4) out.push(`選ぶ欄の印が折り返し・はみ出し: ${z.textContent.slice(0, 24)}`)
  }
  if (!panel.querySelector(".card-pick-src-name")?.textContent || !panel.querySelector(".card-pick-effect")?.textContent) out.push("何の効果か分からない")
  return out
}
// 「1枚押した後」の場面：押す前と比べて、盤面・手札・欄の各行が動いたら出す
async function pressOneCard(f) {
  const d = f.contentDocument, before = pickRects(d), panel = pickPanel(d)
  const card = panel ? panel.querySelector(".card-pick-card:not(.is-off, .is-picked)") : d.querySelector("#hand .card.targetable")
  if (!card) return ["押すカードが無い"]
  card.click(); await sleep(500)
  const after = pickRects(d)
  return Object.keys(before).filter((k) => !after[k] || ["left", "top", "width", "height"].some((x) => Math.abs(before[k][x] - after[k][x]) > 1)).map((k) => `押すと「${k}」が動く`)
}
// ---- 観戦（docs/design/SPECTATE.md） ----
// 「観戦 N人」の表示が出る前後で、盤面・手札・ほかの部品が動いていないことと、設計書の「不合格の条件」に当たらないことを確かめる
const SPECTATE_FIXED = ["#status-bar", "#phase-bar", "#turn-info", "#opp-info .player-name", "#opp-info .hand-count", "#opp-spirits", "#opp-nexuses", "#opp-burst", "#center-info-area", "#my-spirits", "#my-nexuses", "#my-burst", "#my-info", "#hand", "#hand .card", "#opp-spirits .card", "#my-spirits .card", "#action-buttons-container",
  ...["life", "reserve", "deck", "trash"].flatMap((k) => [`#mat-${k}-opp`, `#mat-${k}-self`])]
const SPECTATE_AVOID = ["#hand .card", "#action-buttons > :not(.hidden)", "#choice-options:not(.hidden)", ".pay-sheet", "#reveal-panel", "#mill-panel", "#effect-notice-stack .notice-card", "#event-layer > *", "#center-info-area > :not(.hidden)", "#phase-bar", "#turn-info", "#opp-info > span", "#opp-nexuses", "#opp-spirits", "#card-dock:not(.hidden)",
  ...["life", "reserve", "deck", "trash", "tegamoto"].map((k) => `#mat-${k}-opp.mat-box`)]
const rectsOf = (d) => SPECTATE_FIXED.map((sel) => [sel, [...d.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.top, sel.startsWith("#opp-info") ? 0 : r.width, r.height].map(Math.round).join(","))])
async function spectatorJoins(c) {
  const before = rectsOf(c.A)
  await c.watch()
  await sleep(400)
  const after = rectsOf(c.A)
  const errors = before.flatMap(([sel, list], i) => list.join("|") === after[i][1].join("|") ? [] : [`${sel} が動いた ${list.join("|")} → ${after[i][1].join("|")}`])
  return [...errors, ...checkSpectatorsBadge(c)]
}
function checkSpectatorsBadge(c) {
  const el = c.A.querySelector("#spectators-badge"), w = c.A.defaultView
  if (!el) return ["「観戦 N人」が出ていない"]
  const hidden = w.getComputedStyle(el).visibility === "hidden"
  const r = el.getBoundingClientRect(), errors = []
  c.notes.push(`観戦の表示: ${hidden ? "引っ込んでいる" : "出ている"}「${[...el.children].map((s) => s.textContent).join("・")}」 [${[r.left, r.top, r.right, r.bottom].map(Math.round).join(",")}]`)
  if (hidden) return errors
  for (const sel of SPECTATE_AVOID) for (const o of c.A.querySelectorAll(sel)) {
    const cs = w.getComputedStyle(o)
    if (cs.visibility === "hidden" || cs.opacity === "0") continue
    const q = o.getBoundingClientRect()
    const ox = Math.min(r.right, q.right) - Math.max(r.left, q.left), oy = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)
    if (q.width > 0 && ox > 0.5 && oy > 0.5) errors.push(`観戦の表示が ${sel} と重なる（${Math.round(ox)}x${Math.round(oy)}px）`)
  }
  if (r.left < 0 || r.top < 0 || r.right > c.w || r.bottom > c.h) errors.push("観戦の表示が画面の外")
  // scrollHeight は押せる高さを広げる ::before まで数えるので、文字の箱で見る
  for (const s of el.children) {
    const q = s.getBoundingClientRect()
    if (q.left < r.left || q.right > r.right || q.top < r.top - 0.5 || q.bottom > r.bottom + 0.5) errors.push(`観戦の表示の文字「${s.textContent}」が枠からはみ出す`)
  }
  for (const s of c.A.querySelectorAll("#opp-info > .player-name, #opp-info > .hand-count")) if (s.scrollWidth > s.clientWidth) errors.push(`情報の行の文字が切れる: ${s.textContent}`)
  // スマホの押せる高さ（見た目より広い）。上下に44px取れているか
  if (isMobile(c)) {
    const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2
    if (c.A.elementFromPoint(x, y - 21.5) !== el || c.A.elementFromPoint(x, y + 21.5) !== el) errors.push("観戦の表示の押せる高さが44pxに足りない")
  }
  return errors
}
const mustBeClean = (errors) => { if (errors.length > 0) throw new Error([...new Set(errors)].slice(0, 6).join(" / ")) }
// 観戦の画面に「あなた」「相手」が1つも出ていないこと
function checkNoSides(d) {
  const seen = [...d.querySelectorAll("#game *, #event-layer *, #effect-notice-stack *, .pc-vfx-layer *")].filter((e) => e.children.length === 0 && vis(e) && /あなた|相手|自分/.test(e.textContent || "")).map((e) => e.textContent.trim().slice(0, 20))
  if (seen.length > 0) throw new Error(`観戦中に「あなた・相手・自分」が出ている: ${seen.join(" / ")}`)
}
const spectateBoard = () => ({ me: base({ reserve: 4, field: { spirits: spirits(3), nexuses: [{ cardId: NEXUS, cores: 0 }] } }), opp: base({ reserve: 3, field: { spirits: spirits(4), nexuses: [] } }) })
const askScene = (id, name, from, extra = {}) => ({
  id, name: `42c 手札を見せるか聞く：${name}`, spectate: "listed", turn: from.turn, phase: from.phase, board: from.board,
  run: async (c) => { await from.run(c); await sleep(600); mustBeClean(await spectatorJoins(c)); await extra.after?.(c) },
})
const sceneOf = (id) => SCENES.find((s) => s.id === id)
SCENES.push(
  {
    id: "spectateLobby", name: "42a ロビーの一覧（公開ルームと観戦できる卓）", spectate: "listed", board: spectateBoard,
    run: async (c) => {
      await fetch("/api/match/wait", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pool: `pub:${Math.random().toString(36).slice(2, 12)}`, deck: "sd01_blazing", host: { name: "ミナ" } }) })
      await c.watch({ show: true, enter: false })
      const list = c.W.querySelector("#lobby-rooms")
      if (![...list.querySelectorAll("li")].some((li) => /アキラ 対 ユウキ|ユウキ 対 アキラ/.test(li.textContent) && li.textContent.includes("ターン 3"))) throw new Error("対戦中の卓が出ていない: " + list.textContent)
      if (isMobile(c)) for (const b of list.querySelectorAll("button")) if (b.getBoundingClientRect().height < 44) throw new Error("一覧のボタンが44pxより低い")
      list.scrollIntoView({ block: "center" })
    },
  },
  {
    id: "spectateOffer", name: "42a2 対戦中の合言葉を入れたとき（観戦の案内）", spectate: "passphrase", board: spectateBoard,
    run: async (c) => {
      await c.watch({ show: true, enter: false, passphrase: true })
      if ([...c.W.querySelectorAll("#lobby-rooms li")].some((li) => li.textContent.includes("観戦する"))) throw new Error("合言葉の卓が一覧に出ている")
      const offer = c.W.querySelector("#spectate-offer")
      if (isMobile(c) && offer.querySelector("button").getBoundingClientRect().height < 44) throw new Error("案内のボタンが44pxより低い")
      offer.scrollIntoView({ block: "center" })
    },
  },
  {
    id: "spectateBoard", name: "42b 観戦中の盤面（両方とも裏向き・アタックステップ）", spectate: "listed", turn: "opp", phase: "attack", board: spectateBoard,
    run: async (c) => {
      await c.watch({ show: true })
      if (c.W.querySelectorAll("#hand .hand-back").length !== 5) throw new Error("裏向きの手札が5枚でない")
      checkNoSides(c.W)
    },
  },
  {
    id: "spectateBattle", name: "42b2 観戦中のバトル（アタック宣言・フラッシュ）", spectate: "listed", turn: "opp", phase: "attack", board: spectateBoard,
    run: async (c) => {
      await c.watch({ show: true })
      await clickSel(c.B, "#my-spirits .card.clickable", 900)
      checkNoSides(c.W)
      await sleep(2500)
      checkNoSides(c.W)
    },
  },
  {
    id: "spectateChoice", name: "42b3 観戦中の選択待ち（召喚時効果の対象選択）", spectate: "listed", board: () => sceneOf("target2").board(),
    run: async (c) => {
      await c.watch({ show: true })
      await sceneOf("target2").run(c)
      await sleep(1200)
      checkNoSides(c.W)
      if (c.W.querySelector(".targetable, .clickable")) throw new Error("観戦中に押せる印が出ている")
    },
  },
  {
    id: "spectateResult", name: "42b4 観戦中の決着", spectate: "listed", board: spectateBoard,
    run: async (c) => {
      await c.watch({ show: true })
      c.A.defaultView.confirm = () => true
      c.A.querySelector("#btn-surrender").click()
      // 結果の画面は position: fixed で vis() が使えない
      for (let t = 0; t < 9000 && c.W.querySelector("#result-overlay").classList.contains("hidden"); t += 200) await sleep(200)
      if (c.W.querySelector("#result-message").textContent !== "ユウキの勝利") throw new Error("決着の文: " + c.W.querySelector("#result-message").textContent)
    },
  },
  askScene("spectateAsk", "何もしていないとき", { board: spectateBoard, run: async () => {} }),
  askScene("spectateAskOpen", "押して開いたところ", { board: spectateBoard, run: async () => {} }, {
    after: async (c) => {
      c.A.querySelector("#spectators-badge").click()
      await sleep(300)
      const menu = c.A.querySelector("#spectators-menu"), m = menu.getBoundingClientRect(), b = c.A.querySelector("#spectators-badge").getBoundingClientRect()
      if (menu.classList.contains("hidden") || m.top < b.bottom || m.top > b.bottom + 12) throw new Error("表示の真下に開いていない")
      if (m.left < 0 || m.right > c.w) throw new Error("開いた欄が画面の外")
      for (const x of menu.querySelectorAll("button")) if (x.getBoundingClientRect().height < 44) throw new Error("答えのボタンが44pxより低い")
    },
  }),
  askScene("spectateAskAnswered", "答えたあと", { board: spectateBoard, run: async () => {} }, {
    after: async (c) => {
      c.A.querySelector("#spectators-badge").click(); await sleep(200)
      await clickSel(c.A, "#btn-hide-hand")
      if (!c.A.querySelector("#spectators-menu").classList.contains("hidden")) throw new Error("答えても閉じない")
      if (!c.A.querySelector("#spectators-badge").textContent.includes("見せていない")) throw new Error("答えが表示に出ていない")
      mustBeClean(checkSpectatorsBadge(c))
    },
  }),
  ...[["Pay", "lv", "支払いの欄"], ["Choice", "declineLabels", "選択肢"], ["Target", "target2", "対象の選択と効果の通知"], ["Reveal", "lampOpen", "オープンの欄"], ["OppReveal", "oppOpen", "相手のオープンの欄"], ["Attack", "oppAtk", "相手のアタック"]]
    .map(([id, from, name]) => askScene(`spectateAsk${id}`, name, sceneOf(from))),
  {
    id: "spectateOneHand", name: "42d 片方だけ見せている盤面", spectate: "listed", turn: "opp", phase: "attack", board: spectateBoard,
    run: async (c) => {
      await c.watch({ show: true })
      c.A.querySelector("#spectators-badge").click(); await sleep(200)
      await clickSel(c.A, "#btn-show-hand", 900)
      // A が下側でなければ入れ替えて、見せているほうを下に出す
      if (c.W.querySelector("#my-info .player-name").textContent !== "アキラ") await press(c.W, "上下を入替", 900)
      if (c.W.querySelectorAll("#hand .card[data-card-id]").length === 0) throw new Error("見せている手札が出ていない")
      await press(c.W, "上下を入替", 900)
      if (c.W.querySelector("#my-info .player-name").textContent !== "ユウキ" || c.W.querySelectorAll("#hand .hand-back").length !== 5 || c.W.querySelector("#hand [data-card-id]")) throw new Error("入れ替えたあと、見せていないほうの手札が裏向きになっていない")
      await press(c.W, "上下を入替", 900)
      checkNoSides(c.W)
    },
  },
  {
    // F47-28（BSC32-002-2）：手札破棄でトラッシュに置かれたデンハムの誘発で、
    // トラッシュの紫コスト1（スカルデビル）を2コスト支払って召喚するまで完走する
    id: "denhamTrashSummon", name: "42e トラッシュに置かれたときの召喚（BSC32-002）",
    board: () => ({ me: base({ reserve: 10, hand: ["BS01-138", "BSC32-002"], trashCards: ["BSC22-028"], field: { spirits: spirits(2), nexuses: [] } }), opp: base() }),
    run: async (c) => {
      await play(c, "BS01-138", "使用") // ハンドリバース：手札すべてを破棄
      await pressOpt(c.A, "決定") // 支払いが「手動」のときだけ出る
      for (let i = 0; i < 20; i++) {
        if (c.A.querySelector('#my-spirits .card[data-card-id="BSC22-028"]')) break
        const summonBtn = [...c.A.querySelectorAll("#choice-options button")].find((e) => vis(e) && (e.textContent || "").trim() === "召喚")
        if (summonBtn) { summonBtn.click(); await sleep(700); continue }
        if (!(await acceptChoice(c.A))) {
          if (await paySpreadFromReserve(c.A)) continue
          await sleep(400)
        }
      }
      if (!c.A.querySelector('#my-spirits .card[data-card-id="BSC22-028"]')) throw new Error("トラッシュからスカルデビルを召喚できていない")
    },
  },
  {
    // F47-25（SD47-003-2）：相手のダークコフィンで疲労した爪鳥（カモメーヴェ）が破壊されるとき、
    // 手札1枚を破棄してボイドからコア1個を置き、疲労状態で残すまで完走する
    id: "ujabatoStay", name: "42f 相手の効果で離れるとき手札破棄で残す（SD47-003）", turn: "opp",
    board: () => ({
      me: base({ reserve: 5, hand: ["BS01-002", "BS01-002"], field: { spirits: [{ cardId: "SD47-003", cores: 1 }, { cardId: "BS10-024", cores: 1, isRested: true }], nexuses: [] } }),
      opp: base({ reserve: 10, hand: ["BS01-131"], field: { spirits: spirits(1), nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="BS01-131"]')
      await press(c.B, "メイン効果を使う")
      for (let i = 0; i < 30; i++) {
        const hand = [...c.A.querySelectorAll('#hand .card[data-card-id="BS01-002"]')].filter(vis)
        const discardBtn = [...c.A.querySelectorAll("button")].find((e) => vis(e) && (e.textContent || "").includes("これで破棄する"))
        const choices = [...c.A.querySelectorAll("#choice-options button, #choice-options .card-pick-card")].some(vis)
        // 前提確認：手札が1枚減って初めて「残した」とみなす（最初から疲労状態のため）
        if (hand.length === 1 && !choices && !discardBtn && i > 2) break
        const target = c.B.querySelector('#opp-spirits .card[data-card-id="BS10-024"].targetable')
        if (target) { target.click(); await sleep(700); continue }
        if (discardBtn && hand.length > 0) {
          hand[0].click(); await sleep(300)
          const btn = [...c.A.querySelectorAll("button")].find((e) => vis(e) && (e.textContent || "").includes("これで破棄する"))
          if (btn) { btn.click(); await sleep(700); continue }
        }
        if (await acceptChoice(c.A)) continue
        if (await paySpreadFromReserve(c.B)) continue
        if (await acceptChoice(c.B)) continue
        await sleep(400)
      }
      if (!c.A.querySelector('#my-spirits .card[data-card-id="BS10-024"].rested')) throw new Error("カモメーヴェが疲労状態で場に残っていない")
      if ([...c.A.querySelectorAll('#hand .card[data-card-id="BS01-002"]')].filter(vis).length !== 1) throw new Error("手札1枚を破棄できていない")
      if ([...c.A.querySelectorAll("#choice-options button, button")].some((e) => vis(e) && /これで破棄する|復活させる/.test(e.textContent || ""))) throw new Error("選択待ちが残っている")
    },
  },
)

// ---- 1 場面×大きさを作る ----
const post = (roomId, board) =>
  fetch("/api/debug/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ roomId, board }) }).then((r) => r.json())

function mkFrame(w, h, left) {
  const f = document.createElement("iframe")
  f.width = w; f.height = h; f.src = `/?r=${Math.random().toString(36).slice(2)}`
  if (left !== undefined) f.style.cssText = `position:fixed;left:${left}px;top:0;`
  return f
}
// name を渡すと、ランダムマッチで名前つきで入る（合言葉の部屋は観戦の一覧に出ないため、観戦の場面で使う）
async function join(frame, room, name) {
  // 初期化（カード取得→入室ボタンの配線）が終わるまで待つ。固定の待ち時間だと
  // 重いときに押しても反応せず「対戦が始まらない」になった（#1717）
  for (let t = 0; t < 60000 && !frame.contentWindow.__bsReady; t += 300) await sleep(300)
  const d = frame.contentDocument
  if (name) {
    d.querySelector("#name-input").value = name
    d.querySelector("#random-match-btn").click()
    return
  }
  d.querySelector("#room-input").value = room
  d.querySelector("#join-btn").click()
}

// select / button の幅が中身に見合っているかを点検する（どの場面でも実行）。
// 要素の幅が「中の文字幅（select は一番長い option）＋左右の余白」の3倍 かつ 200px を超えたら警告。
// 横いっぱいが意図の部品には data-wide="理由" を付けて例外にする
function auditControlWidth(f) {
  const d = f.contentDocument, w = f.contentWindow
  if (!d || !w) return []
  const ctx = d.createElement("canvas").getContext("2d")
  if (!ctx) return []
  const W = w.innerWidth, H = w.innerHeight
  const out = []
  for (const el of d.querySelectorAll("select, button")) {
    if (el.hasAttribute("data-wide")) continue
    if (el.getClientRects().length === 0) continue
    const cs = w.getComputedStyle(el)
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue
    const r = el.getBoundingClientRect()
    if (r.width <= 200 || r.height < 2) continue
    if (r.right <= 0 || r.left >= W || r.bottom <= 0 || r.top >= H) continue
    ctx.font = cs.font || `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
    let textW = 0
    let label = ""
    if (el.tagName === "SELECT") {
      const opts = [...el.options].map((o) => (o.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean)
      if (opts.length === 0) continue
      for (const t of opts) {
        const tw = ctx.measureText(t).width
        if (tw > textW) textW = tw
      }
      label = (el.options[el.selectedIndex]?.textContent || opts[0]).replace(/\s+/g, " ").trim()
    } else {
      label = (el.textContent || "").replace(/\s+/g, " ").trim()
      if (!label) continue
      textW = ctx.measureText(label).width
    }
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)
    const contentW = textW + padX
    if (r.width > contentW * 3) {
      out.push(`幅が中身に見合わない: ${label.slice(0, 20)} ${Math.round(r.width)}/${Math.round(textW)}`)
    }
  }
  return out
}

// 崩れの自動点検。画面のはみ出し・ボタンの重なり・画面外のボタン・文字のはみ出し、スマホでは小さいボタンと上の方の操作ボタン（片手で届かない）を拾う
function audit(f) {
  const d = f.contentDocument, w = f.contentWindow
  if (!d || !d.getElementById("game")) return ["未読込"]
  const H = w.innerHeight, W = w.innerWidth, mob = W <= 768, out = []
  const de = d.documentElement
  if (de.scrollHeight > H + 1) out.push(`縦はみ出し ${de.scrollHeight - H}px`)
  if (de.scrollWidth > W + 1) out.push(`横はみ出し ${de.scrollWidth - W}px`)
  // 見えている範囲の矩形。はみ出しを切る親（overflow: auto/hidden など）や画面の外に
  // 出た部分は重なり判定から除く。spread の一覧は中でスクロールする作りで、最後の行が
  // 一覧の下端で切れて「確定する」の行と rect 上は重なるが、見た目には重なっていない
  const visRect = (b) => {
    let r = b.getBoundingClientRect()
    const cut = (o) => ({ left: Math.max(r.left, o.left), top: Math.max(r.top, o.top), right: Math.min(r.right, o.right), bottom: Math.min(r.bottom, o.bottom) })
    for (let a = b.parentElement; a && a !== d.body; a = a.parentElement) {
      const cs = w.getComputedStyle(a)
      if (cs.overflowX === "visible" && cs.overflowY === "visible") continue
      r = cut(a.getBoundingClientRect())
      if (r.right <= r.left || r.bottom <= r.top) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }
    }
    r = cut({ left: 0, top: 0, right: W, bottom: H })
    return { ...r, width: Math.max(0, r.right - r.left), height: Math.max(0, r.bottom - r.top) }
  }
  const rs = [...d.querySelectorAll("#game button, #card-dock button")]
    .filter((b) => b.offsetParent && getComputedStyle(b).visibility !== "hidden")
    .map((b) => ({ b, r: b.getBoundingClientRect(), vr: visRect(b), t: b.textContent.trim().slice(0, 14) }))
    .filter((x) => x.r.width > 0)
  for (const x of rs) {
    if (x.b.matches(".card-pick-card")) continue // 横送りの列の中。欄の点検（auditCardPick）で見る
    if (x.r.bottom > H + 1 || x.r.right > W + 1 || x.r.top < -1) out.push(`画面外: ${x.t}`)
    if (x.b.scrollWidth > x.b.clientWidth + 2 && getComputedStyle(x.b).textOverflow !== "ellipsis") out.push(`文字はみ出し: ${x.t}`)
    if (mob && x.b.closest("#action-buttons, #card-dock-buttons, #choice-options")) {
      if (x.r.height < 36) out.push(`小さいボタン(${Math.round(x.r.height)}px): ${x.t}`)
      if (x.r.top < H * 0.35) out.push(`上の方のボタン(y${Math.round(x.r.top)}): ${x.t}`)
    }
  }
  const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    // 開いた欄（メニュー・選択肢・手元の欄・トラッシュ・通知履歴）が下のボタンに重なるのは作りどおりなので数えない
    const layer = (b) => b.closest("#status-menu, #card-dock, #trash-panel, #tegamoto-panel, #notice-history-panel, #action-buttons-container:has(#choice-options:not(.hidden))")
    if (layer(rs[i].b) !== layer(rs[j].b)) continue
    if (overlap(rs[i].vr, rs[j].vr) && !rs[i].b.contains(rs[j].b) && !rs[j].b.contains(rs[i].b)) out.push(`重なり: ${rs[i].t} × ${rs[j].t}`)
  }
  // 盤面の区画どうしの重なり：区画（情報の行・バースト・ネクサス・スピリット・マット・中央の帯・手札）の中の末端の部品が、
  // 別の区画の部品と見えている所で重なっていたら出す（ネクサスのシンボルが名前の行にかかっていた。2026-11-25）。
  // はみ出しが親の overflow で切られて見えていない部品は数えない
  // 中央の帯は、入りきらない案内を場の上に重ねる作り（2026-11-24 決定）なので区画に入れない
  const BLOCKS = ["#opp-info", "#opp-burst", "#opp-nexuses", "#opp-spirits", "#my-info", "#my-burst", "#my-nexuses", "#my-spirits", "#hand",
    ...["life", "reserve", "deck", "trash", "tegamoto"].flatMap((k) => [`#mat-${k}-opp`, `#mat-${k}-self`])]
  const clipped = (el, x, y) => {
    for (let a = el.parentElement; a && a !== d.body; a = a.parentElement) {
      const cs = w.getComputedStyle(a)
      if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
        const r = a.getBoundingClientRect()
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) return true
      }
    }
    return false
  }
  const leaves = []
  for (const sel of BLOCKS) {
    const blk = d.querySelector(sel)
    if (!blk || !blk.offsetParent) continue
    for (const el of blk.querySelectorAll("*")) {
      if (el.children.length > 0 || w.getComputedStyle(el).visibility === "hidden") continue
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) continue
      if (!el.textContent.trim() && el.tagName !== "IMG" && !String(el.className).includes("icon")) continue
      leaves.push({ el, r, blk: sel })
    }
  }
  // 見切れ：部品の一部が、はみ出しを切る（overflow: hidden／clip）親の端で切られている。ネクサスのシンボルが欄の下端で欠けていた
  for (const l of leaves) {
    if (l.el.tagName === "IMG") continue // カードの絵は枠で切り抜いて見せる作り（合体ブレイヴの絵など）
    for (let a = l.el.parentElement; a && a !== d.body; a = a.parentElement) {
      const cs = w.getComputedStyle(a), r = a.getBoundingClientRect()
      if (/auto|scroll/.test(cs.overflowX) && (l.r.right <= r.left || l.r.left >= r.right)) break
      if (/auto|scroll/.test(cs.overflowY) && (l.r.bottom <= r.top || l.r.top >= r.bottom)) break
      const cutY = /hidden|clip/.test(cs.overflowY) && (l.r.top < r.top - 2 || l.r.bottom > r.bottom + 2) && l.r.bottom > r.top && l.r.top < r.bottom
      const cutX = /hidden|clip/.test(cs.overflowX) && (l.r.left < r.left - 2 || l.r.right > r.right + 2) && l.r.right > r.left && l.r.left < r.right
      if (cutY || cutX) { out.push(`見切れ: ${l.blk}の${(l.el.textContent.trim() || l.el.className || l.el.tagName).toString().slice(0, 12)}`); break }
    }
  }
  for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
    const a = leaves[i], b = leaves[j]
    if (a.blk === b.blk || !overlap(a.r, b.r)) continue
    const x = (Math.max(a.r.left, b.r.left) + Math.min(a.r.right, b.r.right)) / 2, y = (Math.max(a.r.top, b.r.top) + Math.min(a.r.bottom, b.r.bottom)) / 2
    if (clipped(a.el, x, y) || clipped(b.el, x, y)) continue
    const name = (l) => `${l.blk}の${(l.el.textContent.trim() || l.el.className || l.el.tagName).toString().slice(0, 10)}`
    out.push(`区画の重なり: ${name(a)} × ${name(b)}`)
  }
  const sv = d.querySelector(".stepper-value")
  if (sv) for (const x of rs) if (overlap(x.vr, visRect(sv))) out.push(`数とボタンが重なる: ${x.t}`)
  // 場のカードの状態の札が、同じカードの Lv・BP・コア数・コスト・シンボル・ソウルコアと重なっていないか（CARD_UI §3 の2）
  const hit1 = (p, q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1
  for (const card of d.querySelectorAll("#my-spirits .card[data-instance-id], #opp-spirits .card[data-instance-id], #my-nexuses .card[data-instance-id], #opp-nexuses .card[data-instance-id]")) {
    if (!card.offsetParent) continue
    const side = card.closest("#opp-spirits, #opp-nexuses") ? "相手" : "自分"
    for (const b of card.querySelectorAll(":scope > .state-badges > .state-badge")) {
      const br = b.getBoundingClientRect()
      if (br.width < 1 || br.height < 1 || w.getComputedStyle(b).visibility === "hidden") continue
      const label = (b.dataset.label || b.textContent || "").trim()
      for (const [q, n, mode] of [[".stats", "Lv・BP", "text"], [".cores", "コア", "text"], [".cost-badge", "コスト", "text"], [".symbols .sym-icon, .symbols .sym-count", "シンボル", "box"], [".soul-core-badge", "ソウルコア", "box"]]) {
        let hit = false
        for (const e of card.querySelectorAll(q)) {
          if (w.getComputedStyle(e).visibility === "hidden") continue
          if (mode === "box") {
            const er = e.getBoundingClientRect()
            if (er.width >= 1 && er.height >= 1 && hit1(br, er)) { hit = true; break }
          } else {
            const t = d.createRange()
            t.selectNodeContents(e)
            if ([...t.getClientRects()].some((p) => {
              if (p.width < 1 || p.height < 1) return false
              const pad = p.height > 6 ? 2 : 0
              return hit1(br, { left: p.left, right: p.right, top: p.top + pad, bottom: p.bottom - pad })
            })) { hit = true; break }
          }
        }
        if (hit) out.push(`状態の札の重なり: ${side}${card.dataset.cardId}の${label} × ${n}`)
      }
    }
  }
  // ---- 決まりの検査（#971） ----
  // 同じ列のボタンは高さをそろえる：親要素が同じで縦位置が重なるものを同じ行とみなし、高さの差が2pxを超えたら報告
  const byParent = new Map()
  for (const x of rs) {
    const p = x.b.parentElement
    if (!byParent.has(p)) byParent.set(p, [])
    byParent.get(p).push(x)
  }
  const heightSpread = (list) => {
    const lo = list.reduce((a, x) => (x.r.height < a.r.height ? x : a))
    const hi = list.reduce((a, x) => (x.r.height > a.r.height ? x : a))
    return hi.r.height - lo.r.height > 2 ? [lo, hi] : null
  }
  for (const list of byParent.values()) {
    const rows = []
    for (const x of list) {
      const row = rows.find((r) => Math.min(r[0].r.bottom, x.r.bottom) - Math.max(r[0].r.top, x.r.top) > Math.min(r[0].r.height, x.r.height) / 2)
      if (row) row.push(x); else rows.push([x])
    }
    for (const row of rows) {
      if (row.length < 2) continue
      const s = heightSpread(row)
      if (s) out.push(`ボタンの高さがそろっていない: ${s[0].t}(${Math.round(s[0].r.height)}px) × ${s[1].t}(${Math.round(s[1].r.height)}px)`)
    }
  }
  // 縦に並んだ操作ボタンの組も高さをそろえる：同じ欄（操作の欄）の中のボタンで高さが2種類以上なら報告。
  // 増減の −／＋（.stepper-row・.pay-field-row）と支払いの欄の開閉は、操作ボタンの組には入れない。
  // 主ボタンと副ボタン（アタックステップへ × ターン終了など）は高さが違ってよいので、同じ役割（data-btn-role、無ければ id か class）の中だけで比べる（2026-12-11 #998 レビュー）
  const opAreas = new Map()
  for (const x of rs) {
    if (x.b.closest(".stepper-row, .pay-field-row") || x.b.classList.contains("pay-sheet-toggle")) continue
    const area = x.b.closest("#choice-options, #action-buttons, #card-dock-buttons")
    if (!area) continue
    const key = `${area.id}|${x.b.dataset.btnRole ?? (x.b.id || x.b.className)}`
    if (!opAreas.has(key)) opAreas.set(key, [])
    opAreas.get(key).push(x)
  }
  for (const list of opAreas.values()) {
    if (list.length < 2) continue
    const s = heightSpread(list)
    if (s) out.push(`縦のボタンの高さがそろっていない: ${s[0].t}(${Math.round(s[0].r.height)}px) × ${s[1].t}(${Math.round(s[1].r.height)}px)`)
  }
  // 文字が読める：ボタン・見出しの文字色と背景色のコントラスト比（4.5未満、大きい太字は3未満）。
  // 背景は透明なら親をたどり、半透明は重ねて合成する。無効なボタンは対象外（押せない表示は薄くてよい）
  const rgba = (s) => {
    const m = /rgba?\(([^)]+)\)/.exec(s || "")
    if (!m) return null
    const v = m[1].split(",").map(Number)
    return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]
  }
  const over = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1)
  const bgOf = (el) => {
    const layers = []
    for (let a = el; a; a = a.parentElement) {
      const c = rgba(w.getComputedStyle(a).backgroundColor)
      if (!c || c[3] === 0) continue
      layers.push(c)
      if (c[3] >= 1) break
    }
    let bg = [255, 255, 255, 1]
    for (const c of layers.reverse()) bg = over(c, bg)
    return bg
  }
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])
  }
  for (const el of d.querySelectorAll("#game button, #card-dock button, #game h1, #game h2, #game h3")) {
    if (!el.offsetParent || el.disabled || w.getComputedStyle(el).visibility === "hidden") continue
    const t = el.textContent.trim()
    if (!t) continue
    const cs = w.getComputedStyle(el), fg0 = rgba(cs.color)
    if (!fg0) continue
    const bg = bgOf(el), fg = fg0[3] < 1 ? over(fg0, bg) : fg0
    const ratio = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05)
    const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700)
    if (ratio < (large ? 3 : 4.5)) out.push(`文字が読みにくい: ${t.slice(0, 14)} 比${ratio.toFixed(2)}`)
  }
  // 自分と相手の場のカードは同じ大きさ：疲労（回転）していないカードの幅の中央値で比べる
  const cardW = (sel) => {
    const ws = [...d.querySelectorAll(`${sel} .card:not(.rested)`)]
      .filter((c) => c.offsetParent).map((c) => c.getBoundingClientRect().width).filter((x) => x > 0).sort((a, b) => a - b)
    return ws.length ? ws[Math.floor(ws.length / 2)] : null
  }
  const myW = cardW("#my-spirits"), oppW = cardW("#opp-spirits")
  if (myW !== null && oppW !== null && Math.abs(myW - oppW) > 2) {
    out.push(`自分と相手の場のカードの大きさが違う: 自分${Math.round(myW)}px × 相手${Math.round(oppW)}px`)
  }
  return [...new Set(out)]
}
const issues = []
function renderIssues() {
  const el = document.getElementById("issues")
  if (el) el.textContent = issues.length === 0 ? "崩れ：まだ見つかっていない" : "崩れ：\n" + issues.join("\n")
}

// ---- 時間を追って見る点検（#972） ----
// 場面を動かしている間 50ms ごとに見る側（A）の画面を見て、場のカードの変化と演出の要素を記録する。
// 変化の前後 600ms に、そのカードに重なる演出の要素が1つも無ければ「演出なし」。
// 演出の要素が現れた瞬間に支払い・選択・確認の欄が見えていたら「演出の前に残る」。
// 欄の一覧は public/src/renderer.ts の表示切り替えと ui/payStages.ts・coreAllocSheet.ts・
// coreSpreadDock.ts（いずれも #choice-options の中）から拾った。
const MOTION_SHEETS = [
  ["#choice-options", "選択の欄（支払い・コア配分・spread を含む）"],
  ["#choice-counter", "選択の数の欄"],
  ["#targeting-info", "対象選択の案内"],
  ["#btn-skip-choice", "選ばないボタン"],
  ["#btn-confirm-pay", "支払い確定ボタン"],
  ["#btn-cancel-target", "対象選択をやめるボタン"],
]
function startMotionWatch(frame) {
  const d = frame.contentDocument, w = frame.contentWindow
  const findings = []
  const seenFinding = new Set()
  const add = (s) => { if (!seenFinding.has(s)) { seenFinding.add(s); findings.push(s) } }
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height } }
  const overlaps = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0
  const shown = (el) => {
    if (!el) return false
    const cs = w.getComputedStyle(el)
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) <= 0.05) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const num = (s) => { const m = /(\d+)/.exec(s || ""); return m ? m[1] : "?" }
  const snapshot = () => {
    const map = new Map()
    for (const zone of ["#my-spirits", "#opp-spirits", "#my-nexuses", "#opp-nexuses"]) {
      for (const el of d.querySelectorAll(`${zone} > .card[data-instance-id]`)) {
        map.set(el.dataset.instanceId, {
          name: el.querySelector(".name")?.textContent || el.dataset.cardId,
          side: el.dataset.side === "mine" ? "自分" : "相手",
          rested: el.classList.contains("heavy-rested") ? "重疲労" : el.classList.contains("rested") ? "疲労" : "回復",
          lv: num(el.querySelector(".stat-lv")?.textContent),
          bp: el.querySelector(".stat-bp") ? num(el.querySelector(".stat-bp").textContent) : null,
          cores: num((el.querySelector(".cores")?.textContent || "").split("→")[0]),
          rect: rectOf(el),
        })
      }
    }
    return map
  }
  // 演出の要素：#pc-vfx-layer の中の要素と、カード等に付く一時的な強調クラス（vfx-*）。
  // #game 自身の vfx-choice-defer（選択UIを伏せる印）と vfx-board-hit（画面全体の揺れ）は
  // 個別のカードの演出ではないので数えない
  const vfxNow = () => {
    const list = []
    const layer = d.getElementById("pc-vfx-layer")
    if (layer) for (const el of layer.querySelectorAll("*")) {
      if (!shown(el)) continue
      const cls = typeof el.className === "string" ? el.className : el.className.baseVal || ""
      list.push({ el, name: cls.split(" ")[0] || el.tagName, rect: rectOf(el) })
    }
    for (const el of d.querySelectorAll("#game [class*='vfx-']")) {
      if (el.id === "game" || el.closest("#pc-vfx-layer")) continue
      const cls = [...el.classList].find((c) => c.startsWith("vfx-"))
      if (cls && shown(el)) list.push({ el, name: cls, rect: rectOf(el) })
    }
    return list
  }
  let prev = null
  const sightings = [] // { t, rect } 演出の要素が見えた記録
  const knownVfx = new Set() // 既に見た演出の要素（現れた瞬間だけ欄を見るため）
  const pending = [] // { t, rect, text } 前後600msの判定待ちの変化
  const sheetStreak = new Map() // 欄が演出の前／最中に見え続けた tick 数
  const sheetSeen = (label, vfxName) => {
    const key = `${label} / ${vfxName}`
    const n = (sheetStreak.get(key) || 0) + 1
    sheetStreak.set(key, n)
    if (n >= 2) add(`演出の前に残る: ${key}`)
  }
  const tick = () => {
    const now = Date.now()
    const vfx = vfxNow()
    const game = d.getElementById("game")?.getBoundingClientRect()
    for (const v of vfx) {
      // 画面いっぱいの帯・プレートは、どのカードにも重なってしまうので
      // 「そのカードの演出」としては数えない（中央のカットイン等）
      if (!game || (v.rect.w <= game.width * 0.6 && v.rect.h <= game.height * 0.4)) sightings.push({ t: now, rect: v.rect })
      if (!knownVfx.has(v.el)) {
        knownVfx.add(v.el)
        // 欄が残っていたら困るのは、選択UIを伏せる決まりの演出
        // （マジック・バースト・Uトリガー。vfx/queue.ts の deferChoice）の前。
        // アタック等の演出と選択の欄が同時に出るのは通常の流れなので数えない
        if (["pc-vfx-magic-stage", "pc-vfx-burst-stage", "pc-vfx-ut-stage"].includes(v.name)) {
          for (const [sel, label] of MOTION_SHEETS) {
            if (shown(d.querySelector(sel))) sheetSeen(label, v.name)
          }
        }
      }
    }
    // 演出の要素は、ステップが終わったあとも少し残る（マジックの stage は1350ms、
    // ステップは1200ms）。残像の間に欄が出るのは作りどおりなので、処理の流れで
    // その演出が実行中のときだけ数える
    const deferActive = [...d.querySelectorAll("#pc-vfx-chain-tracker .pc-vfx-chain-item.is-active")]
      .some((li) => ["バースト", "バースト効果", "マジック", "フラッシュ", "Tカウンター", "Uトリガー"].includes(li.querySelector(".pc-vfx-chain-badge")?.textContent))
    if (deferActive) for (const v of vfx) {
      if (!["pc-vfx-magic-stage", "pc-vfx-burst-stage", "pc-vfx-ut-stage"].includes(v.name)) continue
      for (const [sel, label] of MOTION_SHEETS) {
        if (shown(d.querySelector(sel))) sheetSeen(label, v.name)
      }
    }
    // 演出待ちの間も見る：#923 の形は、バースト等の演出がキューで待っている間に
    // 支払い・対象選択の欄が先に見えるもの（演出が始まると伏せ直される）。
    // 処理の流れ（#pc-vfx-chain-tracker）の未実行・実行中の項目で、選択UIを伏せる
    // 決まりの演出（マジック・バースト・Uトリガー）が待っていたら、その間に欄が
    // 見えていること自体を拾う
    const deferBadges = ["バースト", "バースト効果", "マジック", "フラッシュ", "Tカウンター", "Uトリガー"]
    for (const li of d.querySelectorAll("#pc-vfx-chain-tracker .pc-vfx-chain-item.is-pending, #pc-vfx-chain-tracker .pc-vfx-chain-item.is-active")) {
      const badge = li.querySelector(".pc-vfx-chain-badge")?.textContent
      if (!deferBadges.includes(badge)) continue
      for (const [sel, label] of MOTION_SHEETS) {
        if (shown(d.querySelector(sel))) sheetSeen(label, `${badge}の演出待ち`)
      }
    }
    for (const key of sheetStreak.keys()) {
      const label = key.split(" / ")[0]
      const sel = MOTION_SHEETS.find(([, l]) => l === label)?.[0]
      if (!sel || !shown(d.querySelector(sel))) sheetStreak.delete(key)
    }
    for (const el of knownVfx) if (!el.isConnected) knownVfx.delete(el)
    while (sightings.length && sightings[0].t < now - 1500) sightings.shift()
    const cur = snapshot()
    if (prev) {
      const change = (rect, text) => pending.push({ t: now, rect, text })
      for (const [id, c] of cur) {
        const p = prev.get(id)
        if (!p) { change(c.rect, `${c.side}の${c.name} 場に出た`); continue }
        if (p.rested !== c.rested) change(c.rect, `${c.side}の${c.name} ${p.rested}→${c.rested}`)
        if (p.lv !== c.lv) change(c.rect, `${c.side}の${c.name} Lv${p.lv}→Lv${c.lv}`)
        if (p.bp !== c.bp) change(c.rect, `${c.side}の${c.name} BP${p.bp}→BP${c.bp}`)
        if (p.cores !== c.cores) change(c.rect, `${c.side}の${c.name} コア${p.cores}→${c.cores}`)
      }
      for (const [id, p] of prev) if (!cur.has(id)) change(p.rect, `${p.side}の${p.name} 場を離れた`)
    }
    prev = cur
    // 変化から600ms過ぎたら、その前後600msに重なる演出があったかで決める
    for (let i = pending.length - 1; i >= 0; i--) {
      const ch = pending[i]
      if (now - ch.t < 600) continue
      pending.splice(i, 1)
      if (!sightings.some((s) => Math.abs(s.t - ch.t) <= 600 && overlaps(s.rect, ch.rect))) add(`演出なし: ${ch.text}`)
    }
  }
  const timer = setInterval(tick, 50)
  return {
    // 判定待ちの変化が残っていたら、前後600msを見終えるまで待ってから止める
    async stop() {
      for (let t = 0; t < 900 && pending.length; t += 100) await sleep(100)
      clearInterval(timer)
      tick()
      for (const ch of pending.splice(0)) {
        if (!sightings.some((s) => Math.abs(s.t - ch.t) <= 600 && overlaps(s.rect, ch.rect))) add(`演出なし: ${ch.text}`)
      }
      return findings
    },
  }
}


// BS47-033 剣獣女王メーディア（F47-4）：相手のコア除去で剣獣が対象→手札から1コスト召喚→対象を指定し直す
SCENES.push({
  id: "medeiaCoreRedirect", name: "43 メーディア：コア除去の対象を指定し直す", turn: "opp",
  board: () => ({
    me: base({ reserve: 5, hand: ["BS47-033"], field: { spirits: [{ cardId: "BS01-053", cores: 2 }, { cardId: "BS01-002", cores: 2 }], nexuses: [] } }),
    opp: base({ reserve: 5, hand: ["BS04-095"], field: { spirits: [{ cardId: "BS01-002", cores: 2 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await clickSel(c.B, '#hand .card[data-card-id="BS04-095"]')
    await press(c.B, "メイン効果を使う")
    await pressOpt(c.B, "この支払いで確定")
    await sleep(400)
    ;(await find(c.B, "リーヴォルフ", ".targetable")).click(); await sleep(700)
    await pickCard(c.A, "剣獣女王メーディア")
    // 召喚で置くコアを1個、リザーブから払う
    if (isMobile(c)) for (let i = 0; i < 4; i++) { if (!(await acceptChoice(c.A))) break }
    else { await waitSel(c.A, "#choice-options .pay-sheet"); await press(c.A, "＋"); await press(c.A, "召喚", 900) }
    ;(await find(c.A, "ロクケラトプス", ".targetable")).click(); await sleep(900)
    if (![...c.A.querySelectorAll("#my-spirits .card")].some((e) => (e.textContent || "").includes("剣獣女王メーディア"))) throw new Error("メーディアが場に出ていない")
  },
})

// 1枚ごとの上限。部屋に入れないまま止まると、後ろの場面が全部作られなかった
const CELL_LIMIT_MS = 90000
async function build(scene, size, cell, head) {
  let timer
  await Promise.race([
    buildInner(scene, size, cell, head),
    new Promise((r) => { timer = setTimeout(() => { head.textContent = `${scene.name} / ${size.name}：止まった：${CELL_LIMIT_MS / 1000}秒で終わらない`; head.className = "hd ng"; r() }, CELL_LIMIT_MS) }),
  ])
  clearTimeout(timer)
}
async function buildInner(scene, size, cell, head) {
  const log = (s, ok) => { head.textContent = `${scene.name} / ${size.name}：${s}`; head.className = "hd " + (ok === undefined ? "" : ok ? "ok" : "ng") }
  let B, W, watch
  try {
    log("準備中")
    localStorage.removeItem("bs_player_ref")
    if (scene.spectate) localStorage.removeItem("bs.showHandToSpectators") // 前の場面の答えを覚えていると聞かない
    const A = mkFrame(size.w, size.h)
    A.style.transform = `scale(${size.s})`
    cell.appendChild(A)
    await sleep(2500)
    const room = "g" + Math.random().toString(36).slice(2, 8)
    await join(A, room, scene.spectate === "listed" && "アキラ"); await sleep(1500)
    localStorage.removeItem("bs_player_ref")
    B = mkFrame(375, 667, -3000)
    document.body.appendChild(B)
    await sleep(2500)
    await join(B, room, scene.spectate === "listed" && "ユウキ"); await sleep(3000)
    // 2人そろって対戦が始まるまで待つ（重いときは ROOM が入るのが遅れ、盤面の差し替えが「roomId を指定してください」で落ちた）
    for (let t = 0; t < 15000 && !A.contentWindow.ROOM; t += 300) await sleep(300)
    const roomId = A.contentWindow.ROOM
    if (!roomId) throw new Error("対戦が始まらない（ROOM が入らない）")
    const { me, opp, debugCards } = scene.board()
    const mk = (a, p) => ({ turn: 3, turnPlayer: a === "me" ? p.me : p.opp, phase: scene.phase || "main", ...(scene.swapped ? { swappedStepsPid: scene.swapped === "me" ? p.me : p.opp } : {}), players: { [p.me]: me, [p.opp]: opp }, ...(debugCards ? { debugCards } : {}) })
    // A が p1 か p2 かを調べる
    let r = await post(roomId, { turnPlayer: "p1", phase: "main" })
    if (!r.ok) throw new Error("setup 失敗 " + JSON.stringify(r))
    await sleep(800)
    const mineIsP1 = A.contentDocument.querySelector("#turn-info").textContent.includes("あなた")
    const p = mineIsP1 ? { me: "p1", opp: "p2" } : { me: "p2", opp: "p1" }
    r = await post(roomId, mk(scene.turn || "me", p))
    if (!r.ok) throw new Error("盤面の差し替え失敗 " + JSON.stringify(r))
    await sleep(1200)
    const c = {
      A: A.contentDocument, B: B.contentDocument, w: size.w, h: size.h, notes: [],
      setup: async (b, opts = {}) => {
        const players = {}
        if (b.me) players[p.me] = b.me
        if (b.opp) players[p.opp] = b.opp
        const res = await post(roomId, { turn: opts.turn ?? 3, turnPlayer: (opts.turnPlayer || scene.turn || "me") === "me" ? p.me : p.opp, phase: opts.phase || scene.phase || "main", players })
        if (!res.ok) throw new Error("盤面の差し替え失敗 " + JSON.stringify(res))
      },
      // 観戦者を1人足す（docs/design/SPECTATE.md）。show なら撮るのを観戦者の画面に替える。enter: false ならロビーで止める
      watch: async ({ show = false, enter = true, passphrase = false } = {}) => {
        localStorage.removeItem("bs_player_ref") // 対戦者と同じ端末だと観戦を断られる
        localStorage.removeItem("bs_in_match")
        W = mkFrame(size.w, size.h, show ? undefined : -3000)
        if (show) {
          A.style.cssText = "position:fixed;left:-3000px;top:0;"
          W.style.transform = `scale(${size.s})`
        }
        ;(show ? cell : document.body).appendChild(W)
        for (let t = 0; t < 60000 && !W.contentWindow.__bsReady; t += 300) await sleep(300)
        c.W = W.contentDocument
        if (passphrase) await join(W, room)
        const btn = await find(c.W, "観戦する", passphrase ? "#spectate-offer button" : "#lobby-rooms button", 8000)
        if (!enter) return
        btn.click()
        await waitSel(c.W, "#game.spectating", 8000)
        await sleep(1500)
      },
    }
    if (scene.motion) {
      // 盤面の差し替えで積まれた召喚演出のキューが終わるまで待つ。残っていると
      // 場面の演出が後ろに並んで、変化と演出の時刻がずれてしまう
      for (let t = 0; t < 25000; t += 250) {
        const tr = A.contentDocument?.getElementById("pc-vfx-chain-tracker")
        if (!tr || tr.classList.contains("is-complete")) break
        await sleep(250)
      }
      await sleep(600)
    }
    watch = startMotionWatch(A) // 動きの点検（#972）。盤面の差し替えが終わってから見始める
    await scene.run(c)
    // 演出の伏せ（#game.vfx-choice-defer）の最中は選択UIが透明（opacity: 0）のままで、
    // このまま監査・撮影するとシートが空に見える。spread7 はマジック演出のキューが
    // 終わるまで数秒かかるので、伏せが解けるまで待ってから監査する（最大20秒）。
    // 伏せ自体は #923 の仕様（演出中に選択UIを出してネタバレしないため）で、バグではない
    for (let t = 0; t < 20000; t += 250) {
      if (!A.contentDocument?.getElementById("game")?.classList.contains("vfx-choice-defer")) break
      await sleep(250)
    }
    const pressed = scene.pressOne ? [...auditCardPick(A).map((x) => `押す前: ${x}`), ...(await pressOneCard(A))] : []
    const rawMotion = await watch.stop()
    const motion = scene.expectNoStateVfx
      ? rawMotion.filter((m) => !/^演出なし: (?:自分の|相手の).*(コア|Lv|BP)/.test(m))
      : rawMotion
    const shown = W && W.parentElement === cell ? W : A
    const gameEl = shown.contentDocument.getElementById("game")
    const found = [...(!gameEl || gameEl.classList.contains("hidden") ? [] : audit(shown)), ...auditCardPick(shown), ...pressed, ...motion]
    c.notes.push(...auditControlWidth(shown))
    head.dataset.issues = JSON.stringify(found)
    head.dataset.motion = JSON.stringify(motion)
    if (found.length > 0) { issues.push(`${scene.name} / ${size.name}：${found.join("、")}`); renderIssues() }
    log(found.length > 0 ? "最後まで進んだ／崩れ：" + found.join("、") : "最後まで進んだ", found.length === 0)
    if (c.notes.length > 0) head.textContent += "\n" + c.notes.join("\n")
  } catch (e) {
    if (watch) await watch.stop().catch(() => [])
    head.dataset.issues = JSON.stringify(["止まった：" + e.message])
    log("止まった：" + e.message, false)
  } finally {
    if (W && W.parentElement !== cell && !location.search.includes("scene=")) W.remove()
    if (B && !location.search.includes("scene=")) B.remove() // 1枚撮りでは相手役を残す（消すと「相手の接続が切れました」が写る）
  }
}

// カードから選ぶ欄の場面は「1枚押した後」も並べる（場面ID＋Pressed）
for (const id of ["lampOpen", "orderOpen", "originPickTrash", "accelPickHandOrField", "oppHandPick", "bs43U14cKouutsusemi", "bs43X04KeepPick", "handMultiCounterClear", "pickMany7", "pickSame3", "pickLongText", "pickNoDecline", "pickWatchOpen", "pickWatchKouutsusemi"]) {
  const sc = SCENES.find((s) => s.id === id)
  SCENES.push({ ...sc, id: `${id}Pressed`, name: `${sc.name}（1枚押した後）`, pressOne: true })
}

// カードプールルール試作の5場面（docs/design/CARD_POOL_UI.md §5 の点検用）
{
  const loadDeckPage = async (c, url = "/deck.html") => {
    const frame = c.A.defaultView.frameElement
    if (!frame) throw new Error("iframe が見つからない")
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("デッキビルダーの読み込みがタイムアウト")), 10000)
      frame.addEventListener("load", () => { clearTimeout(timer); resolve() }, { once: true })
      frame.contentWindow.location.href = url
    })
    const doc = frame.contentDocument
    const win = frame.contentWindow
    for (let i = 0; i < 60 && !doc.querySelector(".pool .tile"); i++) await sleep(150)
    if (!doc.querySelector(".pool .tile")) throw new Error("カード一覧が読み込まれない")
    return { doc, win }
  }
  const openRuleModalFromSelect = async (doc, win) => {
    if (win.innerWidth < 900) {
      doc.querySelector(".msearch")?.click()
      await sleep(250)
    }
    const sel = doc.querySelector(".eraitem select")
    if (!sel) throw new Error("ルール選択欄が見つからない")
    sel.value = "__create__"
    sel.dispatchEvent(new win.Event("change", { bubbles: true }))
    for (let i = 0; i < 20 && !doc.querySelector('[role="dialog"]'); i++) await sleep(100)
    const dlg = doc.querySelector('[role="dialog"]')
    if (!dlg) throw new Error("ルールを作るダイアログが開かない")
    await sleep(150)
    return dlg
  }
  const checkDialogRules = (dlg, win, notes) => {
    const isMob = win.innerWidth < 900
    const dlgRect = dlg.getBoundingClientRect()
    if (dlgRect.right > win.innerWidth + 1 || dlgRect.bottom > win.innerHeight + 1) {
      throw new Error(`ダイアログが画面外にはみ出し: right=${Math.round(dlgRect.right)}/${win.innerWidth} bottom=${Math.round(dlgRect.bottom)}/${win.innerHeight}`)
    }
    const foot = dlg.querySelector(".winfoot")
    if (!foot) throw new Error("フッター(.winfoot)が無い")
    const footRect = foot.getBoundingClientRect()
    if (footRect.bottom > win.innerHeight + 1 || footRect.top < 0) {
      throw new Error(`フッターが画面外: top=${Math.round(footRect.top)} bottom=${Math.round(footRect.bottom)}/${win.innerHeight}`)
    }
    if (isMob && footRect.bottom < win.innerHeight - 24) {
      throw new Error(`スマホでフッターが下に固定されていない: bottom=${Math.round(footRect.bottom)}/${win.innerHeight}`)
    }
    const footBtns = [...foot.querySelectorAll("button")]
    for (const b of footBtns) {
      const r = b.getBoundingClientRect()
      if (isMob && r.height < 44) throw new Error(`スマホのフッターボタンが44px未満: ${b.textContent?.trim()}=${Math.round(r.height)}px`)
      if (b.scrollWidth > b.clientWidth + 2) throw new Error(`フッターボタン文字切れ: ${b.textContent?.trim()}`)
      const lh = parseFloat(win.getComputedStyle(b).lineHeight) || 20
      if (r.height > Math.max(52, lh * 2.4)) throw new Error(`フッターボタンが2行に折れた: ${b.textContent?.trim()}=${Math.round(r.height)}px`)
    }
    for (const b of dlg.querySelectorAll(".mode-row button")) {
      const r = b.getBoundingClientRect()
      if (r.height > 48) throw new Error(`ボタンが2行に折れた: ${b.textContent?.trim()}=${Math.round(r.height)}px`)
      if (b.scrollWidth > b.clientWidth + 2) throw new Error(`ボタン文字切れ: ${b.textContent?.trim()}`)
    }
    const body = dlg.querySelector(".winbody")
    if (body && body.scrollWidth > body.clientWidth + 2) {
      throw new Error(`ダイアログ本文が横にはみ出し: ${body.scrollWidth}/${body.clientWidth}`)
    }
    notes.push(`dialog=${Math.round(dlgRect.width)}x${Math.round(dlgRect.height)} footBottom=${Math.round(footRect.bottom)}/${win.innerHeight} footBtns=${footBtns.map((b) => `${b.textContent?.trim()}(${Math.round(b.getBoundingClientRect().height)}px)`).join(",")}`)
  }
  const make30Names = (cards) => {
    const seen = new Set()
    const out = []
    for (const card of cards) {
      if (!seen.has(card.name)) {
        seen.add(card.name)
        out.push(card.name)
        if (out.length >= 30) break
      }
    }
    return out
  }
  SCENES.push(
    {
      id: "deckPoolRuleNone", name: "29a カードプール：ルールなし（見出し以外変化なし）",
      board: standby,
      run: async (c) => {
        c.A.defaultView.localStorage.removeItem("bs_build_era")
        c.A.defaultView.localStorage.removeItem("bs_card_pool_rules")
        const { doc, win } = await loadDeckPage(c)
        const label = doc.querySelector(".eraitem .label")?.textContent?.trim()
        if (label !== "ルール") throw new Error(`見出しが「ルール」でない: ${label}`)
        if ([...doc.querySelectorAll(".eraitem button")].length > 0) throw new Error("ルールなし時に「直す」ボタンが出ている")
        if (doc.documentElement.scrollWidth > win.innerWidth + 1) throw new Error(`横はみ出し: ${doc.documentElement.scrollWidth}/${win.innerWidth}`)
        c.notes.push(`見出し=${label}・直すボタンなし・横はみ出しなし OK`)
      },
    },
    {
      id: "deckPoolRuleCreateEmpty", name: "29b カードプール：ルールを作る欄（空）",
      board: standby,
      run: async (c) => {
        c.A.defaultView.localStorage.removeItem("bs_build_era")
        c.A.defaultView.localStorage.removeItem("bs_card_pool_rules")
        const { doc, win } = await loadDeckPage(c)
        const dlg = await openRuleModalFromSelect(doc, win)
        const headCloseBtns = dlg.querySelectorAll(".winhead button").length
        if (headCloseBtns > 0) throw new Error(`ヘッダーに閉じるボタンがある（入口2つ）: ${headCloseBtns}`)
        checkDialogRules(dlg, win, c.notes)
      },
    },
    {
      id: "deckPoolRuleSets", name: "29c カードプール：商品を選ぶ一覧（50以上）",
      board: standby,
      run: async (c) => {
        c.A.defaultView.localStorage.removeItem("bs_build_era")
        c.A.defaultView.localStorage.removeItem("bs_card_pool_rules")
        const { doc, win } = await loadDeckPage(c)
        const dlg = await openRuleModalFromSelect(doc, win)
        const pickBtn = [...dlg.querySelectorAll(".mode-row button")].find((b) => b.textContent?.trim() === "選ぶ")
        if (!pickBtn) throw new Error("「選ぶ」ボタンが見つからない")
        pickBtn.click()
        await sleep(200)
        const setCount = dlg.querySelectorAll(".set-chip").length
        if (setCount < 50) throw new Error(`商品チップが50未満: ${setCount}`)
        checkDialogRules(dlg, win, c.notes)
        c.notes.push(`商品数=${setCount}件 OK`)
      },
    },
    {
      id: "deckPoolRule30Cards", name: "29d カードプール：カード名を30件足したところ",
      board: standby,
      run: async (c) => {
        const res = await fetch("/api/cards")
        const allCards = await res.json()
        const names30 = make30Names(allCards)
        const ruleObj = {
          id: "test_rule_30",
          name: "テスト30件ルール",
          rule: {
            regulation: { from: 0, to: 5, banlist: true },
            sets: null,
            banned: names30.slice(0, 10),
            limits: [
              ...names30.slice(10, 20).map((name) => ({ name, max: 1 })),
              ...names30.slice(20, 30).map((name) => ({ name, max: 2 })),
            ],
          },
        }
        c.A.defaultView.localStorage.setItem("bs_card_pool_rules", JSON.stringify([ruleObj]))
        c.A.defaultView.localStorage.setItem("bs_build_era", "custom:test_rule_30")
        const { doc, win } = await loadDeckPage(c)
        const editBtn = [...doc.querySelectorAll(".eraitem button")].find((b) => b.offsetParent !== null)
        if (!editBtn) throw new Error("「直す」ボタンが見つからない")
        editBtn.click()
        for (let i = 0; i < 20 && !doc.querySelector('[role="dialog"]'); i++) await sleep(100)
        const dlg = doc.querySelector('[role="dialog"]')
        if (!dlg) throw new Error("ルールを直すダイアログが開かない")
        await sleep(150)
        const rows = [...dlg.querySelectorAll(".entry-row")]
        if (rows.length !== 30) throw new Error(`カード行が30件でない: ${rows.length}`)
        const dlgRect = dlg.getBoundingClientRect()
        for (const r of rows) {
          const rr = r.getBoundingClientRect()
          if (rr.right > dlgRect.right + 1) throw new Error(`カード行がダイアログから横はみ出し: ${Math.round(rr.right)}/${Math.round(dlgRect.right)}`)
        }
        rows[29].scrollIntoView({ block: "end" })
        await sleep(150)
        checkDialogRules(dlg, win, c.notes)
        c.notes.push(`カード30件・はみ出し無し OK`)
      },
    },
    {
      id: "deckPoolRuleDeckNg", name: "29e カードプール：作ったルール＋使えないカード3種のデッキ",
      board: standby,
      run: async (c) => {
        const ruleObj = {
          id: "test_rule_ng3",
          name: "BS01+BS14特別ルール",
          rule: {
            regulation: { from: 0, to: 5, banlist: true },
            sets: ["BS01", "BS14"],
            banned: ["ロクケラトプス"],
            limits: [{ name: "グリプ・ハンズ", max: 2 }],
          },
        }
        const deckName = "ルール確認デッキ"
        const cards = {
          "BS01-002": 1, // ロクケラトプス（独自禁止）
          "BS01-030": 3, // グリプ・ハンズ（独自制限2超過）
          "BS12-083": 1, // マジックランプ（使えない商品）
          "BS01-001": 3, "BS01-003": 3, "BS01-004": 3, "BS01-005": 3,
          "BS01-006": 3, "BS01-007": 3, "BS01-008": 3, "BS01-009": 3,
          "BS01-010": 3, "BS01-011": 3, "BS01-012": 3, "BS01-013": 2,
        }
        c.A.defaultView.localStorage.setItem("bs_card_pool_rules", JSON.stringify([ruleObj]))
        c.A.defaultView.localStorage.setItem("bs_build_era", "custom:test_rule_ng3")
        c.A.defaultView.localStorage.setItem("bsweb:decks", JSON.stringify([
          { name: deckName, cards, updatedAt: "2026-12-26T00:00:00.000Z" },
        ]))
        const { doc, win } = await loadDeckPage(c, `/deck.html?deck=${encodeURIComponent(deckName)}`)
        if (win.innerWidth < 900) {
          doc.querySelector(".mdeck")?.click()
          await sleep(250)
        }
        for (let i = 0; i < 30 && !doc.querySelector(".era-check.ng"); i++) await sleep(150)
        const box = doc.querySelector(".era-check.ng")
        if (!box) throw new Error("デッキ欄のルール違反枠(.era-check.ng)が出ていない")
        const title = box.querySelector("b")?.textContent?.trim() || ""
        const items = [...box.querySelectorAll("li")].map((li) => li.textContent?.trim() || "")
        if (!title.includes("BS01+BS14特別ルール") || !title.includes("3件")) {
          throw new Error(`見出しが期待と違う: ${title}`)
        }
        if (items.length !== 3) throw new Error(`問題が3件でない: ${items.length}`)
        const marks = [...doc.querySelectorAll(".deckpane .era-mark")].map((el) => el.textContent?.trim())
        for (const m of ["禁止", "制限2", "時代外"]) {
          if (!marks.includes(m)) throw new Error(`デッキ欄に「${m}」の札が無い: ${marks.join(",")}`)
        }
        if (box.scrollWidth > box.clientWidth + 1) throw new Error(`ルール欄が横はみ出し: ${box.scrollWidth}/${box.clientWidth}`)
        c.notes.push(`${title} / 札=${[...new Set(marks)].join(",")} OK`)
      },
    },
    {
      id: "deckPoolRuleEdit4Btns", name: "29f カードプール：ルールを直す欄（下のボタン4つ）",
      board: standby,
      run: async (c) => {
        const ruleObj = {
          id: "test_rule_edit4",
          name: "BS01+BS14特別ルール",
          rule: {
            regulation: { from: 0, to: 5, banlist: true },
            sets: ["BS01", "BS14"],
            banned: ["ロクケラトプス"],
            limits: [{ name: "グリプ・ハンズ", max: 2 }],
          },
        }
        c.A.defaultView.localStorage.setItem("bs_card_pool_rules", JSON.stringify([ruleObj]))
        c.A.defaultView.localStorage.setItem("bs_build_era", "custom:test_rule_edit4")
        const { doc, win } = await loadDeckPage(c)
        if (win.innerWidth < 900) {
          doc.querySelector(".msearch")?.click()
          await sleep(250)
        }
        const editBtn = doc.querySelector(".eraitem button")
        if (!editBtn) throw new Error("「直す」ボタンが見つからない")
        editBtn.click()
        for (let i = 0; i < 20 && !doc.querySelector('[role="dialog"]'); i++) await sleep(100)
        const dlg = doc.querySelector('[role="dialog"]')
        if (!dlg) throw new Error("ルールを直すダイアログが開かない")
        await sleep(150)
        const footBtns = [...dlg.querySelectorAll(".winfoot button")]
        if (footBtns.length !== 4) throw new Error(`フッターボタンが4つでない: ${footBtns.length}`)
        const tops = footBtns.map((b) => Math.round(b.getBoundingClientRect().top))
        if (Math.max(...tops) - Math.min(...tops) > 4) throw new Error(`フッターの4ボタンが1行に収まっていない: tops=${tops.join(",")}`)
        checkDialogRules(dlg, win, c.notes)
        c.notes.push(`4ボタン1行 OK (${footBtns.map((b) => b.textContent?.trim()).join("・")})`)
      },
    },
    {
      id: "deckPoolRuleImport", name: "29g カードプール：共有リンクから開いた「ルールを追加」欄",
      board: standby,
      run: async (c) => {
        c.A.defaultView.localStorage.removeItem("bs_build_era")
        c.A.defaultView.localStorage.removeItem("bs_card_pool_rules")
        const payloadObj = {
          name: "共有テストルール",
          rule: {
            regulation: { from: 0, to: 5, banlist: true },
            sets: ["BS01", "BS14"],
            banned: ["ロクケラトプス"],
            limits: [{ name: "グリプ・ハンズ", max: 2 }],
          },
        }
        const bytes = new TextEncoder().encode(JSON.stringify(payloadObj))
        const cs = new CompressionStream("deflate-raw")
        const w = cs.writable.getWriter()
        w.write(bytes)
        w.close()
        const chunks = []
        const r = cs.readable.getReader()
        for (;;) {
          const { done, value } = await r.read()
          if (done) break
          if (value) chunks.push(value)
        }
        const merged = new Uint8Array(chunks.reduce((s, x) => s + x.length, 0))
        let off = 0
        for (const ch of chunks) { merged.set(ch, off); off += ch.length }
        let bin = ""
        for (let i = 0; i < merged.length; i++) bin += String.fromCharCode(merged[i])
        const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
        const { doc, win } = await loadDeckPage(c, `/deck.html#r=1.${b64}`)
        for (let i = 0; i < 30 && !doc.querySelector('[role="dialog"]'); i++) await sleep(150)
        const dlg = doc.querySelector('[role="dialog"]')
        if (!dlg) throw new Error("共有リンクから「ルールを追加」ダイアログが開かない")
        await sleep(150)
        const headText = dlg.querySelector(".winhead b")?.textContent?.trim()
        if (headText !== "ルールを追加") throw new Error(`見出しが「ルールを追加」でない: ${headText}`)
        const savedBefore = win.localStorage.getItem("bs_card_pool_rules")
        if (savedBefore && JSON.parse(savedBefore).length > 0) throw new Error("保存を押す前に localStorage へ保存されている")
        checkDialogRules(dlg, win, c.notes)
        c.notes.push(`見出し=${headText}・未保存確認 OK`)
      },
    },
  )
}

SCENES.push({
  id: "tegamotoSoulCoreToTrash",
  name: "31e 手元の BS47-050 を[ソウルコア]をトラッシュに置いて召喚する（F47-12）",
  board: () => ({
    me: base({ reserve: 2, soulCore: "reserve", tegamoto: ["BS47-050"], field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [] } }),
    opp: base(),
  }),
  run: async (c) => {
    await clickSel(c.A, isMobile(c) ? "#mat-tegamoto-self" : "#btn-my-tegamoto", 600)
    await clickSel(c.A, '#tegamoto-panel .card[data-card-id="BS47-050"], #tegamoto-panel [data-card-id="BS47-050"]', 600)
    await pressOpt(c.A, "[ソウルコア]をトラッシュに置いて召喚する", 600)
    await waitSel(c.A, "#choice-options .pay-sheet")
    c.notes.push("手元 BS47-050：ソウルコアをトラッシュに置いて召喚する → 支払いシートが開く OK")
  },
})

SCENES.push({
  id: "cb05ArmorShinkaFlow",
  name: "58a CB05-005 ホルスモン【アーマー進化】手札から押して戻すスピリットを選ぶ→召喚",
  phase: "attack",
  board: () => ({
    me: base({
      reserve: 2,
      hand: ["CB05-005"],
      field: {
        spirits: [
          { cardId: "CB05-001", cores: 1 },
          { cardId: "CB05-002", cores: 1 },
        ],
        nexuses: [],
      },
    }),
    opp: base({ field: { spirits: [{ cardId: FILL[0], cores: 1 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await clickSel(c.A, '#my-spirits .card[data-card-id="CB05-001"]', 600)
    if (isMobile(c)) await pressOpt(c.A, "アタック", 500)
    await press(c.B, "パス", 600)
    await clickSel(c.A, '#hand .card[data-card-id="CB05-005"]', 600)
    await pressOpt(c.A, "アーマー進化", 600)
    await waitSel(c.A, "#my-spirits .card.targetable")
    await clickSel(c.A, "#my-spirits .card.targetable", 700)
    for (let i = 0; i < 10 && ![...c.A.querySelectorAll('#my-spirits .card[data-card-id="CB05-005"]')].some(vis); i++) {
      const handTarget = [...c.A.querySelectorAll("#hand .card.targetable")].find(vis)
      if (handTarget) { handTarget.click(); await sleep(600); continue }
      const nextBtn = [...c.A.querySelectorAll('#choice-options .pay-sheet [data-ps="next"]')].find((b) => vis(b) && !b.disabled)
      if (nextBtn) { nextBtn.click(); await sleep(600); continue }
      const sub = [...c.A.querySelectorAll('#choice-options .pay-sheet [data-ps="submit"], #choice-options .pay-sheet button[data-btn-role="primary"]')].find((b) => vis(b) && !b.disabled)
      if (sub) { sub.click(); await sleep(600); continue }
      const lvBtn = [...c.A.querySelectorAll("#choice-options button")].find((b) => vis(b) && !b.disabled && /^(Lv1|次へ|決定|召喚)/.test((b.textContent || "").trim()))
      if (lvBtn) { lvBtn.click(); await sleep(600); continue }
      await sleep(300)
    }
    await waitSel(c.A, '#my-spirits .card[data-card-id="CB05-005"]')
    c.notes.push("CB05-005 ホルスモン：【アーマー進化】戻すスピリット選択→召喚完了 OK")
  },
})

SCENES.push({
  id: "cb05D3ArmorSub",
  name: "58b CB05-056 D-3（Lv2）の疲労で【アーマー進化】の手札戻しを代替する選択",
  phase: "attack",
  board: () => ({
    me: base({
      reserve: 2,
      hand: ["CB05-005"],
      field: {
        spirits: [{ cardId: "CB05-001", cores: 1 }],
        nexuses: [{ cardId: "CB05-056", cores: 2 }],
      },
    }),
    opp: base({ field: { spirits: [{ cardId: FILL[0], cores: 1 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await clickSel(c.A, '#my-spirits .card[data-card-id="CB05-001"]', 600)
    if (isMobile(c)) await pressOpt(c.A, "アタック", 500)
    await press(c.B, "パス", 600)
    await clickSel(c.A, '#hand .card[data-card-id="CB05-005"]', 600)
    await pressOpt(c.A, "アーマー進化", 600)
    await waitSel(c.A, "#choice-options button")
    c.notes.push("CB05-056 D-3：疲労代替／手札戻しの2択が表示される OK")
  },
})

// BSC33-X03/X04/X05（#2125 C-18/C-19/C-20）の点検場面
// 召喚の支払いシート→対象選択→確認までを押し切る共通ドライバ。
// declare があれば支払い個数の宣言でそのボタンを押す（X04）
async function driveBsc33(c, done, declare) {
  let declared = !declare
  for (let i = 0; i < 28; i++) {
    if (done() && ![...c.A.querySelectorAll("#choice-options button")].some(vis)) return declared
    if (!declared) {
      const btn = [...c.A.querySelectorAll("#choice-options button")].find((e) => vis(e) && (e.textContent || "").trim() === declare)
      if (btn) { btn.click(); await sleep(700); declared = true; continue }
    }
    // 置くコアの段（−／＋と召喚）では、先に＋で1個置いてから召喚を押す
    if (!c.__bsc33plus && [...c.A.querySelectorAll("#choice-options .pay-sheet button")].some((b) => vis(b) && (b.textContent || "").trim() === "召喚")) {
      c.__bsc33plus = true
      if (await pressOpt(c.A, "＋", 400)) continue
    }
    const sheetBtns = [...c.A.querySelectorAll("#choice-options .pay-sheet button")].filter((b) => vis(b) && !b.disabled)
    const primary = sheetBtns.find((b) => ["召喚", "確定", "次へ", "この支払いで確定", "決定"].includes((b.textContent || "").trim()))
    if (primary) { await press(c.A, (primary.textContent || "").trim(), 900); continue }
    if (c.A.querySelector("#choice-options .pay-sheet")) { if (await pressOpt(c.A, "＋", 300)) continue }
    const target = [...c.A.querySelectorAll("#opp-spirits .card.targetable, #my-spirits .card.targetable, #my-grandwalkers .card.targetable")].find(vis)
    if (target && !c.A.querySelector("#choice-options .pay-sheet")) { target.click(); await sleep(700); continue }
    if (!(await acceptChoice(c.A))) await sleep(400)
  }
  return declared
}
const onMyField = (c, cardId) => [...c.A.querySelectorAll("#my-spirits .card")].some((e) => e.dataset.cardId === cardId || (e.textContent || "").includes(cardId))
SCENES.push({
  id: "bsc33x03NoHandGain",
  name: "44 BSC33-X03 召喚時：デッキ上へ戻し、プロデューサー創界神のコア3個を払う確認",
  board: () => ({
    // プロデューサー創界神（BSC33-CP01/CP02）は未実装のため、画像のある黄創界神の cardId を借りて名前だけ差し替える
    debugCards: [{
      cardId: "BSC32-028", name: "プロデューサーアレックス", type: "nexus", nexusKind: "grandwalker",
      colors: ["yellow"], cost: 0, reduction: [], symbol: ["yellow"], family: ["創界神"],
      levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 3, bp: 0 }], effects: [],
      oracle: { targets: [{ cardType: "spirit", family: ["想獣", "十冠", "神皇"] }], limit: { per: "turn", on: ["summonOrKourin"] } },
    }],
    me: base({ reserve: 12, hand: ["BSC33-X03"], field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [], grandwalkers: [{ cardId: "BSC32-028", cores: 3 }] } }),
    opp: base({ field: { spirits: [{ cardId: "BS01-002", cores: 2 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await play(c, "BSC33-X03", "召喚")
    await driveBsc33(c, () => onMyField(c, "BSC33-X03"))
    if (!onMyField(c, "BSC33-X03")) throw new Error("X03が場に出ていない")
    c.notes.push("X03召喚→戻す対象選択→支払い確認まで完走 OK（noHandGain の状態表示は無い）")
  },
})
SCENES.push({
  id: "bsc33x04RepeatPay",
  name: "45 BSC33-X04 召喚時：黄創界神のコア支払い個数の宣言と配分",
  board: () => ({
    me: base({ reserve: 12, hand: ["BSC33-X04"], field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [], grandwalkers: [{ cardId: "BSC32-028", cores: 3 }] } }),
    opp: base({ field: { spirits: [{ cardId: "BS01-002", cores: 6 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await play(c, "BSC33-X04", "召喚")
    const declared = await driveBsc33(c, () => onMyField(c, "BSC33-X04"), "1個")
    if (!declared) throw new Error("支払い個数の宣言（1個）が出ていない")
    if (!onMyField(c, "BSC33-X04")) throw new Error("X04が場に出ていない")
    c.notes.push("X04召喚→1個宣言→配分まで完走 OK")
  },
})
SCENES.push({
  id: "bsc33x05GodKourin",
  name: "46 BSC33-X05 《神煌臨》：セイクレア・メトゥームに重ねて煌臨時でデッキの下へ",
  phase: "attack",
  board: () => ({
    me: base({ reserve: 6, soulCore: "reserve", hand: ["BSC33-X05"], field: { spirits: [{ cardId: "BSC33-037", cores: 1 }], nexuses: [] } }),
    opp: base({ field: { spirits: [{ cardId: "BS01-002", cores: 3 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await clickSel(c.A, '#my-spirits .card[data-card-id="BSC33-037"].clickable', 1200)
    await pressOpt(c.B, "パス", 900)
    await waitSel(c.A, '#hand .card[data-card-id="BSC33-X05"].usable')
    await clickSel(c.A, '#hand .card[data-card-id="BSC33-X05"]', 800)
    if (isMobile(c)) await press(c.A, "煌臨", 900)
    await sleep(800)
    const hostTarget = [...c.A.querySelectorAll('#my-spirits .card[data-card-id="BSC33-037"].targetable')].find(vis)
    if (hostTarget) { hostTarget.click(); await sleep(900) }
    await driveBsc33(c, () => onMyField(c, "BSC33-X05"))
    if (!onMyField(c, "BSC33-X05")) throw new Error("X05が重なっていない")
    c.notes.push("X05神煌臨→煌臨時対象選択まで完走 OK")
  },
})

SCENES.push({
  id: "bsc33042Trickster",
  name: "47 BSC33-042 トリックスター：ライフ減少後のバーストで自身＋手札の冬の装いを同時召喚",
  turn: "opp",
  phase: "attack",
  board: () => ({
    me: base({ reserve: 10, burst: "BSC33-042", hand: ["BSC33-001"], field: { spirits: [], nexuses: [], grandwalkers: [{ cardId: "BSC33-CP01", cores: 5 }] } }),
    opp: base({ field: { spirits: [{ cardId: "BS01-002", cores: 1 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await clickSel(c.B, '#my-spirits .card[data-card-id="BS01-002"]', 700)
    if (isMobile(c)) await pressOpt(c.B, "アタック", 500)
    await press(c.A, "パス", 700)
    await press(c.B, "パス", 700)
    await press(c.A, "ライフで受ける", 900)
    await press(c.A, "発動する", 900)
    // 候補一覧（手札／バースト）から両方選び、置くコアは最小で確定する
    for (let i = 0; i < 24; i++) {
      if (onMyField(c, "BSC33-042") && onMyField(c, "BSC33-001") && ![...c.A.querySelectorAll("#choice-options button")].some(vis)) break
      const btns = [...c.A.querySelectorAll("#choice-options button")].filter((b) => vis(b) && !b.disabled)
      const cand = btns.find((b) => /トリックスター（バースト）|エマ・ジーン（手札）/.test(b.textContent || ""))
      if (cand) { cand.click(); await sleep(700); continue }
      const core = btns.find((b) => (b.textContent || "").trim() === "コア1個（Lv1）")
      if (core) { core.click(); await sleep(700); continue }
      // PC の置くコアの段は支払いシート（＋で1個置いてから召喚）
      const sheet = btns.filter((b) => b.closest(".pay-sheet"))
      const summonBtn = sheet.find((b) => (b.textContent || "").trim() === "召喚")
      if (summonBtn) { summonBtn.click(); await sleep(700); continue }
      const plus = sheet.find((b) => (b.textContent || "").trim() === "＋")
      if (plus) { plus.click(); await sleep(500); continue }
      if (!(await acceptChoice(c.A))) await sleep(400)
    }
    if (!onMyField(c, "BSC33-042") || !onMyField(c, "BSC33-001")) throw new Error("トリックスター＋エマ・ジーンが場に出ていない")
    c.notes.push("BSC33-042：候補一覧（バースト／手札）→両方召喚→プロデューサーからコア移動まで完走 OK")
  },
})

// BSC32-027 ライラ・エイプリル（#2125 C-8）の点検場面
SCENES.push({
  id: "bsc32027Layla",
  name: "48 BSC32-027 ライラ Lv2：相手のスピリット/アルティメットがペンタンとして表示される",
  board: () => ({
    me: base({ reserve: 10, field: { spirits: [{ cardId: "BSC22-052", cores: 1 }], nexuses: [], grandwalkers: [{ cardId: "BSC32-027", cores: 10 }] } }),
    opp: base({ field: { spirits: [{ cardId: "BS01-002", cores: 3 }], ultimates: [{ cardId: "BS30-043", cores: 5 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await sleep(800)
    const text = c.A.body.textContent || ""
    if (!text.includes("ペンタン")) throw new Error("相手の場にペンタン表示が無い")
    c.notes.push("BSC32-027：Lv2で相手のスピリット/アルティメットがペンタン表示 OK")
  },
})

// BSC32残り4枚（#2125）の点検場面
SCENES.push({
  id: "bsc32003Koganehime",
  name: "47 BSC32-003 コガネヒメ召喚（疲労スピリットのコア除去不可・重疲労置換）",
  board: () => ({
    me: base({ reserve: 12, hand: ["BSC32-003"], field: { spirits: [{ cardId: "BS01-002", cores: 2 }], nexuses: [] } }),
    opp: base({ field: { spirits: [{ cardId: "BS01-002", cores: 3, isRested: true }], nexuses: [] } }),
  }),
  run: async (c) => {
    await play(c, "BSC32-003", "召喚")
    await driveBsc33(c, () => onMyField(c, "BSC32-003"))
    if (!onMyField(c, "BSC32-003")) throw new Error("コガネヒメが場に出ていない")
    c.notes.push("コガネヒメ召喚まで完走 OK")
  },
})
SCENES.push({
  id: "bsc32007Kankuu",
  name: "48 BSC32-007 カンクウ召喚（ドロー→破棄→オープン）",
  board: () => ({
    me: base({ reserve: 12, hand: ["BSC32-007", "BS01-002"], field: { spirits: [{ cardId: "BS01-002", cores: 2 }], nexuses: [] } }),
    opp: base({ field: { spirits: [{ cardId: "BS01-002", cores: 2 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await play(c, "BSC32-007", "召喚")
    await driveBsc33(c, () => onMyField(c, "BSC32-007"))
    if (!onMyField(c, "BSC32-007")) throw new Error("カンクウが場に出ていない")
    c.notes.push("カンクウ召喚→破棄・オープン選択まで完走 OK")
  },
})
SCENES.push({
  id: "bsc32034Haisha",
  name: "49 BSC32-034 敗者必滅をメインで使ってフィールドに置く",
  board: () => ({
    me: base({ reserve: 12, hand: ["BSC32-034"], field: { spirits: [{ cardId: "BS01-002", cores: 2 }], nexuses: [] } }),
    opp: base({ field: { spirits: [{ cardId: "BS03-068", cores: 1 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await play(c, "BSC32-034", "使用")
    await pressOpt(c.A, "メイン効果を使う", 600)
    await driveBsc33(c, () => c.A.querySelector('#my-field-magic .card[data-card-id="BSC32-034"], .card[data-card-id="BSC32-034"]') !== null)
    c.notes.push("敗者必滅の使用まで完走 OK")
  },
})
SCENES.push({
  id: "bsc32039Ikeike",
  name: "50 BSC32-039 いけいけスピリットやってちょーだいで【粉砕】持ちを指定",
  board: () => ({
    me: base({ reserve: 12, hand: ["BSC32-039"], field: { spirits: [{ cardId: "BS03-080", cores: 2 }], nexuses: [] } }),
    opp: base({ field: { spirits: [{ cardId: "BS01-002", cores: 2 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await play(c, "BSC32-039", "使用")
    await pressOpt(c.A, "メイン効果を使う", 600)
    await driveBsc33(c, () => ![...c.A.querySelectorAll('#hand .card[data-card-id="BSC32-039"]')].some(vis))
    if ([...c.A.querySelectorAll('#hand .card[data-card-id="BSC32-039"]')].some(vis)) throw new Error("039を使えていない")
    c.notes.push("039使用→指定先選択まで完走 OK")
  },
})
SCENES.push({
  id: "exhaustThenReturn",
  name: "47 CB04-074 2体を疲労させ、その後手札に戻す：最後に選んだ1体も疲労してから戻る",
  board: () => ({
    me: base({ reserve: 8, hand: ["CB04-074"], field: { spirits: [{ cardId: "CB04-002", cores: 1 }], nexuses: [] } }),
    opp: base({ field: { spirits: [{ cardId: "BS01-002", cores: 1 }, { cardId: "BS01-002", cores: 1 }, { cardId: "BS01-002", cores: 1 }], nexuses: [] } }),
  }),
  run: async (c) => {
    await play(c, "CB04-074", "使用")
    for (let i = 0; i < 12 && c.A.querySelectorAll("#opp-spirits .card.targetable").length === 0; i++) await sleep(500)
    const pick = async () => { const el = [...c.A.querySelectorAll("#opp-spirits .card.targetable")].find(vis); if (!el) throw new Error("疲労させる相手を選べない"); const id = el.dataset.instanceId; el.click(); return id }
    await pick(); await sleep(2500)
    const last = await pick()
    let restedAt = -1, leftAt = -1
    for (let t = 0; t < 60; t++) {
      const el = c.A.querySelector(`.card[data-instance-id="${last}"]`)
      if (restedAt < 0 && el && el.classList.contains("rested")) restedAt = t
      if (leftAt < 0 && !el) { leftAt = t; break }
      await sleep(100)
    }
    if (restedAt < 0 || leftAt < restedAt + 4) throw new Error(`最後に選んだカードの疲労が見えない（疲労 ${restedAt} 離れる ${leftAt}）`)
    c.notes.push(`最後に選んだカード：疲労して ${(leftAt - restedAt) / 10} 秒後に手札へ`)
  },
})
SCENES.push({
  id: "reviveSourceCard",
  name: "48 SD27-003 ほかのスピリットをフィールドに残す確認：残す効果を持つカードの効果文が出る",
  board: () => ({
    me: base({ field: { spirits: [{ cardId: "SD27-003", cores: 1 }, { cardId: "BS01-002", cores: 1 }], nexuses: [] } }),
    opp: base({ field: { spirits: [{ cardId: "BS32-X01", cores: 3 }], nexuses: [] } }),
  }),
  phase: "attack",
  turn: "opp",
  run: async (c) => {
    await clickSel(c.B, '#my-spirits .card[data-card-id="BS32-X01"].clickable', 1500)
    for (let i = 0; i < 20 && !c.A.querySelector('.choice-ctx-source[data-card-id="SD27-003"]'); i++) {
      const t = [...c.B.querySelectorAll('#opp-spirits .card[data-card-id="BS01-002"].targetable')].find(vis); if (t && !t.classList.contains("selected")) t.click()
      await sleep(400); await pressOpt(c.B, "決定", 400)
    }
    const chip = c.A.querySelector(".choice-ctx-source")
    if (!chip || chip.dataset.cardId !== "SD27-003") throw new Error(`残す効果のカードが出ていない（${chip && chip.dataset.cardId}）`)
    c.notes.push(`案内：${c.A.querySelector(".choice-ctx-prompt")?.textContent}`)
  },
})

for (const hit of [true, false]) SCENES.push({
  id: hit ? "revealTaken" : "revealNoMatch",
  name: hit ? "49 SD47-004 アクセル：手札に加えたカードも「手札へ」の印つきで並ぶ" : "50 SD47-004 アクセル：条件に合うカードが無いとき、そう伝える",
  board: () => ({
    me: base({ reserve: 3, hand: ["SD47-004"], deck: hit ? ["BS01-002", "SD47-002", "BS01-030", "BS17-010", GRIP] : ["BS01-002", "BS01-030", "BS17-010", "BS17-019", GRIP], field: { spirits: [], nexuses: [] } }),
    opp: base({ field: { spirits: [], nexuses: [] } }),
  }),
  run: async (c) => {
    await clickSel(c.A, '#hand .card[data-card-id="SD47-004"]', 800)
    if (isMobile(c)) await press(c.A, "アクセルを使う", 900)
    await pressOpt(c.A, "決定", 900)
    const orderShown = () => /戻す順番/.test(c.A.querySelector(".card-pick-ask")?.textContent || "")
    for (let i = 0; i < 12 && !orderShown(); i++) if (!(await acceptChoice(c.A))) await sleep(500)
    if (!orderShown()) throw new Error("戻す順番の欄が出ない")
    await sleep(1500)
    const taken = [...c.A.querySelectorAll(".card-pick-card.is-taken")]
    const ask = c.A.querySelector(".card-pick-ask").textContent
    if (hit && !(taken.length === 1 && /手札へ/.test(taken[0].textContent))) throw new Error("手札に加えたカードが並んでいない")
    if (!hit && !/該当なし/.test(ask)) throw new Error("該当なしが出ていない")
    c.notes.push(ask)
  },
})

SCENES.push({
  id: "cb06041ExtraExclude",
  name: "51 CB06-041：除外するトラッシュのスピリットカード13枚を選ぶ画面",
  board: () => ({
    me: base({
      reserve: 20,
      hand: ["CB06-041"],
      trashCards: [...Array(8).fill("BS01-002"), ...Array(7).fill("BS01-030")],
      field: { spirits: [], nexuses: [] },
    }),
    opp: base({ field: { spirits: [], nexuses: [] } }),
  }),
  run: async (c) => {
    await clickSel(c.A, '#hand .card[data-card-id="CB06-041"]', 900)
    if (isMobile(c)) await press(c.A, "召喚する", 900)
    await waitSel(c.A, '#choice-options button[data-ex-group]', 2000)
    for (let i = 0; i < 4; i++) { c.A.querySelector('#choice-options button[data-ex-group="0"]')?.click(); await sleep(80) }
    for (let i = 0; i < 3; i++) { c.A.querySelector('#choice-options button[data-ex-group="1"]')?.click(); await sleep(80) }
    await sleep(300)
    const confirm = c.A.querySelector('#choice-options button[data-ex-confirm]')
    const ask = c.A.querySelector('#targeting-info')?.textContent || ""
    if (!confirm || !/7\/13枚/.test(confirm.textContent || "")) throw new Error(`進捗表示が合わない（${confirm && confirm.textContent}）`)
    if (!confirm.disabled) throw new Error("13枚未満なのに決定ボタンが押せる状態になっている")
    c.notes.push(`${ask} / ${confirm.textContent}`)
  },
})

// 創界神ネクサスの合体と【転神】の画面試作（docs/design/SAGA_BRAVE.md §4。まだ【転神】・神話ブレイヴのカードが無いので、絵のある実在カード番号を借りる）
const tenshinProtoCards = () => [
  {
    cardId: "BS44-X07", name: "創界神アポローン（試作）", type: "nexus", nexusKind: "grandwalker",
    colors: ["red"], cost: 2, reduction: [], symbol: ["god"], family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    effect: "【転神：1】フラッシュ/メイン：このネクサスのコア1個をボイドに置くことで、このターンの間、このネクサスをBP5000のスピリットとしても扱う。",
    effects: [
      {
        id: "proto-gw-a-tenshin", kind: "activated", keyword: "tenshin", timing: "both", levels: [1],
        action: { type: "pay", cost: { type: "grandwalkerCores", count: 1 }, then: { type: "tenshin", bp: 5000, until: "turn" } },
      },
    ],
  },
  {
    cardId: "BS44-X09", name: "創界神アルテミス（試作）", type: "nexus", nexusKind: "grandwalker",
    colors: ["white"], cost: 2, reduction: [], symbol: ["god"], family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    effect: "【転神：1】フラッシュ/メイン：このネクサスのコア1個をボイドに置くことで、このターンの間、このネクサスをBP6000のスピリットとしても扱う。",
    effects: [
      {
        id: "proto-gw-b-tenshin", kind: "activated", keyword: "tenshin", timing: "both", levels: [1],
        action: { type: "pay", cost: { type: "grandwalkerCores", count: 1 }, then: { type: "tenshin", bp: 6000, until: "turn" } },
      },
    ],
  },
  {
    cardId: "BS17-057", name: "ギョクジーグ（神話ブレイヴ試作）", type: "brave", braveKind: "saga",
    colors: ["red"], cost: 4, reduction: ["red", "red"], symbol: ["red"], family: ["神話"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    bpBonus: 4000,
    braveCondition: { minCost: 3 },
    nexusBraveCondition: { side: "own" },
    effect: "合体条件：自分の創界神ネクサス",
    effects: [],
  },
]

SCENES.push({
  id: "tenshinProtoA",
  name: "65a 試作A：合体した創界神ネクサス（【転神】していない）",
  phase: "main",
  board: () => ({
    debugCards: tenshinProtoCards(),
    me: base({
      reserve: 5,
      field: {
        spirits: spirits(2),
        nexuses: [{ cardId: NEXUS, cores: 1 }],
        grandwalkers: [{ cardId: "BS44-X07", cores: 3, braves: ["BS17-057"] }],
      },
    }),
    opp: base({
      field: {
        spirits: spirits(2),
        nexuses: [],
        grandwalkers: [{ cardId: "BS44-X09", cores: 2, braves: ["BS17-057"] }],
      },
    }),
  }),
  run: async (c) => {
    const gw = c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X07"]')
    if (!gw) throw new Error("創界神ネクサスがネクサス段にいない")
    if (c.A.querySelector('#my-spirits .card[data-card-id="BS44-X07"]')) throw new Error("未転神の創界神がスピリット段にも出ている")
    if (!gw.classList.contains("has-brave") || !gw.querySelector(".brave-combined")) throw new Error("創界神ネクサスにブレイヴが重なっていない")
    if (isMobile(c)) { gw.click(); await sleep(400) }
    const btns = [...c.A.querySelectorAll(isMobile(c) ? "#card-dock-buttons button" : '#my-nexuses .card[data-card-id="BS44-X07"] button')].filter((b) => vis(b) && (b.textContent || "").includes("転神：1"))
    if (btns.length === 0) throw new Error("【転神：1】のボタンが出ていない")
    c.notes.push("未転神の合体創界神＋【転神：1】ボタン OK")
  },
})

SCENES.push({
  id: "tenshinProtoB",
  name: "65b 試作B：【転神】中（合体なし）＋普通のスピリット3枚",
  phase: "attack",
  board: () => ({
    debugCards: tenshinProtoCards(),
    me: base({
      reserve: 5,
      field: {
        spirits: spirits(3),
        nexuses: [{ cardId: NEXUS, cores: 1 }],
        grandwalkers: [{ cardId: "BS44-X07", cores: 3, tenshin: { bp: 5000, until: "turn" } }],
      },
    }),
    opp: base({ field: { spirits: spirits(2), nexuses: [{ cardId: NEXUS, cores: 0 }] } }),
  }),
  run: async (c) => {
    const gw = c.A.querySelector('#my-spirits .card[data-card-id="BS44-X07"]')
    if (!gw) throw new Error("【転神】中の創界神がスピリット段に移っていない")
    if (c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X07"]')) throw new Error("【転神】中の創界神が元のネクサス段にも残っている")
    const badge = [...gw.querySelectorAll(".state-badge")].find((b) => (b.textContent || "").trim() === "転神")
    if (!badge) throw new Error("状態印「転神」が出ていない")
    if (!gw.querySelector(".stat-lv") || !gw.querySelector(".stat-bp")) throw new Error("Lv または BP が出ていない")
    if (!gw.classList.contains("usable")) throw new Error("アタック可能（usable）になっていない")
    c.notes.push(`転神中スピリット段表示 OK（${gw.querySelector(".stats")?.textContent?.trim()}）`)
  },
})

SCENES.push({
  id: "tenshinProtoC",
  name: "65c 試作C：【転神】中で合体あり・疲労・スピリット7枚",
  phase: "attack",
  board: () => ({
    debugCards: tenshinProtoCards(),
    me: base({
      reserve: 5,
      field: {
        spirits: spirits(7),
        nexuses: [{ cardId: NEXUS, cores: 1 }],
        grandwalkers: [{ cardId: "BS44-X07", cores: 4, isRested: true, braves: ["BS17-057"], tenshin: { bp: 5000, until: "turn" } }],
      },
    }),
    opp: base({ field: { spirits: spirits(2), nexuses: [] } }),
  }),
  run: async (c) => {
    const gw = c.A.querySelector('#my-spirits .card[data-card-id="BS44-X07"]')
    if (!gw) throw new Error("【転神】中の合体創界神がスピリット段にいない")
    if (c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X07"]')) throw new Error("元のネクサス段にも出ている")
    if (!gw.classList.contains("rested") || !gw.classList.contains("has-brave")) throw new Error("疲労または合体の表示が付いていない")
    const bpText = gw.querySelector(".stat-bp")?.textContent || ""
    if (!bpText.includes("8000")) throw new Error(`合体後のBP(8000)が出ていない: ${bpText}`)
    const zone = c.A.querySelector("#my-spirits")
    const zr = zone.getBoundingClientRect()
    const gr = gw.getBoundingClientRect()
    if (gr.left < zr.left - 1 || gr.right > zr.right + 1) {
      throw new Error(`【転神】カードがスピリット段の表示範囲から外れている: card=[${Math.round(gr.left)},${Math.round(gr.right)}] zone=[${Math.round(zr.left)},${Math.round(zr.right)}]`)
    }
    c.notes.push(`転神＋合体＋疲労＋7体 OK（${gw.querySelector(".stats")?.textContent?.trim()}）`)
  },
})

SCENES.push({
  id: "tenshinProtoD",
  name: "65d 試作D：相手側も【転神】中で、アタックを受けてブロックを選ぶ場面",
  turn: "opp",
  phase: "attack",
  board: () => ({
    debugCards: tenshinProtoCards(),
    me: base({
      reserve: 5,
      field: {
        spirits: spirits(2),
        nexuses: [{ cardId: NEXUS, cores: 1 }],
        grandwalkers: [{ cardId: "BS44-X07", cores: 3, tenshin: { bp: 5000, until: "turn" } }],
      },
    }),
    opp: base({
      reserve: 5,
      field: {
        spirits: spirits(2),
        nexuses: [],
        grandwalkers: [{ cardId: "BS44-X09", cores: 4, tenshin: { bp: 6000, until: "turn" } }],
      },
    }),
  }),
  run: async (c) => {
    await clickSel(c.B, '#my-spirits .card[data-card-id="BS44-X09"].clickable', 900)
    await pressOpt(c.A, "パス", 700)
    await pressOpt(c.B, "パス", 700)
    const oppGw = c.A.querySelector('#opp-spirits .card[data-card-id="BS44-X09"]')
    const myGw = c.A.querySelector('#my-spirits .card[data-card-id="BS44-X07"]')
    if (!oppGw || !oppGw.classList.contains("attacker-mark")) throw new Error("相手の【転神】創界神がアタック状態でスピリット段にいない")
    if (c.A.querySelector('#opp-nexuses .card[data-card-id="BS44-X09"]')) throw new Error("相手の【転神】創界神が元のネクサス段にも残っている")
    if (!myGw || !myGw.classList.contains("usable")) throw new Error("自分の【転神】創界神がブロック候補（usable）になっていない")
    c.notes.push("相手【転神】アタック→自分【転神】ブロック選択 OK")
  },
})

SCENES.push({
  id: "onsokuGrandwalkerPay",
  name: "66 【音速】BS51-031：支払い画面で赤/緑創界神ネクサスを押して召喚コストを払う（青は押せない）",
  turn: "opp",
  phase: "attack",
  board: () => ({
    me: base({
      reserve: 0,
      hand: ["BS51-031"],
      field: {
        spirits: spirits(1, 0, 2),
        nexuses: [],
        grandwalkers: [
          { cardId: "BS44-X07", cores: 2 },
          { cardId: "BS45-X07", cores: 2 },
          { cardId: "BS45-X09", cores: 2 },
        ],
      },
    }),
    opp: base({ field: { spirits: spirits(1, 0, 1), nexuses: [] } }),
  }),
  run: async (c) => {
    await clickSel(c.B, "#my-spirits .card.clickable", 1200)
    await play(c, "BS51-031", "召喚")
    await waitSel(c.A, "#choice-options .pay-sheet")
    if (isMobile(c)) {
      const toggle = c.A.querySelector("#choice-options .pay-sheet.pay-folded .pay-sheet-toggle")
      if (toggle) { toggle.click(); await sleep(300) }
    }
    const red = c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X07"]')
    const green = c.A.querySelector('#my-nexuses .card[data-card-id="BS45-X07"]')
    const blue = c.A.querySelector('#my-nexuses .card[data-card-id="BS45-X09"]')
    if (!red?.classList.contains("targetable") || !green?.classList.contains("targetable")) throw new Error("赤/緑創界神が支払い候補として光っていない")
    if (blue?.classList.contains("targetable")) throw new Error("青創界神が支払い候補として光っている")
    red.click(); await sleep(350)
    green.click(); await sleep(350)
    const redAfter = c.A.querySelector('#my-nexuses .card[data-card-id="BS44-X07"]')
    const greenAfter = c.A.querySelector('#my-nexuses .card[data-card-id="BS45-X07"]')
    const sheetText = c.A.querySelector("#choice-options .pay-sheet")?.textContent ?? ""
    if (!/[-−]1/.test(redAfter?.textContent ?? "") && !sheetText.includes("アポローン")) throw new Error("赤創界神への割り当て表示が出ていない")
    if (!/[-−]1/.test(greenAfter?.textContent ?? "") && !sheetText.includes("ヘルメス")) throw new Error("緑創界神への割り当て表示が出ていない")
    c.notes.push("【音速】支払い：赤/緑創界神を押して割り当て、青は候補外 OK")
  },
})

SCENES.push({
  id: "burstFlashActivate",
  name: "67 セット中バーストのフラッシュ発動 BS51-027：相手アタックで「発動する」→コア除去→置き先選択→召喚（相手画面に中身は出ない）",
  turn: "opp",
  phase: "attack",
  board: () => ({
    // 創界神ディオニュソス（BS51-X09）は未実装。画像のある創界神の cardId を借りて名前だけ差し替える
    debugCards: [{
      cardId: "BS44-X07", name: "創界神ディオニュソス", type: "nexus", nexusKind: "grandwalker",
      colors: ["purple"], cost: 2, reduction: [], symbol: ["god"], family: ["創界神"],
      levels: [{ level: 1, cores: 0, bp: 0 }],
      flash: false, rarity: "M", limited: false,
      oracle: { targets: [{ cardType: "spirit", family: ["無魔"] }], limit: null }, coreLimit: null,
      effect: "（点検用の仮カード）",
      effects: [],
    }],
    me: base({
      reserve: 5,
      burst: "BS51-027",
      field: {
        spirits: spirits(1, 0, 1),
        nexuses: [],
        grandwalkers: [{ cardId: "BS44-X07", cores: 3 }],
      },
    }),
    opp: base({
      field: {
        spirits: [
          { cardId: FILL[0], cores: 2 },
          { cardId: FILL[1], cores: 1 },
          { cardId: FILL[2], cores: 1 },
        ],
        nexuses: [],
      },
    }),
  }),
  run: async (c) => {
    await clickSel(c.B, "#my-spirits .card.clickable", 1200)
    await pressOpt(c.B, "パス", 700)
    await waitSel(c.A, "#my-burst [data-activate-set-burst]")
    // 相手画面にはボタンもカード名も出ない（セット中の中身は伏せたまま）
    if (c.B.querySelector("[data-activate-set-burst]")) throw new Error("相手画面に「発動する」が出ている")
    if ((c.B.body.textContent || "").includes("バロン・ド・レスタック")) throw new Error("相手画面にセット中バーストのカード名が出ている")
    await clickSel(c.A, "#my-burst [data-activate-set-burst]", 900)
    const optBtn = (text) => [...c.A.querySelectorAll("#choice-options button")].find((e) => vis(e) && (e.textContent || "").includes(text))
    let placedToSpirit = false
    for (let i = 0; i < 30; i++) {
      if (c.A.querySelector('#my-spirits .card[data-card-id="BS51-027"]')) break
      const spread = c.A.querySelector("#choice-options .core-spread")
      if (spread) {
        if ((spread.textContent || "").includes("送信中")) { await sleep(700); continue }
        const ok = [...spread.querySelectorAll(".pay-nav button")].find((b) => (b.textContent || "").startsWith("確定する"))
        if (ok && !ok.disabled) { ok.click(); await sleep(1200); continue }
        const plus = [...spread.querySelectorAll('[data-spread-step][data-delta="1"]:not(:disabled)')].at(-1)
        if (plus) { plus.click(); await sleep(250); continue }
        const toggle = spread.querySelector(".spread-toggle")
        if (toggle) { toggle.click(); await sleep(350); continue }
      }
      const toSpirit = optBtn("自分のスピリットに置く")
      const toTrash = optBtn("自分のトラッシュに置く")
      if (toSpirit && toTrash) {
        // 1個目はスピリット、2個目はトラッシュへ振り分ける
        ;(placedToSpirit ? toTrash : toSpirit).click()
        placedToSpirit = true
        await sleep(700)
        continue
      }
      const summonBtn = [...c.A.querySelectorAll("#choice-options button")].find((e) => vis(e) && (e.textContent || "").trim() === "召喚" && !e.disabled)
      if (summonBtn) { summonBtn.click(); await sleep(900); continue }
      const target = [...c.A.querySelectorAll("#opp-spirits .card.targetable, #my-spirits .card.targetable")].find(vis)
      if (target) { target.click(); await sleep(700); continue }
      if (await acceptChoice(c.A)) continue
      await sleep(400)
    }
    if (!c.A.querySelector('#my-spirits .card[data-card-id="BS51-027"]')) {
      const info = c.A.querySelector("#targeting-info")?.textContent || ""
      const opts = c.A.querySelector("#choice-options")?.textContent || ""
      throw new Error(`バロンが召喚されていない（案内: ${info} / 選択欄: ${opts.slice(0, 200)} / トースト: ${c.A.querySelector("#toast")?.textContent || ""} / ログ末尾: ${(c.A.querySelector("#log")?.textContent || "").slice(-200)}）`)
    }
    c.notes.push("セット中バーストのフラッシュ発動→置き先振り分け→召喚 OK（相手画面に中身なし）")
  },
})

// 置いたカード（SJ19-02 キマイラガン・SJ19-03 カオス）の画面点検（a〜f）
const KIMERA_MATS_2 = ["BS38-RVX01", "BS35-X03"]
const KIMERA_MATS_3 = ["BS38-RVX01", "BS35-X03", "BS44-X01"]
SCENES.push(
  {
    id: "placedCardsA",
    name: "置いたカード a：自分の場にキマイラガンとカオス、素材2枚",
    turn: "me",
    phase: "main",
    board: () => ({
      me: base({
        kimeraCards: KIMERA_MATS_2,
        field: {
          spirits: [{ cardId: "SJ19-02", cores: 4 }, { cardId: FILL[0], cores: 2 }],
          nexuses: [],
          grandwalkers: [{ cardId: "SJ19-03", cores: 4 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material]')
      await waitSel(c.A, '#my-nexuses .card[data-card-id="SJ19-03"] [data-kimera-material]')
      if (c.A.querySelector(`#my-spirits .card[data-card-id="${FILL[0]}"] [data-kimera-material]`)) {
        throw new Error("無関係なスピリットに素材の札が出ている")
      }
      c.notes.push("キマイラガン・カオスのみに素材2の札が表示 OK")
    },
  },
  {
    id: "placedCardsB",
    name: "置いたカード b：素材の一覧を開いたところ",
    turn: "me",
    phase: "main",
    board: () => ({
      me: base({
        kimeraCards: KIMERA_MATS_2,
        field: {
          spirits: [{ cardId: "SJ19-02", cores: 4 }],
          nexuses: [],
          grandwalkers: [{ cardId: "SJ19-03", cores: 4 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material]')
      await clickSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material]')
      await waitSel(c.A, "#kourin-origins-panel .card")
      const cards = c.A.querySelectorAll("#kourin-origins-panel .card")
      if (cards.length !== 2) throw new Error(`素材一覧の枚数が2ではない: ${cards.length}`)
      c.notes.push("素材の一覧モーダル（2枚）表示 OK")
    },
  },
  {
    id: "placedCardsC",
    name: "置いたカード c：界放で選んでいるところ（Lv4 のキマイラガン）",
    turn: "me",
    phase: "main",
    board: () => ({
      me: base({
        hand: [],
        kimeraCards: KIMERA_MATS_3,
        field: {
          spirits: [{ cardId: "SJ19-02", cores: 13 }],
          nexuses: [],
          grandwalkers: [{ cardId: "SJ19-03", cores: 4 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await press(c.A, "アタックステップへ", 900)
      for (let i = 0; i < 10; i++) {
        if (c.A.querySelector("#choice-options .card-pick-card")) break
        const btns = [...c.A.querySelectorAll("#choice-options button")].filter(vis)
        if (btns.length >= 2) {
          btns[0].click()
          await sleep(600)
          continue
        }
        await sleep(300)
      }
      await waitSel(c.A, "#choice-options .card-pick-card")
      await clickSel(c.A, "#choice-options .card-pick-card")
      await waitSel(c.A, "#choice-options .card-pick-effect-note")
      const note = c.A.querySelector("#choice-options .card-pick-effect-note")?.textContent || ""
      if (!note.includes("Lv4")) throw new Error(`Lv4非発揮の案内が出ていない: ${note}`)
      c.notes.push(`界放のカード選択と非発揮案内 OK（${note}）`)
    },
  },
  {
    id: "placedCardsD",
    name: "置いたカード d：同名2枚を両方得た後と、その一覧を開いたところ",
    turn: "me",
    phase: "attack",
    board: () => ({
      me: base({
        kimeraCards: ["BS38-RVX01", "BS38-RVX01"],
        field: {
          spirits: [{ cardId: "SJ19-02", cores: 4, lentSpiritCards: ["BS38-RVX01", "BS38-RVX01"] }],
          nexuses: [],
          grandwalkers: [{ cardId: "SJ19-03", cores: 4 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material].is-gained')
      await clickSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material].is-gained')
      await waitSel(c.A, "#kourin-origins-panel .card")
      const cards = c.A.querySelectorAll("#kourin-origins-panel .card")
      const tags = c.A.querySelectorAll("#kourin-origins-panel .kimera-gained-tag")
      if (cards.length !== 2 || tags.length !== 2) throw new Error(`同名2枚獲得の表示が違う: cards=${cards.length} tags=${tags.length}`)
      c.notes.push("明るい素材2の札と一覧（同名2枚とも獲得中印）OK")
    },
  },
  {
    id: "placedCardsE",
    name: "置いたカード e：相手の場のキマイラガンに素材3枚（獲得中）とカオス",
    turn: "opp",
    phase: "attack",
    board: () => ({
      me: base({ field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [] } }),
      opp: base({
        kimeraCards: KIMERA_MATS_3,
        field: {
          spirits: [{ cardId: "SJ19-02", cores: 4, lentSpiritCards: ["BS38-RVX01"] }],
          nexuses: [],
          grandwalkers: [{ cardId: "SJ19-03", cores: 4 }],
        },
      }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#opp-spirits .card[data-card-id="SJ19-02"] [data-kimera-material].is-gained')
      await waitSel(c.A, '#opp-nexuses .card[data-card-id="SJ19-03"] [data-kimera-material]:not(.is-gained)')
      c.notes.push("相手の場のキマイラガン（明るい素材3）とカオス（通常の素材3）表示 OK")
    },
  },
  {
    id: "placedCardsF",
    name: "置いたカード f：疲労したキマイラガン、合体しているキマイラガン",
    turn: "me",
    phase: "main",
    board: () => ({
      me: base({
        kimeraCards: KIMERA_MATS_2,
        field: {
          spirits: [
            { cardId: "SJ19-02", cores: 4, isRested: true, lentSpiritCards: ["BS38-RVX01"] },
            { cardId: "SJ19-02", cores: 4, braves: [BRAVE1], lentSpiritCards: ["BS35-X03"] },
          ],
          nexuses: [],
          grandwalkers: [{ cardId: "SJ19-03", cores: 4 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#my-spirits .card.rested[data-card-id="SJ19-02"] [data-kimera-material].is-gained')
      await waitSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] .brave-combined')
      c.notes.push("疲労・合体キマイラガンの明るい素材2表示 OK")
    },
  },
  {
    id: "placedCardsG",
    name: "置いたカード g：3枚置いて1枚だけ得ているキマイラガンと、その一覧",
    turn: "me",
    phase: "attack",
    board: () => ({
      me: base({
        kimeraCards: ["BS38-RVX01", "BS38-RVX01", "BS35-X03"],
        field: {
          spirits: [{ cardId: "SJ19-02", cores: 4, lentSpiritCards: ["BS38-RVX01"] }],
          nexuses: [],
          grandwalkers: [{ cardId: "SJ19-03", cores: 4 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material].is-gained')
      await clickSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material].is-gained')
      await waitSel(c.A, "#kourin-origins-panel .card")
      const cards = c.A.querySelectorAll("#kourin-origins-panel .card")
      const tags = c.A.querySelectorAll("#kourin-origins-panel .kimera-gained-tag")
      if (cards.length !== 3 || tags.length !== 1) throw new Error(`3枚中1枚獲得の表示が違う: cards=${cards.length} tags=${tags.length}`)
      c.notes.push("3枚中1枚獲得（同名2枚のうち1枚だけ先頭に獲得中印）OK")
    },
  },
  {
    id: "placedCardsH",
    name: "置いたカード h：置いたカード0枚だが得ているキマイラガンと、引き継いだスピリット",
    turn: "me",
    phase: "attack",
    board: () => ({
      me: base({
        kimeraCards: [],
        field: {
          spirits: [
            { cardId: "SJ19-02", cores: 4, lentSpiritCards: ["BS38-RVX01", "BS35-X03"] },
            { cardId: "BS39-XX01", cores: 3, kourinOrigins: ["SJ19-02"], lentSpiritCards: ["BS38-RVX01"] },
          ],
          nexuses: [],
          grandwalkers: [{ cardId: "SJ19-03", cores: 4 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await waitSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material].is-gained')
      await waitSel(c.A, '#my-spirits .card[data-card-id="BS39-XX01"] [data-kimera-material].is-gained')
      const kBadge = c.A.querySelector('#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material].is-gained')
      const iBadge = c.A.querySelector('#my-spirits .card[data-card-id="BS39-XX01"] [data-kimera-material].is-gained')
      if (kBadge?.textContent?.trim() !== "素材2" || iBadge?.textContent?.trim() !== "素材1") {
        throw new Error(`獲得枚数の表示が違う: ${kBadge?.textContent} / ${iBadge?.textContent}`)
      }
      if (c.A.querySelector('#my-nexuses .card[data-card-id="SJ19-03"] [data-kimera-material]')) {
        throw new Error("素材0枚のカオスに札が出ている")
      }
      await clickSel(c.A, '#my-spirits .card[data-card-id="SJ19-02"] [data-kimera-material].is-gained')
      await waitSel(c.A, "#kourin-origins-panel .card")
      const tags = c.A.querySelectorAll("#kourin-origins-panel .kimera-gained-tag")
      if (tags.length !== 2) throw new Error(`素材0枚・獲得2の一覧が違う: tags=${tags.length}`)
      c.notes.push("素材0枚・獲得2キマイラガン＋煌臨引き継ぎスピリット（素材1）OK")
    },
  },
)

// ---- 転醒編 画面試作（docs/design/TENSEI.md §7） ----
const tenseiProtoCards = () => [
  {
    cardId: "BS52-TX01", name: "赤の世界", type: "nexus", rarity: "R",
    colors: ["red"], cost: 3, reduction: ["red", "red"], symbol: ["red"], family: ["起幻"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    face: "front", backFace: "BS52-TX01_b",
    rebirth: [{
      name: "転醒", levels: [1], countMax: 5,
      when: [{ on: "ownAttacks", kind: "spirit", filter: {} }],
      cores: { type: "ownCore" }, pay: null,
    }],
    effect: "Lv1《転醒：自分のカウント5以下》(転醒は同時に使えない)\nコスト5以上の自分の赤のスピリットがアタックしたか、このネクサスが相手の効果でフィールドを離れるとき、このネクサスに自分の[ソウルコア]を置いて裏返せる。\nLv1『このネクサスの配置時』\n最もBPの低い相手のスピリット1体を破壊する。\nLv1『自分のアタックステップ』\n本来のコストが5以上の自分の赤1色のスピリットのバトル終了時、相手のライフのコア1個をリザーブに置く。\nこの効果は重複しない。",
    effects: [],
  },
  {
    cardId: "BS52-TX01_b", name: "赤き神龍皇", type: "spirit", rarity: "R",
    colors: ["red"], cost: 6, reduction: [], symbol: ["red"], family: ["起幻", "古竜"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    face: "back", frontFace: "BS52-TX01", countOnFlip: 1,
    effect: "この面に裏返ったとき、フィールドに残り、カウント+1する(ボイドからコア1個を自分のカウントエリアに置く)\nLv1『このスピリットの転醒時』\nBP10000以下の相手のスピリット1体を破壊する。\n自分のカウント2以上のとき、この「BP破壊効果」の上限を+10000する。\nLv1【根幻回帰】\n相手の効果でフィールドを離れるとき、裏返して配置できる。\nLv1\n本来のコストが5以上の自分の赤のスピリットすべてに赤シンボル1つを追加する。\nこの効果は重複しない。",
    effects: [{ id: "tx01b-kk", kind: "kongenKaiki", levels: [1] }],
  },
  {
    cardId: "BS52-TX02", name: "白の世界", type: "nexus", rarity: "R",
    colors: ["white"], cost: 3, reduction: ["white", "white"], symbol: ["white"], family: ["起幻"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    face: "front", backFace: "BS52-TX02_b",
    rebirth: [{
      name: "転醒", levels: [1], countMax: 5,
      when: [{ on: "ownAttacks", kind: "spirit", filter: {} }],
      cores: { type: "none" }, pay: null,
    }],
    effect: "Lv1《転醒：自分のカウント5以下》(転醒は同時に使えない)\n自分の白のスピリットがブロック/効果で回復したか、このネクサスが相手の効果でフィールドを離れるとき、このネクサスに自分の[ソウルコア]を置いて裏返せる。\nLv1『このネクサスの配置時』\nシンボル2つ以上の相手のスピリット1体をデッキの下に戻す。\nLv1\n自分のライフが減ったとき、相手のスピリット1体を手札に戻せる。",
    effects: [],
  },
  {
    cardId: "BS52-TX02_b", name: "白き機神", type: "spirit", rarity: "R",
    colors: ["white"], cost: 6, reduction: [], symbol: ["white"], family: ["起幻", "武装"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    face: "back", frontFace: "BS52-TX02", countOnFlip: 1,
    effect: "この面に裏返ったとき、フィールドに残り、カウント+1する(ボイドからコア1個を自分のカウントエリアに置く)\nLv1『このスピリットの転醒時』\n自分のトラッシュに白1色のスピリットカードが3枚以上あるとき、自分は、相手の手札2枚を内容を見ないで破棄する。\nこの効果はターンに1回しか使えない。\nLv1【根幻回帰】\n相手の効果でフィールドを離れるとき、裏返して配置できる。\nLv1『このスピリットのアタック/ブロック時』\n相手のスピリット1体を手札に戻す。\nこの効果は相手の効果では防げない。",
    effects: [],
  },
  {
    cardId: "BS52-034", name: "醒皇機ラグナ・セイヴァー -飛行形態-", type: "spirit", rarity: "R",
    colors: ["white"], cost: 5, reduction: ["white", "white", "white"], symbol: ["white"], family: ["起幻", "武装"],
    levels: [{ level: 1, cores: 1, bp: 5000 }, { level: 2, cores: 3, bp: 8000 }],
    face: "front", backFace: "BS52-034_b",
    rebirth: [
      {
        name: "転醒", levels: [1, 2], countMax: 3,
        when: [{ on: "ownAttacks", kind: "spirit", filter: {} }],
        cores: { type: "none" }, pay: { type: "cost", cost: 1 },
      },
      {
        name: "転醒", levels: [1, 2], countMax: 3,
        when: [{ on: "flashTiming" }],
        cores: { type: "none" }, pay: { type: "cost", cost: 1 },
      },
    ],
    effect: "手札にあるこのカードは、相手のスピリットがアタックしたとき、召喚できる。\nLv1･Lv2《転醒：自分のカウント3以下》(転醒は同時に使えない)\nお互いのアタックステップのフラッシュタイミングで、1コスト支払うことで、このスピリットを裏返す。\nLv2『このスピリットのアタック/ブロック時』\nターンに1回、このスピリットは回復する。",
    effects: [],
  },
  {
    cardId: "BS52-034_b", name: "醒皇機ラグナ・セイヴァー -戦闘形態-", type: "spirit", rarity: "R",
    colors: ["white"], cost: 7, reduction: [], symbol: ["white"], family: ["起幻", "武装"],
    levels: [{ level: 1, cores: 1, bp: 6000 }, { level: 2, cores: 3, bp: 9000 }, { level: 3, cores: 4, bp: 12000 }],
    face: "back", frontFace: "BS52-034", countOnFlip: 1,
    effect: "この面に裏返ったとき、フィールドに残り、カウント+1する(ボイドからコア1個を自分のカウントエリアに置く)\nLv1･Lv2･Lv3『このスピリットの転醒時』\n系統：「起幻」を持たない相手の創界神ネクサス1つを破壊し、このバトルが終了したとき、アタックステップを終了する。\nLv1･Lv2･Lv3\nこのスピリットは相手のスピリット/ネクサスの効果を受けない。\nLv2･Lv3『このスピリットのアタック/ブロック時』\nターンに1回、このスピリットは回復する。",
    effects: [],
  },
  {
    cardId: "ZZ99-TX01", name: "絵なし転醒カード（表）", type: "nexus", rarity: "R",
    colors: ["purple"], cost: 3, reduction: ["purple"], symbol: ["purple"], family: ["起幻"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    face: "front", backFace: "ZZ99-TX01_b",
    rebirth: [{
      name: "転醒", levels: [1], countMax: 3,
      when: [{ on: "ownAttacks", kind: "spirit", filter: {} }],
      cores: { type: "ownCore" }, pay: null,
    }],
    effect: "絵を読み込めないときの見え方確認用（表）。",
    effects: [],
  },
  {
    cardId: "ZZ99-TX01_b", name: "絵なし転醒カード（裏）", type: "spirit", rarity: "R",
    colors: ["purple"], cost: 5, reduction: [], symbol: ["purple"], family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    face: "back", frontFace: "ZZ99-TX01", countOnFlip: 1,
    effect: "絵を読み込めないときの見え方確認用（裏）。",
    effects: [],
  },
  {
    cardId: "ZZ99-MG01", name: "破壊テストマジック", type: "magic", rarity: "R",
    colors: ["red"], cost: 0, reduction: [], symbol: [], family: [],
    levels: [],
    effect: "メイン：相手のスピリットすべてを破壊する。",
    effects: [{ id: "zz-mg-1", kind: "magic", timing: "main", action: { type: "destroy", count: 1, all: true } }],
  },
]

const openTipOnCard = async (c, selector) => {
  const card = c.A.querySelector(selector)
  if (!card) throw new Error(`カードが無い: ${selector}`)
  const W = c.A.defaultView
  if (isMobile(c)) {
    card.dispatchEvent(new W.PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }))
    await sleep(800)
    card.dispatchEvent(new W.PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }))
    await sleep(400)
  } else {
    const origMatchMedia = W.matchMedia.bind(W)
    W.matchMedia = (q) => q.includes("hover") ? { matches: false, media: q, addEventListener() {}, removeEventListener() {} } : origMatchMedia(q)
    card.dispatchEvent(new W.MouseEvent("mouseover", { bubbles: true }))
    await sleep(400)
  }
  const tip = c.A.querySelector("#effect-tooltip:not(.hidden)")
  if (!tip) throw new Error("#effect-tooltip:not(.hidden) が見つからない")
}

SCENES.push(
  {
    id: "tenseiCountZero",
    name: "転醒1 カウント：0（出ない）",
    phase: "main",
    board: () => ({
      me: base({ count: 0, burst: BURST }),
      opp: base({ count: 0, burst: BURST }),
    }),
    run: async (c) => {
      if (c.A.querySelector(".tensei-count-badge")) throw new Error("カウント0・両面カードなしなのにカウント表示が出ている")
      c.notes.push("カウント0（両面なし）非表示 OK")
    },
  },
  {
    id: "tenseiCountOne",
    name: "転醒2 カウント：両者とも1",
    phase: "main",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({ count: 1, burst: BURST, field: { spirits: spirits(3), nexuses: [{ cardId: "BS52-TX01", cores: 1 }] } }),
      opp: base({ count: 1, burst: BURST, field: { spirits: spirits(3), nexuses: [{ cardId: "BS52-TX02", cores: 1 }] } }),
    }),
    run: async (c) => {
      const myC = c.A.querySelector("#my-burst .tensei-count-badge")
      const oppC = c.A.querySelector("#opp-burst .tensei-count-badge")
      if (!myC || !oppC) throw new Error("カウント表示が出ていない")
      c.notes.push(`カウント1表示 OK（自:${myC.dataset.count} 相:${oppC.dataset.count}）`)
    },
  },
  {
    id: "tenseiCountTwoDigit",
    name: "転醒3 カウント：両者とも2桁",
    phase: "main",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({ count: 12, burst: BURST, field: { spirits: spirits(3), nexuses: [{ cardId: "BS52-TX01", cores: 1 }] } }),
      opp: base({ count: 10, burst: BURST, field: { spirits: spirits(3), nexuses: [{ cardId: "BS52-TX02", cores: 1 }] } }),
    }),
    run: async (c) => {
      const myC = c.A.querySelector("#my-burst .tensei-count-badge")
      const oppC = c.A.querySelector("#opp-burst .tensei-count-badge")
      if (!myC || !oppC) throw new Error("2桁カウント表示が出ていない")
      c.notes.push(`カウント2桁表示 OK（自:${myC.dataset.count} 相:${oppC.dataset.count}）`)
    },
  },
  {
    id: "tenseiPick1",
    motion: true,
    name: "転醒4 選ぶ欄：候補1枚",
    phase: "attack",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({
        count: 0, reserve: 4,
        field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [{ cardId: "BS52-TX01", cores: 1 }] },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[0]}"]`)
      await waitSel(c.A, ".card-pick.is-rebirth .card-pick-card")
      const cards = c.A.querySelectorAll(".card-pick.is-rebirth .card-pick-card")
      if (cards.length !== 1) throw new Error(`候補1枚のはずが ${cards.length} 枚`)
      c.notes.push("転醒候補1枚 OK")
    },
  },
  {
    id: "tenseiPick2",
    motion: true,
    name: "転醒5 選ぶ欄：候補2枚（消滅警告＋コスト支払い）",
    phase: "attack",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({
        count: 1, reserve: 4,
        field: {
          spirits: [{ cardId: FILL[0], cores: 2 }, { cardId: "BS52-034", cores: 2 }],
          nexuses: [{ cardId: "BS52-TX02", cores: 0 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[0]}"]`)
      await waitSel(c.A, ".card-pick.is-rebirth .card-pick-card")
      const dep = c.A.querySelector(".card-pick.is-rebirth .rebirth-deplete")
      if (!dep) throw new Error("消滅警告が出ていない")
      c.notes.push("転醒候補2枚（消滅します＋支払いあり）OK")
    },
  },
  {
    id: "tenseiPickDup",
    motion: true,
    name: "転醒6 選ぶ欄：同じカードが2枚（場の強調）",
    phase: "attack",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({
        count: 0, reserve: 4,
        field: {
          spirits: [{ cardId: FILL[0], cores: 2 }],
          nexuses: [{ cardId: "BS52-TX01", cores: 1 }, { cardId: "BS52-TX01", cores: 2 }],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[0]}"]`)
      await waitSel(c.A, ".card-pick.is-rebirth .card-pick-card")
      const tiles = c.A.querySelectorAll(".card-pick.is-rebirth .card-pick-card")
      if (tiles.length !== 2) throw new Error(`同名2枚のはずが ${tiles.length} 枚`)
      tiles[1].click()
      await sleep(250)
      const focused = c.A.querySelectorAll("#my-nexuses .card.rebirth-focus")
      if (focused.length !== 1) throw new Error(`場の強調が1枚ではない: ${focused.length}`)
      c.notes.push("同名2枚で2枚目だけ場の強調 OK")
    },
  },
  {
    id: "tenseiPick4",
    motion: true,
    name: "転醒7 選ぶ欄：候補4枚（絵なし含む）",
    phase: "attack",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({
        count: 1, reserve: 5,
        field: {
          spirits: [{ cardId: FILL[0], cores: 2 }, { cardId: "BS52-034", cores: 2 }],
          nexuses: [
            { cardId: "BS52-TX01", cores: 1 },
            { cardId: "BS52-TX02", cores: 0 },
            { cardId: "ZZ99-TX01", cores: 1 },
          ],
        },
      }),
      opp: base({ field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] } }),
    }),
    run: async (c) => {
      await clickSel(c.A, `#my-spirits .card[data-card-id="${FILL[0]}"]`)
      await waitSel(c.A, ".card-pick.is-rebirth .card-pick-card")
      const tiles = c.A.querySelectorAll(".card-pick.is-rebirth .card-pick-card")
      if (tiles.length !== 4) throw new Error(`候補4枚のはずが ${tiles.length} 枚`)
      const clipped = [...c.A.querySelectorAll(".card-pick.is-rebirth .rebirth-back-name, .card-pick.is-rebirth .rebirth-cores, .card-pick.is-rebirth .rebirth-pay")]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
      if (clipped.length > 0) throw new Error(`転醒候補の説明・名前が横にはみ出している: ${clipped.map((e) => e.textContent).join(" / ")}`)
      c.notes.push("転醒候補4枚（絵なし含む・説明折り返し）OK")
    },
  },
  {
    id: "tenseiBackField",
    name: "転醒8 裏を見る：場の両面カード",
    phase: "main",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({ count: 1, field: { spirits: spirits(2), nexuses: [{ cardId: "BS52-TX01", cores: 1 }] } }),
      opp: base({ field: { spirits: spirits(2), nexuses: [] } }),
    }),
    run: async (c) => {
      await openTipOnCard(c, '#my-nexuses .card[data-card-id="BS52-TX01"]')
      const flip = c.A.querySelector("#effect-tooltip .tooltip-flip-btn")
      if (!flip || !flip.textContent.includes("裏を見る")) throw new Error("「裏を見る」ボタンが出ていない")
      flip.click()
      await sleep(200)
      const backBtn = c.A.querySelector("#effect-tooltip .tooltip-flip-btn")
      const name = c.A.querySelector("#effect-tooltip .tooltip-name")?.textContent || ""
      if (!backBtn?.textContent.includes("表を見る") || !name.includes("赤き神龍皇")) {
        throw new Error(`裏表示へ切り替わっていない: ${name}`)
      }
      c.notes.push("場カードの裏を見る→表を見る OK")
    },
  },
  {
    id: "tenseiBackHand",
    name: "転醒9 裏を見る：手札の両面カード",
    phase: "main",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({ count: 0, hand: ["BS52-TX01", GRIP, "SD06-001", "BS17-010"] }),
      opp: base({ field: { spirits: spirits(2), nexuses: [] } }),
    }),
    run: async (c) => {
      await openTipOnCard(c, '#hand .card[data-card-id="BS52-TX01"]')
      const flip = c.A.querySelector("#effect-tooltip .tooltip-flip-btn")
      if (!flip || !flip.textContent.includes("裏を見る")) throw new Error("手札の「裏を見る」ボタンが出ていない")
      flip.click()
      await sleep(200)
      const name = c.A.querySelector("#effect-tooltip .tooltip-name")?.textContent || ""
      if (!name.includes("赤き神龍皇")) throw new Error(`手札の裏表示が違う: ${name}`)
      c.notes.push("手札カードの裏を見る OK")
    },
  },
  {
    id: "tenseiKongen",
    name: "転醒10 【根幻回帰】の選択",
    turn: "opp",
    phase: "main",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({
        count: 1, reserve: 5,
        field: { spirits: [{ cardId: "BS52-TX01_b", cores: 2 }], nexuses: [] },
      }),
      opp: base({
        reserve: 5,
        hand: ["ZZ99-MG01"],
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="ZZ99-MG01"]')
      await sleep(300)
      if (!(await pressOpt(c.B, "メイン効果を使う", 300))) await pressOpt(c.B, "使う", 300)
      const tgt = c.B.querySelector('#opp-spirits .card.targetable')
      if (tgt) { tgt.click(); await sleep(300) }
      await waitSel(c.A, ".card-pick .card-pick-card")
      const effText = c.A.querySelector(".card-pick .card-pick-effect")?.textContent || ""
      if (!effText.includes("根幻回帰") || effText.includes("この面に裏返ったとき")) {
        throw new Error(`発動している【根幻回帰】の文だけになっていない: ${effText.slice(0, 80)}`)
      }
      c.notes.push("【根幻回帰】の選択表示（配置面の効果文）OK")
    },
  },
  {
    id: "tenseiFlashBtn",
    name: "転醒11 フラッシュタイミングの《転醒》ボタン",
    turn: "opp",
    phase: "attack",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({
        count: 1, reserve: 4,
        field: { spirits: [{ cardId: "BS52-034", cores: 2 }], nexuses: [] },
      }),
      opp: base({
        reserve: 4,
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, `#my-spirits .card[data-card-id="${FILL[1]}"]`)
      await sleep(300)
      if (isMobile(c)) {
        const sp = c.A.querySelector('#my-spirits .card[data-card-id="BS52-034"]')
        if (sp) { sp.click(); await sleep(300) }
        const btn = [...c.A.querySelectorAll("#card-dock-buttons button")].find((b) => vis(b) && (b.textContent || "").includes("転醒"))
        if (!btn) throw new Error("フラッシュ《転醒》ボタンが出ていない")
      } else {
        const btn = c.A.querySelector('[data-rebirth-flash]')
        if (!btn || !vis(btn)) throw new Error("フラッシュ《転醒》ボタンが出ていない")
      }
      c.notes.push("フラッシュ《転醒》ボタン OK")
    },
  },
  {
    id: "tenseiKongenBrave",
    name: "転醒13 【根幻回帰】：合体スピリット",
    turn: "opp",
    phase: "main",
    board: () => ({
      debugCards: tenseiProtoCards(),
      me: base({
        count: 1, reserve: 5,
        field: { spirits: [{ cardId: "BS52-TX01_b", cores: 2, braves: [BRAVE1] }], nexuses: [] },
      }),
      opp: base({
        reserve: 5,
        hand: ["ZZ99-MG01"],
        field: { spirits: [{ cardId: FILL[1], cores: 2 }], nexuses: [] },
      }),
    }),
    run: async (c) => {
      await clickSel(c.B, '#hand .card[data-card-id="ZZ99-MG01"]')
      await sleep(300)
      if (!(await pressOpt(c.B, "メイン効果を使う", 300))) await pressOpt(c.B, "使う", 300)
      const tgt = c.B.querySelector('#opp-spirits .card.targetable')
      if (tgt) { tgt.click(); await sleep(300) }
      await waitSel(c.A, ".card-pick .card-pick-card")
      const effText = c.A.querySelector(".card-pick .card-pick-effect")?.textContent || ""
      if (!effText.includes("根幻回帰") || effText.includes("この面に裏返ったとき")) {
        throw new Error(`発動している【根幻回帰】の文だけになっていない: ${effText.slice(0, 80)}`)
      }
      c.notes.push("【根幻回帰】の選択表示（配置面の効果文）OK")
    },
  },
)

// ---- 画面 ----
if (window.registerFieldOpsScenes) window.registerFieldOpsScenes(SCENES, { SIZES, sleep, vis, isMobile, find, waitSel, press, pressOpt, clickSel, base, spirits, post })
const grid = document.getElementById("grid")
const cells = {}
const head = grid.insertRow()
head.appendChild(document.createElement("th"))
for (const z of SIZES) { const th = document.createElement("th"); th.textContent = z.name; head.appendChild(th) }
for (const sc of SCENES) {
  const tr = grid.insertRow()
  tr.insertCell().textContent = sc.name
  for (const z of SIZES) {
    const td = tr.insertCell()
    const hd = document.createElement("div"); hd.className = "hd"; hd.style.width = z.w * z.s + "px"
    const cell = document.createElement("div"); cell.className = "cell"; cell.style.cssText = `width:${z.w * z.s}px;height:${z.h * z.s}px`
    td.append(hd, cell); cells[sc.id + z.id] = { cell, hd }
  }
}
const box = (id, items) => {
  const el = document.getElementById(id)
  for (const it of items) el.insertAdjacentHTML("beforeend", `<label><input type="checkbox" checked value="${it.id}">${it.name}</label>`)
  return () => [...el.querySelectorAll("input:checked")].map((i) => i.value)
}
const pickScenes = box("scenes", SCENES), pickSizes = box("sizes", SIZES)
document.getElementById("run").onclick = async (ev) => {
  ev.target.disabled = true
  const ss = SCENES.filter((s) => pickScenes().includes(s.id)), zz = SIZES.filter((z) => pickSizes().includes(z.id))
  let n = 0
  for (const sc of ss) for (const z of zz) {
    const { cell, hd } = cells[sc.id + z.id]
    cell.replaceChildren()
    document.getElementById("prog").textContent = `${++n}/${ss.length * zz.length}：${sc.name} / ${z.name}`
    await build(sc, z, cell, hd) // 並列にしない（サーバー負荷）
  }
  document.getElementById("prog").textContent = `完了（${n} 件）`
  ev.target.disabled = false
}

// ?scene=ID&size=ID：その1枚だけを等倍で作り、結果を window.__galleryDone に置く（外から撮影する道具が読む。Gemini の MCP の screenshot）
const solo = new URLSearchParams(location.search)
if (solo.has("scene")) {
  const sc = SCENES.find((s) => s.id === solo.get("scene")), z = SIZES.find((s) => s.id === (solo.get("size") || "pc"))
  if (!sc || !z) window.__galleryDone = { ok: false, text: `場面か大きさが無い。場面: ${SCENES.map((s) => s.id).join(", ")}／大きさ: ${SIZES.map((s) => s.id).join(", ")}` }
  else {
    document.getElementById("bar").style.display = "none"
    z.s = 1
    const { cell, hd } = cells[sc.id + z.id]
    grid.replaceWith(cell.parentElement) // 表を外し、その1枚だけを残す
    Object.assign(cell.style, { width: z.w + "px", height: z.h + "px" })
    build(sc, z, cell, hd).then(() => {
      const r = cell.getBoundingClientRect()
      window.__galleryDone = { ok: hd.className.includes("ok"), text: hd.textContent, scene: sc.id, sceneName: sc.name, size: z.id, sizeName: z.name, issues: JSON.parse(hd.dataset.issues || "[]"), motion: JSON.parse(hd.dataset.motion || "[]"), rect: { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height } }
    })
  }
}

// 外の道具（scripts/ui-sheet.mjs）が場面と大きさの一覧を読む
window.__galleryScenes = SCENES.map((s) => ({ id: s.id, name: s.name }))
window.__gallerySizes = SIZES.map((z) => ({ id: z.id, name: z.name, w: z.w, h: z.h }))
