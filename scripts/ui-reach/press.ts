// audit:reach（#1826）の画面側。run.ts がこの関数を文字列にして本物の画面へ注入し、
// 場面（view）と正解の答えを渡して、実際に要素を押して送信されるか確かめる。
// socket は run.ts が差し替えてあり、送信は window.__reach.sent に記録だけされる。

export interface PressResult {
    index: number
    status: "ok" | "missing" | "hidden" | "wrong" | "unsupported"
    detail: string
    sent?: unknown
}

export interface ReverseResult {
    label: string
    payload: Record<string, unknown>
}

// この関数は画面の中で単独で動く（外の変数を参照しないこと）
async function reachPressScene(
    view: unknown,
    answers: { press: string; label: string; payload: Record<string, unknown>; where: string }[],
    refused: { label: string; payload: Record<string, unknown> }[],
    accepted: Record<string, unknown>[] = [],
): Promise<{ results: PressResult[]; reverse: ReverseResult[] }> {
    const w = window as unknown as {
        __reach: { handlers: Record<string, ((p: unknown) => void)[]>; sent: { ev: string; p: unknown }[] }
    }
    const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')

    const reset = async (): Promise<void> => {
        w.__reach.sent = []
        // 前の答えで画面側の状態が残る形（coreSpread の予定・自動送信、配分、順番、増減式）は、
        // 選択待ちなしの盤面を一度通して捨ててから本物の場面を渡す
        const pc = (view as { pendingChoice?: Record<string, unknown> }).pendingChoice
        if (pc && (pc["coreSpread"] || pc["distributeCores"] || pc["orderPick"] || pc["stepper"])) {
            const clear = structuredClone(view) as { pendingChoice: unknown }
            clear.pendingChoice = null
            for (const h of w.__reach.handlers["state"] ?? []) h(clear)
            w.__reach.sent = []
        }
        const v = structuredClone(view) as { events?: unknown[] }
        // 演出イベントは外す。バースト等の演出中は選択UIが一時的に伏せられる（vfx-choice-defer）ため、
        // 演出が終わった後の盤面として渡す（選択UIの形は演出の有無で変わらない）
        v.events = []
        for (const h of w.__reach.handlers["state"] ?? []) h(v)
        // 場面の切り替えで演出キューが選択UIを伏せることがある。演出が終わった後の盤面として押す
        document.getElementById("game")?.classList.remove("vfx-choice-defer")
        // 前の場面のカードは「場を離れた」扱いで席が残り、その間は段の割り振りが固定される（spiritLayout）。
        // 別の対戦へ飛ぶこの検査でだけ、新しいカードが欄の外へあふれて「隠れている」と出るので、席が無くなるまで待つ
        for (let t = 0; t < 13000 && document.querySelector(".leave-slot, .leave-hold"); t += 50) await new Promise((r) => setTimeout(r, 50))
    }
    const sentChoice = (): Record<string, unknown> | undefined => {
        const hit = w.__reach.sent.find(
            (s) => s.ev === "action" && (s.p as { type?: string })?.type === "resolveChoice",
        )
        return hit?.p as Record<string, unknown> | undefined
    }
    const anySent = (): unknown => w.__reach.sent.find((s) => s.ev === "action")?.p

    // 見えて押せる位置にあるか。スクロールできる欄の中なら寄せてから、中心（駄目なら
    // 四隅寄りの点）で elementFromPoint がその要素か中の要素を返すか見る
    const pressablePoint = (el: HTMLElement): { x: number; y: number } | null => {
        // スクロールできる欄（overflow auto/scroll）の中なら寄せる。overflow hidden の
        // 欄は利用者がスクロールできないので寄せない（隠れたボタンを見逃さないため）
        for (let a = el.parentElement; a; a = a.parentElement) {
            const cs = getComputedStyle(a)
            if (/(auto|scroll)/.test(cs.overflowY) && a.scrollHeight > a.clientHeight) {
                a.scrollTop += el.getBoundingClientRect().top - a.getBoundingClientRect().top - a.clientHeight / 2
            }
            if (/(auto|scroll)/.test(cs.overflowX) && a.scrollWidth > a.clientWidth) {
                a.scrollLeft += el.getBoundingClientRect().left - a.getBoundingClientRect().left - a.clientWidth / 2
            }
        }
        const r = el.getBoundingClientRect()
        if (r.width === 0 || r.height === 0) return null
        const cs = getComputedStyle(el)
        if (cs.display === "none" || cs.visibility === "hidden") return null
        for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.5, 0.75]] as const) {
            const x = r.left + r.width * fx
            const y = r.top + r.height * fy
            if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue
            const top = document.elementFromPoint(x, y)
            if (top && (top === el || el.contains(top))) return { x, y }
        }
        return null
    }
    let lastHiddenDetail = ""
    // 実際に押す。押せない位置なら "hidden"、要素が無ければ "missing"
    const press = (el: HTMLElement | null): "ok" | "missing" | "hidden" => {
        if (!el) return "missing"
        if ((el as HTMLButtonElement).disabled) {
            lastHiddenDetail = "ボタンが無効化されている"
            return "hidden"
        }
        const pt = pressablePoint(el)
        if (!pt) {
            const r = el.getBoundingClientRect()
            const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1)
            const cy = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1)
            const top = document.elementFromPoint(cx, cy) as HTMLElement | null
            const ecs = getComputedStyle(el)
            lastHiddenDetail =
                `矩形 ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}` +
                `／要素 ${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} pe=${ecs.pointerEvents} vis=${ecs.visibility} op=${ecs.opacity}` +
                `／中心の上にあるもの: ${top ? `${top.tagName.toLowerCase()}.${String(top.className).slice(0, 60)}` : "なし"}`
            return "hidden"
        }
        const top = document.elementFromPoint(pt.x, pt.y) as HTMLElement | null
        ;(top ?? el).click()
        return "ok"
    }
    const visible = (el: HTMLElement | null): el is HTMLElement =>
        !!el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== "none" &&
        !(el as HTMLButtonElement).disabled

    // 押した後に支払いシート等が開いたら、確定まで押し進める
    const followThrough = async (): Promise<void> => {
        for (let step = 0; step < 90 && !sentChoice(); step++) {
            if (sentChoice()) return
            const confirmPay = document.getElementById("btn-confirm-pay")
            if (visible(confirmPay) && pressablePoint(confirmPay)) {
                press(confirmPay)
                continue
            }
            const submit = document.querySelector<HTMLElement>('#choice-options [data-ps="submit"]')
            if (visible(submit)) {
                press(submit)
                continue
            }
            const next = document.querySelector<HTMLElement>('#choice-options [data-ps="next"]')
            if (visible(next)) {
                press(next)
                continue
            }
            // 支払いが足りていない：リザーブから足す（＋ボタン、無ければリザーブの表示）
            const toggle = document.querySelector<HTMLElement>('#choice-options [data-ps="toggle"]')
            if (visible(toggle) && document.querySelector("#choice-options .pay-folded")) {
                press(toggle)
                continue
            }
            const resPlus = document.querySelector<HTMLElement>('#choice-options [data-ps="res+"]')
            if (visible(resPlus)) {
                press(resPlus)
                continue
            }
            const reserve = document.querySelector<HTMLElement>('[data-reserve="self"]')
            if (visible(reserve) && document.querySelector("#choice-options .pay-sheet")) {
                if (press(reserve) === "ok") continue
            }
            // 場のコアから足す：光っている場のカードを押す
            const fieldCard = document.querySelector<HTMLElement>(
                "#my-spirits .card.targetable, #my-nexuses .card.targetable",
            )
            if (fieldCard && document.querySelector("#choice-options .pay-sheet, #targeting-info")) {
                if (press(fieldCard) === "ok") continue
            }
            return
        }
    }

    // カードから選ぶ欄（CARD_PICK.md）：印を付けて「決定」で送る
    const pickCardsOf = (): { key: string; cardId: string | null; zone: string }[] =>
        (view as { cardPick?: { cards: { key: string; cardId: string | null; zone: string }[] } }).cardPick?.cards ?? []
    const pressTile = (el: HTMLElement | null): "ok" | "missing" | "hidden" => {
        el?.scrollIntoView({ inline: "center", block: "nearest" })
        return press(el)
    }
    const pressCardPick = (keys: string[]): "ok" | "missing" | "hidden" => {
        for (const key of keys) {
            const me = pickCardsOf().find((c) => c.key === key)
            const same = pickCardsOf().filter((c) => c.key === key || (me?.cardId != null && c.cardId === me.cardId && c.zone === me.zone))
            const tiles = same.map((c) => document.querySelector<HTMLElement>(`#choice-options [data-pick-key="${esc(c.key)}"]:not(.is-picked)`))
            const st = pressTile(tiles.find((t) => t?.dataset["pickKey"] === key) ?? tiles.find((t) => t) ?? null)
            if (st !== "ok") return st
        }
        // 何枚か選ぶときは、残りをほかの札で埋める。先に送られるのは最初に押した札
        for (let guard = 0; guard < 20; guard++) {
            if (!document.querySelector<HTMLButtonElement>("#choice-options [data-pick-confirm]")?.disabled) break
            if (pressTile(document.querySelector<HTMLElement>("#choice-options .card-pick-card:not(.is-picked, .is-off)")) !== "ok") break
        }
        return press(document.querySelector<HTMLElement>("#choice-options [data-pick-confirm]"))
    }

    const matches = (sent: Record<string, unknown>, payload: Record<string, unknown>): boolean => {
        // 手札の同名束を押すと、同じカードの別の位置が送られることがある（束ね表示のため）
        const pc0 = (view as { pendingChoice?: { cardZone?: string; cardIndices?: number[] } }).pendingChoice
        if (pc0?.cardZone === "hand" && typeof payload["cardIndex"] === "number" && typeof sent["cardIndex"] === "number") {
            const v = view as { you: string; players: Record<string, { hand?: string[] }> }
            const hand = v.players[v.you]?.hand ?? []
            if (hand[payload["cardIndex"]] !== undefined && hand[payload["cardIndex"]] === hand[sent["cardIndex"]]) return true
        }
        // カードから選ぶ欄も、同じ置き場の同じカードを1つの札にまとめる
        const face = (key: unknown): string => {
            const c = pickCardsOf().find((x) => x.key === String(key))
            return c ? `${c.cardId}|${c.zone}` : String(key)
        }
        for (const k of ["cardIndex", "order"]) {
            if (pickCardsOf().length === 0 || payload[k] === undefined || sent[k] === undefined) continue
            const faces = (v: unknown): string => [v].flat().map(face).join(",")
            if (faces(payload[k]) === faces(sent[k])) return true
        }
        for (const [k, v] of Object.entries(payload)) {
            if (JSON.stringify(sent[k]) !== JSON.stringify(v)) return false
        }
        // 見送り（payload 空）は、余分な欄が付いていないこと
        if (Object.keys(payload).length === 0) {
            return !("instanceId" in sent) && !("option" in sent) && !("cardIndex" in sent) && !("order" in sent)
        }
        return true
    }

    const results: PressResult[] = []
    for (const [index, answer] of answers.entries()) {
        await reset()
        // 画面が自動で送る形（リザーブだけの支払い等）は、押す前に送信済みになる
        const auto = sentChoice()
        if (auto) {
            results.push(
                matches(auto, answer.payload)
                    ? { index, status: "ok", detail: "画面が自動で送信", sent: auto }
                    : { index, status: "wrong", detail: "押す前に別の答えが自動送信された", sent: auto },
            )
            continue
        }
        let st: "ok" | "missing" | "hidden" = "missing"
        const p = answer.payload
        if (document.querySelector("#choice-options .card-pick") && answer.press !== "skip") {
            st = pressCardPick((p["order"] as string[] | undefined) ?? [String(p["option"] ?? p["cardIndex"] ?? p["instanceId"])])
        } else if (answer.press === "target" || answer.press === "spread") {
            const id = String(p["instanceId"])
            if (answer.press === "spread") {
                // 内訳ドックは予定をためて確定する形。一覧を開き、候補の＋を押して予定に入れ、
                // 残りぶんは他の候補の＋で埋めてから確定する（上限で止まる候補はボタンが無効になる）
                const toggle = document.querySelector<HTMLElement>("#choice-options [data-spread-toggle]")
                if (visible(toggle) && !document.querySelector("#choice-options [data-spread-step]")) press(toggle)
                const plusOf = (cid: string) =>
                    document.querySelector<HTMLElement>(`#choice-options [data-spread-step="${esc(cid)}"][data-delta="1"]`)
                st = press(plusOf(id))
                for (let guard = 0; st === "ok" && guard < 200; guard++) {
                    const submit = document.querySelector<HTMLElement>("#choice-options [data-spread-submit]")
                    if (visible(submit)) break
                    const pluses = [...document.querySelectorAll<HTMLElement>('#choice-options [data-spread-step][data-delta="1"]')]
                        .filter((b) => !(b as HTMLButtonElement).disabled)
                    if (pluses.length === 0) break
                    press(pluses[0]!)
                }
                if (st === "ok") {
                    const submit = document.querySelector<HTMLElement>("#choice-options [data-spread-submit]")
                    st = visible(submit) ? press(submit) : "hidden"
                    if (st === "hidden") lastHiddenDetail = "予定を残りぶんまで埋められず確定ボタンが有効にならない"
                }
            } else {
                // 同じ候補の要素が複数出ることがある（情報欄とマットのリザーブ等）。押せる方を押す
                const els = [
                    ...document.querySelectorAll<HTMLElement>(`.card[data-instance-id="${esc(id)}"], .brave-combined[data-instance-id="${esc(id)}"]`),
                    ...document.querySelectorAll<HTMLElement>(`[data-corezone="${esc(id)}"]`),
                ]
                st = els.length === 0 ? "missing" : "hidden"
                for (const el of els) {
                    if (press(el) === "ok") {
                        st = "ok"
                        break
                    }
                }
            }
        } else if (answer.press === "option") {
            const opt = String(p["option"])
            const stepperPlus = document.querySelector<HTMLElement>('#choice-options [data-stepper="+"]')
            if (stepperPlus) {
                // 前の答えで進めた分を戻してから、選択肢の並びの位置まで＋を押して決定
                for (let i = 0; i < 64; i++) {
                    const minus = document.querySelector<HTMLElement>('#choice-options [data-stepper="-"]')
                    if (!minus || (minus as HTMLButtonElement).disabled) break
                    press(minus)
                }
                // 増減式：選択肢の並びの位置まで＋を押してから決定
                const pc = (view as { pendingChoice?: { options?: string[] } }).pendingChoice
                const at = (pc?.options ?? []).indexOf(opt)
                st = "ok"
                for (let i = 0; i < at && st === "ok"; i++) {
                    st = press(document.querySelector<HTMLElement>('#choice-options [data-stepper="+"]'))
                }
                if (st === "ok") st = press(document.querySelector<HTMLElement>(`#choice-options [data-option="${esc(opt)}"]`))
            } else {
                st = press(document.querySelector<HTMLElement>(`#choice-options [data-option="${esc(opt)}"]`))
            }
        } else if (answer.press === "card") {
            const idx = String(p["cardIndex"])
            const pc = (view as { pendingChoice?: { cardZone?: string } }).pendingChoice
            let el =
                pc?.cardZone === "hand"
                    ? document.querySelector<HTMLElement>(`#hand [data-hand-index="${idx}"]`)
                    : document.querySelector<HTMLElement>(`#choice-options [data-card-index="${idx}"]`)
            if (!el && pc?.cardZone === "hand") {
                // 手札は同名カードを束ねて表示するので、2枚目の位置の要素は無い。同じカードの束を押す
                const v = view as { you: string; players: Record<string, { hand?: string[] }> }
                const cardId = v.players[v.you]?.hand?.[Number(idx)]
                if (cardId) el = document.querySelector<HTMLElement>(`#hand .card.targetable[data-card-id="${esc(cardId)}"]`)
            }
            st = press(el)
        } else if (answer.press === "skip") {
            const inline = document.querySelector<HTMLElement>("[data-skip-choice]")
            const outer = document.getElementById("btn-skip-choice")
            st = press(visible(inline) ? inline : visible(outer) ? outer : (inline ?? outer))
        } else if (answer.press === "order") {
            st = "ok"
            for (const key of (p["order"] as string[]) ?? []) {
                st = press(document.querySelector<HTMLElement>(`#choice-options [data-order-key="${esc(key)}"]`))
                if (st !== "ok") break
            }
            if (st === "ok") st = press(document.querySelector<HTMLElement>("#choice-options [data-order-confirm]"))
        } else if (answer.press === "allocation") {
            const alloc = (p["allocation"] ?? {}) as Record<string, number>
            const resetBtn = document.querySelector<HTMLElement>("#choice-options [data-alloc-reset]")
            if (visible(resetBtn)) {
                press(resetBtn)
            }
            st = "ok"
            for (const [dest, n] of Object.entries(alloc)) {
                if (dest === "reserve") continue
                for (let i = 0; i < n && st === "ok"; i++) {
                    const el = document.querySelector<HTMLElement>(
                        `.card[data-instance-id="${esc(dest)}"], .brave-combined[data-instance-id="${esc(dest)}"]`,
                    )
                    st = press(el)
                }
            }
            if (st === "ok") st = press(document.querySelector<HTMLElement>("#choice-options [data-alloc-submit]"))
        }
        if (st === "missing" && document.querySelector("#choice-options .pay-sheet")) {
            // 選択肢ボタンは出さず支払いシートを直接開く形（効果コスト等）。
            // 置くコア数の選択肢は、その数までシートで増やしてから確定する
            const pc = (view as { pendingChoice?: { options?: string[]; effectCostPay?: { keepByOption?: number[] } } }).pendingChoice
            const keeps = pc?.effectCostPay?.keepByOption
            if (keeps && answer.press === "option") {
                const at = (pc?.options ?? []).indexOf(String(p["option"]))
                let extra = (keeps[at] ?? keeps[0] ?? 0) - (keeps[0] ?? 0)
                // リザーブを使い切ったあとは欄を開き直さない（開くと場のカードに重なり、たたむ・開くを繰り返して進まなくなる）
                let reserveDone = false
                for (let guard = 0; extra > 0 && guard < 90; guard++) {
                    const toggle = document.querySelector<HTMLElement>('#choice-options [data-ps="toggle"]')
                    if (!reserveDone && visible(toggle) && document.querySelector("#choice-options .pay-folded")) {
                        press(toggle)
                        continue
                    }
                    const resPlus = document.querySelector<HTMLElement>('#choice-options [data-ps="res+"]')
                    if (visible(resPlus)) {
                        press(resPlus)
                        extra--
                        continue
                    }
                    reserveDone = true
                    const fieldCards = [...document.querySelectorAll<HTMLElement>("#my-spirits .card.targetable, #my-nexuses .card.targetable")]
                    if (fieldCards.some((el) => press(el) === "ok")) {
                        extra--
                        continue
                    }
                    // シートが場を覆っているときはたたんでから場を押す
                    const fold = document.querySelector<HTMLElement>('#choice-options [data-ps="toggle"]')
                    if (visible(fold) && !document.querySelector("#choice-options .pay-folded")) {
                        press(fold)
                        continue
                    }
                    break
                }
            }
            await followThrough()
            const sent = sentChoice()
            results.push(
                sent && matches(sent, answer.payload)
                    ? { index, status: "ok", detail: "支払いシートを確定", sent }
                    : { index, status: "unsupported", detail: "支払いシートから送信まで進めなかった" },
            )
            continue
        }
        if (st !== "ok") {
            results.push({
                index,
                status: st,
                detail: st === "missing" ? "押す要素が出ていない" : `要素はあるが押せる位置にない（${lastHiddenDetail}）`,
            })
            continue
        }
        await followThrough()
        const sent = sentChoice()
        if (sent && matches(sent, answer.payload)) {
            results.push({ index, status: "ok", detail: "", sent })
        } else if (sent || anySent()) {
            results.push({ index, status: "wrong", detail: "違うものが送信された", sent: sent ?? anySent() })
        } else {
            results.push({ index, status: "unsupported", detail: "押しても送信まで進めなかった（押し進める手順が未対応）" })
        }
    }

    // 逆向き：画面で押せるのにエンジンが断る答え
    await reset()
    const reverse: ReverseResult[] = []
    const refusedKeys = new Set(refused.map((r) => JSON.stringify(r.payload)))
    const acceptedKeys = new Set(accepted.map((p) => JSON.stringify(p)))
    const checkReverse = (el: HTMLElement | null, label: string, payload: Record<string, unknown>): void => {
        if (!el || !pressablePoint(el)) return
        const k = JSON.stringify(payload)
        // 候補に並んでいて断られるものと、候補に無いのに画面に出ているもの
        if (refusedKeys.has(k) || (acceptedKeys.size > 0 && !acceptedKeys.has(k))) reverse.push({ label, payload })
    }
    for (const el of document.querySelectorAll<HTMLElement>("#choice-options [data-option]")) {
        checkReverse(el, el.dataset["option"] ?? "", { option: el.dataset["option"] })
    }
    for (const el of document.querySelectorAll<HTMLElement>("#choice-options [data-card-index]")) {
        checkReverse(el, el.textContent?.trim() ?? "", { cardIndex: Number(el.dataset["cardIndex"]) })
    }
    for (const el of document.querySelectorAll<HTMLElement>("#choice-options .card-pick-card:not(.is-off)")) {
        const pc = (view as { pendingChoice?: { kind?: string; orderPick?: unknown } }).pendingChoice
        if (pc?.orderPick) break
        const key = el.dataset["pickKey"] ?? ""
        el.scrollIntoView({ inline: "center", block: "nearest" })
        checkReverse(el, el.textContent?.trim() ?? "", pc?.kind === "card" ? { cardIndex: Number(key) } : el.dataset["pickZone"] === "field" ? { instanceId: key } : { option: key })
    }
    // 場・手札の光りは支払い中のコア割り当てでも付くので、対象選択／手札選択のときだけ見る
    const pcKind = (view as { pendingChoice?: { kind?: string; cardZone?: string; orderPick?: unknown } }).pendingChoice
    if (pcKind?.kind === "target" && !pcKind.orderPick) {
        for (const el of document.querySelectorAll<HTMLElement>(".card.targetable[data-instance-id], .brave-combined.targetable[data-instance-id]")) {
            checkReverse(el, el.dataset["cardId"] ?? el.dataset["instanceId"] ?? "", { instanceId: el.dataset["instanceId"] })
        }
    }
    if (pcKind?.kind === "card" && pcKind.cardZone === "hand" && !pcKind.orderPick) {
        for (const el of document.querySelectorAll<HTMLElement>("#hand .card.targetable[data-hand-index]")) {
            checkReverse(el, el.dataset["cardId"] ?? "", { cardIndex: Number(el.dataset["handIndex"]) })
        }
    }
    const skipEl = document.querySelector<HTMLElement>("[data-skip-choice]") ?? document.getElementById("btn-skip-choice")
    if (visible(skipEl)) checkReverse(skipEl, "見送り", {})
    return { results, reverse }
}

// tsx（esbuild）の keepNames が関数名付けの __name 呼び出しを混ぜるので、画面側に受け皿を置く
export const PRESS_SCRIPT = `var __name = (fn) => fn; window.__reachPressScene = ${reachPressScene.toString()};`
