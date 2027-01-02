// 「結果が分かれるのに画面の選択肢になっていない入力」を動かして見つける検査（#1759）。
//
// 背景: SD35-X01《神速封印》はメインでリザーブだけで払えば発揮し、フィールドから
// 払うと不発なのに、画面の項目は「召喚する」1つだけだった。書き方ではなく
// 実行結果（発揮した効果エントリ id の組）を見るので、どのキーワードでも当たる。
//
// 手札のカード1枚ずつ、決まった盤面（メイン・フラッシュ。コアはリザーブにも
// フィールドにも十分、ソウルコアはリザーブ）で handUsageOptions を出し、各項目に
// ついて画面がその項目の中で選ばせていない入力（支払い元・ソウルコア・
// GameAction の任意欄）を振ってエンジンで実行する。同じ項目の中で発揮した
// 効果エントリ id の組が入力で変わったら落とす。
// 支払いが足りず拒否される違いは数えない（見るのは効果エントリの組だけ）。
//
// 既知の分かれ目は理由と issue つきの一覧で通す。直ったら一覧から消さないと
// 落ちる（基準を上げて吸収する形にしない）。
//
//   npm run audit:branches
// CI では validate:candidates に相乗りしている（bot トークンに workflow scope が無く
// 専用段を足せないため。専用段を足したら相乗りは外す）。
import { createGame, createInstance, enableSoulCore, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./smoke/helpers"
import type { GameAction, GameState } from "./smoke/helpers"
import { handUsageOptions, type HandUsageOption } from "../shared/rules/handUsage"
import { setCoverageSink } from "../shared/coverage"
import { loadAllCards } from "../data/loadCards"
import { oppReservePayAllowance } from "../shared/rules/oppReservePay"
import type { CardData } from "../server/src/type"

// 効果エントリとその配下に由来 id を刻む（coverageRecorder と同じ形）
function tag(node: unknown, eid: string): void {
    if (Array.isArray(node)) {
        for (const v of node) tag(v, eid)
        return
    }
    if (node === null || typeof node !== "object") return
    const obj = node as Record<string, unknown>
    obj["__eid"] = eid
    for (const v of Object.values(obj)) tag(v, eid)
}

const CARDS = loadAllCards() as unknown as CardData[]
for (const card of CARDS) {
    // エンジンが読むのは getCard 側のオブジェクトなので、そちらに刻む
    const effects = (getCard(card.cardId).effects ?? []) as { id?: string }[]
    for (let i = 0; i < effects.length; i++) tag(effects[i], effects[i]?.id ?? card.cardId + "#" + i)
}

let fired = new Set<string>()
setCoverageSink((line) => {
    if (line.startsWith("cont\t")) fired.add(line.slice(5))
})

// 既知の分かれ目（理由と issue を必ず書く。直ったらここから消す。消し忘れると検査が落ちる）
// キーは "<cardId>|<項目kind>|<入力名>|<効果id>"
const SOUL_REASON = "ソウルコアを維持コアに置くかは支払いシートで選べる。置いた間だけ効く継続効果なので、項目が分かれていなくても選択はある（判断は #1759）"
const KNOWN_BRANCHES: Record<string, string> = {
    "BS32-011|summon|ソウルコア|BS32-011-e1": SOUL_REASON,
    "BS32-011|summon|ソウルコア|BS32-011-e2": SOUL_REASON,
    "BS32-028|summon|ソウルコア|BS32-028-e2": SOUL_REASON,
    "BS32-053|summon|ソウルコア|BS32-053-e1": SOUL_REASON,
    "BS33-031|summon|ソウルコア|BS33-031-e1": SOUL_REASON,
    "BS34-026|summon|ソウルコア|BS34-026-e1": SOUL_REASON,
    "BS39-025|summon|ソウルコア|BS39-025-e1a": SOUL_REASON,
    "BS39-025|summon|ソウルコア|BS39-025-e1b": SOUL_REASON,
    "BS42-003|summon|ソウルコア|BS42-003-e1b": SOUL_REASON,
    "BSC22-X01|summon|ソウルコア|BSC22-X01-e2": SOUL_REASON,
    "PX15-02|summon|ソウルコア|PX15-02-e2": SOUL_REASON,
    "BS52-004|summon|ソウルコア|BS52-004-e1b": SOUL_REASON,
    "BS52-004|summon|ソウルコア|BS52-004-e1c": SOUL_REASON,
    "BS52-RV002|summon|ソウルコア|BS52-RV002-e1": SOUL_REASON,
    "BS52-RV002|summon|ソウルコア|BS52-RV002-e2": SOUL_REASON,
    "BS55-014|summon|ソウルコア|BS55-014-e1a": SOUL_REASON,
    "BS55-014|summon|ソウルコア|BS55-014-e1b": SOUL_REASON,
    "BS55-049|summon|ソウルコア|BS55-049-e2a": SOUL_REASON,
    "BS55-049|summon|ソウルコア|BS55-049-e2b": SOUL_REASON,
}

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）。盤面の脇役

type Scene = "main" | "flash"

function board(cardId: string, scene: Scene): { state: GameState; ownSpiritId: string } {
    const s = createGame("audit-branches", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.interactiveTargets = false
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 30
        s.players[pid].trashCores = 10
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
        s.players[pid].hand = []
        s.players[pid].life = 5
    }
    enableSoulCore(s)
    const own = createInstance(VANILLA, s.turn, 5)
    s.players.p1.field.spirits.push(own)
    const opp = createInstance(VANILLA, s.turn, 5)
    s.players.p2.field.spirits.push(opp)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [cardId]
    if (scene === "main") {
        s.phase = "main"
        s.turnPlayer = "p1"
    } else {
        // 相手のアタック中フラッシュ、優先権は p1
        s.phase = "attack"
        s.turnPlayer = "p2"
        const err = handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })
        if (err !== null) throw new Error(`フラッシュ盤面のアタック宣言が失敗: ${err}`)
        // 優先権は防御側 p1 に来る
    }
    return { state: s, ownSpiritId: own.instanceId }
}

