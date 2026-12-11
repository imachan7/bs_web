// 場のスピリットの並べ方を決める。PC は欄に入るように縮めるだけ（fitPcZone）。スマホはカードの大きさは固定で、1段→2段→…（欄の高さに入る段数まで）の順に試し、
// それでも入らなければ段を増やして欄の中を縦にスクロールする（2026-11-25 ユーザー決定。以前は各段の中で重ね、最後は1段の横スクロールにしていた）。
// 判定はここの1か所に集めた。CSS の個数指定（nth-child）だと、疲労して横向きのカードやブレイヴの絵の幅が入らず、9体目が切れていた
// 読み込み時に window を触ると、ブラウザの無い smoke（renderer を読み込む part）が落ちるので、使う時点で判定する
const mobile = { get matches(): boolean { return typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches } }
const ZONES = ["my-spirits", "opp-spirits"]
// 1段に並べる最大の数。詰めて5体並べると隙間がなく見づらかった（2026-11-25 ユーザー判断）
const PER_ROW = 4

const px = (v: string): number => Number.parseFloat(v) || 0
// 幅は小数のまま測る（offsetWidth は整数に丸め、66.28px のカードを3枚並べると1px近く足りずに折り返した）。回転（疲労）の影響を受けない CSS の幅を使う
const widthOf = (el: HTMLElement): number => px(getComputedStyle(el).width) || el.offsetWidth

// 段の端に置いたときに、カードの左右に要る幅（余白と、枠の外へのはみ出しの大きいほう）。
// 合体のブレイヴの絵とコストの丸は、相手側（180度回転）や疲労（横向き）で枠の外へはみ出す（SE で相手の疲労のカードの丸が欄の左端で切れた。2026-11-25）。
// はみ出しは回転前の枠の端から測る。疲労は中心で90度回すので、画面上の外枠は余白の外端と同じになり、そこから比べると余白の分だけ足りなかった
function edgeOf(el: HTMLElement): { left: number; right: number } {
    const cs = getComputedStyle(el)
    let left = px(cs.marginLeft)
    let right = px(cs.marginRight)
    const a = el.getBoundingClientRect()
    const boxLeft = a.left + a.width / 2 - widthOf(el) / 2
    const boxRight = boxLeft + widthOf(el)
    for (const part of el.querySelectorAll<HTMLElement>(":scope > .brave-combined-box, :scope > .cost-badge")) {
        const b = part.getBoundingClientRect()
        left = Math.max(left, boxLeft - b.left)
        right = Math.max(right, b.right - boxRight)
    }
    return { left, right }
}

// 行に要る幅を、各要素の幅・余白・間隔の合計で出す。並べて測ると入りきらずに折り返した行の幅が分からないため。
// 段の端のカードは、余白の代わりに edgeOf の幅を取る（段の中のはみ出しは隣との間隔に重なるだけ）
function rowWidth(row: HTMLElement[], gap: number): number {
    let total = gap * (row.length - 1)
    row.forEach((el, i) => {
        const cs = getComputedStyle(el)
        const edge = i === 0 || i === row.length - 1 ? edgeOf(el) : null
        const left = i === 0 ? edge!.left : px(cs.marginLeft)
        const right = i === row.length - 1 ? edge!.right : px(cs.marginRight)
        total += widthOf(el) + left + right
    })
    return total
}

function clear(zone: HTMLElement): void {
    zone.querySelectorAll(":scope > .sp-break").forEach((el) => el.remove())
    for (const el of zone.children) {
        const e = el as HTMLElement
        e.style.order = ""
        e.style.marginLeft = ""
        e.style.marginRight = ""
        e.style.zoom = ""
    }
    zone.style.paddingTop = ""
    zone.style.paddingBottom = ""
    delete zone.dataset.rows
    delete zone.dataset.above
    delete zone.dataset.below
}

