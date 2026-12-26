// removeCores の target:"spread"（合計N個を好きな場所から1個ずつ取り除く）選択の帯＋一覧（#927）。
// サーバーが PendingChoice.coreSpread で進捗（全体・残り・取り元ごとに取った数）を送ってくる。
// 最初は小さい帯だけを出す（#928 方針変更。操作の基本は場を押すこと）：
// 帯には「何を・何個」（選んだ数／選ぶ数）・「すべて戻す」「確定する」・「▴ 一覧」だけを出し、
// 今のシートの中身（一覧）は「▴ 一覧」で開く（開閉の作りは coreAllocSheet.ts と同じ）。
// 場の側でも、押したカード・リザーブ・トラッシュに取る数をバッジで出す（ui/fieldCard.ts・ui/mat.ts）。
// 選択はクライアント側にためて（UiState.coreSpreadPlan）、「確定する」で予定を1個ずつ自動送信する。
// サーバーの選択プロトコル（1個ごとに候補を再計算）は変えない：自動送信は通常の resolveChoice の
// 連投で、途中で別の選択（ソウルコア・床の確認など）が割り込んだら止まり、spread の選択に戻ったら再開する。
// 予定していた取り元が候補から外れていたら自動送信は止まる（残りの予定は残し、手直しさせる）
import type { GameAction, GameView, PendingChoice, PlayerId } from "../../../server/src/type"
import { cardName, tr, trMessage } from "../../../shared/i18n"
import { battlers, removableCoresAt } from "../../../shared/rules"
import { normalCoresOn } from "../../../shared/rules/coreGate"
import { master, type UiState } from "../renderer"

export type CoreSpreadPlan = NonNullable<UiState["coreSpreadPlan"]>

// 予定がどの選択のものか（発生源カード＋全体個数＋行き先）。別の選択に切り替わったら予定は捨てる
export function spreadKeyOf(pc: PendingChoice): string {
    const s = pc.coreSpread
    return `${pc.sourceCardId ?? ""}|${s ? String(s.total) : ""}|${s?.to ?? ""}`
}

// ここまでにサーバー側で取り除き済みの数
export function pickedOf(pc: PendingChoice, id: string): number {
    return pc.coreSpread?.picked.find((p) => p.id === id)?.count ?? 0
}

// ドックでためている予定の数（今の選択宛ての予定でなければ0）
export function plannedOf(ui: UiState, pc: PendingChoice, id: string): number {
    const plan = ui.coreSpreadPlan
    return plan && plan.key === spreadKeyOf(pc) ? (plan.counts[id] ?? 0) : 0
}

export function spreadPlanTotal(plan: CoreSpreadPlan | null): number {
    return plan ? Object.values(plan.counts).reduce((a, b) => a + b, 0) : 0
}

// 帯に出す「選んだ数」：サーバー側で取り除き済みの数＋ドックでためている予定の数
export function spreadDoneCount(pc: PendingChoice, plan: CoreSpreadPlan | null): number {
    const picked = pc.coreSpread?.picked.reduce((a, p) => a + p.count, 0) ?? 0
    return picked + spreadPlanTotal(plan)
}

// 取り元の表示名と、いま取り除けるコア数。行き先に応じた[ソウルコア]の扱いは共有ヘルパー removableCoresAt に揃える
export function spreadSourceInfo(
    view: GameView,
    id: string,
    to: "reserve" | "trash" | "void" | "life" | "instance" = "reserve",
): { label: string; have: number } | null {
    const rmTo = to === "instance" ? "reserve" : to
    const zone = /^__(reserve|trash)__(p[12])$/.exec(id)
    if (zone) {
        const kind = zone[1] as "reserve" | "trash"
        const pid = zone[2] as PlayerId
        return {
            label: pid === view.you
                ? (kind === "reserve" ? tr`リザーブ` : tr`トラッシュ`)
                : (kind === "reserve" ? tr`相手のリザーブ` : tr`相手のトラッシュ`),
            have: removableCoresAt(view, pid, { kind }, rmTo),
        }
    }
    for (const pid of ["p1", "p2"] as const) {
        const p = view.players[pid]
        const bi = battlers(p).findIndex((s) => s.instanceId === id)
        if (bi >= 0) {
            const inst = battlers(p)[bi]!
            return { label: cardName(master(inst.cardId)), have: removableCoresAt(view, pid, { kind: "instance", inst }, rmTo) }
        }
        const ni = p.field.nexuses.findIndex((n) => n.instanceId === id)
        if (ni >= 0) {
            const nx = p.field.nexuses[ni]!
            return { label: tr`${cardName(master(nx.cardId))}（ネクサス）`, have: removableCoresAt(view, pid, { kind: "instance", inst: nx }, rmTo) }
        }
        const gi = p.field.grandwalkers.findIndex((g) => g.instanceId === id)
        if (gi >= 0) {
            const gw = p.field.grandwalkers[gi]!
            return { label: tr`${cardName(master(gw.cardId))}（創界神）`, have: to === "void" ? normalCoresOn(p, gw) : gw.cores }
        }
    }
    return null
}

