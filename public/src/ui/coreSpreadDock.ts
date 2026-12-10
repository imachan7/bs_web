// removeCores の target:"spread"（合計N個を好きな場所から1個ずつ取り除く）選択の内訳ドック（#927）。
// サーバーが PendingChoice.coreSpread で進捗（全体・残り・取り元ごとに取った数）を送ってくるので、
// それを下部のシートに一覧で出し、「あとN個」を大きく見せる。どこから何個取ったかが画面に残るのが狙い。
// 選択はクライアント側にためて（UiState.coreSpreadPlan）、「確定する」で予定を1個ずつ自動送信する。
// サーバーの選択プロトコル（1個ごとに候補を再計算）は変えない：自動送信は通常の resolveChoice の
// 連投で、途中で別の選択（ソウルコア・床の確認など）が割り込んだら止まり、spread の選択に戻ったら再開する。
// 予定していた取り元が候補から外れていたら自動送信は止まる（残りの予定は残し、手直しさせる）
import type { GameAction, GameView, PendingChoice, PlayerId } from "../../../server/src/type"
import { battlers } from "../../../shared/rules"
import { master, type UiState } from "../renderer"

type Spread = NonNullable<PendingChoice["coreSpread"]>
export type CoreSpreadPlan = NonNullable<UiState["coreSpreadPlan"]>

const DEST_LABEL: Record<Spread["to"], string> = { reserve: "リザーブ", trash: "トラッシュ", void: "ボイド", life: "ライフ" }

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

// 取り元の表示名と、いま載っているコア数。ゾーンは[ソウルコア]を除いた通常コアの数
// （spread で取り除けるのは通常コアだけ。サーバー側の normalReserveOf／normalTrashOf と同じ数え方）
// 場の個体には pos（場の並び位置）も付ける。描画は DOM 順＝左→右（PC の flex・スマホの spiritLayout とも
// 段を分けても元の順）なので、battlers／nexuses の配列の位置がそのまま「左からN体目」になる
export function spreadSourceInfo(
    view: GameView,
    id: string,
): { label: string; have: number; pos?: { n: number; unit: "体" | "個"; owner: PlayerId } } | null {
    const zone = /^__(reserve|trash)__(p[12])$/.exec(id)
    if (zone) {
        const kind = zone[1] as "reserve" | "trash"
        const pid = zone[2] as PlayerId
        const p = view.players[pid]
        const soul = p.soulCore?.zone === kind ? 1 : 0
        return {
            label: `${pid === view.you ? "" : "相手の"}${kind === "reserve" ? "リザーブ" : "トラッシュ"}`,
            have: (kind === "reserve" ? p.reserve : p.trashCores) - soul,
        }
    }
    for (const pid of ["p1", "p2"] as const) {
        const p = view.players[pid]
        const bi = battlers(p).findIndex((s) => s.instanceId === id)
        if (bi >= 0) {
            const inst = battlers(p)[bi]!
            return { label: master(inst.cardId).name, have: inst.cores, pos: { n: bi + 1, unit: "体", owner: pid } }
        }
        const ni = p.field.nexuses.findIndex((n) => n.instanceId === id)
        if (ni >= 0) {
            const nx = p.field.nexuses[ni]!
            return { label: `${master(nx.cardId).name}（ネクサス）`, have: nx.cores, pos: { n: ni + 1, unit: "個", owner: pid } }
        }
    }
    return null
}

// 取り元の行の表示ラベル。同名の取り元が2つ以上あるときだけ、名前の後に場の並び位置を付ける
// （例「ヴォードラン（左から3体目）」。相手の場なら「相手の」も付ける。#928 レビュー）
export function spreadRowLabels(view: GameView, ids: string[]): Map<string, string> {
    const infos = new Map<string, NonNullable<ReturnType<typeof spreadSourceInfo>>>()
    for (const id of ids) {
        const info = spreadSourceInfo(view, id)
        if (info) infos.set(id, info)
    }
    const counts = new Map<string, number>()
    for (const info of infos.values()) counts.set(info.label, (counts.get(info.label) ?? 0) + 1)
    const out = new Map<string, string>()
    for (const [id, info] of infos) {
        let label = info.label
        if ((counts.get(info.label) ?? 0) >= 2 && info.pos) {
            label = `${info.pos.owner === view.you ? "" : "相手の"}${info.label}（左から${String(info.pos.n)}${info.pos.unit}目）`
        }
        out.set(id, label)
    }
    return out
}

