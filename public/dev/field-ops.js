// 場のカードを自分から操作する場面の点検（audit:field-ops）
// 各場面で ①サーバー側の判定（盤面の写しへ実際に送って受理された手）②画面で人が押す操作（elementFromPoint 含む）
// ③送られた操作と正解の一致、および逆方向（画面に出ているボタンを押して断られないか）を検査する
(() => {
    const GRIP = "BS01-030" // グリプ・ハンズ spirit cost3
    const NEXUS = "BS01-098" // 燃えさかる戦場 nexus cost3
    const BRAVE1 = "BS17-057" // ギョクジーグ brave
    const BRAVE2 = "BS21-055" // ゴルニック・イーグル brave
    const BRAVE6 = ["BS26-052", "BS26-054", "BS26-056", "BS26-058", "BS26-060", "BS24-084"]
    const IMAJIN = "BS35-067" // 武龍魔神 異魔神ブレイヴ（左右コスト4以上）
    const FILL = ["SD06-001", "BS17-010", "BS17-019", "BS17-046"]
    const ULT_PLAIN = "BS24-058" // アルティメット・ドラグサウルス（新生・コスト4）
    const ULT_AVRIEL = "BS30-X06" // アルティメット・アヴリエル（6合体）
    const ULT_ACT = "SD19-X01" // アルティメット・ジークフリード（フラッシュ起動）
    const SP_DIR_SP = "BS01-037" // イリュージョナ（コスト4・Lv2指定アタック：疲労スピリット）
    const SP_COST5 = "BS01-044" // 牛霊スモゥグ（コスト5）
    const SP_DIR_ULT = "BS30-X01" // 剣神無双リューマン・ゴッドソード（合体時Lv2指定アタック：スピリット/アルティメット）
    const SP_RENJIN = "BS31-X01" // 戦国龍ソウルドラゴン（連刃）
    const SP_REST_BLK = "BS08-029" // 一角魚モノケロック（Lv2疲労ブロック）
    const SP_BLK_COST = "BS25-015" // 冥闘牛モラックス（Lv2ブロック追加コスト）
    const SP_ACT_MAIN = "BS08-006" // 雷帝竜騎レイブリッツ（メイン起動：転召召喚）
    const SP_TENSHO = "BS04-010" // 雷帝エール・クレル（転召）
    const SP_ACT_FLASH = "BS08-030" // 機人フィアラル（フラッシュ起動・コスト3）
    const BR_ACT_FLASH = "BS12-050" // 突機竜アーケランサー（合体時フラッシュ起動・条件コスト3以上）
    const NX_ACT_MAIN = "BS23-072" // 戒めの天空の祠（メイン起動：異合召喚）
    const SP_IGOU = "BS03-081" // 人馬巨兵ダンストン（異合）
    const NX_ACT_FLASH = "BS11-067" // 白き楯の長城（Lv2フラッシュ起動）
    const NX_ACT_FLASH2 = "BS17-069" // 輝く三連王墓（自分アタックステップフラッシュ起動）
    const SP_AWAKEN = "BS01-013" // タウロスナイト（覚醒）
    const SP_SAWAKEN = "BS10-X01" // 幻羅星龍ガイ・アスラ（超覚醒）
    const SP_RESSHIN = "BS16-X03" // 烈の覇王セイリュービ（烈神速）
    const NX_TRASH_SUMMON = "BS31-088" // No.3 ロックハンド（Lv2トラッシュ呪鬼召喚）
    const SP_JUKI = "BS01-031" // デス・ハーデス（呪鬼・コスト3）
    const SP_TEGAMOTO = "BS37-026" // ロードバシリー（手元から召喚）
    const MG_TEGAMOTO = "BS01-123" // リターンドロー（手元からマジック使用）
    const MG_HAND = "BS01-134" // バインディングソーン（手札マジック）

    const wait = (ms) => new Promise((r) => setTimeout(r, ms))

    // 結果を表形式で画面下部へ出力する（shot.mjs やブラウザから読めるように）
    function ensureReportBox() {
        let box = document.getElementById("field-ops-report")
        if (!box) {
            box = document.createElement("pre")
            box.id = "field-ops-report"
            box.style.cssText = "white-space:pre-wrap;font:12px/1.45 monospace;background:#111;color:#e5e7eb;padding:8px;margin:8px 0;border:1px solid #444;max-width:100%"
            document.body.appendChild(box)
        }
        return box
    }

    function formatTable(rows) {
        const header = "操作｜場面｜大きさ｜種類｜何を押したか"
        if (rows.length === 0) return `${header}\n（食い違い 0 件）`
        return [header, ...rows.map((r) => `${r.op}｜${r.scene}｜${r.size}｜${r.kind}｜${r.target}`)].join("\n")
    }

    function updateReportBox(sceneId, sizeId, rows, summary) {
        const box = ensureReportBox()
        const prev = window.__fieldOpsAllRows || []
        const filtered = prev.filter((r) => !(r.sceneId === sceneId && r.sizeId === sizeId))
        const next = [...filtered, ...rows]
        window.__fieldOpsAllRows = next
        window.__fieldOpsLast = { sceneId, sizeId, rows, summary }
        box.textContent = `${summary}\n${formatTable(rows)}`
    }

    // ---- Socket.io 送信アクションの傍受とサーバーエラー監視 ----
    function installSpy(win) {
        const doc = win.document
        const state = { sent: [], errors: [], lastToast: "" }
        const parsePayload = (raw) => {
            if (typeof raw !== "string") return
            for (const chunk of raw.split("\x1e")) {
                const idx = chunk.indexOf("42[")
                if (idx < 0) continue
                try {
                    const arr = JSON.parse(chunk.slice(idx + 2))
                    if (Array.isArray(arr) && arr[0] === "action" && arr[1] && typeof arr[1] === "object") {
                        state.sent.push(arr[1])
                    }
                } catch {}
            }
        }
        const origWsSend = win.WebSocket.prototype.send
        win.WebSocket.prototype.send = function (data) {
            parsePayload(data)
            return origWsSend.apply(this, arguments)
        }
        const origXhrSend = win.XMLHttpRequest.prototype.send
        win.XMLHttpRequest.prototype.send = function (body) {
            parsePayload(body)
            return origXhrSend.apply(this, arguments)
        }
        win.confirm = () => true
        const toastEl = doc.getElementById("toast")
        let observer = null
        if (toastEl) {
            observer = new win.MutationObserver(() => {
                if (!toastEl.classList.contains("hidden")) {
                    const txt = (toastEl.textContent || "").trim()
                    if (txt && txt !== state.lastToast) {
                        state.lastToast = txt
                        state.errors.push(txt)
                    }
                }
            })
            observer.observe(toastEl, { attributes: true, childList: true, subtree: true, characterData: true })
        }
        return {
            clear() {
                state.sent.length = 0
                state.errors.length = 0
                state.lastToast = ""
                if (toastEl) toastEl.classList.add("hidden")
            },
            sent() { return [...state.sent] },
            errors() { return [...state.errors] },
            teardown() {
                win.WebSocket.prototype.send = origWsSend
                win.XMLHttpRequest.prototype.send = origXhrSend
                if (observer) observer.disconnect()
            },
        }
    }

    // ---- 判定用別ルーム（サーバーの handleAction を盤面の写しでそのまま実行） ----
    async function createProbeRoom(win, post) {
        const io = win.io
        if (typeof io !== "function") throw new Error("io が見つからない")
        const roomId = "fop" + Math.random().toString(36).slice(2, 9)
        const mkSock = (tag) => io({
            autoConnect: true,
            transports: ["polling", "websocket"],
            auth: { playerRef: `${roomId}-${tag}` },
            forceNew: true,
        })
        const s1 = mkSock("p1")
        const s2 = mkSock("p2")
        let lastView1 = null
        let lastView2 = null
        let stateWaiter = null
        let errWaiter = null
        let joinErr = ""
        s1.on("state", (v) => {
            lastView1 = v
            if (stateWaiter) { const fn = stateWaiter; stateWaiter = null; fn({ ok: true, view: v }) }
        })
        s1.on("errorMessage", (msg) => {
            if (errWaiter) { const fn = errWaiter; errWaiter = null; fn({ ok: false, error: String(msg) }) }
            else joinErr = `p1: ${msg}`
        })
        s2.on("state", (v) => { lastView2 = v })
        s2.on("errorMessage", (msg) => { joinErr = `p2: ${msg}` })
        await new Promise((res, rej) => {
            const tm = setTimeout(() => rej(new Error(`判定用ルームの接続タイムアウト (${joinErr || "no err"})`)), 12000)
            let c1 = false, c2 = false, j1 = false
            const tryJoin2 = () => {
                if (c2 && j1) {
                    s2.emit("join", { roomId, name: "ProbeB", deck: "sd01_blazing" })
                    clearTimeout(tm)
                    res()
                }
            }
            s1.on("connect", () => { c1 = true; s1.emit("join", { roomId, name: "ProbeA", deck: "sd01_blazing" }) })
            s1.on("joined", () => { j1 = true; tryJoin2() })
            s2.on("connect", () => { c2 = true; tryJoin2() })
        })
        for (let t = 0; t < 10000 && (!lastView1 || !lastView2); t += 100) await wait(100)
        if (!lastView1) throw new Error(`判定用ルームの開始タイムアウト (${joinErr || "no err"})`)

        const sendProbe = (sock, action, isP1 = true) => new Promise((res) => {
            if (!isP1) {
                const prev = lastView1
                sock.emit("action", action)
                const t0 = Date.now()
                const iv = setInterval(() => {
                    if (lastView1 !== prev || Date.now() - t0 > 2000) { clearInterval(iv); res({ ok: true, view: lastView1 }) }
                }, 40)
                return
            }
            const tm = setTimeout(() => { stateWaiter = null; errWaiter = null; res({ ok: false, error: "timeout" }) }, 2000)
            stateWaiter = (r) => { clearTimeout(tm); errWaiter = null; res(r) }
            errWaiter = (r) => { clearTimeout(tm); stateWaiter = null; res(r) }
            sock.emit("action", action)
        })

        const setupProbe = async (boardSpec, opts = {}, prepFn = null) => {
            const turn = opts.turn ?? 3
            const turnPlayer = (opts.turnPlayer || "me") === "me" ? "p1" : "p2"
            const phase = opts.phase || "main"
            const prev = lastView1
            const payload = {
                turn, turnPlayer, phase,
                players: { p1: boardSpec.me, p2: boardSpec.opp },
                ...(boardSpec.debugCards ? { debugCards: boardSpec.debugCards } : {}),
            }
            const res = await post(roomId, payload)
            if (!res.ok) throw new Error("判定用盤面の差し替え失敗: " + JSON.stringify(res))
            for (let t = 0; t < 3000 && lastView1 === prev; t += 40) await wait(40)
            if (prepFn) await prepFn({ s1, s2, sendProbe, getView1: () => lastView1, getView2: () => lastView2 })
            return lastView1
        }

        return {
            roomId,
            setupProbe,
            async testAction(boardSpec, opts, prepFn, buildAction) {
                const v = await setupProbe(boardSpec, opts, prepFn)
                const action = typeof buildAction === "function" ? buildAction(v) : buildAction
                if (!action) return { ok: false, error: "対象なし", view: v, action: null }
                const r = await sendProbe(s1, action, true)
                return { ok: r.ok, error: r.error || "", view: v, action }
            },
            close() {
                try { s1.disconnect() } catch {}
                try { s2.disconnect() } catch {}
            },
        }
    }

    // ---- 盤面の位置キー（別ルーム間で instanceId を比較可能にする） ----
    function buildIdMapFromView(view) {
        const map = new Map()
        const me = view.players[view.you]
        const oppId = view.you === "p1" ? "p2" : "p1"
        const opp = view.players[oppId]
        const regSide = (prefix, p) => {
            const list = [...(p.field.spirits || []), ...(p.field.ultimates || [])]
            list.forEach((sp, i) => {
                map.set(sp.instanceId, `${prefix}-b:${i}:${sp.cardId}`)
            })
            ;(p.field.nexuses || []).forEach((nx, i) => {
                map.set(nx.instanceId, `${prefix}-n:${i}:${nx.cardId}`)
            })
            ;(p.field.combinedBraves || []).forEach((br, i) => {
                map.set(br.instanceId, `${prefix}-br:${i}:${br.cardId}`)
            })
        }
        regSide("me", me)
        regSide("opp", opp)
        return map
    }

    function buildIdMapFromDom(doc) {
        const map = new Map()
        const regZone = (sel, prefix) => {
            const cards = [...doc.querySelectorAll(`${sel} .card[data-instance-id]`)]
            cards.forEach((el, i) => {
                const id = el.dataset.instanceId
                const cid = el.dataset.cardId
                if (id) map.set(id, `${prefix}:${i}:${cid}`)
            })
        }
        regZone("#my-spirits", "me-b")
        regZone("#my-nexuses", "me-n")
        regZone("#opp-spirits", "opp-b")
        regZone("#opp-nexuses", "opp-n")
        // 合体中ブレイヴの instanceId も DOM 上のボタン属性からホスト位置と対応付ける
        const myCards = [...doc.querySelectorAll("#my-spirits .card[data-instance-id]")]
        myCards.forEach((el, i) => {
            const hostId = el.dataset.instanceId
            for (const b of el.querySelectorAll("[data-detach], [data-activate]")) {
                const bid = b.dataset.detach || b.dataset.activate
                if (bid && bid !== hostId && !map.has(bid)) {
                    map.set(bid, `me-b:${i}:br`)
                }
            }
        })
        return map
    }

    // DOM 上の合体ブレイヴ instanceId も対応付けるため、cardId ベースでも比較できるように正規化する
    function normalizeAction(action, idMap) {
        if (!action) return null
        const normId = (id) => {
            if (id === undefined || id === null) return undefined
            return idMap.get(id) || id
        }
        const out = { type: action.type }
        if (action.instanceId !== undefined) out.instanceId = normId(action.instanceId)
        if (action.fromInstanceId !== undefined) out.fromInstanceId = normId(action.fromInstanceId)
        if (action.toInstanceId !== undefined) out.toInstanceId = normId(action.toInstanceId)
        if (action.targetSpiritInstanceId !== undefined) out.targetSpiritInstanceId = normId(action.targetSpiritInstanceId)
        if (action.hostInstanceId !== undefined) out.hostInstanceId = normId(action.hostInstanceId)
        if (action.fromHostInstanceId !== undefined) out.fromHostInstanceId = normId(action.fromHostInstanceId)
        if (action.direction !== undefined) out.direction = action.direction
        if (action.soulCore !== undefined) out.soulCore = action.soulCore
        if (action.effectId !== undefined) out.effectId = action.effectId
        if (action.handIndex !== undefined) out.handIndex = action.handIndex
        if (action.trashIndex !== undefined) out.trashIndex = action.trashIndex
        if (action.fromTegamoto !== undefined) out.fromTegamoto = action.fromTegamoto
        if (action.mode !== undefined) out.mode = typeof action.mode === "object" ? action.mode?.kind : action.mode
        if (action.braveInstanceId !== undefined) {
            const mapped = normId(action.braveInstanceId)
            // DOM 側からは combinedBraves の順番が取れない場合があるため、存在有無＋ホスト側キーで照合
            out.braveInstanceId = mapped.startsWith("me-br:") || mapped.startsWith("me-b:") ? mapped : "brave-inst"
        }
        return out
    }

    function actionsMatch(expected, actual) {
        if (!expected || !actual) return false
        if (expected.type !== actual.type) return false
        const keys = ["instanceId", "fromInstanceId", "toInstanceId", "targetSpiritInstanceId", "hostInstanceId", "fromHostInstanceId", "direction", "soulCore", "effectId", "handIndex", "trashIndex", "fromTegamoto", "mode"]
        for (const k of keys) {
            if (expected[k] === undefined) continue
            if (expected[k] === actual[k]) continue
            // 合体中ブレイヴの起動能力は effectId で一意であり、プローブ側 me-br:* と DOM 側 me-b:*:br（または未マップのブレイヴ ID）を同一視する
            if (k === "instanceId" && expected.type === "activateAbility" && String(expected[k]).startsWith("me-br:") && (String(actual[k]).endsWith(":br") || (!String(actual[k]).startsWith("me-") && !String(actual[k]).startsWith("opp-")))) {
                continue
            }
            return false
        }
        return true
    }

    // ---- 要素の可視性と elementFromPoint 判定 ----
    function describeEl(el) {
        if (!el) return "null"
        const id = el.id ? `#${el.id}` : ""
        const cls = typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}` : ""
        const txt = (el.textContent || "").trim().slice(0, 12)
        return `${el.tagName.toLowerCase()}${id}${cls}${txt ? `(${txt})` : ""}`
    }

    function checkClickable(doc, el) {
        if (!el || !el.isConnected) return { ok: false, kind: "出ていない", reason: "要素なし" }
        const win = doc.defaultView
        const cs = win.getComputedStyle(el)
        if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) < 0.05) {
            return { ok: false, kind: "出ていない", reason: `非表示(display=${cs.display},vis=${cs.visibility},op=${cs.opacity})` }
        }
        if (el.disabled) return { ok: false, kind: "出ていない", reason: "disabled" }
        // スクロール可能な親があれば中央へ寄せる
        try { el.scrollIntoView({ inline: "center", block: "nearest" }) } catch {}
        const r = el.getBoundingClientRect()
        if (r.width < 1 || r.height < 1) return { ok: false, kind: "隠れている", reason: `サイズ0(${Math.round(r.width)}x${Math.round(r.height)})` }
        const cx = r.left + r.width / 2
        const cy = r.top + r.height / 2
        if (cx < 0 || cy < 0 || cx > win.innerWidth || cy > win.innerHeight) {
            return { ok: false, kind: "隠れている", reason: `画面外(${Math.round(cx)},${Math.round(cy)})` }
        }
        const hit = doc.elementFromPoint(cx, cy)
        if (!hit || (hit !== el && !el.contains(hit))) {
            return { ok: false, kind: "隠れている", reason: `他要素(${describeEl(hit)})が上にある` }
        }
        return { ok: true, rect: r }
    }

    async function safeClick(doc, el, waitMs = 350) {
        const chk = checkClickable(doc, el)
        if (!chk.ok) return chk
        el.click()
        await wait(waitMs)
        return { ok: true }
    }

    function hoverHost(card) {
        const host = card.closest(".nexus-slot") || card
        host.classList.add("gallery-hover")
        return () => host.classList.remove("gallery-hover")
    }

    // ---- DOM からカード要素を探す（index または cardId） ----
    function mySpiritCard(doc, idx) {
        return doc.querySelectorAll("#my-spirits .card[data-instance-id]")[idx] || null
    }
    function myNexusCard(doc, idx) {
        return doc.querySelectorAll("#my-nexuses .card[data-instance-id]")[idx] || null
    }
    function oppSpiritCard(doc, idx) {
        return doc.querySelectorAll("#opp-spirits .card[data-instance-id]")[idx] || null
    }

    // スマホでカードをタップして #card-dock を開く
    async function openMobileDock(doc, card) {
        if (!card) return { ok: false, kind: "出ていない", reason: "カード要素なし" }
        const dock = doc.getElementById("card-dock")
        if (dock && !dock.classList.contains("hidden") && card.classList.contains("dock-selected")) return { ok: true }
        const r = await safeClick(doc, card, 300)
        if (!r.ok) return r
        if (!dock || dock.classList.contains("hidden")) {
            return { ok: false, kind: "出ていない", reason: "カードを押しても下の欄(#card-dock)が開かない" }
        }
        return { ok: true }
    }

    // スマホの #card-dock からボタンを押す（3合体以上の #card-dock-braves にも対応）
    async function clickMobileDockBtn(doc, card, matcher, pickIndex = 0) {
        const open = await openMobileDock(doc, card)
        if (!open.ok) return open
        const btns = [...doc.querySelectorAll("#card-dock-buttons button, #card-dock-braves button")]
        const btn = btns.find(matcher)
        if (!btn) return { ok: false, kind: "出ていない", reason: "下の欄に該当ボタンなし" }
        const r = await safeClick(doc, btn, 350)
        if (!r.ok) return r
        // 2合体で「分離」「交換」を押した直後は2段階目（data-dock-pick）が出る
        const picks = [...doc.querySelectorAll("#card-dock-buttons button[data-dock-pick]")]
        if (picks.length > 0) {
            const p = picks[pickIndex] || picks[0]
            return await safeClick(doc, p, 350)
        }
        return { ok: true }
    }

    // 支払いシートが出ていたら確定ボタンを押す（必要ならフィールドコアも自動で割り当て）
    async function finishPaySheetIfOpen(doc, preferFieldCore = false) {
        const sheet = doc.querySelector("#choice-options .pay-sheet")
        if (!sheet) return true
        for (let guard = 0; guard < 8; guard++) {
            const primary = [...doc.querySelectorAll('#choice-options .pay-sheet button[data-btn-role="primary"], #btn-confirm-pay')].find((b) => {
                const cs = doc.defaultView.getComputedStyle(b)
                return b.offsetParent !== null && cs.display !== "none" && !b.disabled
            })
            if (primary) {
                const r = await safeClick(doc, primary, 400)
                if (!r.ok) return r
                if (!doc.querySelector("#choice-options .pay-sheet")) return true
                continue
            }
            if (preferFieldCore) {
                const t = doc.querySelector("#my-spirits .card.targetable")
                if (t) {
                    const r = await safeClick(doc, t, 300)
                    if (!r.ok) return r
                    continue
                }
            }
            const nextBtn = [...doc.querySelectorAll("#choice-options .pay-sheet button")].find((b) => b.offsetParent !== null && !b.disabled && /次へ|確定|召喚|支払|ブロック|アタック|分離/.test(b.textContent || ""))
            if (nextBtn) {
                const r = await safeClick(doc, nextBtn, 350)
                if (!r.ok) return r
                continue
            }
            break
        }
        return true
    }

    // ---- 共通ランナー：1場面の順方向＋逆方向を実行 ----
    function makeScene(def) {
        return {
            id: def.id,
            name: def.name,
            turn: def.turn || "me",
            phase: def.phase || "main",
            fieldOps: true,
            board: def.board,
            run: async (c) => {
                const doc = c.A
                const win = doc.defaultView
                const mobile = c.w <= 768
                const sizeLabel = mobile ? "スマホ 375×553" : "PC 1280×800"
                const sizeId = mobile ? "se" : "pc"
                const spy = installSpy(win)
                const probe = await createProbeRoom(win, def.post)
                const rows = []
                const skipped = []
                let checkedCount = 0
                let acceptedCount = 0

                const resetLive = async (boardOverride = null, optsOverride = null, prepLiveOverride = undefined) => {
                    const b = boardOverride || def.board()
                    const opts = optsOverride || { turnPlayer: def.turn || "me", phase: def.phase || "main" }
                    await c.setup(b, opts)
                    await wait(650)
                    const prep = prepLiveOverride !== undefined ? prepLiveOverride : def.prepLive
                    if (prep) await prep(c)
                    spy.clear()
                }

                const record = (op, kind, target) => {
                    rows.push({ op, scene: def.id, sceneId: def.id, size: sizeLabel, sizeId, kind, target })
                }

                // 順方向1件の検証：サーバーに送って受理されたものだけを画面で押し、送られた操作を比べる
                const checkOne = async ({ op, label, boardOverride, optsOverride, prepProbe, prepLiveOverride, probeAction, uiClick, expectType }) => {
                    const b = boardOverride || def.board()
                    const opts = optsOverride || { turnPlayer: def.turn || "me", phase: def.phase || "main" }
                    const pr = await probe.testAction(b, opts, prepProbe || def.prepProbe || null, probeAction)
                    if (!pr.ok) {
                        const pc = pr.view?.pendingChoice ? `[choice:${pr.view.pendingChoice.kind}/${pr.view.pendingChoice.prompt || ""}]` : ""
                        skipped.push(`${label}:${pr.error || "rejected"}${pc}`)
                        return // サーバーが受理しない手は正解リストに入れない
                    }
                    acceptedCount++
                    checkedCount++
                    const expectedNorm = normalizeAction(pr.action, buildIdMapFromView(pr.view))
                    await resetLive(b, opts, prepLiveOverride)
                    const domMap = buildIdMapFromDom(doc)
                    let clickRes
                    try {
                        clickRes = await uiClick({ doc, win, mobile, c })
                    } catch (e) {
                        record(op, "出ていない", `${label}（例外: ${e.message}）`)
                        return
                    }
                    if (clickRes && clickRes.ok === false) {
                        record(op, clickRes.kind, `${label}（${clickRes.reason}）`)
                        return
                    }
                    await wait(350)
                    const errs = spy.errors()
                    if (errs.length > 0) {
                        record(op, "押すと断られる", `${label}（サーバー拒否: ${errs[0]}）`)
                        return
                    }
                    const sent = spy.sent()
                    if (sent.length === 0) {
                        record(op, "違うものが送られる", `${label}（操作が送信されなかった）`)
                        return
                    }
                    const matched = sent.some((a) => {
                        const norm = normalizeAction(a, domMap)
                        if (expectType && a.type === expectType && expectedNorm.type === expectType) {
                            return actionsMatch(expectedNorm, norm)
                        }
                        return actionsMatch(expectedNorm, norm)
                    })
                    if (!matched) {
                        const got = sent.map((a) => JSON.stringify(normalizeAction(a, domMap))).join(",")
                        record(op, "違うものが送られる", `${label}（期待:${JSON.stringify(expectedNorm)} / 実際:${got}）`)
                    }
                }

                // 逆方向チェック：画面上に出ている clickable カードや操作ボタンがサーバーに断られないか確認
                const checkReverseVisible = async (op, boardOverride = null, optsOverride = null) => {
                    await resetLive(boardOverride, optsOverride)
                    const clickables = [...doc.querySelectorAll("#my-spirits .card.clickable, #my-nexuses .card.clickable")]
                    for (let i = 0; i < Math.min(clickables.length, 4); i++) {
                        await resetLive(boardOverride, optsOverride)
                        const el = [...doc.querySelectorAll("#my-spirits .card.clickable, #my-nexuses .card.clickable")][i]
                        if (!el) continue
                        const cid = el.dataset.cardId || ""
                        const r = await safeClick(doc, el, 350)
                        if (!r.ok) {
                            record(op, r.kind, `逆点検:光っているカード(${cid})（${r.reason}）`)
                            continue
                        }
                        checkedCount++
                        const errs = spy.errors()
                        if (errs.length > 0) {
                            record(op, "押すと断られる", `逆点検:光っているカード(${cid})（${errs[0]}）`)
                        }
                    }
                }

                try {
                    await def.verify({ c, doc, win, mobile, checkOne, checkReverseVisible, resetLive, spy, record })
                } finally {
                    probe.close()
                    spy.teardown()
                }

                const skipNote = skipped.length > 0 ? ` / サーバー却下${skipped.length}件(${skipped.slice(0, 3).join("; ")})` : ""
                const summary = `audit:field-ops [${def.id} / ${sizeLabel}] 正解${acceptedCount}件・点検${checkedCount}件・食い違い${rows.length}件${skipNote}`
                updateReportBox(def.id, sizeId, rows, summary)
                c.notes.push(summary)
                c.notes.push(formatTable(rows))
            },
        }
    }

    // ---- 登録エントリポイント（ui-gallery.js から1行だけ呼ぶ） ----
    window.registerFieldOpsScenes = (SCENES, H) => {
        const { base, spirits, post, press, clickSel, find, sleep } = H
        const reg = (def) => SCENES.push(makeScene({ ...def, post }))

        // 相手のアタック→双方フラッシュパス→ブロック宣言待ちへ進める共通手順
        const prepOppAttackToBlockLive = async (c, attackerIdx = 0, renjin = false) => {
            const oppCards = c.B.querySelectorAll("#my-spirits .card.clickable")
            const atk = oppCards[attackerIdx] || oppCards[0]
            if (atk) atk.click()
            await sleep(700)
            if (renjin) {
                const yes = [...c.B.querySelectorAll("#choice-options button")].find((b) => /はい|発揮|使う/.test(b.textContent || ""))
                if (yes) { yes.click(); await sleep(500) }
            }
            for (let i = 0; i < 6; i++) {
                const pA = [...c.A.querySelectorAll("#action-buttons button")].find((b) => b.offsetParent && (b.textContent || "").includes("パス"))
                if (pA) { pA.click(); await sleep(450); continue }
                const pB = [...c.B.querySelectorAll("#action-buttons button")].find((b) => b.offsetParent && (b.textContent || "").includes("パス"))
                if (pB) { pB.click(); await sleep(450); continue }
                break
            }
            await sleep(400)
        }
        const prepOppAttackToBlockProbe = (attackerIdx = 0, renjin = false) => async ({ s1, s2, sendProbe, getView2, getView1 }) => {
            const v2 = getView2()
            const oppList = [...(v2.players.p2.field.spirits || []), ...(v2.players.p2.field.ultimates || [])]
            const atk = oppList[attackerIdx] || oppList[0]
            if (!atk) return
            await sendProbe(s2, { type: "attack", instanceId: atk.instanceId }, false)
            await wait(150)
            if (renjin && getView2()?.pendingChoice) {
                await sendProbe(s2, { type: "resolveChoice", option: "yes" }, false)
                await wait(150)
            }
            for (let i = 0; i < 6; i++) {
                const v = getView1()
                if (!v?.isFlashTiming) break
                if (v.priorityPlayer === "p1") await sendProbe(s1, { type: "pass" }, true)
                else await sendProbe(s2, { type: "pass" }, false)
                await wait(100)
            }
        }

        // 1. moveCore & swapSoulCore（種類：スピリット/アルティメット/ネクサス、向き：立ち/疲労/重疲労、場所：左端/中央/右端）
        reg({
            id: "foMoveCoreBasic",
            name: "FO-1 コア移動・ソウルコア交換（スピリット・アルティメット・ネクサス／立ち・疲労・重疲労）",
            board: () => ({
                me: base({
                    reserve: 4,
                    soulCore: "reserve",
                    field: {
                        spirits: [
                            { cardId: FILL[0], cores: 2 },
                            { cardId: FILL[1], cores: 2, isRested: true },
                            { cardId: FILL[2], cores: 2, isRested: true, isHeavyRested: true },
                        ],
                        ultimates: [{ cardId: ULT_PLAIN, cores: 3 }],
                        nexuses: [{ cardId: NEXUS, cores: 2 }, { cardId: NEXUS, cores: 0 }],
                    },
                }),
                opp: base(),
            }),
            verify: async ({ checkOne }) => {
                const coreClick = (getter, dataCore, dockMatch) => async ({ doc, mobile }) => {
                    const card = getter(doc)
                    if (!card) return { ok: false, kind: "出ていない", reason: "カードなし" }
                    if (mobile) return await clickMobileDockBtn(doc, card, dockMatch)
                    const unhover = hoverHost(card)
                    try {
                        const host = card.closest(".nexus-slot") || card
                        const btn = host.querySelector(`.core-buttons button[data-core="${dataCore}"]`)
                        return await safeClick(doc, btn, 350)
                    } finally { unhover() }
                }
                const targets = [
                    { label: "左端スピリット(立ち)+", idx: 0, zone: "b", dir: "add", dock: (b) => b.textContent.trim() === "＋" },
                    { label: "左端スピリット(立ち)-", idx: 0, zone: "b", dir: "remove", dock: (b) => b.textContent.trim() === "−" },
                    { label: "中央スピリット(疲労)+", idx: 1, zone: "b", dir: "add", dock: (b) => b.textContent.trim() === "＋" },
                    { label: "中央スピリット(重疲労)+", idx: 2, zone: "b", dir: "add", dock: (b) => b.textContent.trim() === "＋" },
                    { label: "右端アルティメット+", idx: 3, zone: "b", dir: "add", dock: (b) => b.textContent.trim() === "＋" },
                    { label: "右端アルティメット-", idx: 3, zone: "b", dir: "remove", dock: (b) => b.textContent.trim() === "−" },
                    { label: "左ネクサス+", idx: 0, zone: "n", dir: "add", dock: (b) => b.textContent.trim() === "＋" },
                    { label: "左ネクサス-", idx: 0, zone: "n", dir: "remove", dock: (b) => b.textContent.trim() === "−" },
                    { label: "右ネクサス(0コア)+", idx: 1, zone: "n", dir: "add", dock: (b) => b.textContent.trim() === "＋" },
                ]
                for (const t of targets) {
                    const getter = t.zone === "b" ? (d) => mySpiritCard(d, t.idx) : (d) => myNexusCard(d, t.idx)
                    await checkOne({
                        op: "moveCore",
                        label: t.label,
                        probeAction: (v) => {
                            const p = v.players.p1
                            const list = t.zone === "b" ? [...p.field.spirits, ...p.field.ultimates] : p.field.nexuses
                            const inst = list[t.idx]
                            return inst ? { type: "moveCore", instanceId: inst.instanceId, direction: t.dir } : null
                        },
                        uiClick: coreClick(getter, t.dir, t.dock),
                    })
                }
                const prepSoulOnSp0Probe = async ({ s1, sendProbe, getView1 }) => {
                    const sp0 = getView1().players.p1.field.spirits[0]
                    if (sp0) await sendProbe(s1, { type: "moveCore", instanceId: sp0.instanceId, direction: "add", soulCore: true }, true)
                }
                const prepSoulOnSp0Live = async (cx) => {
                    const d = cx.A
                    const card = mySpiritCard(d, 0)
                    if (!card) return
                    if (cx.w <= 768) {
                        await clickMobileDockBtn(d, card, (b) => b.querySelector("img") && b.textContent.includes("＋"))
                    } else {
                        const unhover = hoverHost(card)
                        try {
                            const btn = card.querySelector('.core-buttons button[data-core="add-soul"]')
                            if (btn) btn.click()
                        } finally { unhover() }
                        await sleep(300)
                    }
                }
                // ソウルコア戻し（remove-soul）
                await checkOne({
                    op: "moveCore",
                    label: "左端スピリット ソウルコア戻し",
                    prepProbe: prepSoulOnSp0Probe,
                    prepLiveOverride: prepSoulOnSp0Live,
                    probeAction: (v) => ({ type: "moveCore", instanceId: v.players.p1.field.spirits[0].instanceId, direction: "remove", soulCore: true }),
                    uiClick: coreClick((d) => mySpiritCard(d, 0), "remove-soul", (b) => b.querySelector("img") && b.textContent.includes("−")),
                })
                // リザーブからソウルコア置き（add-soul）
                const reserveSoulBoard = () => ({
                    me: base({ reserve: 4, soulCore: "reserve", field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [{ cardId: NEXUS, cores: 1 }] } }),
                    opp: base(),
                })
                await checkOne({
                    op: "moveCore",
                    label: "スピリットへソウルコア置き",
                    boardOverride: reserveSoulBoard(),
                    probeAction: (v) => ({ type: "moveCore", instanceId: v.players.p1.field.spirits[0].instanceId, direction: "add", soulCore: true }),
                    uiClick: coreClick((d) => mySpiritCard(d, 0), "add-soul", (b) => b.querySelector("img") && b.textContent.includes("＋")),
                })
                // ソウルコア1:1交換（スピリット→スピリット、スピリット→ネクサス）
                await checkOne({
                    op: "swapSoulCore",
                    label: "ソウルコア交換(スピリット→疲労スピリット)",
                    prepProbe: prepSoulOnSp0Probe,
                    prepLiveOverride: prepSoulOnSp0Live,
                    probeAction: (v) => ({
                        type: "swapSoulCore",
                        fromInstanceId: v.players.p1.field.spirits[0].instanceId,
                        toInstanceId: v.players.p1.field.spirits[1].instanceId,
                    }),
                    uiClick: async ({ doc, mobile }) => {
                        const from = mySpiritCard(doc, 0)
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, from, (b) => b.textContent.includes("交換"))
                            if (!r1.ok) return r1
                        } else {
                            const unhover = hoverHost(from)
                            try {
                                const btn = from.querySelector(".core-buttons button[data-soulswap]")
                                const r1 = await safeClick(doc, btn, 300)
                                if (!r1.ok) return r1
                            } finally { unhover() }
                        }
                        return await safeClick(doc, mySpiritCard(doc, 1), 350)
                    },
                })
                await checkOne({
                    op: "swapSoulCore",
                    label: "ソウルコア交換(スピリット→ネクサス)",
                    prepProbe: prepSoulOnSp0Probe,
                    prepLiveOverride: prepSoulOnSp0Live,
                    probeAction: (v) => ({
                        type: "swapSoulCore",
                        fromInstanceId: v.players.p1.field.spirits[0].instanceId,
                        toInstanceId: v.players.p1.field.nexuses[0].instanceId,
                    }),
                    uiClick: async ({ doc, mobile }) => {
                        const from = mySpiritCard(doc, 0)
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, from, (b) => b.textContent.includes("交換"))
                            if (!r1.ok) return r1
                        } else {
                            const unhover = hoverHost(from)
                            try {
                                const btn = from.querySelector(".core-buttons button[data-soulswap]")
                                const r1 = await safeClick(doc, btn, 300)
                                if (!r1.ok) return r1
                            } finally { unhover() }
                        }
                        return await safeClick(doc, myNexusCard(doc, 0), 350)
                    },
                })
            },
        })

        // 2. moveCore（横スクロール欄の両端＋合体1・2・6枚・異魔神左右）
        reg({
            id: "foMoveCoreScroll",
            name: "FO-2 コア移動（横スクロール両端・合体1/2/6枚・異魔神）",
            board: () => ({
                me: base({
                    reserve: 6,
                    field: {
                        spirits: [
                            { cardId: FILL[0], cores: 2 },
                            { cardId: GRIP, cores: 2, braves: [BRAVE1] },
                            { cardId: SP_DIR_SP, cores: 2, braves: [BRAVE1, BRAVE2] },
                            { cardId: SP_DIR_SP, cores: 2, braves: [{ cardId: IMAJIN, slot: "left", sharedKey: "im1" }] },
                            { cardId: SP_COST5, cores: 2, braves: [{ cardId: IMAJIN, slot: "right", sharedKey: "im1" }] },
                            ...spirits(4, 0, 2),
                            { cardId: FILL[3], cores: 2 },
                        ],
                        ultimates: [{ cardId: ULT_AVRIEL, cores: 3, braves: BRAVE6 }],
                        nexuses: [],
                    },
                }),
                opp: base(),
            }),
            verify: async ({ checkOne }) => {
                const idxs = [
                    { idx: 0, label: "スクロール左端+" },
                    { idx: 1, label: "1合体スピリット+" },
                    { idx: 2, label: "2合体スピリット+" },
                    { idx: 3, label: "異魔神左ホスト+" },
                    { idx: 4, label: "異魔神右ホスト+" },
                    { idx: 9, label: "スクロール右端スピリット+" },
                    { idx: 10, label: "6合体アルティメット(右端)+" },
                ]
                for (const it of idxs) {
                    await checkOne({
                        op: "moveCore",
                        label: it.label,
                        probeAction: (v) => {
                            const list = [...v.players.p1.field.spirits, ...v.players.p1.field.ultimates]
                            const inst = list[it.idx]
                            return inst ? { type: "moveCore", instanceId: inst.instanceId, direction: "add" } : null
                        },
                        uiClick: async ({ doc, mobile }) => {
                            const card = mySpiritCard(doc, it.idx)
                            if (!card) return { ok: false, kind: "出ていない", reason: `idx=${it.idx}なし` }
                            if (mobile) return await clickMobileDockBtn(doc, card, (b) => b.textContent.trim() === "＋")
                            const unhover = hoverHost(card)
                            try {
                                const btn = card.querySelector('.core-buttons button[data-core="add"]')
                                return await safeClick(doc, btn, 350)
                            } finally { unhover() }
                        },
                    })
                }
            },
        })

        // 3. ブレイヴ操作（combineBrave・detachBrave・exchangeBrave：単体・1合体・2合体疲労・6合体）
        reg({
            id: "foBraveOps",
            name: "FO-3 ブレイヴ合体・分離・交換（単体・1合体・2合体疲労・6合体）",
            board: () => ({
                me: base({
                    reserve: 6,
                    field: {
                        spirits: [
                            { cardId: BRAVE2, cores: 2 },
                            { cardId: GRIP, cores: 2, braves: [BRAVE2] },
                            { cardId: SP_DIR_SP, cores: 2, isRested: true, braves: [BRAVE2, BRAVE2] },
                            { cardId: GRIP, cores: 2 },
                        ],
                        ultimates: [{ cardId: ULT_AVRIEL, cores: 3, braves: BRAVE6 }],
                        nexuses: [],
                    },
                }),
                opp: base(),
            }),
            verify: async ({ checkOne }) => {
                // 単体ブレイヴの合体
                await checkOne({
                    op: "combineBrave",
                    label: "単体ブレイヴ→空きスピリットへ合体",
                    probeAction: (v) => ({
                        type: "combineBrave",
                        braveInstanceId: v.players.p1.field.spirits[0].instanceId,
                        hostInstanceId: v.players.p1.field.spirits[3].instanceId,
                    }),
                    uiClick: async ({ doc, mobile }) => {
                        const card = mySpiritCard(doc, 0)
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, card, (b) => b.textContent.trim() === "合体")
                            if (!r1.ok) return r1
                        } else {
                            const btn = card.querySelector(".card-actions button[data-combine]")
                            const r1 = await safeClick(doc, btn, 300)
                            if (!r1.ok) return r1
                        }
                        return await safeClick(doc, mySpiritCard(doc, 3), 350)
                    },
                })
                // 1合体の分離（★スマホ破壊テスト③の対象）
                await checkOne({
                    op: "detachBrave",
                    label: "1合体スピリットから分離",
                    probeAction: (v) => {
                        const host = v.players.p1.field.spirits[1]
                        const brId = host.braveRefs?.[0]?.instanceId
                        return brId ? { type: "detachBrave", braveInstanceId: brId } : null
                    },
                    uiClick: async ({ doc, mobile }) => {
                        const card = mySpiritCard(doc, 1)
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, card, (b) => b.textContent.trim() === "分離")
                            if (!r1.ok) return r1
                        } else {
                            const unhover = hoverHost(card)
                            try {
                                const btn = card.querySelector(".brave-ops button[data-detach]")
                                const r1 = await safeClick(doc, btn, 350)
                                if (!r1.ok) return r1
                            } finally { unhover() }
                        }
                        return await finishPaySheetIfOpen(doc)
                    },
                })
                // 1合体の交換
                await checkOne({
                    op: "exchangeBrave",
                    label: "1合体スピリット→空きスピリットへ交換",
                    probeAction: (v) => {
                        const host = v.players.p1.field.spirits[1]
                        const brId = host.braveRefs?.[0]?.instanceId
                        return brId ? { type: "exchangeBrave", braveInstanceId: brId, toInstanceId: v.players.p1.field.spirits[3].instanceId } : null
                    },
                    uiClick: async ({ doc, mobile }) => {
                        const card = mySpiritCard(doc, 1)
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, card, (b) => b.textContent.trim() === "交換")
                            if (!r1.ok) return r1
                        } else {
                            const unhover = hoverHost(card)
                            try {
                                const btn = card.querySelector(".brave-ops button[data-exchange]")
                                const r1 = await safeClick(doc, btn, 300)
                                if (!r1.ok) return r1
                            } finally { unhover() }
                        }
                        return await safeClick(doc, mySpiritCard(doc, 3), 350)
                    },
                })
                // 2合体（疲労）の分離
                await checkOne({
                    op: "detachBrave",
                    label: "2合体(疲労)の1枚目を分離",
                    probeAction: (v) => {
                        const host = v.players.p1.field.spirits[2]
                        const brId = host.braveRefs?.[0]?.instanceId
                        return brId ? { type: "detachBrave", braveInstanceId: brId } : null
                    },
                    uiClick: async ({ doc, mobile }) => {
                        const card = mySpiritCard(doc, 2)
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, card, (b) => b.textContent.trim() === "分離", 0)
                            if (!r1.ok) return r1
                        } else {
                            const unhover = hoverHost(card)
                            try {
                                const btn = card.querySelector(".brave-ops button[data-detach]")
                                const r1 = await safeClick(doc, btn, 350)
                                if (!r1.ok) return r1
                            } finally { unhover() }
                        }
                        return await finishPaySheetIfOpen(doc)
                    },
                })
                // 6合体アルティメットの分離
                await checkOne({
                    op: "detachBrave",
                    label: "6合体アルティメットの1枚目を分離",
                    probeAction: (v) => {
                        const host = v.players.p1.field.ultimates[0]
                        const brId = host.braveRefs?.[0]?.instanceId
                        return brId ? { type: "detachBrave", braveInstanceId: brId } : null
                    },
                    uiClick: async ({ doc, mobile }) => {
                        const card = mySpiritCard(doc, 4)
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, card, (b) => b.dataset.detach !== undefined && b.closest("#card-dock-braves"))
                            if (!r1.ok) return r1
                        } else {
                            const unhover = hoverHost(card)
                            try {
                                const btn = card.querySelector(".brave-ops button[data-detach]")
                                const r1 = await safeClick(doc, btn, 350)
                                if (!r1.ok) return r1
                            } finally { unhover() }
                        }
                        return await finishPaySheetIfOpen(doc)
                    },
                })
            },
        })

        // 4. 異魔神ブレイヴ（左だけ・右だけ・左右両方 × 合体・分離・交換・左右入れ替え）
        reg({
            id: "foImajinOps",
            name: "FO-4 異魔神ブレイヴ（左だけ・右だけ・左右両方：合体・分離・交換・左右入替）",
            board: () => ({
                me: base({
                    reserve: 6,
                    field: {
                        spirits: [
                            { cardId: SP_DIR_SP, cores: 2, braves: [{ cardId: IMAJIN, slot: "left", sharedKey: "im1" }] },
                            { cardId: SP_COST5, cores: 2, braves: [{ cardId: IMAJIN, slot: "right", sharedKey: "im1" }] },
                            { cardId: SP_DIR_SP, cores: 2 },
                        ],
                        nexuses: [],
                    },
                }),
                opp: base(),
            }),
            verify: async ({ checkOne }) => {
                // 左右合体：左から交換→右ホストで左右入れ替え（swapImajinSlot）
                await checkOne({
                    op: "swapImajinSlot",
                    label: "左右合体：左交換→右ホストで左右入替",
                    probeAction: (v) => ({ type: "swapImajinSlot", braveInstanceId: v.players.p1.field.spirits[0].braveRefs[0].instanceId }),
                    uiClick: async ({ doc, mobile }) => {
                        const left = doc.querySelector("#my-spirits .imajin-host-left")
                        const right = doc.querySelector("#my-spirits .imajin-host-right")
                        if (!left || !right) return { ok: false, kind: "出ていない", reason: "左右ホストなし" }
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, left, (b) => b.textContent.trim() === "交換")
                            if (!r1.ok) return r1
                        } else {
                            const unhover = hoverHost(left)
                            try {
                                const btn = left.querySelector(".brave-ops button[data-exchange-side]")
                                const r1 = await safeClick(doc, btn, 300)
                                if (!r1.ok) return r1
                            } finally { unhover() }
                        }
                        return await safeClick(doc, right, 350)
                    },
                })
                // 左右合体：右から交換→3体目（exchangeBrave with fromHostInstanceId）
                await checkOne({
                    op: "exchangeBrave",
                    label: "左右合体：右ホストから第3スピリットへ交換",
                    probeAction: (v) => ({
                        type: "exchangeBrave",
                        braveInstanceId: v.players.p1.field.spirits[1].braveRefs[0].instanceId,
                        toInstanceId: v.players.p1.field.spirits[2].instanceId,
                        fromHostInstanceId: v.players.p1.field.spirits[1].instanceId,
                    }),
                    uiClick: async ({ doc, mobile }) => {
                        const right = doc.querySelector("#my-spirits .imajin-host-right")
                        const third = mySpiritCard(doc, 2)
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, right, (b) => b.textContent.trim() === "交換")
                            if (!r1.ok) return r1
                        } else {
                            const unhover = hoverHost(right)
                            try {
                                const btn = right.querySelector(".brave-ops button[data-exchange-side]")
                                const r1 = await safeClick(doc, btn, 300)
                                if (!r1.ok) return r1
                            } finally { unhover() }
                        }
                        return await safeClick(doc, third, 350)
                    },
                })
                // 左右合体：左だけ分離（detachBrave with hostInstanceId）
                await checkOne({
                    op: "detachBrave",
                    label: "左右合体：左ホストから片方分離",
                    probeAction: (v) => ({
                        type: "detachBrave",
                        braveInstanceId: v.players.p1.field.spirits[0].braveRefs[0].instanceId,
                        hostInstanceId: v.players.p1.field.spirits[0].instanceId,
                    }),
                    uiClick: async ({ doc, mobile }) => {
                        const left = doc.querySelector("#my-spirits .imajin-host-left")
                        if (mobile) {
                            return await clickMobileDockBtn(doc, left, (b) => b.textContent.trim() === "分離")
                        }
                        const unhover = hoverHost(left)
                        try {
                            const btn = left.querySelector(".brave-ops button[data-detach][data-detach-host]")
                            return await safeClick(doc, btn, 350)
                        } finally { unhover() }
                    },
                })
                // 片方合体（左だけ・右だけ）：2体目合体＋左右入れ替え＋分離
                for (const slot of ["left", "right"]) {
                    const singleBoard = () => ({
                        me: base({
                            reserve: 6,
                            field: {
                                spirits: [
                                    { cardId: SP_DIR_SP, cores: 2, braves: [{ cardId: IMAJIN, slot, sharedKey: "imS" }] },
                                    { cardId: SP_COST5, cores: 2 },
                                ],
                                nexuses: [],
                            },
                        }),
                        opp: base(),
                    })
                    const slotJa = slot === "left" ? "左だけ" : "右だけ"
                    await checkOne({
                        op: "swapImajinSlot",
                        label: `異魔神(${slotJa})：交換→自身で左右入替`,
                        boardOverride: singleBoard(),
                        probeAction: (v) => ({ type: "swapImajinSlot", braveInstanceId: v.players.p1.field.spirits[0].braveRefs[0].instanceId }),
                        uiClick: async ({ doc, mobile }) => {
                            const host = mySpiritCard(doc, 0)
                            if (mobile) {
                                const r1 = await clickMobileDockBtn(doc, host, (b) => b.textContent.trim() === "交換")
                                if (!r1.ok) return r1
                            } else {
                                const unhover = hoverHost(host)
                                try {
                                    const btn = host.querySelector(".brave-ops button[data-exchange]")
                                    const r1 = await safeClick(doc, btn, 300)
                                    if (!r1.ok) return r1
                                } finally { unhover() }
                            }
                            return await safeClick(doc, mySpiritCard(doc, 0), 350)
                        },
                    })
                    await checkOne({
                        op: "combineBrave",
                        label: `異魔神(${slotJa})：もう1体へ2体目合体`,
                        boardOverride: singleBoard(),
                        probeAction: (v) => ({
                            type: "combineBrave",
                            braveInstanceId: v.players.p1.field.spirits[0].braveRefs[0].instanceId,
                            hostInstanceId: v.players.p1.field.spirits[1].instanceId,
                        }),
                        uiClick: async ({ doc, mobile }) => {
                            const host = mySpiritCard(doc, 0)
                            if (mobile) {
                                const r1 = await clickMobileDockBtn(doc, host, (b) => b.textContent.trim() === "合体")
                                if (!r1.ok) return r1
                            } else {
                                const unhover = hoverHost(host)
                                try {
                                    const btn = host.querySelector(".brave-ops button[data-combine]")
                                    const r1 = await safeClick(doc, btn, 300)
                                    if (!r1.ok) return r1
                                } finally { unhover() }
                            }
                            return await safeClick(doc, mySpiritCard(doc, 1), 350)
                        },
                    })
                }
            },
        })

        // 5. アタック（ふつう：スピリット・1合体・アルティメット・疲労・重疲労・異魔神左右・右端）
        reg({
            id: "foAttackBasic",
            name: "FO-5 アタック（スピリット・1合体・アルティメット・疲労・重疲労・異魔神）",
            phase: "attack",
            board: () => ({
                me: base({
                    field: {
                        spirits: [
                            { cardId: FILL[0], cores: 2 },
                            { cardId: GRIP, cores: 2, braves: [BRAVE1] },
                            { cardId: FILL[1], cores: 2, isRested: true },
                            { cardId: FILL[2], cores: 2, isRested: true, isHeavyRested: true },
                            { cardId: SP_DIR_SP, cores: 1, braves: [{ cardId: IMAJIN, slot: "left", sharedKey: "imA" }] },
                            { cardId: SP_COST5, cores: 2, braves: [{ cardId: IMAJIN, slot: "right", sharedKey: "imA" }] },
                            { cardId: FILL[3], cores: 2 },
                        ],
                        ultimates: [{ cardId: ULT_PLAIN, cores: 3 }],
                        nexuses: [],
                    },
                }),
                opp: base(),
            }),
            verify: async ({ checkOne, checkReverseVisible }) => {
                const cases = [
                    { idx: 0, label: "左端スピリットでアタック" },
                    { idx: 1, label: "1合体スピリットでアタック" },
                    { idx: 4, label: "異魔神左ホストでアタック" },
                    { idx: 5, label: "異魔神右ホストでアタック" },
                    { idx: 6, label: "右端スピリットでアタック" },
                    { idx: 7, label: "アルティメットでアタック" },
                ]
                for (const ca of cases) {
                    await checkOne({
                        op: "attack",
                        label: ca.label,
                        probeAction: (v) => {
                            const list = [...v.players.p1.field.spirits, ...v.players.p1.field.ultimates]
                            const inst = list[ca.idx]
                            return inst ? { type: "attack", instanceId: inst.instanceId } : null
                        },
                        uiClick: async ({ doc }) => {
                            const card = mySpiritCard(doc, ca.idx)
                            if (!card || !card.classList.contains("clickable")) {
                                return { ok: false, kind: "出ていない", reason: "clickable になっていない" }
                            }
                            return await safeClick(doc, card, 400)
                        },
                    })
                }
                await checkReverseVisible("attack")
            },
        })

        // 6. 指定アタック（スピリットを選ぶ・アルティメットを選ぶ・プレイヤーへアタック）
        reg({
            id: "foAttackDirected",
            name: "FO-6 指定アタック（相手スピリット・相手アルティメット・プレイヤー）",
            phase: "attack",
            board: () => ({
                me: base({
                    field: {
                        spirits: [
                            { cardId: SP_DIR_SP, cores: 2 },
                            { cardId: SP_DIR_ULT, cores: 3, braves: [BRAVE1] },
                        ],
                        nexuses: [],
                    },
                }),
                opp: base({
                    field: {
                        spirits: [{ cardId: FILL[0], cores: 2, isRested: true }],
                        ultimates: [{ cardId: ULT_PLAIN, cores: 3 }],
                        nexuses: [],
                    },
                }),
            }),
            verify: async ({ checkOne }) => {
                // 相手疲労スピリットを指定アタック
                await checkOne({
                    op: "attack",
                    label: "指定アタック：相手疲労スピリットを選ぶ",
                    probeAction: (v) => ({
                        type: "attack",
                        instanceId: v.players.p1.field.spirits[0].instanceId,
                        targetSpiritInstanceId: v.players.p2.field.spirits[0].instanceId,
                    }),
                    uiClick: async ({ doc }) => {
                        const r1 = await safeClick(doc, mySpiritCard(doc, 0), 300)
                        if (!r1.ok) return r1
                        const opp = oppSpiritCard(doc, 0)
                        if (!opp || !opp.classList.contains("targetable")) return { ok: false, kind: "出ていない", reason: "相手スピリットが targetable でない" }
                        return await safeClick(doc, opp, 400)
                    },
                })
                // プレイヤーへアタック
                await checkOne({
                    op: "attack",
                    label: "指定アタック持ちでプレイヤーへアタック",
                    probeAction: (v) => ({ type: "attack", instanceId: v.players.p1.field.spirits[0].instanceId }),
                    uiClick: async ({ doc }) => {
                        const r1 = await safeClick(doc, mySpiritCard(doc, 0), 300)
                        if (!r1.ok) return r1
                        const btn = doc.getElementById("btn-attack-player")
                        return await safeClick(doc, btn, 400)
                    },
                })
                // 相手アルティメットを指定アタック
                await checkOne({
                    op: "attack",
                    label: "指定アタック：相手アルティメットを選ぶ",
                    probeAction: (v) => ({
                        type: "attack",
                        instanceId: v.players.p1.field.spirits[1].instanceId,
                        targetSpiritInstanceId: v.players.p2.field.ultimates[0].instanceId,
                    }),
                    uiClick: async ({ doc }) => {
                        const r1 = await safeClick(doc, mySpiritCard(doc, 1), 300)
                        if (!r1.ok) return r1
                        const oppUlt = oppSpiritCard(doc, 1)
                        if (!oppUlt || !oppUlt.classList.contains("targetable")) return { ok: false, kind: "出ていない", reason: "相手アルティメットが targetable でない" }
                        return await safeClick(doc, oppUlt, 400)
                    },
                })
            },
        })

        // 7. ブロック（ふつう・1合体・疲労ブロック可・通常疲労・アルティメット）と takeLife
        reg({
            id: "foBlockBasic",
            name: "FO-7 ブロック（通常・1合体・疲労ブロック可）とライフで受ける",
            turn: "opp",
            phase: "attack",
            board: () => ({
                me: base({
                    field: {
                        spirits: [
                            { cardId: FILL[0], cores: 2 },
                            { cardId: GRIP, cores: 2, braves: [BRAVE2] },
                            { cardId: SP_REST_BLK, cores: 2, isRested: true },
                            { cardId: FILL[1], cores: 2, isRested: true },
                        ],
                        ultimates: [{ cardId: ULT_PLAIN, cores: 3 }],
                        nexuses: [],
                    },
                }),
                opp: base({ field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [] } }),
            }),
            prepLive: (c) => prepOppAttackToBlockLive(c, 0, false),
            prepProbe: prepOppAttackToBlockProbe(0, false),
            verify: async ({ checkOne, checkReverseVisible }) => {
                for (const ca of [
                    { idx: 0, label: "通常スピリットでブロック" },
                    { idx: 1, label: "1合体スピリットでブロック" },
                    { idx: 2, label: "疲労ブロック可能スピリット(疲労)でブロック" },
                ]) {
                    await checkOne({
                        op: "block",
                        label: ca.label,
                        probeAction: (v) => ({ type: "block", instanceId: v.players.p1.field.spirits[ca.idx].instanceId }),
                        uiClick: async ({ doc }) => {
                            const card = mySpiritCard(doc, ca.idx)
                            if (!card || !card.classList.contains("clickable")) {
                                return { ok: false, kind: "出ていない", reason: "clickable になっていない" }
                            }
                            return await safeClick(doc, card, 400)
                        },
                    })
                }
                await checkOne({
                    op: "takeLife",
                    label: "ライフで受ける",
                    probeAction: () => ({ type: "takeLife" }),
                    uiClick: async ({ doc }) => await safeClick(doc, doc.getElementById("btn-take-life"), 400),
                })
                await checkReverseVisible("block")
            },
        })

        // 8. ブロック応用（2体でブロック【連刃】・追加の支払いがいるブロック）
        reg({
            id: "foBlockExtra",
            name: "FO-8 ブロック応用（2体ブロック【連刃】・追加支払いブロック）",
            turn: "opp",
            phase: "attack",
            board: () => ({
                me: base({
                    reserve: 4,
                    field: { spirits: [{ cardId: FILL[0], cores: 2 }, { cardId: FILL[1], cores: 2 }], nexuses: [] },
                }),
                opp: base({
                    soulCore: { zone: "spirit", index: 0 },
                    field: { spirits: [{ cardId: SP_RENJIN, cores: 2 }], nexuses: [] },
                }),
            }),
            prepLive: (c) => prepOppAttackToBlockLive(c, 0, true),
            prepProbe: prepOppAttackToBlockProbe(0, true),
            verify: async ({ checkOne }) => {
                // 【連刃】1体目のブロック宣言→2体目の選択まで通る
                await checkOne({
                    op: "block",
                    label: "【連刃】1体目でブロック宣言",
                    probeAction: (v) => ({ type: "block", instanceId: v.players.p1.field.spirits[0].instanceId }),
                    uiClick: async ({ doc }) => {
                        const r1 = await safeClick(doc, mySpiritCard(doc, 0), 400)
                        if (!r1.ok) return r1
                        // 2体目選択が出ていれば2体目も押せるか確認
                        const second = mySpiritCard(doc, 1)
                        if (second && second.classList.contains("targetable")) {
                            const r2 = await safeClick(doc, second, 350)
                            if (!r2.ok) return r2
                        }
                        return { ok: true }
                    },
                })
                // 追加支払いブロック（BS25-015 冥闘牛モラックス Lv2＋相手新生アルティメットがアタック）
                const tollBoard = () => ({
                    me: base({
                        reserve: 2,
                        field: { spirits: [{ cardId: FILL[0], cores: 3 }, { cardId: FILL[1], cores: 2 }], nexuses: [] },
                    }),
                    opp: base({
                        field: {
                            spirits: [{ cardId: SP_BLK_COST, cores: 3 }],
                            ultimates: [{ cardId: ULT_PLAIN, cores: 1 }],
                            nexuses: [],
                        },
                    }),
                })
                await checkOne({
                    op: "block",
                    label: "追加支払いありブロック(フィールドコア1個)",
                    boardOverride: tollBoard(),
                    prepProbe: prepOppAttackToBlockProbe(1, false),
                    prepLiveOverride: (cx) => prepOppAttackToBlockLive(cx, 1, false),
                    probeAction: (v) => ({
                        type: "block",
                        instanceId: v.players.p1.field.spirits[0].instanceId,
                        paySources: [{ instanceId: v.players.p1.field.spirits[0].instanceId, count: 1 }],
                    }),
                    uiClick: async ({ doc }) => {
                        const card = mySpiritCard(doc, 0)
                        if (!card || !card.classList.contains("clickable")) return { ok: false, kind: "出ていない", reason: "clickable でない" }
                        const r1 = await safeClick(doc, card, 350)
                        if (!r1.ok) return r1
                        const payRes = await finishPaySheetIfOpen(doc, true)
                        return payRes === true ? { ok: true } : payRes
                    },
                })
            },
        })

        // 9. 起動能力（メインステップ：スピリット・ネクサス）
        reg({
            id: "foActivateMain",
            name: "FO-9 起動能力（メイン：スピリット・ネクサス）",
            board: () => ({
                me: base({
                    reserve: 8,
                    hand: [SP_TENSHO, SP_IGOU],
                    field: {
                        spirits: [{ cardId: SP_ACT_MAIN, cores: 2 }],
                        nexuses: [{ cardId: NX_ACT_MAIN, cores: 5 }],
                    },
                }),
                opp: base(),
            }),
            verify: async ({ checkOne }) => {
                const actClick = (getter) => async ({ doc, mobile }) => {
                    const card = getter(doc)
                    if (!card) return { ok: false, kind: "出ていない", reason: "カードなし" }
                    if (mobile) return await clickMobileDockBtn(doc, card, (b) => b.textContent.trim() === "起動")
                    const btn = card.querySelector(".card-actions button.activate-badge")
                    return await safeClick(doc, btn, 400)
                }
                await checkOne({
                    op: "activateAbility",
                    label: "スピリット(メイン)起動",
                    probeAction: (v) => ({ type: "activateAbility", instanceId: v.players.p1.field.spirits[0].instanceId, effectId: "BS08-006-e1" }),
                    uiClick: actClick((d) => mySpiritCard(d, 0)),
                })
                await checkOne({
                    op: "activateAbility",
                    label: "ネクサス(メイン)起動",
                    probeAction: (v) => ({ type: "activateAbility", instanceId: v.players.p1.field.nexuses[0].instanceId, effectId: "BS23-072-e3" }),
                    uiClick: actClick((d) => myNexusCard(d, 0)),
                })
            },
        })

        // 10. 起動能力（フラッシュ：スピリット・アルティメット・ネクサス・合体中ブレイヴ・複数起動）
        reg({
            id: "foActivateFlash",
            name: "FO-10 起動能力（フラッシュ：スピリット・アルティメット・ネクサス・合体ブレイヴ・複数）",
            phase: "attack",
            board: () => ({
                me: base({
                    reserve: 6,
                    hand: [MG_HAND],
                    field: {
                        spirits: [
                            { cardId: SP_ACT_FLASH, cores: 2 },
                            { cardId: GRIP, cores: 2, braves: [BR_ACT_FLASH] },
                            { cardId: SP_ACT_FLASH, cores: 2, braves: [BR_ACT_FLASH] },
                        ],
                        ultimates: [{ cardId: ULT_ACT, cores: 3 }],
                        nexuses: [{ cardId: NX_ACT_FLASH, cores: 3 }, { cardId: NX_ACT_FLASH2, cores: 1 }],
                    },
                }),
                opp: base({ deck: [GRIP, GRIP, GRIP, GRIP, GRIP] }),
            }),
            prepLive: async (c) => {
                // アルティメット(SD19-X01)でアタック→Uトリガー演出完了→相手フラッシュパス→自分フラッシュ優先権
                const ult = c.A.querySelector(`#my-spirits .card[data-card-id="${ULT_ACT}"]`)
                if (ult) ult.click()
                let passed = false
                for (let t = 0; t < 8000; t += 150) {
                    await sleep(150)
                    const deferB = c.B.getElementById("game")?.classList.contains("vfx-choice-defer")
                    const pB = [...c.B.querySelectorAll("#action-buttons button")].find((b) => b.offsetParent && (b.textContent || "").includes("パス"))
                    if (pB && !deferB) { pB.click(); passed = true; break }
                }
                if (passed) {
                    for (let t = 0; t < 6000; t += 150) {
                        await sleep(150)
                        const deferA = c.A.getElementById("game")?.classList.contains("vfx-choice-defer")
                        const pA = [...c.A.querySelectorAll("#action-buttons button")].find((b) => b.offsetParent && (b.textContent || "").includes("パス"))
                        if (pA && !deferA) break
                    }
                    await sleep(300)
                }
            },
            prepProbe: async ({ s2, sendProbe, getView1 }) => {
                const v1 = getView1()
                const ult = v1.players.p1.field.ultimates[0]
                if (!ult) return
                await sendProbe(s2, { type: "pass" }, false) // noop
                // s1 でアタックして s2 がパス
                await new Promise((r) => setTimeout(r, 50))
            },
            verify: async ({ checkOne, c }) => {
                const prepFlashProbe = async ({ s1, s2, sendProbe, getView1 }) => {
                    const ult = getView1().players.p1.field.ultimates[0]
                    if (!ult) return
                    await sendProbe(s1, { type: "attack", instanceId: ult.instanceId }, true)
                    await wait(150)
                    await sendProbe(s2, { type: "pass" }, false)
                    await wait(150)
                }
                const actClick = (getter, choiceIdx = null) => async ({ doc, mobile }) => {
                    const card = getter(doc)
                    if (!card) return { ok: false, kind: "出ていない", reason: "カードなし" }
                    if (mobile) {
                        const r1 = await clickMobileDockBtn(doc, card, (b) => b.textContent.trim() === "起動")
                        if (!r1.ok) return r1
                    } else {
                        const btn = card.querySelector(".card-actions button.activate-badge")
                        const r1 = await safeClick(doc, btn, 350)
                        if (!r1.ok) return r1
                    }
                    if (choiceIdx !== null) {
                        const opts = [...doc.querySelectorAll("#choice-options button")].filter((b) => b.offsetParent && !/やめる|キャンセル/.test(b.textContent || ""))
                        const pick = opts[choiceIdx]
                        if (!pick) return { ok: false, kind: "出ていない", reason: "複数起動の選択ボタンなし" }
                        return await safeClick(doc, pick, 350)
                    }
                    return { ok: true }
                }
                await checkOne({
                    op: "activateAbility",
                    label: "スピリット(フラッシュ)起動",
                    prepProbe: prepFlashProbe,
                    probeAction: (v) => ({ type: "activateAbility", instanceId: v.players.p1.field.spirits[0].instanceId, effectId: "BS08-030-e2" }),
                    uiClick: actClick((d) => mySpiritCard(d, 0)),
                })
                // ★意図的破壊テスト②の対象：合体中のブレイヴが持つ起動能力
                await checkOne({
                    op: "activateAbility",
                    label: "合体中ブレイヴ(フラッシュ)起動",
                    prepProbe: prepFlashProbe,
                    probeAction: (v) => ({ type: "activateAbility", instanceId: v.players.p1.field.spirits[1].braveRefs[0].instanceId, effectId: "BS12-050-e3" }),
                    uiClick: actClick((d) => mySpiritCard(d, 1)),
                })
                // 複数起動（ホスト＋合体ブレイヴ両方起動持ち：先頭[0]が合体ブレイヴ、次[1]がホスト）
                await checkOne({
                    op: "activateAbility",
                    label: "複数起動(ホスト+合体ブレイヴ)のブレイヴ側",
                    prepProbe: prepFlashProbe,
                    probeAction: (v) => ({ type: "activateAbility", instanceId: v.players.p1.field.spirits[2].braveRefs[0].instanceId, effectId: "BS12-050-e3" }),
                    uiClick: actClick((d) => mySpiritCard(d, 2), 0),
                })
                await checkOne({
                    op: "activateAbility",
                    label: "アルティメット(フラッシュ)起動",
                    prepProbe: prepFlashProbe,
                    probeAction: (v) => ({ type: "activateAbility", instanceId: v.players.p1.field.ultimates[0].instanceId, effectId: "SD19-X01-e2" }),
                    uiClick: actClick((d) => mySpiritCard(d, 3)),
                })
                await checkOne({
                    op: "activateAbility",
                    label: "ネクサス(フラッシュ：白き楯の長城)起動",
                    prepProbe: prepFlashProbe,
                    probeAction: (v) => ({ type: "activateAbility", instanceId: v.players.p1.field.nexuses[0].instanceId, effectId: "BS11-067-e2" }),
                    uiClick: actClick((d) => myNexusCard(d, 0)),
                })
                await checkOne({
                    op: "activateAbility",
                    label: "ネクサス(フラッシュ：輝く三連王墓)起動",
                    prepProbe: prepFlashProbe,
                    probeAction: (v) => ({ type: "activateAbility", instanceId: v.players.p1.field.nexuses[1].instanceId, effectId: "BS17-069-e1" }),
                    uiClick: actClick((d) => myNexusCard(d, 1)),
                })
            },
        })

        // 11. 場のコアを動かすキーワード（【覚醒】【超覚醒】【烈神速】）
        reg({
            id: "foKeywordsCore",
            name: "FO-11 【覚醒】【超覚醒】【烈神速】",
            phase: "attack",
            board: () => ({
                me: base({
                    reserve: 4,
                    field: {
                        spirits: [
                            { cardId: SP_AWAKEN, cores: 2 },
                            { cardId: SP_SAWAKEN, cores: 2, isRested: true },
                            { cardId: FILL[0], cores: 3 },
                        ],
                        nexuses: [],
                    },
                }),
                opp: base(),
            }),
            prepLive: async (c) => {
                const atk = c.A.querySelector("#my-spirits .card.clickable")
                if (atk) atk.click()
                await sleep(800)
                const pB = [...c.B.querySelectorAll("#action-buttons button")].find((b) => b.offsetParent && (b.textContent || "").includes("パス"))
                if (pB) { pB.click(); await sleep(450) }
            },
            verify: async ({ checkOne, c }) => {
                const prepAwakenProbe = async ({ s1, s2, sendProbe, getView1 }) => {
                    const sp = getView1().players.p1.field.spirits[0]
                    await sendProbe(s1, { type: "attack", instanceId: sp.instanceId }, true)
                    await wait(150)
                    await sendProbe(s2, { type: "pass" }, false)
                    await wait(150)
                }
                const awakenClick = (targetIdx, fromIdx) => async ({ doc, mobile }) => {
                    const card = mySpiritCard(doc, targetIdx)
                    if (mobile) {
                        const r1 = await clickMobileDockBtn(doc, card, (b) => b.textContent.includes("覚醒"))
                        if (!r1.ok) return r1
                    } else {
                        const btn = card.querySelector(".card-actions button.awaken-badge")
                        const r1 = await safeClick(doc, btn, 300)
                        if (!r1.ok) return r1
                    }
                    const src = mySpiritCard(doc, fromIdx)
                    if (!src || !src.classList.contains("targetable")) return { ok: false, kind: "出ていない", reason: "移動元が targetable でない" }
                    return await safeClick(doc, src, 350)
                }
                await checkOne({
                    op: "awaken",
                    label: "【覚醒】他スピリットからコア移動",
                    prepProbe: prepAwakenProbe,
                    probeAction: (v) => ({
                        type: "awaken",
                        instanceId: v.players.p1.field.spirits[0].instanceId,
                        fromInstanceId: v.players.p1.field.spirits[2].instanceId,
                        count: 1,
                    }),
                    uiClick: awakenClick(0, 2),
                })
                await checkOne({
                    op: "awaken",
                    label: "【超覚醒】他スピリットからコア移動",
                    prepProbe: prepAwakenProbe,
                    probeAction: (v) => ({
                        type: "awaken",
                        instanceId: v.players.p1.field.spirits[1].instanceId,
                        fromInstanceId: v.players.p1.field.spirits[2].instanceId,
                        count: 1,
                    }),
                    uiClick: awakenClick(1, 2),
                })
                // 【烈神速】（相手アタックステップのフラッシュで手札から召喚→コア配分 resolveChoice）
                const resshinBoard = () => ({
                    me: base({
                        reserve: 1,
                        trashCores: 5,
                        hand: [SP_RESSHIN],
                        field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [{ cardId: NEXUS, cores: 0 }] },
                    }),
                    opp: base({ field: { spirits: [{ cardId: FILL[0], cores: 2 }], nexuses: [] } }),
                })
                await checkOne({
                    op: "resshinsoku",
                    label: "【烈神速】トラッシュのコア配分で召喚",
                    boardOverride: resshinBoard(),
                    optsOverride: { turnPlayer: "opp", phase: "attack" },
                    prepProbe: async ({ s2, sendProbe, getView2 }) => {
                        const atk = getView2().players.p2.field.spirits[0]
                        await sendProbe(s2, { type: "attack", instanceId: atk.instanceId }, false)
                        await wait(150)
                    },
                    probeAction: () => ({ type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } }),
                    uiClick: async ({ doc, mobile }) => {
                        await c.setup(resshinBoard(), { turnPlayer: "opp", phase: "attack" })
                        await sleep(500)
                        const atk = c.B.querySelector("#my-spirits .card.clickable")
                        if (atk) atk.click()
                        await sleep(800)
                        const handCard = doc.querySelector(`#hand .card[data-card-id="${SP_RESSHIN}"]`)
                        if (!handCard) return { ok: false, kind: "出ていない", reason: "手札に烈神速カードなし" }
                        if (mobile) {
                            const r1 = await clickMobileDockBtn(doc, handCard, (b) => b.textContent.includes("烈神速"))
                            if (!r1.ok) return r1
                        } else {
                            const r1 = await safeClick(doc, handCard, 350)
                            if (!r1.ok) return r1
                            const opt = [...doc.querySelectorAll("#choice-options button")].find((b) => b.offsetParent && b.textContent.includes("烈神速"))
                            if (opt) {
                                const r2 = await safeClick(doc, opt, 350)
                                if (!r2.ok) return r2
                            }
                        }
                        return { ok: true }
                    },
                })
            },
        })

        // 12. トラッシュからの召喚（summonFromTrash）＋手元からの召喚・使用（fromTegamoto）
        reg({
            id: "foTrashAndTegamoto",
            name: "FO-12 トラッシュからの召喚・手元からの召喚と使用",
            board: () => ({
                me: base({
                    reserve: 6,
                    soulCore: "reserve",
                    trashCards: [SP_JUKI],
                    tegamoto: [MG_TEGAMOTO, SP_TEGAMOTO],
                    field: {
                        spirits: [{ cardId: FILL[0], cores: 2 }],
                        nexuses: [{ cardId: NX_TRASH_SUMMON, cores: 1 }],
                    },
                }),
                opp: base(),
            }),
            verify: async ({ checkOne }) => {
                // トラッシュからの召喚（PC/スマホとも盤面のトラッシュ枠 #mat-trash-self を押して開く）
                await checkOne({
                    op: "summonFromTrash",
                    label: "トラッシュから呪鬼スピリットを召喚",
                    probeAction: () => ({ type: "summonFromTrash", trashIndex: 0, paySoulCoreFromReserve: true }),
                    uiClick: async ({ doc }) => {
                        const matTrash = doc.getElementById("mat-trash-self")
                        const r1 = await safeClick(doc, matTrash, 350)
                        if (!r1.ok) return r1
                        const sumBtn = [...doc.querySelectorAll("#trash-content button")].find((b) => b.offsetParent && b.textContent.includes("召喚"))
                        if (!sumBtn) return { ok: false, kind: "出ていない", reason: "トラッシュ一覧に召喚ボタンなし" }
                        const r2 = await safeClick(doc, sumBtn, 350)
                        if (!r2.ok) return r2
                        const payRes = await finishPaySheetIfOpen(doc)
                        return payRes === true ? { ok: true } : payRes
                    },
                })
                // 手元からマジック使用（メイン：PC は #btn-my-tegamoto、スマホは #mat-tegamoto-self）
                await checkOne({
                    op: "castMagic(tegamoto)",
                    label: "手元からマジック(メイン)を使用",
                    probeAction: () => ({ type: "castMagic", handIndex: 0, fromTegamoto: true }),
                    uiClick: async ({ doc, mobile }) => {
                        const openBtn = mobile ? doc.getElementById("mat-tegamoto-self") : doc.getElementById("btn-my-tegamoto")
                        const r1 = await safeClick(doc, openBtn, 350)
                        if (!r1.ok) return r1
                        const cardBtn = [...doc.querySelectorAll("#tegamoto-content .card, #tegamoto-content button")].find((e) => e.offsetParent && (e.dataset.cardId === MG_TEGAMOTO || (e.textContent || "").includes("リターンドロー")))
                        if (!cardBtn) return { ok: false, kind: "出ていない", reason: "手元一覧にマジックなし" }
                        const r2 = await safeClick(doc, cardBtn, 350)
                        if (!r2.ok) return r2
                        const useBtn = [...doc.querySelectorAll("#choice-options button")].find((b) => b.offsetParent && /メイン|使う/.test(b.textContent || ""))
                        if (useBtn) {
                            const r3 = await safeClick(doc, useBtn, 350)
                            if (!r3.ok) return r3
                        }
                        const payRes = await finishPaySheetIfOpen(doc)
                        return payRes === true ? { ok: true } : payRes
                    },
                })
                // 手元からスピリット召喚（メイン）
                await checkOne({
                    op: "summon(tegamoto)",
                    label: "手元からスピリット(メイン)を召喚",
                    probeAction: () => ({ type: "summon", handIndex: 1, fromTegamoto: true }),
                    uiClick: async ({ doc, mobile }) => {
                        const openBtn = mobile ? doc.getElementById("mat-tegamoto-self") : doc.getElementById("btn-my-tegamoto")
                        const r1 = await safeClick(doc, openBtn, 350)
                        if (!r1.ok) return r1
                        const cardBtn = [...doc.querySelectorAll("#tegamoto-content .card, #tegamoto-content button")].find((e) => e.offsetParent && (e.dataset.cardId === SP_TEGAMOTO || (e.textContent || "").includes("ロードバシリー")))
                        if (!cardBtn) return { ok: false, kind: "出ていない", reason: "手元一覧にスピリットなし" }
                        const r2 = await safeClick(doc, cardBtn, 350)
                        if (!r2.ok) return r2
                        const sumBtn = [...doc.querySelectorAll("#choice-options button")].find((b) => b.offsetParent && /召喚/.test(b.textContent || ""))
                        if (sumBtn) {
                            const r3 = await safeClick(doc, sumBtn, 350)
                            if (!r3.ok) return r3
                        }
                        const payRes = await finishPaySheetIfOpen(doc)
                        return payRes === true ? { ok: true } : payRes
                    },
                })
            },
        })
    }
})()