// 候補ごとの上限（サーバーが床・ソウルコアの行き先制限込みで送る。#1222）
export function spreadCapOf(pc: PendingChoice, id: string): { max: number; spirit?: true; used?: true } | undefined {
    return pc.coreSpread?.caps.find((c) => c.id === id)
}

// 予定の中で分散の体数上限の新規枠を使う体の数（既に取った体は数えない）
function plannedNewBodies(pc: PendingChoice, counts: Record<string, number>): number {
    return Object.entries(counts).filter(([id, n]) => {
        if (n <= 0) return false
        const cap = spreadCapOf(pc, id)
        return cap?.spirit === true && cap.used !== true
    }).length
}

// −／＋ や盤面クリックで予定を1つ動かす。押せない操作（候補外・0未満・取り元の上限超過・
// 全体の残り超過・分散の新規体数超過）は今のまま返す。
// 取り元の上限はサーバーが送る caps（床込み）で見る。画面上の残りコア数だけだと、
// 床で取れない分まで予定できて自動送信が途中で止まってしまう（#1222 レビュー対応）
export function stepSpreadPlan(view: GameView, pc: PendingChoice, plan: CoreSpreadPlan | null, id: string, delta: number): CoreSpreadPlan | null {
    const s = pc.coreSpread
    if (!s || !pc.candidates.includes(id)) return plan
    const key = spreadKeyOf(pc)
    const cur: CoreSpreadPlan = plan && plan.key === key ? plan : { key, counts: {}, order: [] }
    const nextCount = (cur.counts[id] ?? 0) + delta
    if (nextCount < 0) return cur
    const cap = spreadCapOf(pc, id)
    if (cap && nextCount > cap.max) return cur
    const info = spreadSourceInfo(view, id, s.to)
    if (info && nextCount > Math.max(info.have - pickedOf(pc, id), 0)) return cur
    const counts = { ...cur.counts, [id]: nextCount }
    if (s.remaining !== null && Object.values(counts).reduce((a, b) => a + b, 0) > s.remaining) return cur
    if (s.newBodyLimit !== null && plannedNewBodies(pc, counts) > s.newBodyLimit) return cur
    const order = nextCount > 0 ? (cur.order.includes(id) ? cur.order : [...cur.order, id]) : cur.order.filter((x) => x !== id)
    if (nextCount === 0) delete counts[id]
    return { key, counts, order }
}

// 状態が届くたびに呼ぶ。spread の選択が終わっていたら予定を捨て、
// 自動送信中なら予定の次の1個を送る（1回の状態で1個だけ。続きは次の状態で送る）
export function driveCoreSpread(view: GameView, ui: UiState, send: (a: GameAction) => void): void {
    const pc = view.pendingChoice
    if (!pc) {
        ui.coreSpreadPlan = null
        ui.coreSpreadAuto = false
        ui.coreSpreadOpen = false
        return
    }
    // spread 以外の選択（確認などの割り込み）の間は予定を残したまま止まる
    if (!pc.coreSpread || pc.pid !== view.you) return
    const plan = ui.coreSpreadPlan
    if (plan && plan.key !== spreadKeyOf(pc)) {
        // 別の spread 選択に切り替わった。前の予定は持ち越さない（一覧も帯だけに戻す）
        ui.coreSpreadPlan = null
        ui.coreSpreadAuto = false
        ui.coreSpreadOpen = false
        return
    }
    if (!ui.coreSpreadAuto || !plan) return
    const next = plan.order.find((id) => (plan.counts[id] ?? 0) > 0)
    if (next === undefined || !pc.candidates.includes(next)) {
        // 予定が尽きたか、予定の取り元が候補から外れた。自動送信は止める（予定の残りは残す）
        ui.coreSpreadAuto = false
        return
    }
    const counts = { ...plan.counts, [next]: (plan.counts[next] ?? 0) - 1 }
    if ((counts[next] ?? 0) <= 0) delete counts[next]
    ui.coreSpreadPlan = { ...plan, counts, order: plan.order.filter((id) => (counts[id] ?? 0) > 0) }
    if (Object.keys(counts).length === 0) ui.coreSpreadAuto = false
    send({ type: "resolveChoice", instanceId: next })
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag)
    if (cls) e.className = cls
    if (text !== undefined) e.textContent = text
    return e
}

function stepBtn(label: string, dest: string, delta: 1 | -1, disabled: boolean): HTMLButtonElement {
    const b = el("button", "", label)
    b.dataset.spreadStep = dest
    b.dataset.delta = String(delta)
    b.disabled = disabled
    return b
}