// −／＋ や盤面クリックで予定を1つ動かす。押せない操作（候補外・0未満・取り元の残り超過・
// 全体の残り超過）は今のまま返す。取り元の残りは画面上の目安で、最終判定はサーバー
export function stepSpreadPlan(view: GameView, pc: PendingChoice, plan: CoreSpreadPlan | null, id: string, delta: number): CoreSpreadPlan | null {
    const s = pc.coreSpread
    if (!s || !pc.candidates.includes(id)) return plan
    const key = spreadKeyOf(pc)
    const cur: CoreSpreadPlan = plan && plan.key === key ? plan : { key, counts: {}, order: [] }
    const nextCount = (cur.counts[id] ?? 0) + delta
    if (nextCount < 0) return cur
    const info = spreadSourceInfo(view, id)
    if (info && nextCount > Math.max(info.have - pickedOf(pc, id), 0)) return cur
    const counts = { ...cur.counts, [id]: nextCount }
    if (s.remaining !== null && Object.values(counts).reduce((a, b) => a + b, 0) > s.remaining) return cur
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
        return
    }
    // spread 以外の選択（確認などの割り込み）の間は予定を残したまま止まる
    if (!pc.coreSpread || pc.pid !== view.you) return
    const plan = ui.coreSpreadPlan
    if (plan && plan.key !== spreadKeyOf(pc)) {
        // 別の spread 選択に切り替わった。前の予定は持ち越さない
        ui.coreSpreadPlan = null
        ui.coreSpreadAuto = false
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
    const sheet = el("div", "pay-sheet core-spread")

    // 見出し：発生源と「コアN個を〜に置く」＋残りの大きな表示＋進み具合ドット
    const srcName = pc.sourceCardId ? master(pc.sourceCardId).name : "効果"
    const meter = el("div", "pay-meter")
    meter.append(el("span", "pay-stage-title", s.total !== null ? `${srcName}：コア${String(s.total)}個を${DEST_LABEL[s.to]}に置く` : `${srcName}：コアをすべて${DEST_LABEL[s.to]}に置く`))
    if (s.total !== null && s.remaining !== null) {
        if (s.total <= 20) meter.append(el("span", "spread-dots", "●".repeat(Math.max(s.total - s.remaining, 0)) + "○".repeat(s.remaining)))
        const rest = el("span", "spread-rest")
        rest.append(document.createTextNode("あと"), el("b", "", String(s.remaining)), document.createTextNode("個"))
        meter.append(rest)
    }
    sheet.append(meter)

    // 取り元ごとの行：名前・コア数・取り除き済みと、予定の −／＋
    const list = el("div", "pay-fields")
    const ids = [...pc.candidates]
    for (const p of s.picked) if (!ids.includes(p.id)) ids.push(p.id)
    const labels = spreadRowLabels(view, ids)
    for (const id of ids) {
        const info = spreadSourceInfo(view, id)
        if (!info) continue
        const picked = pickedOf(pc, id)
        const planned = plan ? (plan.counts[id] ?? 0) : 0
        const row = el("div", "stepper-row spread-row" + (picked > 0 ? " picked" : ""))
        const label = el("span", "stepper-value spread-src", `${labels.get(id) ?? info.label}（コア${String(info.have)}）${picked > 0 ? ` −${String(picked)}済み` : ""}`)
        const val = el("span", "spread-plan-n" + (planned > 0 ? "" : " zero"), String(planned))
        row.append(
            stepBtn("−", id, -1, auto || planned <= 0),
            label,
            val,
            stepBtn("＋", id, 1, auto || !pc.candidates.includes(id) || (s.remaining !== null && planSum >= s.remaining) || planned >= Math.max(info.have - picked, 0)),
        )
        list.append(row)
    }
    sheet.append(list)
    sheet.append(el("div", "pay-hint", "盤面のカードや枠をクリックしても選べます。確定するまでは変更できます。"))

    const nav = el("div", "pay-nav")
    const reset = el("button", "", "すべて戻す")
    reset.dataset.spreadReset = "1"
    reset.disabled = auto || planSum === 0
    const ok = el("button", "", "確定する")
    ok.dataset.spreadSubmit = "1"
    if (auto) {
        ok.disabled = true
        ok.textContent = "送信中…"
    } else if (s.remaining !== null) {
        ok.disabled = planSum !== s.remaining
        ok.textContent = planSum === s.remaining ? "確定する" : `確定する（あと${String(Math.max(s.remaining - planSum, 0))}個）`
    } else {
        ok.disabled = planSum === 0
    }
    nav.append(reset, ok)
    sheet.append(nav)
    host.append(sheet)
}
