// smoke パート1813（相手視点の pendingChoice allowlist 検査・全カード火入れ漏れ検査 1/2）
import { assert, createGame, createInstance, handleAction } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import { pushResumeFrames, resumeTriggerBatch, suspend, viewFor } from "../../server/src/logic/GameState"
import { parseShard } from "./fireAll"
import { runLeakCheck } from "./leakCheck"

console.log("=== パート1813: 相手視点の pendingChoice allowlist と漏れ検査 ===")

const deck = { "BS01-001": 40 }

// 1. 手札の handFreeSummon 確認待ち：相手には handFreeSummon・sourceCardId・action・options が届かない
{
    const s = createGame("p1813-hand-free", { p1: "アキラ", p2: "ユウキ" }, { p1: deck, p2: deck })
    s.players.p2.hand = ["BS20-X04"]
    suspend(s, {
        pid: "p2",
        kind: "option",
        prompt: "手札の黒天狐ネガ・ナインテイルを召喚しますか？",
        candidates: [],
        options: ["召喚する"],
        optional: true,
        sourceCardId: "BS20-X04",
        handFreeSummon: { pid: "p2", cardId: "BS20-X04", pay: "free" },
        action: { type: "noop" },
        selfInstanceId: null,
    })
    const oppView = viewFor(s, { kind: "player", pid: "p1" }).pendingChoice as unknown as Record<string, unknown>
    assert(oppView !== null, "相手視点にも選択待ち自体は届く")
    assert(oppView["sourceCardId"] === undefined, "手札の発生源 sourceCardId は相手に届かない")
    assert(oppView["handFreeSummon"] === undefined, "handFreeSummon は相手に届かない")
    assert(oppView["action"] === undefined, "action は相手に届かない")
    assert(oppView["options"] === undefined, "options は相手に届かない")
    assert(Array.isArray(oppView["candidates"]) && (oppView["candidates"] as unknown[]).length === 0, "candidates は空配列で届く")
}

// 2. 手札からの effectCostPay 支払い待ち：相手には effectCostPay・sourceCardId が届かない
{
    const s = createGame("p1813-effect-cost-pay", { p1: "アキラ", p2: "ユウキ" }, { p1: deck, p2: deck })
    s.players.p2.hand = ["BS02-096"]
    suspend(s, {
        pid: "p2",
        kind: "option",
        prompt: "コストを支払いますか？",
        candidates: [],
        options: ["支払う"],
        optional: true,
        sourceCardId: "BS02-096",
        effectCostPay: { pid: "p2", need: 2, sourceCardId: "BS02-096" },
        action: { type: "noop" },
        selfInstanceId: null,
    })
    const oppView = viewFor(s, { kind: "player", pid: "p1" }).pendingChoice as unknown as Record<string, unknown>
    assert(oppView["effectCostPay"] === undefined, "effectCostPay は相手に届かない")
    assert(oppView["sourceCardId"] === undefined, "手札の effectCostPay.sourceCardId は相手に届かない")
}

// 3. 公開の場所（場・トラッシュ）の発生源は相手に sourceCardId（場なら selfInstanceId・effectSource.instanceId も）が届く
{
    const s = createGame("p1813-public-source", { p1: "アキラ", p2: "ユウキ" }, { p1: deck, p2: deck })
    const sp = createInstance("BS01-001", 1, 1)
    s.players.p2.field[fieldZoneOf(sp.cardId)].push(sp)
    suspend(s, {
        pid: "p2",
        kind: "target",
        prompt: "対象を選んでください",
        candidates: [sp.instanceId],
        optional: false,
        sourceCardId: "BS01-001",
        effectSource: { instanceId: sp.instanceId, type: "spirit", colors: ["red"] },
        action: { type: "noop" },
        selfInstanceId: sp.instanceId,
    })
    const oppView = viewFor(s, { kind: "player", pid: "p1" }).pendingChoice as unknown as Record<string, unknown>
    assert(oppView["sourceCardId"] === "BS01-001", "場の公開発生源は sourceCardId が届く")
    assert(oppView["selfInstanceId"] === sp.instanceId, "場の公開発生源は selfInstanceId が届く")
    const es = oppView["effectSource"] as Record<string, unknown> | undefined
    assert(es?.["instanceId"] === sp.instanceId && Object.keys(es ?? {}).length === 1, "effectSource は instanceId だけが届く")
}

// 4. triggerOrder に相手の手札の効果が混ざるとき：選ぶ側には番号も名前も出さず「手札の効果」だけ送り、選べる
{
    const s = createGame("p1813-trigger-order", { p1: "アキラ", p2: "ユウキ" }, { p1: deck, p2: deck })
    const sp = createInstance("BS01-001", 1, 1)
    s.players.p1.field[fieldZoneOf(sp.cardId)].push(sp)
    s.players.p2.hand = ["BSC18-026"]
    const batch = {
        kind: "triggerBatch" as const,
        askPid: "p1" as const,
        groups: [
            {
                label: "1. ライト・ブレイドラの効果",
                frames: [{ kind: "action" as const, selfInstanceId: sp.instanceId, actorPid: "p1" as const, action: { type: "noop" as const } }],
            },
            {
                label: "2. ネイ・ランテイル（手札からのコスト不払い召喚）",
                frames: [{ kind: "action" as const, selfInstanceId: null, actorPid: "p2" as const, action: { type: "resolveHandFreeSummon" as const, pid: "p2" as const, cardId: "BSC18-026", pay: "free" as const } }],
            },
        ],
    }
    pushResumeFrames(s, [batch])
    resumeTriggerBatch(s, batch)
    const chooserPc = viewFor(s, { kind: "player", pid: "p1" }).pendingChoice
    assert(chooserPc !== null && chooserPc.triggerOrder !== undefined, "ターンプレイヤーに解決順が届く")
    assert(chooserPc!.options?.[1] === "2. 手札の効果", "相手の手札の項目は名前を出さず「手札の効果」になる")
    assert(chooserPc!.triggerOrder?.cards?.[1] === null, "相手の手札の項目は cards に cardId を出さない")
    assert(!JSON.stringify(chooserPc).includes("BSC18-026"), "選ぶ側の view に相手の手札の cardId が含まれない")
    const waitingPc = viewFor(s, { kind: "player", pid: "p2" }).pendingChoice as unknown as Record<string, unknown>
    assert(waitingPc["triggerOrder"] === undefined && waitingPc["options"] === undefined, "待つ側には triggerOrder も options も届かない")
    // 「2. 手札の効果」を選んで正常に進行できる
    const err = handleAction(s, "p1", { type: "resolveChoice", option: "2. 手札の効果" })
    assert(err === null, `「2. 手札の効果」を選んで解決できる（error=${err ?? "なし"}）`)
}

// 5. 全カード火入れでの漏れ検査（CI では smoke の組ごとに分けて回す。part190 と同じ）
runLeakCheck(parseShard(process.env.SMOKE_SHARD))