interface Variant {
    input: string
    label: string
    action: GameAction
}

// 項目の操作に、画面がその項目の中で選ばせていない入力を振った変種を作る
function variants(opt: HandUsageOption, ownSpiritId: string, card: CardData, scene: Scene, probeState: GameState): Variant[] {
    const base = opt.action as GameAction
    const out: Variant[] = []
    const withFields = (fields: Record<string, unknown>): GameAction =>
        ({ ...base, ...fields }) as GameAction
    if (base.type === "summon" || base.type === "setNexus" || base.type === "castMagic" || base.type === "useHandAbility" || base.type === "useHandBurstEffect") {
        out.push({ input: "支払い元", label: "リザーブだけ", action: withFields({ paySources: [] }) })
        out.push({
            input: "支払い元",
            label: "フィールドのコアも使う",
            action: withFields({ paySources: [{ instanceId: ownSpiritId, count: 1 }] }),
        })
    }
    if (base.type === "summon" || base.type === "setNexus") {
        out.push({ input: "ソウルコア", label: "維持コアに置く", action: withFields({ paySources: [], placeSoulCoreFromReserve: true }) })
        out.push({ input: "ソウルコア", label: "置かない", action: withFields({ paySources: [], placeSoulCoreFromReserve: false }) })
    }
    if (base.type === "castMagic" || base.type === "useHandAbility" || base.type === "useHandBurstEffect") {
        out.push({ input: "ソウルコア", label: "支払いに使う", action: withFields({ paySources: [], paySoulCoreFromReserve: true }) })
        out.push({ input: "ソウルコア", label: "支払いに使わない", action: withFields({ paySources: [], paySoulCoreFromReserve: false }) })
    }
    if (base.type === "summon") {
        // 画面がこの項目では送らない任意欄（audit-ui-coverage の既知欄）。
        // 効きうる場面だけ振る（全カードで振ると実行時間が倍になるため）
        if (scene === "flash" && card.effects.some((e) => e.kind === "keyword" && e.keyword === "soku")) {
            out.push({ input: "sokuFreeChoice", label: "true", action: withFields({ paySources: [], sokuFreeChoice: true }) })
            out.push({ input: "sokuFreeChoice", label: "false", action: withFields({ paySources: [], sokuFreeChoice: false }) })
        }
        if (card.type === "brave") {
            out.push({ input: "braveFreeChoice", label: "true", action: withFields({ paySources: [], braveFreeChoice: true }) })
            out.push({ input: "braveFreeChoice", label: "false", action: withFields({ paySources: [], braveFreeChoice: false }) })
        }
        if (oppReservePayAllowance(probeState, "p1", getCard(card.cardId)) > 0) {
            out.push({ input: "oppReserveCores", label: "0", action: withFields({ paySources: [], oppReserveCores: 0 }) })
            out.push({ input: "oppReserveCores", label: "1", action: withFields({ paySources: [], oppReserveCores: 1 }) })
        }
    }
    return out
}