export function renderCoreSpreadDock(view: GameView, pc: PendingChoice, ui: UiState, host: HTMLElement): void {
    const s = pc.coreSpread
    if (!s) return
    const plan = ui.coreSpreadPlan && ui.coreSpreadPlan.key === spreadKeyOf(pc) ? ui.coreSpreadPlan : null
    const planSum = spreadPlanTotal(plan)
    const auto = ui.coreSpreadAuto
    const open = ui.coreSpreadOpen
    const done = spreadDoneCount(pc, plan)
    const sheet = el("div", "pay-sheet core-spread" + (open ? " spread-open" : " spread-closed"))

    // 帯（常時）：何を・何個（選んだ数／選ぶ数を大きく）＋「すべて戻す」「確定する」＋「▴ 一覧」。
    // 高さは帯の2行ぶんで固定し、場を動かさない（一覧は開いたときだけ下へ伸びる）
    const srcName = pc.sourceCardId ? cardName(master(pc.sourceCardId)) : tr`効果`
    const meter = el("div", "pay-meter")
    const titleText = s.to === "instance" ? tr`${s.toName !== undefined ? trMessage(s.toName) : srcName}に置く` : tr`${srcName}：コアを取り除く`
    meter.append(el("span", "pay-stage-title", titleText))
    const count = el("span", "spread-count")
    // 分母は要求数ではなく実際に取り切れる総数（取り除き済み＋残り）。
    // 要求数が取り除ける総数を超えるとき「4 / 5個」のまま確定できる表示の食い違いを無くす（#1222）
    const displayTotal = s.remaining !== null ? s.picked.reduce((a, p) => a + p.count, 0) + s.remaining : s.total
    if (displayTotal !== null) {
        count.append(el("b", "", String(done)), document.createTextNode(tr` / ${String(displayTotal)} 個`))
    } else {
        count.append(el("b", "", String(done)), document.createTextNode(tr`個`))
    }
    meter.append(count)
    const toggle = el("button", "spread-toggle", open ? tr`▾ 一覧` : tr`▴ 一覧`)
    toggle.dataset.spreadToggle = "1"
    meter.append(toggle)
    sheet.append(meter)

    const nav = el("div", "pay-nav")
    const reset = el("button", "", tr`すべて戻す`)
    reset.dataset.spreadReset = "1"
    reset.dataset.btnRole = "ghost"
    reset.disabled = auto || planSum === 0
    const ok = el("button", "", tr`確定する`)
    ok.dataset.spreadSubmit = "1"
    ok.dataset.btnRole = "primary"
    if (auto) {
        ok.disabled = true
        ok.textContent = tr`送信中…`
    } else if (s.remaining !== null) {
        ok.disabled = planSum !== s.remaining
        ok.textContent = planSum === s.remaining ? tr`確定する` : tr`確定する（あと${String(Math.max(s.remaining - planSum, 0))}個）`
    } else {
        ok.disabled = planSum === 0
    }
    nav.append(reset, ok)
    sheet.append(nav)

    if (open) {
        // 一覧（「▴ 一覧」で開く）：取り元ごとの行（名前・コア数・取り除き済み）と、予定の −／＋。
        // 同名の取り元に場の位置は付けない（#928 方針変更。場を押して選ぶので一覧で見分ける必要が無い）
        const list = el("div", "pay-fields")
        const ids = [...pc.candidates]
        for (const p of s.picked) if (!ids.includes(p.id)) ids.push(p.id)
        for (const id of ids) {
            const info = spreadSourceInfo(view, id, s.to)
            if (!info) continue
            const picked = pickedOf(pc, id)
            const planned = plan ? (plan.counts[id] ?? 0) : 0
            const row = el("div", "stepper-row spread-row" + (picked > 0 ? " picked" : ""))
            const label = el("span", "stepper-value spread-src", picked > 0 ? tr`${info.label}（コア${String(info.have)}） −${String(picked)}済み` : tr`${info.label}（コア${String(info.have)}）`)
            const val = el("span", "spread-plan-n" + (planned > 0 ? "" : " zero"), String(planned))
            // ＋ の可否は stepSpreadPlan と同じ判定（上限・残り・新規体数）で見る
            const canStep = (stepSpreadPlan(view, pc, plan, id, 1)?.counts[id] ?? 0) > planned
            row.append(
                stepBtn("−", id, -1, auto || planned <= 0),
                label,
                val,
                stepBtn("＋", id, 1, auto || !canStep),
            )
            list.append(row)
        }
        sheet.append(list)
        sheet.append(el("div", "pay-hint", tr`盤面のカードや枠をクリックしても選べます。確定するまでは変更できます。`))
    }
    host.append(sheet)
}