// 縦スクロールのとき、上と下に隠れているカードの数を data-above・data-below に入れる（CSS が上端に「▲ あとN体」、下端に「▼ あとN体」を出す）。
// 以前は合わせた1つの数を、自分側は▼・相手側は▲で出していて、下へスクロールすると上に流れたカードまで▼の数に入った（2026-11-25 ユーザー指摘）。
// 完全に見えないカードだけ数える（真ん中で判定すると、ほぼ見えているカードまで入った）
function markHidden(zone: HTMLElement): void {
    // 段に収まったあとに、前の縦スクロールの scroll が遅れて届くことがある
    if (zone.dataset.rows !== "vscroll") {
        delete zone.dataset.above
        delete zone.dataset.below
        return
    }
    const z = zone.getBoundingClientRect()
    const cards = [...zone.querySelectorAll<HTMLElement>(":scope > .card")].map((e) => e.getBoundingClientRect())
    const set = (key: "above" | "below", n: number): void => {
        if (n > 0) zone.dataset[key] = String(n)
        else delete zone.dataset[key]
    }
    set("above", cards.filter((r) => r.bottom <= z.top + 1).length)
    set("below", cards.filter((r) => r.top >= z.bottom - 1).length)
}

// 描画の直後はカードの絵がまだ読み込まれておらず、読み込まれて .has-art が付くとカードの大きさが変わる。
// その時点で並べ直さないと、小さいときの幅で決めた段の中で折り返して3段目が欄の外に消える（2026-11-24 に実画面で確認）。
// カードの大きさが変わったら次のフレームで1回だけ並べ直す（重ねは余白を変えるだけで大きさは変えないので、ここから並べ直しが繰り返されることはない）
// observe() した直後にも1回呼ばれるので、前に測った大きさと違うときだけ並べ直す（そうしないと毎フレーム並べ直し続ける）
let pending = false
const lastSize = new WeakMap<Element, string>()
const sizeWatch = typeof ResizeObserver === "function"
    ? new ResizeObserver((entries) => {
        let changed = false
        for (const e of entries) {
            const size = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`
            if (lastSize.get(e.target) !== size) changed = true
            lastSize.set(e.target, size)
        }
        if (!changed || pending) return
        pending = true
        requestAnimationFrame(() => {
            pending = false
            layoutSpirits()
        })
    })
    : null

// 描き直してもスクロールの位置は保つ（毎回相手側を一番下へ戻すと、手で見ていた位置やアタックしているスピリットの位置から戻された。2026-11-25）。
// 場を描き直す（中身を空にする）とブラウザが位置を 0 に戻すので、描き直す前に saveSpiritScroll で覚えておく
const savedScroll = new Map<string, { scroll: boolean; top: number }>()
export function saveSpiritScroll(): void {
    for (const id of ZONES) {
        const zone = document.getElementById(id)
        if (zone) savedScroll.set(id, { scroll: zone.dataset.rows === "vscroll", top: zone.scrollTop })
    }
}

// 消えるカードの席（.leave-slot）が残っている間は、段の割り振りを変えずに保つ（#1006）。
// 席の幅がカードとわずかに違うと pack() で別の段へ押し出され、残りのカードが演出の途中で段を移るのを防ぐ
const itemKey = (el: HTMLElement): string | undefined => el.dataset.instanceId ?? el.dataset.slot
interface SavedZoneLayout {
    rowOf: Map<string, number>
    edgeMargin: Map<string, { left: string; right: string }>
    vscroll: boolean
}
const lastZoneLayout = new Map<string, SavedZoneLayout>()

// PC の場は体数で縮める（pc-theme.css の8体・10体の規則）だけでは、合体したブレイヴが右・上（相手側は左・下）へはみ出すぶんが入らず、
// 場の外のデッキ・ライフの区画や相手の場に重なった（#1032）。並べたあとにはみ出しを含めた外形を測り、欄に入るまでカードを縮める。
// 縮める率は体数の規則に掛ける（CSS の zoom に掛けた値を各カードの style に入れる）。外形はカードと、枠の外へ出る部品（ブレイヴ・コストの丸・3枚以上の札）で取る
const OVERHANG = ":scope > .brave-combined-box > .brave-combined, :scope > .cost-badge, :scope > .brave-stack-badge"
const MIN_FIT = 0.4
interface PcFit { fit: number; padTop: string; padBottom: string }
const lastPcFit = new Map<string, PcFit>()

function setPcFit(cards: HTMLElement[], base: Map<HTMLElement, number>, fit: number): void {
    for (const el of cards) el.style.zoom = fit < 1 ? String(Math.round(base.get(el)! * fit * 1000) / 1000) : ""
}

interface Box { left: number; top: number; right: number; bottom: number }
function outline(cards: HTMLElement[]): Box {
    const b = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    for (const el of cards) {
        for (const part of [el, ...el.querySelectorAll<HTMLElement>(OVERHANG)]) {
            const r = part.getBoundingClientRect()
            if (r.width === 0 && r.height === 0) continue
            b.left = Math.min(b.left, r.left)
            b.top = Math.min(b.top, r.top)
            b.right = Math.max(b.right, r.right)
            b.bottom = Math.max(b.bottom, r.bottom)
        }
    }
    return b
}

// 上下のはみ出しは、縮めてもほとんど減らない（ブレイヴはカードの上の端から外へ出ていて、カードを縮めても外へ出る端の位置があまり動かない。
// #1044 のレビュー）。反対側に空きがあれば、欄の上（下）の余白を足して並びをずらす。カードは欄の中で縦の真ん中に寄るので、
// 足した余白の半分しか動かない。足した量と実際に動いた量の比を測り、足りない分をその比で足す
function shiftInto(zone: HTMLElement, cards: HTMLElement[], room: Box): Box {
    zone.style.paddingTop = ""
    zone.style.paddingBottom = ""
    const cs = getComputedStyle(zone)
    const pad = { top: px(cs.paddingTop), bottom: px(cs.paddingBottom) }
    let b = outline(cards)
    let per = 1 // 余白 1px あたりに動く量
    for (let i = 0; i < 4; i++) {
        const over = room.top - b.top
        const under = b.bottom - room.bottom
        // 下へずらす量（正）・上へずらす量（負）。反対側の空きを超えては動かさない
        const move = over > 0.5 && under < -0.5 ? Math.min(over, -under) : under > 0.5 && over < -0.5 ? -Math.min(under, -over) : 0
        if (move === 0) break
        const add = Math.abs(move) / per
        if (move > 0) pad.top += add
        else pad.bottom += add
        zone.style.paddingTop = `${pad.top}px`
        zone.style.paddingBottom = `${pad.bottom}px`
        const next = outline(cards)
        const moved = Math.abs(next.top - b.top)
        b = next
        if (moved < 0.1) break // 余白で動かない並び（欄の高さが足りない）なら縮めるほうに任せる
        per = moved / add
    }
    return b
}

function fitPcZone(zone: HTMLElement, id: string, items: HTMLElement[]): void {
    const cards = items.filter((el) => el.classList.contains("card"))
    for (const el of cards) el.style.zoom = ""
    if (cards.length === 0) {
        lastPcFit.delete(id)
        return
    }
    const base = new Map(cards.map((el) => [el, px(getComputedStyle(el).zoom) || 1] as const))
    // 消えるカードの席が残っている間は率と余白を変えない（演出の途中で残りのカードの大きさや位置が変わらないように。#1006 と同じ考え）
    const hasLeaveSlot = items.some((el) => el.classList.contains("leave-slot") || el.classList.contains("leave-hold"))
    const kept = hasLeaveSlot ? lastPcFit.get(id) : undefined
    if (kept !== undefined) {
        setPcFit(cards, base, kept.fit)
        zone.style.paddingTop = kept.padTop
        zone.style.paddingBottom = kept.padBottom
        return
    }
    // カーソルを載せたカードの持ち上げ（translate）で外形が数px変わり、描き直しのたびに率が揺れないよう、測る間だけ外す
    const translates = cards.map((el) => el.style.translate)
    for (const el of cards) el.style.translate = "none"
    const z = zone.getBoundingClientRect()
    // 使えるのは欄の枠の内側（余白を含む）。端数で1px出ないよう2px残す
    const room = { left: z.left + zone.clientLeft + 2, top: z.top + zone.clientTop + 2, right: z.left + zone.clientLeft + zone.clientWidth - 2, bottom: z.top + zone.clientTop + zone.clientHeight - 2 }
    const inside = (b: Box): boolean => b.left >= room.left && b.top >= room.top && b.right <= room.right && b.bottom <= room.bottom
    // 並び方（真ん中寄せ・上寄せ）を仮定せず、縮めるたびに外形を測り直して確かめる。0.05 刻みにして、測った値の端数で描き直しごとに率が変わらないようにする
    let fit = 1
    let b = shiftInto(zone, cards, room)
    while (!inside(b) && fit > MIN_FIT) {
        fit = Math.max(MIN_FIT, Math.round((fit - 0.05) * 100) / 100)
        setPcFit(cards, base, fit)
        b = shiftInto(zone, cards, room)
    }
    cards.forEach((el, i) => { el.style.translate = translates[i]! })
    lastPcFit.set(id, { fit, padTop: zone.style.paddingTop, padBottom: zone.style.paddingBottom })
}

export function layoutSpirits(): void {
    sizeWatch?.disconnect()
    for (const id of ZONES) {
        const zone = document.getElementById(id)
        if (!zone) continue
        // 描画のあと以外（画面の回転・絵の読み込み後の並べ直し）は、今の位置を使う
        const kept = savedScroll.get(id) ?? { scroll: zone.dataset.rows === "vscroll", top: zone.scrollTop }
        savedScroll.delete(id)
        clear(zone)
        const items = [...zone.children] as HTMLElement[]
        if (mobile.matches) items.forEach((el) => sizeWatch?.observe(el))
        if (!mobile.matches) {
            if (items.length === 0) lastZoneLayout.delete(id)
            fitPcZone(zone, id, items)
            // ブレイヴの絵は読み込まれてから大きさが変わる（.has-brave-art）ので、そのときに測り直す
            for (const el of items) {
                sizeWatch?.observe(el)
                el.querySelectorAll(":scope > .brave-combined-box").forEach((b) => sizeWatch?.observe(b))
            }
            continue
        }
        if (items.length === 0) {
            lastZoneLayout.delete(id)
            continue
        }

        const cs = getComputedStyle(zone)
        const inner = zone.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight)
        const gap = px(cs.columnGap)
        // カードの大きさは段数で変わらない（CSS の --card-w）ので、欄の高さに入る段数を先に出す。段の間は .sp-break の2px
        const cardH = Math.max(...items.map((el) => (el.classList.contains("card") ? el.offsetHeight : 0)), 1)
        const maxRows = Math.max(1, Math.floor((zone.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom) + 2) / (cardH + 2)))

        // 段への分け方：前から順に、幅（合体のブレイヴ・疲労の横向きも含む）が入る一番上の段へ入れる。1段は per 体まで。
        // 個数で前から切ると、幅の広い合体スピリットの並び方しだいで段の中で折り返し、「合体＋スピリット／スピリット／合体＋スピリット」のような段ができた（2026-11-25 ユーザー指摘）。
        // 段の中は元の順。段は CSS の order で並べ替える（DOM の順は描画のまま）。幅は端数で数px ずれることがあるので 2px 余らせる
        const pack = (per: number): HTMLElement[][] => {
            const rows: HTMLElement[][] = []
            for (const el of items) {
                const row = rows.find((r) => r.length < per && rowWidth([...r, el], gap) <= inner - 2)
                if (row) row.push(el)
                else rows.push([el])
            }
            return rows
        }
        const apply = (rows: HTMLElement[][]): void => {
            zone.dataset.rows = String(rows.length)
            rows.forEach((r, i) => {
                r.forEach((el) => { el.style.order = String(i * 2) })
                // 段は左詰めなので、余った幅は右に回る。端のカードのはみ出しが余白より大きければ、その分の余白を足して欄の中に収める
                const first = r[0]!
                const last = r[r.length - 1]!
                const fe = edgeOf(first)
                const le = edgeOf(last)
                if (fe.left > px(getComputedStyle(first).marginLeft)) first.style.marginLeft = `${fe.left}px`
                if (le.right > px(getComputedStyle(last).marginRight)) last.style.marginRight = `${le.right}px`
                if (i === 0) return
                const br = document.createElement("div")
                br.className = "sp-break"
                br.style.order = String(i * 2 - 1)
                zone.appendChild(br)
            })
        }
        const saveLayout = (rows: HTMLElement[][], vscroll: boolean): void => {
            const rowOf = new Map<string, number>()
            const edgeMargin = new Map<string, { left: string; right: string }>()
            rows.forEach((r, ri) => {
                for (const el of r) {
                    const k = itemKey(el)
                    if (k === undefined) continue
                    rowOf.set(k, ri)
                    edgeMargin.set(k, { left: el.style.marginLeft, right: el.style.marginRight })
                }
            })
            lastZoneLayout.set(id, { rowOf, edgeMargin, vscroll })
        }

        const hasLeaveSlot = items.some((el) => el.classList.contains("leave-slot") || el.classList.contains("leave-hold"))
        const saved = hasLeaveSlot ? lastZoneLayout.get(id) : undefined
        if (saved) {
            const byRow = new Map<number, HTMLElement[]>()
            let maxRow = 0
            for (const ri of saved.rowOf.values()) if (ri > maxRow) maxRow = ri
            for (const el of items) {
                const k = itemKey(el)
                const ri = (k !== undefined ? saved.rowOf.get(k) : undefined) ?? maxRow
                const list = byRow.get(ri)
                if (list) list.push(el)
                else byRow.set(ri, [el])
            }
            const rows = [...byRow.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r)
            apply(rows)
            for (const el of items) {
                if (!el.classList.contains("leave-slot")) continue
                const k = itemKey(el)
                const m = k !== undefined ? saved.edgeMargin.get(k) : undefined
                if (!m) continue
                if (m.left) el.style.marginLeft = m.left
                if (m.right) el.style.marginRight = m.right
            }
            if (saved.vscroll) {
                zone.dataset.rows = "vscroll"
                if (kept.scroll) zone.scrollTop = kept.top
                else if (id === "opp-spirits") zone.scrollTop = zone.scrollHeight
                markHidden(zone)
            }
            continue
        }

        // 測った幅と実際がずれて段の中で折り返すと、欄に入らない段ができて消える。ずれたらやめる
        const settled = (k: number): boolean => new Set(items.map((el) => el.offsetTop)).size <= k && zone.scrollWidth <= zone.clientWidth + 1
        let done = false
        // 入る最小の段数を探す。段数 k に対して1段を ceil(n/k) 体までにして、段ごとの数をそろえる（先頭の段が多い側）
        for (let k = Math.ceil(items.length / PER_ROW); k <= Math.min(maxRows, items.length) && !done; k++) {
            const rows = pack(Math.min(PER_ROW, Math.ceil(items.length / k)))
            if (rows.length > k) continue
            apply(rows)
            if (settled(rows.length)) {
                saveLayout(rows, false)
                done = true
            } else {
                clear(zone)
            }
        }
        if (done) continue
        // 入る段数で入らなければ、1段 PER_ROW 体までで幅に合わせて段を分け、欄の中を縦にスクロールする。相手側は中央の帯に近い（下の）段から見せる
        const vrows = pack(PER_ROW)
        apply(vrows)
        zone.dataset.rows = "vscroll"
        if (kept.scroll) zone.scrollTop = kept.top
        else if (id === "opp-spirits") zone.scrollTop = zone.scrollHeight
        markHidden(zone)
        saveLayout(vrows, true)
    }
}

// アタック・ブロックしているスピリットが縦スクロールの欄の見えない位置にいたら、見える位置までスクロールする
// （スピリットが多いとき、アタックしているのにスクロールしないと見えなかった。2026-11-25 ユーザー指摘）。
// 動かすのは、アタック・ブロックするスピリットが替わったときの1回だけ。そのあとは手でスクロールして別のカードを見られる
const shownBattler = new Map<string, string>()
export function revealBattlingSpirits(ids: (string | null | undefined)[]): void {
    for (const zoneId of ZONES) {
        const zone = document.getElementById(zoneId)
        if (!zone) continue
        const card = ids.map((id) => (id == null ? null : zone.querySelector<HTMLElement>(`:scope > .card[data-instance-id="${CSS.escape(id)}"]`))).find((c) => c != null)
        const id = card?.dataset.instanceId
        if (id === undefined || zone.dataset.rows !== "vscroll") {
            if (id === undefined) shownBattler.delete(zoneId)
            continue
        }
        if (shownBattler.get(zoneId) === id) continue
        shownBattler.set(zoneId, id)
        const z = zone.getBoundingClientRect()
        const r = card!.getBoundingClientRect()
        if (r.top >= z.top && r.bottom <= z.bottom) continue
        // 欄の真ん中に来るようにする
        zone.scrollTop += r.top + r.height / 2 - (z.top + z.height / 2)
        markHidden(zone)
    }
}

export function installSpiritLayout(): void {
    window.addEventListener("resize", layoutSpirits)
    for (const id of ZONES) document.getElementById(id)?.addEventListener("scroll", (e) => markHidden(e.currentTarget as HTMLElement), { passive: true })
}