interface Hit {
    key: string
    message: string
}

const hits = new Map<string, Hit>()
const started = Date.now()
let executed = 0
let rejected = 0

const only = process.env["AUDIT_BRANCHES_ONLY"]?.split(",") // 手元で増えたカードだけを見るとき用（CI は全カード）
const cards = only ? CARDS.filter((c) => only.includes(c.cardId)) : CARDS

for (const card of cards) {
    for (const scene of ["main", "flash"] as Scene[]) {
        const probe = board(card.cardId, scene)
        const options = handUsageOptions(probe.state, "p1", 0).filter((o) => o.usable || o.usableField)
        for (const opt of options) {
            const groups = new Map<string, { label: string; ids: Set<string> }[]>()
            for (const variant of variants(opt, probe.ownSpiritId, card, scene, probe.state)) {
                const state = structuredClone(probe.state)
                fired = new Set<string>()
                let err: string | null
                try {
                    err = handleAction(state, "p1", variant.action)
                } catch {
                    err = "例外"
                }
                if (err !== null) {
                    rejected++
                    continue
                }
                executed++
                const list = groups.get(variant.input) ?? []
                list.push({ label: variant.label, ids: new Set(fired) })
                groups.set(variant.input, list)
            }
            for (const [input, list] of groups) {
                if (list.length < 2) continue
                const all = new Set<string>()
                for (const entry of list) for (const id of entry.ids) all.add(id)
                for (const id of all) {
                    const states = list.map((entry) => entry.ids.has(id))
                    if (states.every((v) => v === states[0])) continue
                    const key = `${card.cardId}|${opt.kind}|${input}|${id}`
                    if (!hits.has(key)) {
                        const detail = list
                            .map((entry) => `${entry.label}=${entry.ids.has(id) ? "発揮" : "不発"}`)
                            .join(" / ")
                        hits.set(key, {
                            key,
                            message: `${card.cardId}（${getCard(card.cardId).name}）の『${opt.label}』（${scene}）は、${input} によって ${id} が発揮する／しないに分かれる（${detail}）のに、画面の選択肢になっていない`,
                        })
                    }
                }
            }
        }
    }
}

const problems: string[] = []
for (const hit of hits.values()) {
    if (!(hit.key in KNOWN_BRANCHES)) problems.push(hit.message)
}
for (const key of Object.keys(KNOWN_BRANCHES)) {
    if (!only && !hits.has(key)) {
        problems.push(`既知リストの ${key} はもう分かれていない。リストから消すこと（古いリストで漏れを吸収しない）`)
    }
}

const seconds = ((Date.now() - started) / 1000).toFixed(1)
if (problems.length > 0) {
    console.error(`隠れた分かれ目の検査で落ちました（${cards.length}枚・実行${executed}回・拒否${rejected}回・${seconds}秒）:`)
    for (const problem of problems) console.error(`  ❌ ${problem}`)
    process.exit(1)
}
console.log(`隠れた分かれ目検査: ${cards.length}枚・実行${executed}回・拒否${rejected}回・既知${hits.size}件以外に分かれ目なし（${seconds}秒）`)
